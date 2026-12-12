import { apiFetch } from '@/app/_ekklesia/session';

const SINGLE_REQUEST_MAX = 2 * 1024 * 1024;
const MAX_IMAGE_EDGE = 2048;
const IMAGE_QUALITY = 0.82;

export type UploadProgress = {
  phase: 'preparing' | 'uploading' | 'resuming' | 'completing';
  /** 0..1 when known. */
  ratio?: number;
  chunksReceived?: number;
  chunksTotal?: number;
};

export type PreparedVideo = {
  durationSeconds: number;
  posterBlob: Blob;
};

export type PastoralUploadResult = {
  id: string;
  contentType: string | null;
  byteSize: number | null;
  kind: string;
  originalFileName: string | null;
  widthPx: number | null;
  heightPx: number | null;
  durationSeconds: number | null;
  processingStatus: string;
  metadata: Record<string, unknown>;
  url: string;
  suggestion?: {
    title: string;
    contentType: string;
    mediaRole: string;
  };
  status: string;
  reused: boolean;
  duplicateOfId: string | null;
};

type UploadSession = {
  sessionId: string;
  chunkBytes: number;
  chunksTotal: number;
  expiresAt: string;
};

type SessionStatus = {
  sessionId: string;
  chunksReceived: number[];
  chunksTotal: number;
  status: string;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Client-side image downscale before upload (max 2048px long edge).
 * Skips work when already small.
 */
export async function prepareImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return file;
  }
  if (file.size <= 400_000) return file;

  const bitmap = await createImageBitmap(file);
  try {
    const longEdge = Math.max(bitmap.width, bitmap.height);
    if (longEdge <= MAX_IMAGE_EDGE) return file;

    const scale = MAX_IMAGE_EDGE / longEdge;
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        (b) => resolve(b),
        file.type === 'image/png' ? 'image/png' : 'image/webp',
        IMAGE_QUALITY,
      );
    });
    if (!blob) return file;
    const ext = file.type === 'image/png' ? 'png' : 'webp';
    const name = file.name.replace(/\.[^.]+$/, '') + `.${ext}`;
    return new File([blob], name, { type: blob.type });
  } finally {
    bitmap.close();
  }
}

/**
 * Read duration and capture a ~1s poster frame as WebP.
 */
export async function prepareVideo(file: File): Promise<PreparedVideo> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Could not read video metadata'));
    });

    const durationSeconds = Math.max(1, Math.round(video.duration || 1));
    if (!Number.isFinite(video.duration) || video.duration <= 0) {
      throw new Error('Invalid video duration');
    }
    if (video.duration > 14_400) {
      throw new Error('Video longer than 4 hours is not supported');
    }

    const seekTo = Math.min(1, Math.max(0.1, video.duration * 0.05));
    await new Promise<void>((resolve, reject) => {
      video.onseeked = () => resolve();
      video.onerror = () => reject(new Error('Could not seek video for poster'));
      video.currentTime = seekTo;
    });

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not create poster canvas');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const posterBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) =>
          b ? resolve(b) : reject(new Error('Could not encode poster')),
        'image/webp',
        0.82,
      );
    });

    return { durationSeconds, posterBlob };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function uploadSingle(
  file: File,
  opts: { signal?: AbortSignal; durationSeconds?: number } = {},
): Promise<PastoralUploadResult> {
  const form = new FormData();
  form.append('file', file);
  if (opts.durationSeconds != null) {
    form.append('durationSeconds', String(opts.durationSeconds));
  }
  return apiFetch<PastoralUploadResult>('/api/v1/pastoral/media/uploads', {
    method: 'POST',
    body: form,
    signal: opts.signal,
  });
}

async function putChunkWithRetry(
  sessionId: string,
  index: number,
  chunk: Blob,
  signal?: AbortSignal,
): Promise<void> {
  let attempt = 0;
  for (;;) {
    try {
      await apiFetch(
        `/api/v1/pastoral/media/upload-sessions/${sessionId}/chunks/${index}`,
        {
          method: 'PUT',
          body: chunk,
          signal,
          headers: { 'Content-Type': 'application/octet-stream' },
        },
      );
      return;
    } catch (error) {
      attempt += 1;
      if (attempt >= 4 || signal?.aborted) throw error;
      await sleep(250 * 2 ** (attempt - 1));
    }
  }
}

async function uploadResumable(
  file: File,
  opts: {
    onProgress?: (p: UploadProgress) => void;
    signal?: AbortSignal;
    durationSeconds?: number;
  },
): Promise<PastoralUploadResult> {
  opts.onProgress?.({ phase: 'uploading', ratio: 0 });
  const session = await apiFetch<UploadSession>(
    '/api/v1/pastoral/media/upload-sessions',
    {
      method: 'POST',
      json: {
        fileName: file.name,
        contentType: file.type || 'application/octet-stream',
        totalBytes: file.size,
      },
      signal: opts.signal,
    },
  );

  const status = await apiFetch<SessionStatus>(
    `/api/v1/pastoral/media/upload-sessions/${session.sessionId}`,
    { signal: opts.signal },
  );
  const received = new Set(status.chunksReceived ?? []);

  for (let index = 0; index < session.chunksTotal; index += 1) {
    if (received.has(index)) {
      opts.onProgress?.({
        phase: 'resuming',
        ratio: (index + 1) / session.chunksTotal,
        chunksReceived: received.size,
        chunksTotal: session.chunksTotal,
      });
      continue;
    }
    const start = index * session.chunkBytes;
    const end = Math.min(file.size, start + session.chunkBytes);
    const chunk = file.slice(start, end);
    await putChunkWithRetry(session.sessionId, index, chunk, opts.signal);
    received.add(index);
    opts.onProgress?.({
      phase: 'uploading',
      ratio: received.size / session.chunksTotal,
      chunksReceived: received.size,
      chunksTotal: session.chunksTotal,
    });
  }

  opts.onProgress?.({ phase: 'completing', ratio: 1 });
  return apiFetch<PastoralUploadResult>(
    `/api/v1/pastoral/media/upload-sessions/${session.sessionId}/complete`,
    {
      method: 'POST',
      signal: opts.signal,
      json:
        opts.durationSeconds != null
          ? { durationSeconds: opts.durationSeconds }
          : {},
    },
  );
}

/**
 * Upload a pastoral media file. Uses a single request for ≤2 MiB;
 * otherwise opens a resumable session with per-chunk retry/resume.
 */
export async function uploadFile(
  file: File,
  opts: {
    onProgress?: (p: UploadProgress) => void;
    signal?: AbortSignal;
    durationSeconds?: number;
  } = {},
): Promise<PastoralUploadResult> {
  opts.onProgress?.({ phase: 'preparing' });
  let prepared = file;
  if (file.type.startsWith('image/')) {
    prepared = await prepareImage(file);
  }

  if (prepared.size <= SINGLE_REQUEST_MAX) {
    opts.onProgress?.({ phase: 'uploading', ratio: 0.5 });
    const result = await uploadSingle(prepared, {
      signal: opts.signal,
      durationSeconds: opts.durationSeconds,
    });
    opts.onProgress?.({ phase: 'completing', ratio: 1 });
    return result;
  }

  return uploadResumable(prepared, opts);
}

/**
 * Upload a video: extract duration + poster, upload both, return ids.
 */
export async function uploadVideoWithPoster(
  file: File,
  opts: {
    onProgress?: (p: UploadProgress) => void;
    signal?: AbortSignal;
  } = {},
): Promise<{
  video: PastoralUploadResult;
  poster: PastoralUploadResult;
  durationSeconds: number;
}> {
  const prepared = await prepareVideo(file);
  const posterFile = new File([prepared.posterBlob], `${file.name}-poster.webp`, {
    type: 'image/webp',
  });
  const poster = await uploadFile(posterFile, {
    signal: opts.signal,
  });
  const video = await uploadFile(file, {
    ...opts,
    durationSeconds: prepared.durationSeconds,
  });
  return {
    video,
    poster,
    durationSeconds: prepared.durationSeconds,
  };
}
