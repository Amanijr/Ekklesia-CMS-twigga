#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scryptAsync = promisify(scrypt);
const here = dirname(fileURLToPath(import.meta.url));
const envPath = join(here, '..', '..', 'church-cms', '.env.local');
const env = {};
for (const line of readFileSync(envPath, 'utf8').split('\n')) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
  const idx = trimmed.indexOf('=');
  env[trimmed.slice(0, idx)] = trimmed.slice(idx + 1).replace(/^['"]|['"]$/g, '');
}

const idMap = JSON.parse(readFileSync(join(here, 'id-map.json'), 'utf8'));
const member = idMap.users['KC-0013'];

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

function docsBase(collectionPath) {
  const database = (env.TWIGGA_DATABASE_ENDPOINT || env.TWIGGA_DATABASE_URL).replace(/\/$/, '');
  const encoded = collectionPath.split('/').filter(Boolean).map(encodeURIComponent).join('/');
  return `${database}/databases/${env.TWIGGA_DATABASE_ID}/collections/${encoded}`;
}

async function getDoc(token, collectionPath, documentId) {
  const res = await fetch(`${docsBase(collectionPath)}/docs/${encodeURIComponent(documentId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, keys: Object.keys(body), fields: body.fields ?? body.document?.fields ?? null };
}

async function query(token, collectionPath, limit) {
  const res = await fetch(`${docsBase(collectionPath)}:runQuery`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ filters: [], limit, orderBy: [] }),
  });
  const body = await res.json().catch(() => ({}));
  const rows = body.documents ?? body.results ?? [];
  return {
    status: res.status,
    count: rows.length,
    emails: rows.map((row) => row.fields?.email ?? null),
    ids: rows.map((row) => String(row.id ?? row.documentId ?? '')),
  };
}

async function verifyPin(hash, pin) {
  const [prefix, salt, stored] = String(hash ?? '').split('$');
  if (prefix !== 'twigga-scrypt' || !salt || !stored) return false;
  const derived = await scryptAsync(pin, salt, 32);
  const expected = Buffer.from(stored, 'hex');
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(expected, derived);
}

const token = await signIn();
const database = (env.TWIGGA_DATABASE_ENDPOINT || env.TWIGGA_DATABASE_URL).replace(/\/$/, '');
const collectionsRes = await fetch(`${database}/databases/${env.TWIGGA_DATABASE_ID}/collections`, {
  headers: { Authorization: `Bearer ${token}` },
});
const collectionsText = await collectionsRes.text();
console.log('collections', collectionsRes.status, collectionsText);
const probePath = 'churches/' + idMap.churchId + '/church_profile';
if (process.env.SEED_PROBE === '1') {

const probeEncoded = probePath.split('/').map(encodeURIComponent).join('/');
let probePut;
let probePutBody = '';
for (let attempt = 0; attempt < 5; attempt += 1) {
  probePut = await fetch(`${database}/databases/${env.TWIGGA_DATABASE_ID}/collections/${probeEncoded}/docs/self`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { id: idMap.churchId, churchId: idMap.churchId, name: 'Kingdom Congress', slug: 'kingdom-congress-demo', probe: true } }),
  });
  probePutBody = await probePut.text();
  if (probePut.ok || probePut.status < 500) break;
  await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
}
console.log('probePut', probePut.status, probePutBody.slice(0, 400));
const probeGet = await fetch(`${database}/databases/${env.TWIGGA_DATABASE_ID}/collections/${probeEncoded}/docs/self`, {
  headers: { Authorization: `Bearer ${token}` },
});
console.log('probeGet', probeGet.status, (await probeGet.text()).slice(0, 400));
}
const payload = JSON.parse(readFileSync(join(here, 'documents.json'), 'utf8'));
const accountDoc = payload.documents.find((doc) => doc.collectionPath === 'identity/user_accounts' && doc.documentId === member.userAccountId);
const personDoc = payload.documents.find((doc) => doc.collectionPath.endsWith('/people'));
async function putAndGet(doc) {
  const encoded = doc.collectionPath.split('/').map(encodeURIComponent).join('/');
  const url = `${database}/databases/${env.TWIGGA_DATABASE_ID}/collections/${encoded}/docs/${encodeURIComponent(doc.documentId)}`;
  const put = await fetch(url, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: doc.fields }),
  });
  const putText = await put.text();
  const get = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const getText = await get.text();
  return {
    path: doc.collectionPath,
    put: put.status,
    putSnippet: putText.slice(0, 180),
    get: get.status,
    getSnippet: getText.slice(0, 120),
  };
}
if (process.env.SEED_PROBE === '1') {
  console.log('accountRoundTrip', JSON.stringify(await putAndGet(accountDoc)));
  console.log('personRoundTrip', JSON.stringify(await putAndGet(personDoc)));
}
if (process.env.SEED_PERSIST === '1') {
  const first = payload.documents.find((doc) => doc.collectionPath === 'identity/user_accounts');
  const second = payload.documents.find((doc) => doc.collectionPath.endsWith('/roles'));
  console.log('persistWrite1', JSON.stringify(await putAndGet(first)));
  console.log('persistWrite2', JSON.stringify(await putAndGet(second)));
  const encodedFirst = first.collectionPath.split('/').map(encodeURIComponent).join('/');
  const firstUrl = `${database}/databases/${env.TWIGGA_DATABASE_ID}/collections/${encodedFirst}/docs/${encodeURIComponent(first.documentId)}`;
  for (const waitMs of [2000, 8000, 20000]) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    const again = await fetch(firstUrl, { headers: { Authorization: `Bearer ${token}` } });
    const listed = await fetch(`${database}/databases/${env.TWIGGA_DATABASE_ID}/collections`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    console.log('persistCheck', waitMs, again.status, (await listed.text()).slice(0, 500));
  }
}
if (process.env.SEED_BATCH === '1') {
  const batchPayload = JSON.parse(readFileSync(join(here, 'documents.json'), 'utf8'));
  let ok = 0;
  for (let i = 0; i < batchPayload.documents.length; i += 1) {
    const doc = batchPayload.documents[i];
    const encoded = doc.collectionPath.split('/').map(encodeURIComponent).join('/');
    const url = `${database}/databases/${env.TWIGGA_DATABASE_ID}/collections/${encoded}/docs/${encodeURIComponent(doc.documentId)}`;
    let status = 0;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const put = await fetch(url, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ fields: doc.fields }),
        });
        status = put.status;
        if (put.ok || put.status < 500) break;
      } catch {
        status = 0;
      }
      await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
    }
    if (status >= 200 && status < 300) ok += 1;
    if ((i + 1) % 20 === 0 || i === batchPayload.documents.length - 1) {
      const accounts = await query(token, 'identity/user_accounts', 50);
      const peopleCount = await query(token, `churches/${idMap.churchId}/people`, 50);
      const cols = await fetch(`${database}/databases/${env.TWIGGA_DATABASE_ID}/collections`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const colBody = await cols.text();
      console.log('batch', i + 1, 'ok', ok, 'accounts', accounts.count, 'people', peopleCount.count, 'cols', cols.status, colBody.slice(0, 240));
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
}
if (process.env.SEED_LOGIN === '1') {
  const payloadLogin = JSON.parse(readFileSync(join(here, 'documents.json'), 'utf8'));
  const needed = payloadLogin.documents.filter((doc) =>
    (doc.collectionPath === 'identity/user_accounts' && doc.documentId === member.userAccountId) ||
    (doc.collectionPath === 'identity/credentials' && doc.documentId === member.userAccountId) ||
    doc.collectionPath === 'church_index' ||
    (doc.collectionPath.endsWith('/organisation_users') && doc.fields.userAccountId === member.userAccountId) ||
    doc.collectionPath.endsWith('/church_profile') ||
    (doc.collectionPath.endsWith('/role_assignments') && doc.fields.userAccountId === member.userAccountId) ||
    doc.collectionPath.endsWith('/roles') ||
    doc.collectionPath === 'role_index',
  );
  let wrote = 0;
  for (const doc of needed) {
    const encoded = doc.collectionPath.split('/').map(encodeURIComponent).join('/');
    const url = `${database}/databases/${env.TWIGGA_DATABASE_ID}/collections/${encoded}/docs/${encodeURIComponent(doc.documentId)}`;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        const put = await fetch(url, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ fields: doc.fields }),
        });
        if (put.ok) {
          wrote += 1;
          break;
        }
      } catch {
        // retry transient Twigga disconnects
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }
  console.log('loginPrep', needed.length, wrote);
  const res = await fetch('http://127.0.0.1:3002/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'isaac.ward@example.test', pin: '123456' }),
  });
  const text = await res.text();
  let parsed = {};
  try { parsed = JSON.parse(text); } catch {}
  console.log('login', res.status, parsed.detail ?? parsed.code ?? Object.keys(parsed), 'cookie', Boolean(res.headers.get('set-cookie')));
}
if (process.env.SEED_WATCH === '1') {
  const payloadWatch = JSON.parse(readFileSync(join(here, 'documents.json'), 'utf8'));
  const accountDoc = payloadWatch.documents.find((doc) => doc.collectionPath === 'identity/user_accounts' && doc.documentId === member.userAccountId);
  const encoded = accountDoc.collectionPath.split('/').map(encodeURIComponent).join('/');
  const url = `${database}/databases/${env.TWIGGA_DATABASE_ID}/collections/${encoded}/docs/${encodeURIComponent(accountDoc.documentId)}`;
  const put = await fetch(url, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: accountDoc.fields }),
  });
  console.log('watchPut', put.status);
  for (let i = 0; i < 8; i += 1) {
    const get = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const listed = await query(token, 'identity/user_accounts', 50);
    console.log('watch', i, get.status, 'accounts', listed.count);
    await new Promise((resolve) => setTimeout(resolve, 15000));
  }
}
if (process.env.SEED_ONE === '1') {
  const encoded = encodeURIComponent('seed_probe');
  const url = `${database}/databases/${env.TWIGGA_DATABASE_ID}/collections/${encoded}/docs/one`;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const put = await fetch(url, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { ok: true } }),
    });
    const text = await put.text();
    const get = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    console.log('one', attempt, put.status, text.slice(0, 220), 'get', get.status);
    if (put.ok && get.ok) break;
    await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
  }
}
if (process.env.SEED_WAIT === '1') {
  const encoded = encodeURIComponent('seed_probe');
  for (let i = 0; i < 3; i += 1) {
    const url = `${database}/databases/${env.TWIGGA_DATABASE_ID}/collections/${encoded}/docs/wait-${i}`;
    const put = await fetch(url, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { i } }),
    });
    console.log('waitWrite', i, put.status);
  }
  for (const waitMs of [0, 15000, 45000]) {
    if (waitMs) await new Promise((resolve) => setTimeout(resolve, waitMs));
    const listed = await query(token, 'seed_probe', 50);
    const cols = await fetch(`${database}/databases/${env.TWIGGA_DATABASE_ID}/collections`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    console.log('waitCheck', waitMs, listed.status, listed.count, await cols.text());
  }
}
if (process.env.SEED_CAP === '1') {
  for (let i = 0; i < 16; i += 1) {
    const encoded = encodeURIComponent('seed_probe');
    const url = `${database}/databases/${env.TWIGGA_DATABASE_ID}/collections/${encoded}/docs/probe-${String(i).padStart(2, '0')}`;
    const put = await fetch(url, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { i, note: 'capacity probe' } }),
    });
    const listed = await query(token, 'seed_probe', 50);
    const accounts = await query(token, 'identity/user_accounts', 50);
    console.log('cap', i, put.status, 'probe', listed.count, 'accounts', accounts.count);
  }
}
const remaining = [
  `churches/${idMap.churchId}/announcements`,
  `churches/${idMap.churchId}/audit_events`,
  `churches/${idMap.churchId}/member_posts`,
  `churches/${idMap.churchId}/member_service_requests`,
  `churches/${idMap.churchId}/roles`,
  'identity/user_accounts',
];
for (const path of remaining) {
  const result = await query(token, path, 200);
  console.log('count', path, result.status, result.count);
}
const people = await query(token, `churches/${idMap.churchId}/people`, 50);
const roles = await query(token, `churches/${idMap.churchId}/roles`, 50);
const index = await getDoc(token, 'church_index', idMap.churchId);
console.log('peopleQuery', people.status, people.count);
console.log('rolesQuery', roles.status, roles.count);
console.log('churchIndex', index.status, index.fields?.slug ?? null);
const account = await getDoc(token, 'identity/user_accounts', member.userAccountId);
const cred = await getDoc(token, 'identity/credentials', member.userAccountId);
const profile = await getDoc(token, `churches/${idMap.churchId}/church_profile`, 'self');
const listed = await query(token, 'identity/user_accounts', 50);
const listed200 = await query(token, 'identity/user_accounts', 200);
const pinOk = await verifyPin(cred.fields?.passwordHash, '123456');
console.log(JSON.stringify({
  accountStatus: account.status,
  accountEmail: account.fields?.email ?? null,
  accountId: account.fields?.id ?? null,
  credStatus: cred.status,
  hashPrefix: String(cred.fields?.passwordHash ?? '').split('$')[0] || null,
  pinOk,
  twoFactorEnabled: cred.fields?.twoFactorEnabled ?? null,
  profileStatus: profile.status,
  profileName: profile.fields?.name ?? null,
  profileSlug: profile.fields?.slug ?? null,
  query50: {
    status: listed.status,
    count: listed.count,
    includesMember: listed.emails.includes(member.email) || listed.ids.includes(member.userAccountId),
  },
  query200: {
    status: listed200.status,
    count: listed200.count,
    includesMember: listed200.emails.includes(member.email) || listed200.ids.includes(member.userAccountId),
  },
}, null, 2));
