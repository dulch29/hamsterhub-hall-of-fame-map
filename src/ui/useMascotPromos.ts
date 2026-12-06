import { useCallback, useEffect, useRef, useState } from "react";
import {
  getActivePromoMessages,
  isPromoActive,
  resolvePromoPose,
  type MascotPromoItem,
  type MascotPromoMessage,
  type MascotPromoOrder,
  type MascotPromosConfig,
} from "../mascot/mascotScript.js";
import type { MascotPose } from "./mascotSprites.js";

export type ActivePromoPresentation = {
  item: MascotPromoItem;
  message: MascotPromoMessage | null;
  pose: MascotPose;
  key: string;
};

export type PromoCursorState = {
  lastEventId: string | null;
  lastMessageIdByEventId: Record<string, string>;
  sequence: number;
};

export const INITIAL_PROMO_CURSOR: PromoCursorState = {
  lastEventId: null,
  lastMessageIdByEventId: {},
  sequence: 0,
};

function pickSequential<T extends { id: string }>(
  list: readonly T[],
  lastId: string | null | undefined,
): T {
  if (!lastId || list.length <= 1) return list[0]!;
  const prevIdx = list.findIndex((entry) => entry.id === lastId);
  if (prevIdx === -1) return list[0]!;
  return list[(prevIdx + 1) % list.length]!;
}

function pickRandom<T extends { id: string }>(
  list: readonly T[],
  lastId: string | null | undefined,
  rng: () => number,
): T {
  if (list.length <= 1) return list[0]!;
  const candidates = lastId ? list.filter((entry) => entry.id !== lastId) : list;
  const pool = candidates.length > 0 ? candidates : list;
  const idx = Math.floor(rng() * pool.length) % pool.length;
  return pool[idx]!;
}

export function selectNextPromoPresentation(
  items: readonly MascotPromoItem[],
  cursor: PromoCursorState = INITIAL_PROMO_CURSOR,
  eventOrder: MascotPromoOrder = "sequential",
  nowMs: number = Date.now(),
  rng: () => number = Math.random,
): { presentation: ActivePromoPresentation; nextCursor: PromoCursorState } | null {
  const activeItems = items.filter((item) => isPromoActive(item, nowMs));
  if (activeItems.length === 0) return null;

  const chosenItem =
    eventOrder === "random"
      ? pickRandom(activeItems, cursor.lastEventId, rng)
      : pickSequential(activeItems, cursor.lastEventId);

  const activeMessages = getActivePromoMessages(chosenItem);
  let chosenMessage: MascotPromoMessage | null = null;
  const nextMessageIdByEventId = { ...cursor.lastMessageIdByEventId };

  if (activeMessages.length > 0) {
    const prevMsgId = cursor.lastMessageIdByEventId[chosenItem.id];
    chosenMessage =
      chosenItem.messageOrder === "random"
        ? pickRandom(activeMessages, prevMsgId, rng)
        : pickSequential(activeMessages, prevMsgId);
    nextMessageIdByEventId[chosenItem.id] = chosenMessage.id;
  }

  const nextSequence = cursor.sequence + 1;
  const pose = resolvePromoPose(chosenItem, chosenMessage);
  const key = `${chosenItem.id}:${chosenMessage?.id ?? "card"}:${nextSequence}`;

  return {
    presentation: {
      item: chosenItem,
      message: chosenMessage,
      pose,
      key,
    },
    nextCursor: {
      lastEventId: chosenItem.id,
      lastMessageIdByEventId: nextMessageIdByEventId,
      sequence: nextSequence,
    },
  };
}

export function useMascotPromos(options: {
  promos: MascotPromosConfig;
  eligible: boolean;
  immediate?: boolean;
  rng?: () => number;
}): {
  activePromo: ActivePromoPresentation | null;
  dismiss: () => void;
  setInteracting: (interacting: boolean) => void;
} {
  const { promos, eligible, immediate = false, rng } = options;
  const [activePromo, setActivePromo] = useState<ActivePromoPresentation | null>(null);
  const [interacting, setInteracting] = useState(false);
  const cursorRef = useRef<PromoCursorState>(INITIAL_PROMO_CURSOR);
  const hasShownOnceRef = useRef(false);
  const rngRef = useRef(rng);
  rngRef.current = rng;

  // Clear immediately when user opens a province, opens chat, drags, or pauses/hides tab.
  useEffect(() => {
    if (!eligible || !promos.enabled) {
      setActivePromo(null);
      setInteracting(false);
    }
  }, [eligible, promos.enabled]);

  // Schedule next promo when eligible and no promo is currently displayed.
  useEffect(() => {
    if (!eligible || !promos.enabled || activePromo) return;

    const delayMs =
      !hasShownOnceRef.current
        ? (immediate ? 0 : promos.startAfterIntroSeconds * 1000)
        : promos.intervalSeconds * 1000;

    const timer = window.setTimeout(() => {
      const result = selectNextPromoPresentation(
        promos.items,
        cursorRef.current,
        promos.order,
        Date.now(),
        rngRef.current ?? Math.random,
      );
      if (!result) return;
      cursorRef.current = result.nextCursor;
      hasShownOnceRef.current = true;
      setActivePromo(result.presentation);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [
    eligible,
    promos.enabled,
    promos.items,
    promos.order,
    promos.startAfterIntroSeconds,
    promos.intervalSeconds,
    activePromo,
    immediate,
  ]);

  // Auto-hide active promo after displaySeconds unless the user is hovering or focusing it.
  useEffect(() => {
    if (!activePromo || interacting) return;
    const timer = window.setTimeout(() => {
      setActivePromo(null);
    }, promos.displaySeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [activePromo, interacting, promos.displaySeconds]);

  const dismiss = useCallback(() => {
    setInteracting(false);
    setActivePromo(null);
  }, []);

  return { activePromo, dismiss, setInteracting };
}
