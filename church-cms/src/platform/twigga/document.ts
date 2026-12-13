import { getTwiggaConfig } from './config';
import { getTwiggaAccessToken } from './token';

function retryable(status: number): boolean {
  return status === 429 || status === 502 || status === 503;
}

async function twiggaFetch(
  url: string,
  init: RequestInit,
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const res = await fetch(url, init);
      if (!retryable(res.status) || attempt === 4) return res;
    } catch (error) {
      lastError = error;
      if (attempt === 4) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
  }
  throw lastError instanceof Error ? lastError : new Error('Twigga request failed');
}

function docsBase(collectionPath: string): string {
  const cfg = getTwiggaConfig();
  const encoded = collectionPath
    .split('/')
    .filter(Boolean)
    .map((s) => encodeURIComponent(s))
    .join('/');
  return `${cfg.endpoints.database}/databases/${cfg.databaseId}/collections/${encoded}`;
}

/** GET a document by collection path + id. */
export async function twiggaGetDocument(
  collectionPath: string,
  documentId: string,
): Promise<Record<string, unknown> | null> {
  const token = await getTwiggaAccessToken();
  const res = await twiggaFetch(
    `${docsBase(collectionPath)}/docs/${encodeURIComponent(documentId)}`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Twigga document GET failed: HTTP ${res.status}`);
  }
  const body = (await res.json()) as {
    fields?: Record<string, unknown>;
    document?: { fields?: Record<string, unknown> };
  };
  const fields = body.fields ?? body.document?.fields ?? (body as Record<string, unknown>);
  if (fields.id != null || documentId === 'self') return fields;
  return { ...fields, id: documentId };
}

/** PUT create/replace a document. */
export async function twiggaSetDocument(
  collectionPath: string,
  documentId: string,
  fields: Record<string, unknown>,
): Promise<void> {
  const token = await getTwiggaAccessToken();
  const res = await twiggaFetch(
    `${docsBase(collectionPath)}/docs/${encodeURIComponent(documentId)}`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fields }),
    },
  );
  if (!res.ok) {
    throw new Error(`Twigga document PUT failed: HTTP ${res.status}`);
  }
}

/** DELETE a document; missing is OK. */
export async function twiggaDeleteDocument(
  collectionPath: string,
  documentId: string,
): Promise<void> {
  const token = await getTwiggaAccessToken();
  const res = await twiggaFetch(
    `${docsBase(collectionPath)}/docs/${encodeURIComponent(documentId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (res.status === 404) return;
  if (!res.ok) {
    throw new Error(`Twigga document DELETE failed: HTTP ${res.status}`);
  }
}

export type TwiggaQueryFilter = {
  fieldPath: string;
  op: '==' | '!=' | '<' | '<=' | '>' | '>=' | 'in' | 'array-contains';
  value: unknown;
};

/** Run structured filters on a collection path. */
export async function twiggaQueryDocuments(
  collectionPath: string,
  input: {
    filters?: TwiggaQueryFilter[];
    limit?: number;
    startAfterDocId?: string;
    orderBy?: Array<{ fieldPath: string; direction: 'ASCENDING' | 'DESCENDING' }>;
  },
): Promise<Array<{ id: string; fields: Record<string, unknown> }>> {
  const token = await getTwiggaAccessToken();
  const res = await twiggaFetch(`${docsBase(collectionPath)}:runQuery`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      filters: input.filters ?? [],
      limit: input.limit ?? 50,
      ...(input.startAfterDocId ? { startAfterDocId: input.startAfterDocId } : {}),
      orderBy: input.orderBy ?? [],
    }),
  });
  if (res.status === 404) return [];
  if (!res.ok) {
    throw new Error(`Twigga document query failed: HTTP ${res.status}`);
  }
  const body = (await res.json()) as {
    documents?: Array<{ id?: string; documentId?: string; fields?: Record<string, unknown> }>;
    results?: Array<{ id?: string; documentId?: string; fields?: Record<string, unknown> }>;
  };
  const rows = body.documents ?? body.results ?? [];
  return rows.map((row) => {
    const id = String(row.id ?? row.documentId ?? '');
    const fields = row.fields ?? {};
    return {
      id,
      fields: fields.id == null && id && id !== 'self' ? { ...fields, id } : fields,
    };
  });
}

const DEFAULT_GET_CONCURRENCY = 8;

/**
 * Run async work over a list with a bounded number of in-flight calls.
 * Twigga has no batch GET; unbounded sequential GETs stall every feed.
 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  fn: (item: T, index: number) => Promise<R>,
  concurrency = DEFAULT_GET_CONCURRENCY,
): Promise<R[]> {
  if (items.length === 0) return [];
  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker(): Promise<void> {
    for (;;) {
      const index = next;
      next += 1;
      if (index >= items.length) return;
      results[index] = await fn(items[index]!, index);
    }
  }
  await Promise.all(Array.from({ length: limit }, () => worker()));
  return results;
}
