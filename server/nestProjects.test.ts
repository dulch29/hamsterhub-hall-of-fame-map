import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNestProjectsHandler } from './nestProjects.js';

test('proxies filters with server-only token', async () => {
  let called = ''; let authorization = '';
  const handler = createNestProjectsHandler({ env: { NEST_PROJECTS_TOKEN: 'secret' }, fetch: async (input, init) => { called = String(input); authorization = new Headers(init?.headers).get('authorization') ?? ''; return Response.json({ projects: [], nextCursor: null }); } });
  const response = await handler(new Request('https://local.test/api/nest-projects?q=robot&limit=25&cursor=abc'));
  assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store'); assert.equal(authorization, 'Bearer secret');
  assert.deepEqual(Object.fromEntries(new URL(called).searchParams), { limit: '25', q: 'robot', cursor: 'abc' });
});

test('rejects invalid limits and missing configuration', async () => {
  let called = false; const handler = createNestProjectsHandler({ env: { NEST_PROJECTS_TOKEN: 'x' }, fetch: async () => { called = true; return Response.json({}); } });
  assert.equal((await handler(new Request('https://local.test/api/nest-projects?limit=101'))).status, 400);
  const missing = createNestProjectsHandler({ env: { NEST_PROJECTS_TOKEN: '' }, fetch: async () => { called = true; return Response.json({}); } });
  assert.equal((await missing(new Request('https://local.test/api/nest-projects'))).status, 503); assert.equal(called, false);
});


test('normalizes items, removes all personal and unknown fields, caches and expires', async () => {
  let calls = 0;
  let time = 0;
  const handler = createNestProjectsHandler({ env: { NEST_API_KEY: 'secret' }, now: () => time, cacheMs: 100,
    fetch: async () => {
      calls++;
      return Response.json({ items: [{ slug: 'one', title: 'One', teamName: 'Team', description: 'Demo',
        creators: [{ name: 'Private', email: 'private@example.test', discordId: '123' }],
        videoUrl: 'javascript:bad', posterUrl: 'https://example.test/cover.png', secret: 'hidden' }], nextCursor: 'page2', internal: 'hidden' });
    } });
  const request = () => new Request('https://local.test/api/nest-projects');
  const responses = await Promise.all([handler(request()), handler(request())]);
  const data = await responses[0]!.json();
  assert.deepEqual(data, { projects: [{ slug: 'one', title: 'One', teamName: 'Team', description: 'Demo', category: '',
    videoUrl: null, posterUrl: 'https://example.test/cover.png', updatedAt: '' }], nextCursor: 'page2' });
  assert.equal(calls, 1);
  await handler(request()); assert.equal(calls, 1);
  time = 101; await handler(request()); assert.equal(calls, 2);
});

test('rate limit preserves Retry-After and never forwards upstream error body', async () => {
  const handler = createNestProjectsHandler({ env: { NEST_API_KEY: 'secret' }, fetch: async () => new Response('private error', { status: 429, headers: { 'Retry-After': '30' } }) });
  const response = await handler(new Request('https://local.test/api/nest-projects'));
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('retry-after'), '30');
  assert.deepEqual(await response.json(), { error: { code: 'RATE_LIMITED' } });
});
