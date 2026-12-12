#!/usr/bin/env node
/**
 * Load the refined Kingdom Congress documents into Twigga.
 * Reads service credentials from church-cms/.env.local and never prints them.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const envPath = join(here, '..', '..', 'church-cms', '.env.local');

function loadEnv(path) {
  const env = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const idx = trimmed.indexOf('=');
    env[trimmed.slice(0, idx)] = trimmed.slice(idx + 1).replace(/^['"]|['"]$/g, '');
  }
  return env;
}

const env = loadEnv(envPath);
const payload = JSON.parse(readFileSync(join(here, 'documents.json'), 'utf8'));

function endpoint(name, fallback) {
  return (env[name] || fallback || '').replace(/\/$/, '');
}

function timedFetch(url, init = {}) {
  return fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
}

async function signIn() {
  const auth = endpoint('TWIGGA_AUTH_ENDPOINT', env.TWIGGA_AUTH_URL);
  const res = await timedFetch(`${auth}/auth/signin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: env.TWIGGA_SERVICE_EMAIL,
      password: env.TWIGGA_SERVICE_PASSWORD,
      appId: env.TWIGGA_APP_ID,
      projectId: env.TWIGGA_AUTH_ID,
    }),
  });
  if (!res.ok) throw new Error(`Twigga sign-in failed: HTTP ${res.status}`);
  const body = await res.json();
  if (body.accessToken) return body.accessToken;
  const code = body.authCode ?? body.AuthCode;
  if (!code) throw new Error('Twigga sign-in response missing accessToken');
  const exchange = await timedFetch(`${auth}/auth/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      appId: env.TWIGGA_APP_ID,
      appSecret: env.TWIGGA_APP_SECRET,
    }),
  });
  if (!exchange.ok) throw new Error(`Twigga code exchange failed: HTTP ${exchange.status}`);
  const exchanged = await exchange.json();
  if (!exchanged.accessToken) throw new Error('Twigga exchange missing accessToken');
  return exchanged.accessToken;
}

function docsUrl(collectionPath, documentId) {
  const database = endpoint('TWIGGA_DATABASE_ENDPOINT', env.TWIGGA_DATABASE_URL);
  const encoded = collectionPath
    .split('/')
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join('/');
  return `${database}/databases/${env.TWIGGA_DATABASE_ID}/collections/${encoded}/docs/${encodeURIComponent(documentId)}`;
}

async function main() {
  const token = await signIn();
  let written = 0;
  const failures = [];
  for (const doc of payload.documents) {
    let res;
    let lastError = null;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        res = await timedFetch(docsUrl(doc.collectionPath, doc.documentId), {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ fields: doc.fields }),
        });
        lastError = null;
        if (res.ok || (res.status < 500 && res.status !== 429)) break;
      } catch (error) {
        lastError = error;
        res = undefined;
      }
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
    if (!res || !res.ok) {
      failures.push({
        path: `${doc.collectionPath}/${doc.documentId}`,
        status: res ? res.status : lastError?.cause?.code || 'network',
      });
      continue;
    }
    let stored = false;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        const check = await timedFetch(docsUrl(doc.collectionPath, doc.documentId), {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (check.ok) {
          stored = true;
          break;
        }
      } catch {
        stored = false;
      }
      await timedFetch(docsUrl(doc.collectionPath, doc.documentId), {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ fields: doc.fields }),
      }).catch(() => null);
      await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
    }
    if (!stored) {
      failures.push({
        path: `${doc.collectionPath}/${doc.documentId}`,
        status: 'missing-after-write',
      });
      continue;
    }
    written += 1;
    if (written % 25 === 0) console.error(`wrote ${written}/${payload.documents.length}`);
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  console.log(JSON.stringify({ churchId: payload.churchId, written, failures }));
  if (failures.length) process.exitCode = 1;
}

main().catch((error) => {
  const cause = error && error.cause ? error.cause.code || error.cause.message : '';
  console.error(error instanceof Error ? `${error.message}${cause ? ` (${cause})` : ''}` : 'load failed');
  process.exitCode = 1;
});
