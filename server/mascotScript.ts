import { createHash, timingSafeEqual } from 'node:crypto';
import { normalizeMascotScript } from '../src/mascot/mascotScript.js';

const FILE_PATH = 'public/mascot-script.json';
const GITHUB_API_BASE = 'https://api.github.com';
const MAX_BODY_BYTES = 64 * 1024;
const REPO_PATTERN = /^[\w.-]+\/[\w.-]+$/;
const BRANCH_PATTERN = /^[\w./-]+$/;

const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

const error = (status: number, code: string, extra?: Record<string, unknown>) =>
  Response.json({ error: { code, ...extra } }, { status, headers });

function sha256Digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function passwordsMatch(expected: string, actual: string): boolean {
  return timingSafeEqual(sha256Digest(expected), sha256Digest(actual));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveGitHubConfig(env: Record<string, string | undefined>) {
  const token = env.GITHUB_TOKEN?.trim() || '';
  const repo = env.GITHUB_REPO?.trim() || '';
  const rawBranch = env.GITHUB_BRANCH?.trim() || 'main';
  const branch = BRANCH_PATTERN.test(rawBranch) ? rawBranch : '';
  const password = env.STUDIO_PASSWORD ?? '';
  if (!token || !repo || !REPO_PATTERN.test(repo) || !branch) {
    return null;
  }
  return { token, repo, branch, password };
}

function githubHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'hamster-studio',
  };
}

export function createMascotScriptHandler(options: {
  fetch?: typeof fetch;
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
  authDelayMs?: number;
} = {}) {
  return async (request: Request): Promise<Response> => {
    if (!['GET', 'PUT'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, PUT' } });
    }
    if (request.headers.get('sec-fetch-site') === 'cross-site') {
      return error(403, 'ORIGIN');
    }

    const env = options.env ?? process.env;
    const config = resolveGitHubConfig(env);
    if (!config) {
      return error(503, 'NOT_CONFIGURED');
    }

    const fetcher = options.fetch ?? fetch;
    const timeoutMs = options.timeoutMs ?? 10_000;

    if (request.method === 'GET') {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const url = `${GITHUB_API_BASE}/repos/${config.repo}/contents/${FILE_PATH}?ref=${encodeURIComponent(config.branch)}`;
        const response = await fetcher(url, {
          method: 'GET',
          headers: githubHeaders(config.token),
          signal: controller.signal,
        });
        if (!response.ok) {
          await response.body?.cancel();
          return error(502, 'UPSTREAM');
        }
        const json = (await response.json()) as { content?: unknown; sha?: unknown };
        if (typeof json.content !== 'string' || typeof json.sha !== 'string') {
          return error(502, 'UPSTREAM');
        }
        const decoded = Buffer.from(json.content.replace(/\n/g, ''), 'base64').toString('utf8');
        const parsed: unknown = JSON.parse(decoded);
        const { script } = normalizeMascotScript(parsed);
        return Response.json({ script, sha: json.sha }, { status: 200, headers });
      } catch {
        return error(502, 'UPSTREAM');
      } finally {
        clearTimeout(timer);
      }
    }

    // PUT
    const rawLength = request.headers.get('content-length');
    if (rawLength) {
      const len = Number.parseInt(rawLength, 10);
      if (Number.isFinite(len) && len > MAX_BODY_BYTES) {
        return error(413, 'TOO_LARGE');
      }
    }

    let rawText: string;
    try {
      rawText = await request.text();
    } catch {
      return error(400, 'INVALID');
    }
    if (Buffer.byteLength(rawText, 'utf8') > MAX_BODY_BYTES) {
      return error(413, 'TOO_LARGE');
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawText);
    } catch {
      return error(400, 'INVALID');
    }

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return error(400, 'INVALID');
    }
    const body = payload as Record<string, unknown>;
    if (
      typeof body.password !== 'string' ||
      typeof body.sha !== 'string' ||
      !body.sha.trim() ||
      !body.script ||
      typeof body.script !== 'object' ||
      Array.isArray(body.script)
    ) {
      return error(400, 'INVALID');
    }

    if (!config.password) {
      return error(503, 'NOT_CONFIGURED');
    }

    if (!passwordsMatch(config.password, body.password)) {
      await delay(options.authDelayMs ?? 400);
      return error(401, 'UNAUTHORIZED');
    }

    const { script, errors } = normalizeMascotScript(body.script);
    if (errors.length > 0) {
      return error(400, 'INVALID', { details: errors });
    }

    const encodedContent = Buffer.from(JSON.stringify(script, null, 2) + '\n', 'utf8').toString('base64');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const url = `${GITHUB_API_BASE}/repos/${config.repo}/contents/${FILE_PATH}`;
      const response = await fetcher(url, {
        method: 'PUT',
        headers: {
          ...githubHeaders(config.token),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: 'chore(mascot): update hamster script via studio',
          content: encodedContent,
          sha: body.sha.trim(),
          branch: config.branch,
        }),
        signal: controller.signal,
      });

      if (response.status === 409 || response.status === 422) {
        await response.body?.cancel();
        return error(409, 'CONFLICT');
      }
      if (!response.ok) {
        await response.body?.cancel();
        return error(502, 'UPSTREAM');
      }

      const json = (await response.json()) as { content?: { sha?: unknown } };
      const nextSha = json.content?.sha;
      if (typeof nextSha !== 'string') {
        return error(502, 'UPSTREAM');
      }
      return Response.json({ sha: nextSha }, { status: 200, headers });
    } catch {
      return error(502, 'UPSTREAM');
    } finally {
      clearTimeout(timer);
    }
  };
}

export const handleMascotScript = createMascotScriptHandler();
