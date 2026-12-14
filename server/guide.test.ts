import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGuideHandler } from './guide';

const request = (value: unknown = { dataset: 'default', message: 'เขาวงกต', history: [] }, headers = {}) =>
  new Request('http://localhost/api/guide', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(value) });
const answer = (text = 'ลองดู Hamster Maze', targets = ['project:mock-2a-0001-project-1'], openTarget = '') => Response.json({
  status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify({ text, targets, openTarget }) }] }],
});

test('Guide uses server catalog, structured nonstored Gemini output and header-only credentials', async () => {
  let calls = 0;
  const handle = createGuideHandler({ env: { GEMINI_API_KEY: 'test-key' }, fetch: async (url, options) => {
    calls++;
    assert.equal(String(url), 'https://generativelanguage.googleapis.com/v1beta/interactions');
    assert.equal(new Headers(options?.headers).get('x-goog-api-key'), 'test-key');
    const body = JSON.parse(String(options?.body));
    assert.equal(body.store, false);
    assert.equal(body.generation_config.max_output_tokens, 1500);
    assert.equal(body.response_format.mime_type, 'application/json');
    assert.equal(body.response_format.schema.properties.openTarget.type, 'string');
    assert.equal(body.response_format.schema.properties.targets.items.type, 'string');
    assert.ok(body.system_instruction.includes('Hamster Maze'));
    assert.ok(body.system_instruction.includes('openTarget'));
    assert.ok(body.system_instruction.includes('ให้ฉันเปิดหน้านี้ให้เลยไหม?'));
    assert.ok(!String(options?.body).includes('test-key'));
    assert.ok(!body.input.includes('student:owner'));
    return answer('ลองดู', ['student:owner', 'province:TH-10', 'province:TH-10'], 'student:owner');
  } });
  const result = await handle(request({ dataset: 'default', message: 'hello', history: [], context: 'student:owner' }));
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
  const json = await result.json();
  assert.deepEqual(json.actions, [{ kind: 'province', id: 'TH-10', label: 'Bangkok' }]);
  assert.equal(json.open, null);
  assert.equal(calls, 1);

  const openHandle = createGuideHandler({ env: { GEMINI_API_KEY: 'test-key' }, fetch: async () =>
    answer('กำลังเปิดหน้า Hamster Maze ให้เลยครับ', [], 'project:mock-2a-0001-project') });
  const openResult = await openHandle(request({ dataset: 'default', message: 'เปิด Hamster Maze', history: [] }));
  assert.equal(openResult.status, 200);
  const openJson = await openResult.json();
  assert.deepEqual(openJson.open, { kind: 'project', id: 'mock-2a-0001-project', label: 'Hamster Maze' });
  assert.deepEqual(openJson.actions, [{ kind: 'project', id: 'mock-2a-0001-project', label: 'Hamster Maze' }]);
});

test('Guide rejects methods, origins, malformed/oversize input and missing key without provider calls', async () => {
  let calls = 0;
  const handle = createGuideHandler({ env: {}, fetch: async () => { calls++; return answer(); } });
  assert.equal((await handle(new Request('http://localhost/api/guide'))).status, 405);
  assert.equal((await handle(request(undefined, { Origin: 'https://other.test' }))).status, 403);
  assert.equal((await handle(request(undefined, { 'Sec-Fetch-Site': 'cross-site' }))).status, 403);
  assert.equal((await handle(new Request('http://localhost/api/guide', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' }))).status, 400);
  assert.equal((await handle(request({ dataset: 'owner', message: 'x', history: [] }))).status, 400);
  assert.equal((await handle(request({ dataset: 'default', message: 'x'.repeat(60000), history: [] }))).status, 413);
  assert.equal((await handle(request())).status, 503);
  assert.equal(calls, 0);
});

test('Guide keeps errors generic and does not retry rate limits, blocked or malformed provider replies', async () => {
  for (const reply of [new Response('secret provider body', { status: 429 }),
    Response.json({ status: 'failed' }), answer('', []), Response.json({ status: 'completed', steps: [] }),
    answer('x'.repeat(3000), []), new Response('x'.repeat(40000))]) {
    let calls = 0;
    const handle = createGuideHandler({ env: { GEMINI_API_KEY: 'test-key' }, fetch: async () => { calls++; return reply; } });
    const result = await handle(request());
    assert.ok([429, 502].includes(result.status));
    assert.ok(!(await result.text()).includes('secret provider body'));
    assert.equal(calls, 1);
  }
});

test('Guide aborts slow requests and bounds provider concurrency and per-instance requests', async () => {
  const timeout = createGuideHandler({ env: { GEMINI_API_KEY: 'test-key' }, deadlineMs: 5,
    fetch: async (_url, options) => new Promise((_resolve, reject) => options?.signal?.addEventListener('abort', () => reject(new Error('aborted')))) });
  assert.equal((await timeout(request())).status, 504);
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  const handle = createGuideHandler({ env: { GEMINI_API_KEY: 'test-key' }, fetch: async () => { await held; return answer('ok', []); } });
  const pending = [handle(request()), handle(request())];
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal((await handle(request())).status, 429);
  release(); await Promise.all(pending);
  for (let i = 0; i < 8; i++) assert.equal((await handle(request())).status, 200);
  assert.equal((await handle(request())).status, 429);
});

test('Guide supports OpenAI-compatible provider (MaxPlus gpt-6-luna) and takes precedence over Gemini', async () => {
  let calls = 0;
  const handle = createGuideHandler({
    env: { AI_API_KEY: 'sk-luna-test', GEMINI_API_KEY: 'unused-gemini-key' },
    fetch: async (url, options) => {
      calls++;
      assert.equal(String(url), 'https://api.maxplus-ai.cc/gpt-luna/v1/chat/completions');
      assert.equal(new Headers(options?.headers).get('authorization'), 'Bearer sk-luna-test');
      const body = JSON.parse(String(options?.body));
      assert.equal(body.model, 'gpt-6-luna');
      assert.equal(body.max_tokens, 1500);
      assert.equal(body.reasoning_effort, 'low');
      assert.equal(body.response_format.type, 'json_object');
      assert.equal(body.messages[0].role, 'system');
      assert.equal(body.messages[1].role, 'user');
      assert.ok(body.messages[0].content.includes('Summary:'));
      assert.ok(body.messages[0].content.includes('Hamster Maze'));
      assert.ok(!String(options?.body).includes('sk-luna-test'));
      return Response.json({
        choices: [{
          message: {
            content: '```json\n' + JSON.stringify({
              text: 'ลองดู Hamster Maze ได้เลย',
              targets: ['project:mock-2a-0001-project'],
              openTarget: '',
            }) + '\n```',
          },
        }],
      });
    },
  });

  const result = await handle(request({ dataset: 'default', message: 'แนะนำเกม', history: [] }));
  assert.equal(result.status, 200);
  const json = await result.json();
  assert.equal(json.text, 'ลองดู Hamster Maze ได้เลย');
  assert.deepEqual(json.actions, [{ kind: 'project', id: 'mock-2a-0001-project', label: 'Hamster Maze' }]);
  assert.equal(json.open, null);
  assert.equal(calls, 1);

  const badUrlHandle = createGuideHandler({
    env: { AI_API_KEY: 'sk-luna-test', AI_API_URL: 'http://evil.example/v1/chat/completions' },
    fetch: async () => { throw new Error('should not fetch'); },
  });
  assert.equal((await badUrlHandle(request())).status, 503);

  const emptyChoiceHandle = createGuideHandler({
    env: { AI_API_KEY: 'sk-luna-test' },
    fetch: async () => Response.json({ choices: [{ message: { content: '' } }] }),
  });
  assert.equal((await emptyChoiceHandle(request())).status, 502);
});

test('Guide allows CORS preflight and cross-site POST from Hamsterhub origins while rejecting untrusted origins', async () => {
  const handle = createGuideHandler({
    env: { GEMINI_API_KEY: 'test-key', GUIDE_ALLOWED_ORIGINS: 'https://staging.hamsterhub.co' },
    fetch: async () => answer('สวัสดีจาก Guide', []),
  });

  const preflight = await handle(new Request('https://hamsterhub-guide.netlify.app/api/guide', {
    method: 'OPTIONS',
    headers: { Origin: 'https://www.hamsterhub.co', 'Access-Control-Request-Method': 'POST' },
  }));
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), 'https://www.hamsterhub.co');
  assert.equal(preflight.headers.get('Access-Control-Allow-Methods'), 'POST, OPTIONS');
  assert.equal(preflight.headers.get('Access-Control-Allow-Headers'), 'Content-Type');
  assert.equal(preflight.headers.get('Vary'), 'Origin');

  const post = await handle(new Request('https://hamsterhub-guide.netlify.app/api/guide', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://www.hamsterhub.co',
      'Sec-Fetch-Site': 'cross-site',
    },
    body: JSON.stringify({ dataset: 'default', message: 'สวัสดี', history: [] }),
  }));
  assert.equal(post.status, 200);
  assert.equal(post.headers.get('Access-Control-Allow-Origin'), 'https://www.hamsterhub.co');
  assert.equal(post.headers.get('Vary'), 'Origin');

  const stagingPreflight = await handle(new Request('https://hamsterhub-guide.netlify.app/api/guide', {
    method: 'OPTIONS',
    headers: { Origin: 'https://staging.hamsterhub.co' },
  }));
  assert.equal(stagingPreflight.status, 204);
  assert.equal(stagingPreflight.headers.get('Access-Control-Allow-Origin'), 'https://staging.hamsterhub.co');

  const badPreflight = await handle(new Request('https://hamsterhub-guide.netlify.app/api/guide', {
    method: 'OPTIONS',
    headers: { Origin: 'https://evil.example' },
  }));
  assert.equal(badPreflight.status, 403);
  assert.equal(badPreflight.headers.get('Access-Control-Allow-Origin'), null);
});

test('Guide automatically falls back to Gemini when primary OpenAI-compatible provider returns 503', async () => {
  const calledUrls: string[] = [];
  const handle = createGuideHandler({
    env: {
      AI_API_KEY: 'maxplus-key',
      AI_API_URL: 'https://api.maxplus-ai.cc/free-credits-pools/v1/chat/completions',
      AI_MODEL: 'gpt-5.6-luna',
      GEMINI_API_KEY: 'gemini-fallback-key',
      GEMINI_MODEL: 'gemini-3.5-flash-lite',
    },
    fetch: async (url) => {
      calledUrls.push(String(url));
      if (String(url).includes('maxplus-ai.cc')) {
        return new Response(JSON.stringify({ error: { message: 'MaxPlus AI is temporarily unavailable.' } }), { status: 503 });
      }
      return Response.json({
        status: 'completed',
        steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify({ text: 'สวัสดีจาก Gemini สำรองครับ', targets: [], openTarget: '' }) }] }],
      });
    },
  });

  const res = await handle(new Request('https://example.test/api/guide', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataset: 'default', message: 'สวัสดี', history: [] }),
  }));
  assert.equal(res.status, 200);
  const body = await res.json() as { text: string };
  assert.equal(body.text, 'สวัสดีจาก Gemini สำรองครับ');
  assert.equal(calledUrls.length, 2);
  assert.ok(calledUrls[0]!.includes('maxplus-ai.cc'));
  assert.ok(calledUrls[1]!.includes('generativelanguage.googleapis.com'));
});
