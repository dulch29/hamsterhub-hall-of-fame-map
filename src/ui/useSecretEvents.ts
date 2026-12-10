import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MAP_EVENTS } from "../scene/events/eventRegistry";
import type { MapEventId } from "../scene/events/types";

export const SECRETS_STORAGE_KEY = "hamsterhub:secrets:v1";
const VALID_SECRET_IDS = new Set<string>(MAP_EVENTS.map((event) => event.id));

export function parseStoredSecretIds(raw: string | null): MapEventId[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<MapEventId>();
    const result: MapEventId[] = [];
    for (const item of parsed) {
      if (typeof item === "string" && VALID_SECRET_IDS.has(item)) {
        const id = item as MapEventId;
        if (!seen.has(id)) {
          seen.add(id);
          result.push(id);
        }
      }
    }
    return result;
  } catch {
    return [];
  }
}

export function addSecretId(
  current: readonly MapEventId[],
  id: MapEventId,
): { next: MapEventId[]; isNew: boolean } {
  if (!VALID_SECRET_IDS.has(id) || current.includes(id)) {
    return { next: [...current], isNew: false };
  }
  return { next: [...current, id], isNew: true };
}

function readStoredSecrets(): MapEventId[] {
  if (typeof localStorage === "undefined") return [];
  try {
    return parseStoredSecretIds(localStorage.getItem(SECRETS_STORAGE_KEY));
  } catch {
    return [];
  }
}

function writeStoredSecrets(ids: readonly MapEventId[]) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(SECRETS_STORAGE_KEY, JSON.stringify(ids));
  } catch {}
}

export interface SecretDiscoveryToast {
  readonly id: MapEventId;
  readonly count: number;
  readonly total: number;
  readonly seq: number;
}

export function useSecretEvents() {
  const [discoveredIds, setDiscoveredIds] = useState<MapEventId[]>(() => readStoredSecrets());
  const [recentDiscovery, setRecentDiscovery] = useState<SecretDiscoveryToast | null>(null);
  const discoveredRef = useRef<MapEventId[]>(discoveredIds);
  discoveredRef.current = discoveredIds;
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const totalCount = MAP_EVENTS.length;
  const discoveredSet = useMemo(() => new Set<MapEventId>(discoveredIds), [discoveredIds]);

  const markDiscovered = useCallback(
    (id: MapEventId): boolean => {
      const { next, isNew } = addSecretId(discoveredRef.current, id);
      if (!isNew) return false;
      discoveredRef.current = next;
      setDiscoveredIds(next);
      writeStoredSecrets(next);

      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setRecentDiscovery((prev) => ({
        id,
        count: next.length,
        total: totalCount,
        seq: (prev?.seq ?? 0) + 1,
      }));
      toastTimerRef.current = window.setTimeout(() => {
        setRecentDiscovery(null);
        toastTimerRef.current = null;
      }, 3600);
      return true;
    },
    [totalCount],
  );

  return {
    discoveredIds,
    discoveredSet,
    discoveredCount: discoveredIds.length,
    totalCount,
    allDiscovered: discoveredIds.length >= totalCount,
    recentDiscovery,
    markDiscovered,
  };
}
