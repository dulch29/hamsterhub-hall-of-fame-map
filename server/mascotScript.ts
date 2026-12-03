import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { MongoClient } from 'mongodb';
import {
  DEFAULT_MASCOT_SCRIPT,
  normalizeMascotScript,
  type MascotScript,
} from '../src/mascot/mascotScript.js';

const MAX_BODY_BYTES = 64 * 1024;
const DEFAULT_CACHE_TTL_MS = 5 * 60_000;
const DEFAULT_DB_NAME = 'hamsterhub_map';
const DEFAULT_COLLECTION_NAME = 'mascot_scripts';
const CDN_CACHE_CONTROL = 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600';

const noStoreHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

const error = (status: number, code: string, extra?: Record<string, unknown>) =>
  Response.json({ error: { code, ...extra } }, { status, headers: noStoreHeaders });

export type MascotScriptStore = {
  read(): Promise<{ script: MascotScript; sha: string } | null>;
  write(script: MascotScript, expectedSha: string, nextSha: string): Promise<'ok' | 'conflict'>;
};

type MascotScriptDoc = {
  _id: string;
  script: unknown;
  revision: string;
  updatedAt: Date;
};

const clientPromises = new Map<string, Promise<MongoClient>>();

function getMongoClient(uri: string): Promise<MongoClient> {
  const existing = clientPromises.get(uri);
  if (existing) return existing;

  const client = new MongoClient(uri, {
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 5000,
  });
  const promise = client.connect().catch((err) => {
    clientPromises.delete(uri);
    throw err;
  });
  clientPromises.set(uri, promise);
  return promise;
}

export function createMongoMascotStore(
  uri: string,
  dbName = DEFAULT_DB_NAME,
  collectionName = DEFAULT_COLLECTION_NAME,
): MascotScriptStore {
  const getCollection = async () => {
    const client = await getMongoClient(uri);
    return client.db(dbName).collection<MascotScriptDoc>(collectionName);
  };

  return {
    async read() {
      const col = await getCollection();
      const doc = await col.findOne({ _id: 'default' });
      if (!doc) return null;
      const { script } = normalizeMascotScript(doc.script);
      const sha = typeof doc.revision === 'string' && doc.revision.trim() ? doc.revision : 'initial';
      return { script, sha };
    },

    async write(script, expectedSha, nextSha) {
      const col = await getCollection();
      if (expectedSha === 'initial') {
        try {
          await col.insertOne({
            _id: 'default',
            script,
            revision: nextSha,
            updatedAt: new Date(),
          });
          return 'ok';
        } catch (err) {
          if (err && typeof err === 'object' && 'code' in err && err.code === 11000) {
            return 'conflict';
          }
          throw err;
        }
      }

      const result = await col.updateOne(
        { _id: 'default', revision: expectedSha },
        { $set: { script, revision: nextSha, updatedAt: new Date() } },
      );
      return result.matchedCount === 0 ? 'conflict' : 'ok';
    },
  };
}

function sha256Digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function passwordsMatch(expected: string, actual: string): boolean {
  return timingSafeEqual(sha256Digest(expected), sha256Digest(actual));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createMascotScriptHandler(options: {
  store?: MascotScriptStore;
  env?: Record<string, string | undefined>;
  cacheTtlMs?: number;
  authDelayMs?: number;
} = {}) {
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  let cache: { script: MascotScript; sha: string; expiresAt: number } | null = null;
  let inflightRead: Promise<{ script: MascotScript; sha: string }> | null = null;

  const resolveStore = (env: Record<string, string | undefined>): MascotScriptStore | null => {
    if (options.store) return options.store;
    const uri = env.MONGODB_URI?.trim() || '';
    if (!uri) return null;
    const dbName = env.MONGODB_DB?.trim() || DEFAULT_DB_NAME;
    const collectionName = env.MONGODB_COLLECTION?.trim() || DEFAULT_COLLECTION_NAME;
    return createMongoMascotStore(uri, dbName, collectionName);
  };

  return async (request: Request): Promise<Response> => {
    if (!['GET', 'PUT'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { ...noStoreHeaders, Allow: 'GET, PUT' } });
    }
    if (request.headers.get('sec-fetch-site') === 'cross-site') {
      return error(403, 'ORIGIN');
    }

    const env = options.env ?? process.env;
    const store = resolveStore(env);
    if (!store) {
      return error(503, 'NOT_CONFIGURED');
    }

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

      const loadFromStore = async (): Promise<{ script: MascotScript; sha: string }> => {
        const stored = await store.read();
        if (!stored) {
          return { script: DEFAULT_MASCOT_SCRIPT, sha: 'initial' };
        }
        return {
          script: normalizeMascotScript(stored.script).script,
          sha: stored.sha,
        };
      };

      try {
        let result: { script: MascotScript; sha: string };
        if (!fresh) {
          if (!inflightRead) {
            inflightRead = loadFromStore().finally(() => {
              inflightRead = null;
            });
          }
          result = await inflightRead;
        } else {
          result = await loadFromStore();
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

    const password = env.STUDIO_PASSWORD ?? '';
    if (!password) {
      return error(503, 'NOT_CONFIGURED');
    }

    if (!passwordsMatch(password, body.password)) {
      await delay(options.authDelayMs ?? 400);
      return error(401, 'UNAUTHORIZED');
    }

    const { script, errors } = normalizeMascotScript(body.script);
    if (errors.length > 0) {
      return error(400, 'INVALID', { details: errors });
    }

    const nextSha = randomUUID();
    try {
      const status = await store.write(script, body.sha.trim(), nextSha);
      if (status === 'conflict') {
        cache = null;
        return error(409, 'CONFLICT');
      }
      cache = {
        script,
        sha: nextSha,
        expiresAt: Date.now() + cacheTtlMs,
      };
      return Response.json({ sha: nextSha }, { status: 200, headers: noStoreHeaders });
    } catch {
      return error(502, 'UPSTREAM');
    }
  };
}

export const handleMascotScript = createMascotScriptHandler();
