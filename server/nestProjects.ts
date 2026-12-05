const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

const error = (status: number, code: string) =>
  Response.json({ error: { code } }, { status, headers });

function validLimit(value: string | null) {
  if (!value) return '50';
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 100 ? String(parsed) : null;
}

export function createNestProjectsHandler(options: {
  fetch?: typeof fetch;
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
  cacheMs?: number;
  now?: () => number;
} = {}) {
  const fetcher = options.fetch ?? fetch;
  const env = options.env ?? process.env;
  const now = options.now ?? Date.now;
  const cache = new Map<string, { expires: number; data: unknown }>();
  const pending = new Map<string, Promise<Response>>();
  return async (request: Request): Promise<Response> => {
    if (request.method !== 'GET') return error(405, 'METHOD_NOT_ALLOWED');
    const token = env.NEST_API_KEY || env.NEST_PROJECTS_TOKEN;
    if (!token) return error(503, 'NOT_CONFIGURED');
    const incoming = new URL(request.url).searchParams;
    const limit = validLimit(incoming.get('limit'));
    if (!limit) return error(400, 'INVALID_LIMIT');
    const params = new URLSearchParams({ limit });
    for (const key of ['discordId', 'q', 'cursor']) {
      const value = incoming.get(key);
      if (value) params.set(key, value);
    }
    const key = params.toString();
    const cached = cache.get(key);
    if (cached && cached.expires > now()) return Response.json(cached.data, { headers });
    const existing = pending.get(key);
    if (existing) return (await existing).clone();
    const work = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 10_000);
    try {
      const response = await fetcher(`https://www.hamsterhub.co/api/share/nest-projects?${params}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!response.ok) {
        const result = error(response.status === 429 ? 429 : 502,
          response.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_UNAVAILABLE');
        const retry = response.headers.get('retry-after');
        if (response.status === 429 && retry) result.headers.set('Retry-After', retry);
        return result;
      }
      const payload: unknown = await response.json();
      if (!payload || typeof payload !== 'object') return error(502, 'INVALID_UPSTREAM');
      const page = payload as Record<string, unknown>;
      const rows = page.items ?? page.projects;
      if (!Array.isArray(rows)) return error(502, 'INVALID_UPSTREAM');
      const media = (value: unknown): string | null => {
        if (typeof value !== 'string') return null;
        try { return new URL(value).protocol === 'https:' ? value : null; } catch { return null; }
      };
      const projects = rows.map((row: unknown) => {
        if (!row || typeof row !== 'object') throw new Error('INVALID_PROJECT');
        const p = row as Record<string, unknown>;
        for (const field of ['slug', 'title', 'teamName', 'description']) {
          if (typeof p[field] !== 'string') throw new Error('INVALID_PROJECT');
        }
        return {
          slug: p.slug, title: p.title, teamName: p.teamName, description: p.description,
          category: typeof p.category === 'string' ? p.category : '',
          videoUrl: media(p.videoUrl), posterUrl: media(p.posterUrl),
          updatedAt: typeof p.updatedAt === 'string' && Number.isFinite(Date.parse(p.updatedAt)) ? p.updatedAt : '',
        };
      });
      const data = { projects, nextCursor: typeof page.nextCursor === 'string' ? page.nextCursor : null };
      // Cache only the public allowlisted response; cap memory on long-lived servers.
      if (cache.size >= 200) cache.delete(cache.keys().next().value!);
      cache.set(key, { expires: now() + (options.cacheMs ?? 60_000), data });
      return Response.json(data, { headers });
    } catch {
      return error(502, 'UPSTREAM_UNAVAILABLE');
    } finally {
      clearTimeout(timer);
    }
    })();
    pending.set(key, work);
    try { return (await work).clone(); }
    finally { pending.delete(key); }
  };
}

export const handleNestProjects = createNestProjectsHandler();
