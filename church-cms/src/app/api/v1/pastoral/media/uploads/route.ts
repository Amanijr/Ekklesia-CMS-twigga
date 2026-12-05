import { withApiHandler, jsonCreated, REQUEST_ID_HEADER } from '@/platform/http';
import { validationFailed } from '@/platform/errors';
import { uploadPastoralMediaFile } from '@/modules/pastoral';

/**
 * Upload one or more ready-made pastoral files.
 * Form fields: `file` (single) and/or repeated `files`.
 */
export const POST = withApiHandler(async (ctx, request) => {
  const form = await request.formData();
  const collected: File[] = [];
  const single = form.get('file');
  if (single instanceof File) collected.push(single);
  for (const value of form.getAll('files')) {
    if (value instanceof File) collected.push(value);
  }
  if (collected.length === 0) {
    throw validationFailed([
      { field: 'file', code: 'required', message: 'file or files is required' },
    ]);
  }
  if (collected.length > 30) {
    throw validationFailed([
      {
        field: 'files',
        code: 'too_many',
        message: 'Upload at most 30 files per request',
      },
    ]);
  }

  const durationRaw = form.get('durationSeconds');
  const durationSeconds =
    typeof durationRaw === 'string' && durationRaw.trim()
      ? Number.parseInt(durationRaw, 10)
      : undefined;

  const results = [];
  for (const file of collected) {
    const bytes = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadPastoralMediaFile(ctx, {
      bytes,
      fileName: file.name || 'upload.bin',
      declaredContentType: file.type || undefined,
      durationSeconds:
        durationSeconds != null && Number.isFinite(durationSeconds)
          ? durationSeconds
          : undefined,
    });
    results.push(uploaded);
  }

  if (results.length === 1) {
    return jsonCreated(
      results[0],
      ctx.requestId,
      `/api/v1/media/${results[0]!.id}`,
    );
  }

  return Response.json(
    { data: results, count: results.length },
    {
      status: 201,
      headers: { [REQUEST_ID_HEADER]: ctx.requestId },
    },
  );
});
