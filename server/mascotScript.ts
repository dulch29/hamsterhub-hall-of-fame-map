import { createHash, timingSafeEqual } from 'node:crypto';
import {
  DEFAULT_MASCOT_SCRIPT,
  normalizeMascotScript,
  type MascotScript,
} from '../src/mascot/mascotScript.js';

const MAX_BODY_BYTES = 64 * 1024;
const DEFAULT_CACHE_TTL_MS = 5 * 60_000;
const DEFAULT_API_URL = 'https://public.api.hamsterquest.com';
const DEFAULT_DATA_KEY = 'mascot-script';
const DATA_KEY_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const CDN_CACHE_CONTROL = 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600';

const noStoreHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

const error = (status: number, code: string, extra?: Record<string, unknown>) =>
  Response.json({ error: { code, ...extra } }, { status, headers: noStoreHeaders });

function sha256Digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function passwordsMatch(expected: string, actual: string): boolean {
  return timingSafeEqual(sha256Digest(expected), sha256Digest(actual));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeApiUrl(raw: string | undefined): string | null {
  const value = raw?.trim() || DEFAULT_API_URL;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:') return url.origin + url.pathname.replace(/\/+$/, '');
    if (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
      return url.origin + url.pathname.replace(/\/+$/, '');
    }
    return null;
  } catch {
    return null;
  }
}

function resolveApiConfig(env: Record<string, string | undefined>) {
  const apiKey = env.HAMSTER_API_KEY?.trim() || '';
  const apiUrl = normalizeApiUrl(env.HAMSTER_API_URL);
  const dataKey = env.HAMSTER_API_DATA_KEY?.trim() || DEFAULT_DATA_KEY;
  const password = env.STUDIO_PASSWORD ?? '';
  if (!apiKey || !apiUrl || !DATA_KEY_PATTERN.test(dataKey)) {
    return null;
  }
  return { apiKey, apiUrl, dataKey, password };
}

export function createMascotScriptHandler(options: {
  fetch?: typeof fetch;
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
  cacheTtlMs?: number;
  authDelayMs?: number;
} = {}) {
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  let cache: { script: MascotScript; sha: string; expiresAt: number } | null = null;
  let inflightRead: Promise<{ script: MascotScript; sha: string }> | null = null;

  return async (request: Request): Promise<Response> => {
    if (!['GET', 'PUT'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { ...noStoreHeaders, Allow: 'GET, PUT' } });
    }
    if (request.headers.get('sec-fetch-site') === 'cross-site') {
      return error(403, 'ORIGIN');
    }

    const env = options.env ?? process.env;
    const config = resolveApiConfig(env);
    if (!config) {
      return error(503, 'NOT_CONFIGURED');
    }

    const fetcher = options.fetch ?? fetch;
    const timeoutMs = options.timeoutMs ?? 10_000;
    const endpoint = `${config.apiUrl}/data/${encodeURIComponent(config.dataKey)}`;

    const readRemote = async (): Promise<{ script: MascotScript; sha: string }> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetcher(endpoint, {
          method: 'GET',
          headers: { 'x-api-key': config.apiKey },
          signal: controller.signal,
        });
        if (response.status === 404) {
          await response.body?.cancel();
          return { script: DEFAULT_MASCOT_SCRIPT, sha: '0' };
        }
        if (!response.ok) {
          await response.body?.cancel();
          throw new Error(`UPSTREAM_${response.status}`);
        }
        const parsed: unknown = await response.json();
        const sha = response.headers.get('x-version')?.trim() || '1';
        return {
          script: normalizeMascotScript(parsed).script,
          sha,
        };
      } finally {
        clearTimeout(timer);
      }
    };

    if (request.method === 'GET') {
      let fresh = false;
      try {
        fresh = new URL(request.url).searchParams.get('fresh') === '1';
      } catch {
        fresh = false;
      }

      if (!fresh && cache && Date.now() < cache.expiresAt) {
        return Response.json(
          { script: cache.script, sha: cache.sha },
          {
            status: 200,
            headers: {
              ...noStoreHeaders,
              'Cache-Control': CDN_CACHE_CONTROL,
              'X-Mascot-Cache': 'HIT',
            },
          },
        );
      }

      try {
        let result: { script: MascotScript; sha: string };
        if (!fresh) {
          if (!inflightRead) {
            inflightRead = readRemote().finally(() => {
              inflightRead = null;
            });
          }
          result = await inflightRead;
        } else {
          result = await readRemote();
        }

        cache = {
          script: result.script,
          sha: result.sha,
          expiresAt: Date.now() + cacheTtlMs,
        };

        return Response.json(result, {
          status: 200,
          headers: {
            ...noStoreHeaders,
            'Cache-Control': fresh ? 'no-store' : CDN_CACHE_CONTROL,
            'X-Mascot-Cache': fresh ? 'BYPASS' : 'MISS',
          },
        });
      } catch {
        return error(502, 'UPSTREAM');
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

    const expectedSha = body.sha.trim();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const currentRes = await fetcher(endpoint, {
        method: 'GET',
        headers: { 'x-api-key': config.apiKey },
        signal: controller.signal,
      });
      let currentSha: string;
      if (currentRes.status === 404) {
        await currentRes.body?.cancel();
        currentSha = '0';
      } else if (!currentRes.ok) {
        await currentRes.body?.cancel();
        return error(502, 'UPSTREAM');
      } else {
        await currentRes.body?.cancel();
        currentSha = currentRes.headers.get('x-version')?.trim() || '1';
      }

      if (currentSha !== expectedSha) {
        cache = null;
        return error(409, 'CONFLICT');
      }

      const putRes = await fetcher(endpoint, {
        method: 'PUT',
        headers: {
          'x-api-key': config.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(script),
        signal: controller.signal,
      });

      if (putRes.status === 409) {
        await putRes.body?.cancel();
        cache = null;
        return error(409, 'CONFLICT');
      }
      if (!putRes.ok) {
        await putRes.body?.cancel();
        return error(502, 'UPSTREAM');
      }

      await putRes.body?.cancel();
      const parsedNum = Number.parseInt(currentSha, 10);
      const fallbackNextSha = Number.isFinite(parsedNum) ? String(parsedNum + 1) : String(Date.now());
      const nextSha = putRes.headers.get('x-version')?.trim() || fallbackNextSha;

      cache = {
        script,
        sha: nextSha,
        expiresAt: Date.now() + cacheTtlMs,
      };
      return Response.json({ sha: nextSha }, { status: 200, headers: noStoreHeaders });
    } catch {
      return error(502, 'UPSTREAM');
    } finally {
      clearTimeout(timer);
    }
  };
}

export const handleMascotScript = createMascotScriptHandler();
