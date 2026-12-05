import type { IncomingMessage, ServerResponse } from 'node:http';
import { createNestProjectsHandler } from './nestProjects.js';

export function nestProjectsMiddleware(env: Record<string, string | undefined>) {
  const handle = createNestProjectsHandler({ env });
  return async (request: IncomingMessage, response: ServerResponse) => {
    const headers = new Headers();
    for (const [key, value] of Object.entries(request.headers)) {
      if (Array.isArray(value)) value.forEach((part) => headers.append(key, part));
      else if (value !== undefined) headers.set(key, value);
    }
    const result = await handle(new Request(`http://${request.headers.host ?? '127.0.0.1'}${request.url ?? ''}`, { method: request.method, headers }));
    response.statusCode = result.status;
    result.headers.forEach((value, key) => response.setHeader(key, value));
    response.end(await result.text());
  };
}
