import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_MASCOT_SCRIPT, type MascotScript } from '../src/mascot/mascotScript.js';
import { createMascotScriptHandler } from './mascotScript.js';

const baseEnv = {
  HAMSTER_API_KEY: 'hk_test_secret_key',
  HAMSTER_API_URL: 'https://public.api.hamsterquest.com',
  HAMSTER_API_DATA_KEY: 'mascot-script',
  STUDIO_PASSWORD: 'secret-password',
};

test('GET returns 503 when HAMSTER_API_KEY is missing', async () => {
  const handle = createMascotScriptHandler({ env: {} });
  const res = await handle(new Request('http://127.0.0.1/api/mascot-script'));
  assert.equal(res.status, 503);
  const body = (await res.json()) as { error: { code: string } };
  assert.equal(body.error.code, 'NOT_CONFIGURED');
});

test('GET returns DEFAULT_MASCOT_SCRIPT and sha="0" when Hamster API returns 404', async () => {
  const handle = createMascotScriptHandler({
    env: baseEnv,
    fetch: async () => new Response('{"error":"not found"}', { status: 404 }),
  });

  const res = await handle(new Request('http://127.0.0.1/api/mascot-script'));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('X-Mascot-Cache'), 'MISS');
  assert.match(res.headers.get('Cache-Control') ?? '', /s-maxage=300/);
  const body = (await res.json()) as { script: MascotScript; sha: string };
  assert.equal(body.sha, '0');
  assert.deepEqual(body.script, DEFAULT_MASCOT_SCRIPT);
});

test('GET reads JSON + X-Version, caches in memory, and ?fresh=1 bypasses cache', async () => {
  let fetchCalls = 0;
  let capturedApiKey = '';
  const handle = createMascotScriptHandler({
    env: baseEnv,
    fetch: async (_url, init) => {
      fetchCalls += 1;
      capturedApiKey = new Headers(init?.headers).get('x-api-key') ?? '';
      return Response.json(DEFAULT_MASCOT_SCRIPT, {
        status: 200,
        headers: { 'X-Version': '7' },
      });
    },
  });

  const first = await handle(new Request('http://127.0.0.1/api/mascot-script'));
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('X-Mascot-Cache'), 'MISS');
  assert.equal(capturedApiKey, 'hk_test_secret_key');
  assert.equal(fetchCalls, 1);
  const firstBody = (await first.json()) as { script: MascotScript; sha: string };
  assert.equal(firstBody.sha, '7');

  const second = await handle(new Request('http://127.0.0.1/api/mascot-script'));
  assert.equal(second.status, 200);
  assert.equal(second.headers.get('X-Mascot-Cache'), 'HIT');
  assert.match(second.headers.get('Cache-Control') ?? '', /s-maxage=300/);
  assert.equal(fetchCalls, 1);

  const fresh = await handle(new Request('http://127.0.0.1/api/mascot-script?fresh=1'));
  assert.equal(fresh.status, 200);
  assert.equal(fresh.headers.get('X-Mascot-Cache'), 'BYPASS');
  assert.equal(fresh.headers.get('Cache-Control'), 'no-store');
  assert.equal(fetchCalls, 2);
});

test('PUT returns 401 for wrong password', async () => {
  const handle = createMascotScriptHandler({ env: baseEnv, authDelayMs: 0 });
  const res = await handle(
    new Request('http://127.0.0.1/api/mascot-script', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: 'wrong-password',
        script: DEFAULT_MASCOT_SCRIPT,
        sha: '1',
      }),
    }),
  );
  assert.equal(res.status, 401);
});

test('PUT returns 503 when STUDIO_PASSWORD is missing', async () => {
  const handle = createMascotScriptHandler({
    env: { ...baseEnv, STUDIO_PASSWORD: '' },
  });
  const res = await handle(
    new Request('http://127.0.0.1/api/mascot-script', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: 'any',
        script: DEFAULT_MASCOT_SCRIPT,
        sha: '1',
      }),
    }),
  );
  assert.equal(res.status, 503);
});

test('PUT returns 403 for cross-site requests', async () => {
  const handle = createMascotScriptHandler({ env: baseEnv });
  const res = await handle(
    new Request('http://127.0.0.1/api/mascot-script', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'sec-fetch-site': 'cross-site',
      },
      body: JSON.stringify({
        password: 'secret-password',
        script: DEFAULT_MASCOT_SCRIPT,
        sha: '1',
      }),
    }),
  );
  assert.equal(res.status, 403);
});

test('PUT returns 400 for invalid pose', async () => {
  const handle = createMascotScriptHandler({ env: baseEnv });
  const badScript = {
    version: 1,
    events: {
      ...DEFAULT_MASCOT_SCRIPT.events,
      intro: { text: 'Hi', pose: 'invalid-pose' },
    },
  };
  const res = await handle(
    new Request('http://127.0.0.1/api/mascot-script', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: 'secret-password',
        script: badScript,
        sha: '1',
      }),
    }),
  );
  assert.equal(res.status, 400);
  const body = (await res.json()) as { error: { code: string; details?: string[] } };
  assert.equal(body.error.code, 'INVALID');
  assert.ok((body.error.details?.length ?? 0) > 0);
});

test('PUT returns 413 for oversize body', async () => {
  const handle = createMascotScriptHandler({ env: baseEnv });
  const huge = 'x'.repeat(70 * 1024);
  const res = await handle(
    new Request('http://127.0.0.1/api/mascot-script', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: 'secret-password',
        script: DEFAULT_MASCOT_SCRIPT,
        sha: huge,
      }),
    }),
  );
  assert.equal(res.status, 413);
});

test('PUT returns 400 for invalid promo linkUrl or expiresAt', async () => {
  const handle = createMascotScriptHandler({ env: baseEnv });
  const badScript = {
    ...DEFAULT_MASCOT_SCRIPT,
    promos: {
      ...DEFAULT_MASCOT_SCRIPT.promos,
      items: [
        {
          ...DEFAULT_MASCOT_SCRIPT.promos.items[0]!,
          linkUrl: 'javascript:alert(1)',
          expiresAt: 'not-a-valid-date',
        },
      ],
    },
  };
  const res = await handle(
    new Request('http://127.0.0.1/api/mascot-script', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: 'secret-password',
        script: badScript,
        sha: '1',
      }),
    }),
  );
  assert.equal(res.status, 400);
  const body = (await res.json()) as { error: { code: string; details?: string[] } };
  assert.equal(body.error.code, 'INVALID');
  assert.ok(body.error.details?.some((d) => d.includes('linkUrl')));
  assert.ok(body.error.details?.some((d) => d.includes('expiresAt')));
});

test('PUT writes JSON to Hamster API, updates in-memory cache, and returns new sha', async () => {
  let putUrl = '';
  let putHeaders: Headers | undefined;
  let putBody = '';
  let getCalls = 0;

  const handle = createMascotScriptHandler({
    env: baseEnv,
    fetch: async (url, init) => {
      if (init?.method === 'PUT') {
        putUrl = String(url);
        putHeaders = new Headers(init.headers);
        putBody = String(init.body);
        return new Response(null, { status: 200, headers: { 'X-Version': '2' } });
      }
      getCalls += 1;
      return Response.json(DEFAULT_MASCOT_SCRIPT, {
        status: 200,
        headers: { 'X-Version': '1' },
      });
    },
  });

  const updated = {
    ...DEFAULT_MASCOT_SCRIPT,
    events: {
      ...DEFAULT_MASCOT_SCRIPT.events,
      intro: { text: 'สวัสดีจาก Hamster API', pose: 'jump' as const },
    },
  };

  const putRes = await handle(
    new Request('http://127.0.0.1/api/mascot-script', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: 'secret-password',
        script: updated,
        sha: '1',
      }),
    }),
  );

  assert.equal(putRes.status, 200);
  const putJson = (await putRes.json()) as { sha: string };
  assert.equal(putJson.sha, '2');
  assert.equal(putUrl, 'https://public.api.hamsterquest.com/data/mascot-script');
  assert.equal(putHeaders?.get('x-api-key'), 'hk_test_secret_key');
  assert.deepEqual(JSON.parse(putBody), updated);

  // Subsequent GET uses updated in-memory cache without calling remote fetch again.
  const callsBeforeGet = getCalls;
  const getRes = await handle(new Request('http://127.0.0.1/api/mascot-script'));
  assert.equal(getRes.status, 200);
  assert.equal(getRes.headers.get('X-Mascot-Cache'), 'HIT');
  assert.equal(getCalls, callsBeforeGet);
  const getJson = (await getRes.json()) as { script: MascotScript; sha: string };
  assert.equal(getJson.sha, '2');
  assert.deepEqual(getJson.script, updated);
});

test('PUT returns 409 CONFLICT when remote X-Version changed', async () => {
  const handle = createMascotScriptHandler({
    env: baseEnv,
    fetch: async () =>
      Response.json(DEFAULT_MASCOT_SCRIPT, {
        status: 200,
        headers: { 'X-Version': '5' },
      }),
  });

  const res = await handle(
    new Request('http://127.0.0.1/api/mascot-script', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: 'secret-password',
        script: DEFAULT_MASCOT_SCRIPT,
        sha: '4',
      }),
    }),
  );
  assert.equal(res.status, 409);
});
