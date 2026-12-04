import type { IncomingMessage, ServerResponse } from 'node:http';
import { createMascotScriptHandler } from './mascotScript.js';

const MAX_BODY_BYTES = 64 * 1024;

function readBody(request: IncomingMessage, signal: AbortSignal): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    const onData = (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        cleanup();
        reject(new Error('TOO_LARGE'));
        return;
      }
      chunks.push(chunk);
    };
    const onEnd = () => {
      cleanup();
      resolve(Buffer.concat(chunks));
    };
    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };
    const onAbort = () => {
      cleanup();
      reject(new Error('ABORTED'));
    };
    const cleanup = () => {
      request.off('data', onData);
      request.off('end', onEnd);
      request.off('error', onError);
      signal.removeEventListener('abort', onAbort);
    };
    request.on('data', onData);
    request.on('end', onEnd);
    request.on('error', onError);
    signal.addEventListener('abort', onAbort);
  });
}

export function mascotScriptMiddleware(env: Record<string, string | undefined>) {
  const handle = createMascotScriptHandler({ env });
  return async (request: IncomingMessage, response: ServerResponse) => {
    const controller = new AbortController();
    const abort = () => { if (!response.writableEnded) controller.abort(); };
    response.on('close', abort);
    try {
      const host = request.headers.host ?? '127.0.0.1';
      const queryIdx = request.url?.indexOf('?') ?? -1;
      const query = queryIdx >= 0 ? request.url!.slice(queryIdx) : '';
      const headers = new Headers();
      for (const [key, value] of Object.entries(request.headers)) {
        if (Array.isArray(value)) value.forEach((part) => headers.append(key, part));
        else if (value !== undefined) headers.set(key, value);
      }

      let body: Uint8Array | undefined;
      if (request.method === 'PUT' || request.method === 'POST' || request.method === 'PATCH') {
        try {
          const buf = await readBody(request, controller.signal);
          body = new Uint8Array(buf);
        } catch (err) {
          if (err instanceof Error && err.message === 'TOO_LARGE') {
            response.statusCode = 413;
            response.setHeader('Content-Type', 'application/json; charset=utf-8');
            response.end(JSON.stringify({ error: { code: 'TOO_LARGE' } }));
            return;
          }
          throw err;
        }
      }

      const result = await handle(new Request(`http://${host}/api/mascot-script${query}`, {
        method: request.method,
        headers,
        body: body as BodyInit | undefined,
        signal: controller.signal,
      }));
      response.statusCode = result.status;
      result.headers.forEach((value, key) => response.setHeader(key, value));
      response.end(await result.text());
    } catch {
      if (!response.destroyed) { response.statusCode = 500; response.end(); }
    } finally {
      response.removeListener('close', abort);
    }
  };
}
