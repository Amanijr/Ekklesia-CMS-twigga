import { getTwiggaConfig } from './config';
import { getTwiggaAccessToken } from './token';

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
  const res = await fetch(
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
  return body.fields ?? body.document?.fields ?? (body as Record<string, unknown>);
}

/** PUT create/replace a document. */
export async function twiggaSetDocument(
  collectionPath: string,
  documentId: string,
  fields: Record<string, unknown>,
): Promise<void> {
  const token = await getTwiggaAccessToken();
  const res = await fetch(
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
  const res = await fetch(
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
