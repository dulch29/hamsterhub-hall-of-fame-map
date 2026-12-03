import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_MASCOT_SCRIPT, type MascotScript } from '../src/mascot/mascotScript.js';
import { createMascotScriptHandler, type MascotScriptStore } from './mascotScript.js';

const baseEnv = {
  MONGODB_URI: 'mongodb://127.0.0.1:27017/test',
  STUDIO_PASSWORD: 'secret-password',
};

function createMemoryStore(initial: { script: MascotScript; sha: string } | null = null) {
  let current = initial;
  let readCalls = 0;
  let writeCalls = 0;
  const store: MascotScriptStore = {
    async read() {
      readCalls += 1;
      return current;
    },
    async write(script, expectedSha, nextSha) {
      writeCalls += 1;
      if (!current && expectedSha !== 'initial') return 'conflict';
      if (current && current.sha !== expectedSha) return 'conflict';
      current = { script, sha: nextSha };
      return 'ok';
    },
  };
  return {
    store,
    getReadCalls: () => readCalls,
    getWriteCalls: () => writeCalls,
  };
}

test('GET returns 503 when MONGODB_URI is missing', async () => {
  const handle = createMascotScriptHandler({ env: {} });
  const res = await handle(new Request('http://127.0.0.1/api/mascot-script'));
  assert.equal(res.status, 503);
  const body = (await res.json()) as { error: { code: string } };
  assert.equal(body.error.code, 'NOT_CONFIGURED');
});

test('GET returns DEFAULT_MASCOT_SCRIPT and sha="initial" when DB document does not exist', async () => {
  const mem = createMemoryStore(null);
  const handle = createMascotScriptHandler({ env: baseEnv, store: mem.store });
  const res = await handle(new Request('http://127.0.0.1/api/mascot-script'));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('X-Mascot-Cache'), 'MISS');
  assert.match(res.headers.get('Cache-Control') ?? '', /s-maxage=300/);
  const body = (await res.json()) as { script: MascotScript; sha: string };
  assert.equal(body.sha, 'initial');
  assert.deepEqual(body.script, DEFAULT_MASCOT_SCRIPT);
  assert.equal(mem.getReadCalls(), 1);
});

test('GET serves from in-memory cache on repeat calls and ?fresh=1 bypasses cache', async () => {
  const mem = createMemoryStore({ script: DEFAULT_MASCOT_SCRIPT, sha: 'rev-1' });
  const handle = createMascotScriptHandler({ env: baseEnv, store: mem.store });

  const first = await handle(new Request('http://127.0.0.1/api/mascot-script'));
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('X-Mascot-Cache'), 'MISS');
  assert.equal(mem.getReadCalls(), 1);

  const second = await handle(new Request('http://127.0.0.1/api/mascot-script'));
  assert.equal(second.status, 200);
  assert.equal(second.headers.get('X-Mascot-Cache'), 'HIT');
  assert.match(second.headers.get('Cache-Control') ?? '', /s-maxage=300/);
  assert.equal(mem.getReadCalls(), 1);

  const fresh = await handle(new Request('http://127.0.0.1/api/mascot-script?fresh=1'));
  assert.equal(fresh.status, 200);
  assert.equal(fresh.headers.get('X-Mascot-Cache'), 'BYPASS');
  assert.equal(fresh.headers.get('Cache-Control'), 'no-store');
  assert.equal(mem.getReadCalls(), 2);
});

test('PUT returns 401 for wrong password', async () => {
  const mem = createMemoryStore(null);
  const handle = createMascotScriptHandler({ env: baseEnv, store: mem.store, authDelayMs: 0 });
  const res = await handle(
    new Request('http://127.0.0.1/api/mascot-script', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: 'wrong-password',
        script: DEFAULT_MASCOT_SCRIPT,
        sha: 'initial',
      }),
    }),
  );
  assert.equal(res.status, 401);
});

test('PUT returns 503 when STUDIO_PASSWORD is missing', async () => {
  const mem = createMemoryStore(null);
  const handle = createMascotScriptHandler({
    env: { ...baseEnv, STUDIO_PASSWORD: '' },
    store: mem.store,
  });
  const res = await handle(
    new Request('http://127.0.0.1/api/mascot-script', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: 'any',
        script: DEFAULT_MASCOT_SCRIPT,
        sha: 'initial',
      }),
    }),
  );
  assert.equal(res.status, 503);
});

test('PUT returns 403 for cross-site requests', async () => {
  const mem = createMemoryStore(null);
  const handle = createMascotScriptHandler({ env: baseEnv, store: mem.store });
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
        sha: 'initial',
      }),
    }),
  );
  assert.equal(res.status, 403);
});

test('PUT returns 400 for invalid pose', async () => {
  const mem = createMemoryStore(null);
  const handle = createMascotScriptHandler({ env: baseEnv, store: mem.store });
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
        sha: 'initial',
      }),
    }),
  );
  assert.equal(res.status, 400);
  const body = (await res.json()) as { error: { code: string; details?: string[] } };
  assert.equal(body.error.code, 'INVALID');
  assert.ok((body.error.details?.length ?? 0) > 0);
});

test('PUT returns 413 for oversize body', async () => {
  const mem = createMemoryStore(null);
  const handle = createMascotScriptHandler({ env: baseEnv, store: mem.store });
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

test('PUT writes to store, updates in-memory cache, and returns new sha', async () => {
  const mem = createMemoryStore({ script: DEFAULT_MASCOT_SCRIPT, sha: 'rev-1' });
  const handle = createMascotScriptHandler({ env: baseEnv, store: mem.store });

  const updated = {
    ...DEFAULT_MASCOT_SCRIPT,
    events: {
      ...DEFAULT_MASCOT_SCRIPT.events,
      intro: { text: 'สวัสดีจาก MongoDB', pose: 'jump' as const },
    },
  };

  const putRes = await handle(
    new Request('http://127.0.0.1/api/mascot-script', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: 'secret-password',
        script: updated,
        sha: 'rev-1',
      }),
    }),
  );
  assert.equal(putRes.status, 200);
  const putBody = (await putRes.json()) as { sha: string };
  assert.ok(putBody.sha && putBody.sha !== 'rev-1');
  assert.equal(mem.getWriteCalls(), 1);

  // Subsequent GET hits updated in-memory cache without another store.read().
  const getRes = await handle(new Request('http://127.0.0.1/api/mascot-script'));
  assert.equal(getRes.status, 200);
  assert.equal(getRes.headers.get('X-Mascot-Cache'), 'HIT');
  assert.equal(mem.getReadCalls(), 0);
  const getBody = (await getRes.json()) as { script: MascotScript; sha: string };
  assert.equal(getBody.sha, putBody.sha);
  assert.deepEqual(getBody.script, updated);
});

test('PUT returns 409 CONFLICT when expectedSha is stale', async () => {
  const mem = createMemoryStore({ script: DEFAULT_MASCOT_SCRIPT, sha: 'rev-2' });
  const handle = createMascotScriptHandler({ env: baseEnv, store: mem.store });

  const res = await handle(
    new Request('http://127.0.0.1/api/mascot-script', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: 'secret-password',
        script: DEFAULT_MASCOT_SCRIPT,
        sha: 'rev-1',
      }),
    }),
  );
  assert.equal(res.status, 409);
});
