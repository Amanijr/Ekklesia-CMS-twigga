#!/usr/bin/env node
/**
 * Write the church administrator login documents and attempt PIN sign-in.
 * Does not print credential hashes or session cookies.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const env = {};
for (const line of readFileSync(join(here, '..', '..', 'church-cms', '.env.local'), 'utf8').split('\n')) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
  const idx = trimmed.indexOf('=');
  env[trimmed.slice(0, idx)] = trimmed.slice(idx + 1).replace(/^['"]|['"]$/g, '');
}

const idMap = JSON.parse(readFileSync(join(here, 'id-map.json'), 'utf8'));
const admin = idMap.users['KC-0001'];
const payload = JSON.parse(readFileSync(join(here, 'documents.json'), 'utf8'));

async function signIn() {
  const auth = (env.TWIGGA_AUTH_ENDPOINT || env.TWIGGA_AUTH_URL).replace(/\/$/, '');
  const res = await fetch(`${auth}/auth/signin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: env.TWIGGA_SERVICE_EMAIL,
      password: env.TWIGGA_SERVICE_PASSWORD,
      appId: env.TWIGGA_APP_ID,
      projectId: env.TWIGGA_AUTH_ID,
    }),
  });
  if (!res.ok) throw new Error(`sign-in ${res.status}`);
  const body = await res.json();
  if (body.accessToken) return body.accessToken;
  const code = body.authCode ?? body.AuthCode;
  const exchange = await fetch(`${auth}/auth/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, appId: env.TWIGGA_APP_ID, appSecret: env.TWIGGA_APP_SECRET }),
  });
  const exchanged = await exchange.json();
  return exchanged.accessToken;
}

function docsUrl(collectionPath, documentId) {
  const database = (env.TWIGGA_DATABASE_ENDPOINT || env.TWIGGA_DATABASE_URL).replace(/\/$/, '');
  const encoded = collectionPath.split('/').filter(Boolean).map(encodeURIComponent).join('/');
  return `${database}/databases/${env.TWIGGA_DATABASE_ID}/collections/${encoded}/docs/${encodeURIComponent(documentId)}`;
}

const needed = payload.documents.filter((doc) =>
  (doc.collectionPath === 'identity/user_accounts' && doc.documentId === admin.userAccountId) ||
  (doc.collectionPath === 'identity/credentials' && doc.documentId === admin.userAccountId) ||
  doc.collectionPath === 'church_index' ||
  doc.collectionPath === 'church_slug_index' ||
  doc.collectionPath.endsWith('/church_profile') ||
  doc.collectionPath.endsWith('/church_settings') ||
  doc.collectionPath.endsWith('/roles') ||
  doc.collectionPath === 'role_index' ||
  (doc.collectionPath.endsWith('/organisation_users') && doc.fields.userAccountId === admin.userAccountId) ||
  (doc.collectionPath.endsWith('/role_assignments') && doc.fields.userAccountId === admin.userAccountId) ||
  (doc.collectionPath.endsWith('/people') && doc.documentId === admin.personId) ||
  (doc.collectionPath.endsWith('/memberships') && doc.fields.personId === admin.personId),
);

const token = await signIn();
let wrote = 0;
for (const doc of needed) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const put = await fetch(docsUrl(doc.collectionPath, doc.documentId), {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: doc.fields }),
      });
      if (put.ok) {
        wrote += 1;
        break;
      }
    } catch {
      // retry transient disconnects
    }
    await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
  }
}

const account = await fetch(docsUrl('identity/user_accounts', admin.userAccountId), {
  headers: { Authorization: `Bearer ${token}` },
});
const accountBody = account.ok ? await account.json() : null;
const fields = accountBody?.fields ?? {};

async function login(body) {
  const res = await fetch('http://127.0.0.1:3002/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let parsed = {};
  try { parsed = JSON.parse(text); } catch {}
  return {
    status: res.status,
    detail: parsed.detail ?? null,
    twoFactorRedirect: parsed.twoFactorRedirect === true,
    keys: Object.keys(parsed),
    cookie: Boolean(res.headers.get('set-cookie')),
  };
}

const fixture = JSON.parse(readFileSync(join(here, 'id-map.json'), 'utf8')).users['KC-0001'];
const emailLogin = await login({ email: fixture.email, pin: '123456' });
const phoneLogin = await login({ phoneE164: fixture.phoneE164, pin: '123456' });

console.log(JSON.stringify({
  needed: needed.length,
  wrote,
  accountStatus: account.status,
  accountEmail: fields.email ?? null,
  accountPhone: fields.phoneE164 ?? null,
  emailLogin,
  phoneLogin,
}, null, 2));
