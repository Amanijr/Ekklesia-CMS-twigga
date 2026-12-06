import { createHash } from 'node:crypto';
import type { PastoralContentType } from './constants';

export type DetectedMediaClass =
  | 'image'
  | 'document'
  | 'audio'
  | 'video'
  | 'unknown';

export type DetectedPastoralFile = {
  contentType: string;
  extension: string;
  mediaClass: DetectedMediaClass;
  suggestedContentType: PastoralContentType;
  suggestedTitle: string;
  suggestedMediaRole:
    | 'cover'
    | 'primary'
    | 'attachment'
    | 'audio'
    | 'video'
    | 'document';
  suggestedKind:
    | 'pastoral_cover'
    | 'pastoral_attachment'
    | 'pastoral_audio'
    | 'pastoral_video';
  widthPx: number | null;
  heightPx: number | null;
  sha256: string;
};

const EXT_MAP: Record<
  string,
  { contentType: string; mediaClass: DetectedMediaClass }
> = {
  jpg: { contentType: 'image/jpeg', mediaClass: 'image' },
  jpeg: { contentType: 'image/jpeg', mediaClass: 'image' },
  png: { contentType: 'image/png', mediaClass: 'image' },
  webp: { contentType: 'image/webp', mediaClass: 'image' },
  gif: { contentType: 'image/gif', mediaClass: 'image' },
  pdf: { contentType: 'application/pdf', mediaClass: 'document' },
  txt: { contentType: 'text/plain', mediaClass: 'document' },
  docx: {
    contentType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    mediaClass: 'document',
  },
  pptx: {
    contentType:
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    mediaClass: 'document',
  },
  mp3: { contentType: 'audio/mpeg', mediaClass: 'audio' },
  m4a: { contentType: 'audio/mp4', mediaClass: 'audio' },
  wav: { contentType: 'audio/wav', mediaClass: 'audio' },
  mp4: { contentType: 'video/mp4', mediaClass: 'video' },
  mov: { contentType: 'video/quicktime', mediaClass: 'video' },
};

/** Max upload sizes by media class (local store pilot). */
export const PASTORAL_MAX_BYTES: Record<DetectedMediaClass, number> = {
  image: 25 * 1024 * 1024,
  document: 25 * 1024 * 1024,
  audio: 50 * 1024 * 1024,
  video: 200 * 1024 * 1024,
  unknown: 8 * 1024 * 1024,
};

export function titleFromFileName(fileName: string): string {
  const base = fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
  const cleaned = base
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Untitled upload';
  return cleaned.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 200);
}

export function extensionOf(fileName: string): string {
  const m = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m?.[1] ?? '';
}

export function sha256Hex(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Lightweight PNG IHDR / JPEG SOF dimension probe. */
export function probeImageSize(
  bytes: Buffer,
  contentType: string,
): { width: number; height: number } | null {
  try {
    if (contentType === 'image/png' && bytes.length >= 24) {
      if (bytes.toString('ascii', 1, 4) !== 'PNG') return null;
      const width = bytes.readUInt32BE(16);
      const height = bytes.readUInt32BE(20);
      if (width > 0 && height > 0) return { width, height };
    }
    if (contentType === 'image/jpeg') {
      let i = 2;
      while (i < bytes.length - 9) {
        if (bytes[i] !== 0xff) break;
        const marker = bytes[i + 1]!;
        const len = bytes.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8) {
          const height = bytes.readUInt16BE(i + 5);
          const width = bytes.readUInt16BE(i + 7);
          if (width > 0 && height > 0) return { width, height };
          break;
        }
        i += 2 + len;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function detectPastoralFile(input: {
  fileName: string;
  bytes: Buffer;
  declaredContentType?: string;
}): DetectedPastoralFile {
  const extension = extensionOf(input.fileName);
  const mapped = EXT_MAP[extension];
  const contentType =
    mapped?.contentType ||
    input.declaredContentType ||
    'application/octet-stream';
  const mediaClass = mapped?.mediaClass ?? 'unknown';

  let suggestedContentType: PastoralContentType = 'pastoral_message';
  let suggestedMediaRole: DetectedPastoralFile['suggestedMediaRole'] =
    'attachment';
  let suggestedKind: DetectedPastoralFile['suggestedKind'] =
    'pastoral_attachment';

  if (mediaClass === 'audio' || mediaClass === 'video') {
    suggestedContentType = 'sermon';
    suggestedMediaRole = mediaClass === 'audio' ? 'audio' : 'video';
    suggestedKind = mediaClass === 'audio' ? 'pastoral_audio' : 'pastoral_video';
  } else if (mediaClass === 'image') {
    suggestedContentType = 'bible_verse';
    suggestedMediaRole = 'cover';
    suggestedKind = 'pastoral_cover';
  } else if (mediaClass === 'document') {
    suggestedContentType = 'devotional';
    suggestedMediaRole = 'document';
    suggestedKind = 'pastoral_attachment';
  }

  const dims =
    mediaClass === 'image' ? probeImageSize(input.bytes, contentType) : null;

  return {
    contentType,
    extension,
    mediaClass,
    suggestedContentType,
    suggestedTitle: titleFromFileName(input.fileName),
    suggestedMediaRole,
    suggestedKind,
    widthPx: dims?.width ?? null,
    heightPx: dims?.height ?? null,
    sha256: sha256Hex(input.bytes),
  };
}

export function isPastoralContentTypeAllowed(
  contentType: string,
  mediaClass: DetectedMediaClass,
): boolean {
  if (mediaClass === 'unknown') return false;
  if (mediaClass === 'image') {
    return ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(
      contentType,
    );
  }
  if (mediaClass === 'document') {
    return [
      'application/pdf',
      'text/plain',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ].includes(contentType);
  }
  if (mediaClass === 'audio') {
    return ['audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/x-wav', 'audio/m4a'].includes(
      contentType,
    );
  }
  if (mediaClass === 'video') {
    return ['video/mp4', 'video/quicktime'].includes(contentType);
  }
  return false;
}

export function extensionForContentType(contentType: string): string {
  switch (contentType) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/gif':
      return 'gif';
    case 'application/pdf':
      return 'pdf';
    case 'text/plain':
      return 'txt';
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      return 'docx';
    case 'application/vnd.openxmlformats-officedocument.presentationml.presentation':
      return 'pptx';
    case 'audio/mpeg':
      return 'mp3';
    case 'audio/mp4':
    case 'audio/m4a':
      return 'm4a';
    case 'audio/wav':
    case 'audio/x-wav':
      return 'wav';
    case 'video/mp4':
      return 'mp4';
    case 'video/quicktime':
      return 'mov';
    default:
      return 'bin';
  }
}
