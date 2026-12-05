import {
  withApiHandler,
  parseJsonBody,
  parseQuery,
  jsonCreated,
  REQUEST_ID_HEADER,
} from '@/platform/http';
import {
  createPastoralTemplate,
  createPastoralTemplateBodySchema,
  listPastoralTemplates,
  listPastoralTemplatesQuerySchema,
  saveAsPastoralTemplate,
  saveAsPastoralTemplateBodySchema,
} from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(
    new URL(request.url),
    listPastoralTemplatesQuerySchema,
  );
  const result = await listPastoralTemplates(ctx, query);
  return Response.json(result, {
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});

export const POST = withApiHandler(async (ctx, request) => {
  const url = new URL(request.url);
  if (url.searchParams.get('saveAs') === '1') {
    const body = await parseJsonBody(request, saveAsPastoralTemplateBodySchema);
    const row = await saveAsPastoralTemplate(ctx, body);
    return jsonCreated(
      row,
      ctx.requestId,
      `/api/v1/pastoral/templates/${row.id}`,
    );
  }
  const body = await parseJsonBody(request, createPastoralTemplateBodySchema);
  const row = await createPastoralTemplate(ctx, body);
  return jsonCreated(
    row,
    ctx.requestId,
    `/api/v1/pastoral/templates/${row.id}`,
  );
});
