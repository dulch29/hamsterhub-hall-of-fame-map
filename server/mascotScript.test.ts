import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_MASCOT_SCRIPT } from '../src/mascot/mascotScript.js';
import { createMascotScriptHandler } from './mascotScript.js';

const baseEnv = {
  GITHUB_TOKEN: 'ghp_test_token',
  GITHUB_REPO: 'dulch29/hamsterhub-hall-of-fame-map',
  GITHUB_BRANCH: 'main',
  STUDIO_PASSWORD: 'secret-password',
};

test('GET returns 503 when not configured', async () => {
  const handle = createMascotScriptHandler({ env: {} });
  const res = await handle(new Request('http://127.0.0.1/api/mascot-script'));
  assert.equal(res.status, 503);
  const body = (await res.json()) as { error: { code: string } };
  assert.equal(body.error.code, 'NOT_CONFIGURED');
});

test('GET decodes base64 GitHub content and returns script + sha', async () => {
  const encoded = Buffer.from(JSON.stringify(DEFAULT_MASCOT_SCRIPT), 'utf8').toString('base64');
  const handle = createMascotScriptHandler({
    env: baseEnv,
    fetch: async () =>
      Response.json({
        content: `${encoded.slice(0, 20)}\n${encoded.slice(20)}`,
        sha: 'abc123sha',
      }),
  });

  const res = await handle(new Request('http://127.0.0.1/api/mascot-script'));
  assert.equal(res.status, 200);
  const body = (await res.json()) as { script: unknown; sha: string };
  assert.equal(body.sha, 'abc123sha');
  assert.deepEqual(body.script, DEFAULT_MASCOT_SCRIPT);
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
        sha: 'abc123sha',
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
        sha: 'abc123sha',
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
        sha: 'abc123sha',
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
        sha: 'abc123sha',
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

test('PUT commits base64 JSON to GitHub and returns new sha', async () => {
  let capturedUrl = '';
  let capturedInit: RequestInit | undefined;

  const handle = createMascotScriptHandler({
    env: baseEnv,
    fetch: async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return Response.json({ content: { sha: 'new-sha-999' } });
    },
  });

  const updated = {
    ...DEFAULT_MASCOT_SCRIPT,
    events: {
      ...DEFAULT_MASCOT_SCRIPT.events,
      intro: { text: 'สวัสดีจาก Studio', pose: 'jump' as const },
    },
  };

  const res = await handle(
    new Request('http://127.0.0.1/api/mascot-script', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: 'secret-password',
        script: updated,
        sha: 'old-sha-111',
      }),
    }),
  );

  assert.equal(res.status, 200);
  const body = (await res.json()) as { sha: string };
  assert.equal(body.sha, 'new-sha-999');
  assert.equal(
    capturedUrl,
    'https://api.github.com/repos/dulch29/hamsterhub-hall-of-fame-map/contents/public/mascot-script.json',
  );
  assert.equal(capturedInit?.method, 'PUT');
  const sent = JSON.parse(String(capturedInit?.body)) as {
    message: string;
    content: string;
    sha: string;
    branch: string;
  };
  assert.equal(sent.sha, 'old-sha-111');
  assert.equal(sent.branch, 'main');
  assert.equal(sent.message, 'chore(mascot): update hamster script via studio');
  const decoded = JSON.parse(Buffer.from(sent.content, 'base64').toString('utf8')) as unknown;
  assert.deepEqual(decoded, updated);
});

test('PUT maps GitHub 409/422 to 409 CONFLICT', async () => {
  const handle = createMascotScriptHandler({
    env: baseEnv,
    fetch: async () => new Response('conflict', { status: 409 }),
  });

  const res = await handle(
    new Request('http://127.0.0.1/api/mascot-script', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: 'secret-password',
        script: DEFAULT_MASCOT_SCRIPT,
        sha: 'stale-sha',
      }),
    }),
  );
  assert.equal(res.status, 409);
});
