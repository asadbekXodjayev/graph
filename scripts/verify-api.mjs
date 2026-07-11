// Backend smoke + security verification: auth flow, IDOR, validation, error envelope.
const BASE = process.env.API_URL ?? 'http://localhost:4000';
const results = [];
const uniq = Date.now().toString(36);

async function call(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* no body */
  }
  return { status: res.status, body: json, requestId: res.headers.get('x-request-id') };
}

function check(name, cond, extra) {
  results.push({ name, pass: !!cond, ...(extra ? { extra } : {}) });
}

const a = { email: `a_${uniq}@example.com`, password: 'password123', name: 'Alice' };
const b = { email: `b_${uniq}@example.com`, password: 'password123', name: 'Bob' };

// Health
const health = await call('GET', '/health');
check('health 200', health.status === 200 && health.body?.status === 'ok');

// Register A
const regA = await call('POST', '/auth/register', { body: a });
check('register A 201 + tokens', regA.status === 201 && !!regA.body?.tokens?.accessToken);
const tokenA = regA.body?.tokens?.accessToken;

// Duplicate register -> 409 CONFLICT envelope
const dup = await call('POST', '/auth/register', { body: a });
check('duplicate register 409 CONFLICT', dup.status === 409 && dup.body?.code === 'CONFLICT');

// Validation -> 400 VALIDATION with details + requestId
const bad = await call('POST', '/auth/register', { body: { email: 'not-an-email', password: 'short' } });
check(
  'bad register 400 VALIDATION + details + requestId',
  bad.status === 400 && bad.body?.code === 'VALIDATION' && Array.isArray(bad.body?.details) && !!bad.body?.requestId,
);

// Wrong password -> 401 (no leak)
const wrong = await call('POST', '/auth/login', { body: { email: a.email, password: 'wrongpass' } });
check('wrong login 401 UNAUTHORIZED', wrong.status === 401 && wrong.body?.code === 'UNAUTHORIZED');

// me with token
const me = await call('GET', '/auth/me', { token: tokenA });
check('me 200 returns email', me.status === 200 && me.body?.email === a.email);

// me without token -> 401
const meNo = await call('GET', '/auth/me');
check('me no-token 401', meNo.status === 401);

// Create project as A
const proj = await call('POST', '/projects', { token: tokenA, body: { title: 'A Flowchart', pluginId: 'flowchart' } });
check('create project 201', proj.status === 201 && !!proj.body?.id);
const projectId = proj.body?.id;

// List projects as A
const list = await call('GET', '/projects', { token: tokenA });
check('list projects includes new', list.status === 200 && list.body?.some?.((p) => p.id === projectId));

// Register B, then IDOR: B tries to read A's project -> 403
const regB = await call('POST', '/auth/register', { body: b });
const tokenB = regB.body?.tokens?.accessToken;
const idor = await call('GET', `/projects/${projectId}`, { token: tokenB });
check('IDOR: B cannot read A project -> 403 FORBIDDEN', idor.status === 403 && idor.body?.code === 'FORBIDDEN');

// B cannot mint a share link for A's project -> 403
const idorShare = await call('POST', `/projects/${projectId}/share`, { token: tokenB, body: { scope: 'edit' } });
check('IDOR: B cannot share A project -> 403', idorShare.status === 403);

// A can mint a share link
const share = await call('POST', `/projects/${projectId}/share`, { token: tokenA, body: { scope: 'edit' } });
check('A mints share link (token + scope)', share.status === 201 && !!share.body?.token && share.body?.scope === 'edit');

const passed = results.filter((r) => r.pass).length;
console.log(JSON.stringify({ pass: passed === results.length, passed, total: results.length, results }, null, 2));
process.exit(passed === results.length ? 0 : 1);
