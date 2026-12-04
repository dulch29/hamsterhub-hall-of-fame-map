import { useEffect, useState } from "react";
import {
  DEFAULT_MASCOT_SCRIPT,
  normalizeMascotScript,
  type MascotScript,
} from "./mascotScript";

export const MASCOT_DRAFT_STORAGE_KEY = "hamster-studio-draft";
const MASCOT_SESSION_CACHE_KEY = "hamster-mascot-script-cache";
const CLIENT_CACHE_TTL_MS = 5 * 60_000;

function readDraftScript(): MascotScript | null {
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mascotDraft") !== "1") return null;
    const raw = window.localStorage.getItem(MASCOT_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return normalizeMascotScript(parsed).script;
  } catch {
    return null;
  }
}

function readSessionCache(): MascotScript | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(MASCOT_SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { script?: unknown; expiresAt?: unknown };
    if (typeof parsed.expiresAt !== "number" || Date.now() >= parsed.expiresAt) {
      return null;
    }
    return normalizeMascotScript(parsed.script).script;
  } catch {
    return null;
  }
}

function writeSessionCache(script: MascotScript): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      MASCOT_SESSION_CACHE_KEY,
      JSON.stringify({ script, expiresAt: Date.now() + CLIENT_CACHE_TTL_MS }),
    );
  } catch {
    // Ignore storage quota errors.
  }
}

export function useMascotScript(): MascotScript {
  const [script, setScript] = useState<MascotScript>(
    () => readDraftScript() ?? readSessionCache() ?? DEFAULT_MASCOT_SCRIPT,
  );

  useEffect(() => {
    const draft = readDraftScript();
    if (draft) {
      setScript(draft);
      return;
    }

    const cached = readSessionCache();
    if (cached) {
      setScript(cached);
      return;
    }

    let active = true;
    const controller = new AbortController();

    async function load() {
      try {
        const apiRes = await fetch("/api/mascot-script", {
          signal: controller.signal,
        });
        if (apiRes.ok) {
          const json = (await apiRes.json()) as { script?: unknown };
          if (!active) return;
          const normalized = normalizeMascotScript(json.script).script;
          writeSessionCache(normalized);
          setScript(normalized);
          return;
        }
      } catch {
        // Fall back to static mascot-script.json below.
      }

      if (!active || controller.signal.aborted) return;

      try {
        const staticRes = await fetch("/mascot-script.json", {
          cache: "no-cache",
          signal: controller.signal,
        });
        if (!staticRes.ok) return;
        const json: unknown = await staticRes.json();
        if (!active) return;
        const normalized = normalizeMascotScript(json).script;
        writeSessionCache(normalized);
        setScript(normalized);
      } catch {
        // Keep DEFAULT_MASCOT_SCRIPT when offline or missing.
      }
    }

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  return script;
}
