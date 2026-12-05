import { fetchSheetHallOfFame } from './sheets.js';
import { createNestProjectsHandler } from './nestProjects.js';
import { mergeNestProjects, type PublicNestProject } from './mergeNestProjects.js';

const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

const error = (status: number, code: string) =>
  Response.json({ error: { code } }, { status, headers });

export function createHallOfFameHandler(options: {
  fetch?: typeof fetch;
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
} = {}) {
  const nestHandler = createNestProjectsHandler(options);
  return async (request: Request): Promise<Response> => {
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
    }
    if (request.headers.get('sec-fetch-site') === 'cross-site') {
      return error(403, 'ORIGIN');
    }
    try {
      const data = await fetchSheetHallOfFame(options);
      if (!data) return error(503, 'NOT_CONFIGURED');
      if (request.method === 'HEAD') {
        return new Response(null, { status: 200, headers });
      }
      const env = options.env ?? process.env;
      let merged = data;
      let nestStatus = 'not-configured';
      if (env.NEST_API_KEY || env.NEST_PROJECTS_TOKEN) {
        try {
          const projects: PublicNestProject[] = [];
          let cursor = '';
          const seen = new Set<string>();
          do {
            const params = new URLSearchParams({ limit: '100' });
            if (cursor) await new Promise(resolve => setTimeout(resolve, 1100));
            if (cursor) params.set('cursor', cursor);
            let response = await nestHandler(new Request(`https://local/api/nest-projects?${params}`));
            if (response.status === 429) {
              const seconds = Number(response.headers.get('retry-after') ?? '2');
              await new Promise(resolve => setTimeout(resolve, Number.isFinite(seconds) ? Math.min(5000, Math.max(1000, seconds * 1000)) : 2000));
              response = await nestHandler(new Request(`https://local/api/nest-projects?${params}`));
            }
            if (!response.ok) {
              if (projects.length) { nestStatus = 'partial'; break; }
              throw new Error('NEST_UNAVAILABLE');
            }
            const page = await response.json() as { projects: PublicNestProject[]; nextCursor: string | null };
            projects.push(...page.projects);
            cursor = page.nextCursor ?? '';
            if (cursor && seen.has(cursor)) throw new Error('REPEATED_CURSOR');
            seen.add(cursor);
            if (seen.size > 100) throw new Error('TOO_MANY_PAGES');
          } while (cursor);
          merged = mergeNestProjects(data, projects);
          if (nestStatus !== 'partial') nestStatus = 'live';
        } catch { nestStatus = 'unavailable'; }
      }
      return Response.json({ source: 'sheets', nestStatus, ...merged }, { headers });
    } catch (failure) {
      const code = failure instanceof Error && failure.message === 'INVALID_SHEET_URL'
        ? 'NOT_CONFIGURED'
        : 'SHEET_UNAVAILABLE';
      return error(code === 'NOT_CONFIGURED' ? 503 : 502, code);
    }
  };
}

export const handleHallOfFame = createHallOfFameHandler();
