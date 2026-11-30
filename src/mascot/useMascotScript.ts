import { useEffect, useState } from "react";
import {
  DEFAULT_MASCOT_SCRIPT,
  normalizeMascotScript,
  type MascotScript,
} from "./mascotScript";

export const MASCOT_DRAFT_STORAGE_KEY = "hamster-studio-draft";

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

export function useMascotScript(): MascotScript {
  const [script, setScript] = useState<MascotScript>(
    () => readDraftScript() ?? DEFAULT_MASCOT_SCRIPT,
  );

  useEffect(() => {
    const draft = readDraftScript();
    if (draft) {
      setScript(draft);
      return;
    }

    let active = true;
    const controller = new AbortController();

    void fetch("/mascot-script.json", {
      cache: "no-cache",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        const json: unknown = await response.json();
        if (!active) return;
        setScript(normalizeMascotScript(json).script);
      })
      .catch(() => {
        // Keep DEFAULT_MASCOT_SCRIPT when offline or missing.
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  return script;
}
