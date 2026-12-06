import assert from "node:assert/strict";
import test from "node:test";
import type { MascotPromoItem } from "../mascot/mascotScript";
import {
  INITIAL_PROMO_CURSOR,
  selectNextPromoPresentation,
} from "./useMascotPromos";

function makePromo(overrides: Partial<MascotPromoItem> = {}): MascotPromoItem {
  return {
    id: "promo-1",
    name: "AI Kickstarter Camp 3",
    category: "ค่าย",
    enabled: true,
    ctaLabel: "ดูรายละเอียดค่าย",
    linkUrl: "https://www.hamsterhub.co/camp",
    expiresAt: "2026-12-20T23:59:00+07:00",
    pose: "point",
    messageOrder: "sequential",
    messages: [
      { id: "m1", text: "ข้อความที่ 1", pose: "point" },
      { id: "m2", text: "ข้อความที่ 2", pose: "jump" },
    ],
    ...overrides,
  };
}

const NOW = Date.parse("2026-12-06T12:00:00+07:00");

test("selectNextPromoPresentation skips disabled and expired events", () => {
  const items: MascotPromoItem[] = [
    makePromo({ id: "expired", expiresAt: "2026-12-01T00:00:00+07:00" }),
    makePromo({ id: "disabled", enabled: false }),
    makePromo({ id: "live", name: "Active Camp" }),
  ];

  const first = selectNextPromoPresentation(items, INITIAL_PROMO_CURSOR, "sequential", NOW);
  assert.ok(first);
  assert.equal(first.presentation.item.id, "live");
  assert.equal(first.presentation.message?.id, "m1");
  assert.equal(first.presentation.pose, "point");

  // All expired -> returns null.
  const none = selectNextPromoPresentation(
    [makePromo({ id: "expired", expiresAt: "2026-12-01T00:00:00+07:00" })],
    INITIAL_PROMO_CURSOR,
    "sequential",
    NOW,
  );
  assert.equal(none, null);
});

test("selectNextPromoPresentation rotates events and per-event message variations sequentially", () => {
  const items: MascotPromoItem[] = [
    makePromo({ id: "p1", name: "Camp 1" }),
    makePromo({
      id: "p2",
      name: "Course 2",
      pose: "talk",
      messages: [
        { id: "a1", text: "คอร์ส 2 ประโยค 1", pose: "auto" },
        { id: "a2", text: "คอร์ส 2 ประโยค 2", pose: "curious" },
      ],
    }),
  ];

  const r1 = selectNextPromoPresentation(items, INITIAL_PROMO_CURSOR, "sequential", NOW)!;
  assert.equal(r1.presentation.item.id, "p1");
  assert.equal(r1.presentation.message?.id, "m1");

  const r2 = selectNextPromoPresentation(items, r1.nextCursor, "sequential", NOW)!;
  assert.equal(r2.presentation.item.id, "p2");
  assert.equal(r2.presentation.message?.id, "a1");
  assert.equal(r2.presentation.pose, "talk");

  const r3 = selectNextPromoPresentation(items, r2.nextCursor, "sequential", NOW)!;
  assert.equal(r3.presentation.item.id, "p1");
  assert.equal(r3.presentation.message?.id, "m2");
  assert.equal(r3.presentation.pose, "jump");

  const r4 = selectNextPromoPresentation(items, r3.nextCursor, "sequential", NOW)!;
  assert.equal(r4.presentation.item.id, "p2");
  assert.equal(r4.presentation.message?.id, "a2");
  assert.equal(r4.presentation.pose, "curious");
});

test("selectNextPromoPresentation avoids immediate repeats in random mode", () => {
  const items: MascotPromoItem[] = [
    makePromo({ id: "p1", messageOrder: "random" }),
    makePromo({ id: "p2", messageOrder: "random" }),
  ];

  const r1 = selectNextPromoPresentation(items, INITIAL_PROMO_CURSOR, "random", NOW, () => 0)!;
  assert.equal(r1.presentation.item.id, "p1");

  // Even with rng returning 0 again, p1 is excluded so p2 is chosen.
  const r2 = selectNextPromoPresentation(items, r1.nextCursor, "random", NOW, () => 0)!;
  assert.equal(r2.presentation.item.id, "p2");
});

test("selectNextPromoPresentation supports card-only promo with empty messages", () => {
  const items: MascotPromoItem[] = [
    makePromo({ id: "card-only", messages: [], pose: "auto" }),
  ];
  const result = selectNextPromoPresentation(items, INITIAL_PROMO_CURSOR, "sequential", NOW);
  assert.ok(result);
  assert.equal(result.presentation.message, null);
  assert.equal(result.presentation.pose, "point");
});
