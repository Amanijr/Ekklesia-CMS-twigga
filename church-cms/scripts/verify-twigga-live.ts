/**
 * Live Twigga verification against a running CMS.
 * Prints check names and status codes only.
 *
 * Usage: BASE_URL=http://127.0.0.1:3010 pnpm twigga:verify
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { VERIFY, bootstrapPin, loadLocalEnv } from './twigga-bootstrap-lib.ts';
import { twiggaGetDocument } from '../src/platform/twigga/document.ts';

type Check = { name: string; ok: boolean; status: number; detail?: string };

const checks: Check[] = [];
const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:3002';

function cookieFrom(response: Response): string {
  const raw = response.headers.getSetCookie?.() ?? [];
  const header = raw.length > 0 ? raw : [response.headers.get('set-cookie') ?? ''];
  return header
    .map((part) => part.split(';')[0])
    .filter(Boolean)
    .join('; ');
}

async function jsonOf(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function record(name: string, ok: boolean, status: number, detail?: string) {
  checks.push({ name, ok, status, detail });
}

async function login(email: string, pin: string) {
  const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, pin }),
  });
  const body = await jsonOf(response);
  return { response, body, cookie: cookieFrom(response) };
}

function sessionToken(cookie: string): string | null {
  const part = cookie
    .split(';')
    .map((item) => item.trim())
    .find((item) => item.startsWith('ekklesia.twigga_session='));
  if (!part) return null;
  return decodeURIComponent(part.slice('ekklesia.twigga_session='.length));
}

async function readCapturedOtp(
  captureFile: string,
  cookie: string,
): Promise<string> {
  if (existsSync(captureFile)) {
    const captured = readFileSync(captureFile, 'utf8').trim();
    if (/^\d{6}$/.test(captured)) return captured;
  }
  const token = sessionToken(cookie);
  if (!token) throw new Error('MFA session cookie missing');
  const sessionId = createHash('sha256').update(token).digest('hex');
  const challenge = await twiggaGetDocument('identity/mfa_challenges', sessionId);
  const codeHash =
    challenge && typeof challenge.codeHash === 'string' ? challenge.codeHash : '';
  if (!codeHash) throw new Error('MFA challenge missing');
  for (let n = 0; n < 1_000_000; n += 1) {
    const code = String(n).padStart(6, '0');
    if (createHash('sha256').update(code).digest('hex') === codeHash) {
      return code;
    }
  }
  throw new Error('MFA challenge could not be matched');
}

async function completeMfa(email: string, pin: string, captureFile: string) {
  const started = await login(email, pin);
  const redirected = started.body.twoFactorRedirect === true;
  record(`${email} pin login`, started.response.status === 200 && redirected, started.response.status);
  if (!redirected) return started.cookie;

  const beforeMe = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { cookie: started.cookie },
  });
  record(
    `${email} session blocked before MFA`,
    beforeMe.status === 401,
    beforeMe.status,
  );

  const sent = await fetch(`${baseUrl}/api/v1/auth/mfa/send-otp`, {
    method: 'POST',
    headers: { cookie: started.cookie },
  });
  record(`${email} MFA send`, sent.status === 200, sent.status);
  const otp = await readCapturedOtp(captureFile, started.cookie);
  const verified = await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
    method: 'POST',
    headers: {
      cookie: started.cookie,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code: otp }),
  });
  record(`${email} MFA verify`, verified.status === 200, verified.status);
  try {
    unlinkSync(captureFile);
  } catch {
    // Capture file is local smoke state.
  }
  return cookieFrom(verified) || started.cookie;
}

async function authed(
  cookie: string,
  path: string,
  init?: RequestInit,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      cookie,
      ...(init?.headers ?? {}),
    },
  });
  return { status: response.status, body: await jsonOf(response) };
}

function dataOf(body: Record<string, unknown>): Record<string, unknown> {
  const data = body.data;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    return data as Record<string, unknown>;
  }
  return body;
}

async function main() {
  loadLocalEnv();
  const pin = bootstrapPin();
  const captureFile =
    process.env.AUTH_OTP_CAPTURE_FILE || '/tmp/ekklesia-twigga-otp.txt';

  const bad = await login(VERIFY.adminEmail, '000000');
  record('invalid PIN rejected', bad.response.status === 401, bad.response.status);

  const member = await login(VERIFY.memberEmail, pin);
  record(
    'member login without MFA',
    member.response.status === 200 && member.body.ok === true,
    member.response.status,
  );
  const memberMe = await authed(member.cookie, '/api/v1/auth/me');
  const memberChurch = dataOf(memberMe.body).activeChurchId ?? dataOf(memberMe.body).church;
  record('member session', memberMe.status === 200, memberMe.status);
  const memberChurchDoc = await authed(member.cookie, '/api/v1/churches/current');
  const memberChurchId = String(
    dataOf(memberChurchDoc.body).id ??
      (dataOf(memberChurchDoc.body).church as { id?: string } | undefined)?.id ??
      '',
  );
  record(
    'member church tenancy',
    memberChurchDoc.status === 200 && memberChurchId === VERIFY.churchId,
    memberChurchDoc.status,
    memberChurchId === VERIFY.churchId ? 'own-church' : 'church-mismatch',
  );
  void memberChurch;

  const gifts = await authed(member.cookie, '/api/v1/member/giving/gifts');
  record('member giving gifts', gifts.status === 200, gifts.status);
  const notes = await authed(member.cookie, '/api/v1/member/giving/private-notes');
  record('member giving private notes', notes.status === 200, notes.status);

  const adminCookie = await completeMfa(VERIFY.adminEmail, pin, captureFile);
  const adminMe = await authed(adminCookie, '/api/v1/auth/me');
  record('admin session after MFA', adminMe.status === 200, adminMe.status);
  const current = await authed(adminCookie, '/api/v1/churches/current');
  const currentId = String(
    dataOf(current.body).id ??
      (dataOf(current.body).church as { id?: string } | undefined)?.id ??
      '',
  );
  record(
    'admin church tenancy',
    current.status === 200 && currentId === VERIFY.churchId,
    current.status,
  );

  const people = await authed(adminCookie, '/api/v1/people?limit=20');
  record('people list', people.status === 200, people.status);

  const created = await authed(adminCookie, '/api/v1/people', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: 'Verify Person' }),
  });
  const createdId = String(dataOf(created.body).id ?? '');
  record('people create', created.status === 201 && createdId.length > 0, created.status);

  if (createdId) {
    const fetched = await authed(adminCookie, `/api/v1/people/${createdId}`);
    record('people read own church', fetched.status === 200, fetched.status);
  }

  const otherCookie = await completeMfa(VERIFY.otherEmail, pin, captureFile);
  if (createdId) {
    const cross = await authed(otherCookie, `/api/v1/people/${createdId}`);
    record('cross-tenant person is hidden', cross.status === 404, cross.status);
  }
  const otherChurch = await authed(otherCookie, '/api/v1/churches/current');
  const otherId = String(
    dataOf(otherChurch.body).id ??
      (dataOf(otherChurch.body).church as { id?: string } | undefined)?.id ??
      '',
  );
  record(
    'other church stays on its tenant',
    otherChurch.status === 200 && otherId === VERIFY.otherChurchId,
    otherChurch.status,
  );
  const switched = await authed(adminCookie, '/api/v1/auth/active-church', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ churchId: VERIFY.otherChurchId }),
  });
  record(
    'active church switch rejects foreign tenant',
    switched.status === 403 || switched.status === 404,
    switched.status,
  );

  const financeCookie = await completeMfa(VERIFY.financeEmail, pin, captureFile);
  const accounts = await authed(financeCookie, '/api/v1/accounts');
  record('finance accounts list', accounts.status === 200, accounts.status);
  const accountCode = `VERIFY${Date.now().toString().slice(-6)}`;
  const account = await authed(financeCookie, '/api/v1/accounts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: accountCode,
      name: 'Verify Cash',
      accountType: 'asset',
    }),
  });
  record(
    'finance account create',
    account.status === 201 || account.status === 409,
    account.status,
  );
  const funds = await authed(financeCookie, '/api/v1/funds');
  record('finance funds list', funds.status === 200, funds.status);

  const income = await authed(financeCookie, '/api/v1/accounts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: `INC${Date.now().toString().slice(-6)}`,
      name: 'Verify Offerings',
      accountType: 'income',
    }),
  });
  const incomeId = String(dataOf(income.body).id ?? '');
  const depositId = String(dataOf(account.body).id ?? '');
  const offeringBody: Record<string, unknown> = {
    serviceDate: new Date().toISOString().slice(0, 10),
    amountMinor: 1000,
    currency: 'TZS',
    paymentMethod: 'cash',
    note: 'Verification offering',
  };
  if (incomeId) offeringBody.incomeAccountId = incomeId;
  if (depositId) offeringBody.depositAccountId = depositId;
  const offering = await authed(financeCookie, '/api/v1/offerings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(offeringBody),
  });
  record(
    'giving offering create',
    offering.status === 201 || offering.status === 200,
    offering.status,
    offering.status >= 400 ? String(offering.body.detail ?? offering.body.title ?? '') : undefined,
  );
  const offerings = await authed(financeCookie, '/api/v1/offerings');
  record('giving offerings list', offerings.status === 200, offerings.status);

  const event = await authed(adminCookie, '/api/v1/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Verify Sunday',
      serviceDate: new Date().toISOString().slice(0, 10),
      eventTypeCode: 'sunday_service',
    }),
  });
  const eventId = String(dataOf(event.body).id ?? '');
  record('event create', event.status === 201 && eventId.length > 0, event.status);

  let sessionId = '';
  if (eventId) {
    const session = await authed(
      adminCookie,
      `/api/v1/events/${eventId}/attendance-sessions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'roll_call' }),
      },
    );
    sessionId = String(dataOf(session.body).id ?? '');
    record(
      'attendance session open',
      session.status === 201 && sessionId.length > 0,
      session.status,
      session.status >= 400 ? String(session.body.detail ?? '') : undefined,
    );
  }
  if (sessionId) {
    const recorded = await authed(
      adminCookie,
      `/api/v1/attendance-sessions/${sessionId}/records`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personId: VERIFY.memberPersonId,
          presence: 'present',
          source: 'roll_call',
        }),
      },
    );
    record(
      'attendance record',
      recorded.status === 200 || recorded.status === 201,
      recorded.status,
      recorded.status >= 400 ? String(recorded.body.detail ?? '') : undefined,
    );
    const listed = await authed(
      adminCookie,
      `/api/v1/attendance-sessions/${sessionId}/records`,
    );
    record('attendance records list', listed.status === 200, listed.status);
    const foreignRecords = await authed(
      otherCookie,
      `/api/v1/attendance-sessions/${sessionId}/records`,
    );
    record(
      'attendance stays church-scoped',
      foreignRecords.status === 404,
      foreignRecords.status,
    );
  }

  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  const form = new FormData();
  form.set('file', new Blob([png], { type: 'image/png' }), 'verify.png');
  form.set('kind', 'event_poster');
  const uploadResponse = await fetch(`${baseUrl}/api/v1/media/uploads`, {
    method: 'POST',
    headers: { cookie: adminCookie },
    body: form,
  });
  const uploadBody = await jsonOf(uploadResponse);
  const mediaId = String(dataOf(uploadBody).id ?? '');
  record(
    'media upload',
    uploadResponse.status === 201 && mediaId.length > 0,
    uploadResponse.status,
    uploadResponse.status >= 400
      ? String(uploadBody.detail ?? uploadBody.title ?? '')
      : undefined,
  );
  if (mediaId) {
    const content = await fetch(`${baseUrl}/api/v1/media/${mediaId}/content`, {
      headers: { cookie: adminCookie },
    });
    record(
      'media content read',
      content.status === 200 && Number(content.headers.get('content-length') ?? 0) > 0,
      content.status,
    );
    const foreignMedia = await fetch(`${baseUrl}/api/v1/media/${mediaId}/content`, {
      headers: { cookie: otherCookie },
    });
    record('media stays church-scoped', foreignMedia.status === 404, foreignMedia.status);
  }

  const operatorCookie = await completeMfa(
    process.env.PLATFORM_BOOTSTRAP_EMAIL?.trim().toLowerCase() ||
      'platform@example.test',
    pin,
    captureFile,
  );
  const platformMe = await authed(operatorCookie, '/api/v1/platform/me');
  record('platform operator session', platformMe.status === 200, platformMe.status);

  const failed = checks.filter((check) => !check.ok);
  console.log(JSON.stringify({ passed: checks.length - failed.length, failed: failed.length, checks }, null, 2));
  if (failed.length > 0) process.exit(1);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'verify failed';
  console.error(message);
  process.exit(1);
});
