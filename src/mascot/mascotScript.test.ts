import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  DEFAULT_MASCOT_PROMOS,
  DEFAULT_MASCOT_SCRIPT,
  MASCOT_PROMO_CTA_MAX_LENGTH,
  MASCOT_TEXT_MAX_LENGTH,
  createEmptyPromoItem,
  isPromoActive,
  isPromoExpired,
  isValidPromoLinkUrl,
  normalizeMascotScript,
  renderMascotText,
  resolvePromoPose,
  splitEmphasis,
  stripEmphasis,
} from "./mascotScript";

test("DEFAULT_MASCOT_SCRIPT round-trips through normalizeMascotScript without errors", () => {
  const result = normalizeMascotScript(DEFAULT_MASCOT_SCRIPT);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.script, DEFAULT_MASCOT_SCRIPT);
});

test("normalizeMascotScript handles invalid pose, long text, unknown keys, and partial input", () => {
  const longText = "ก".repeat(MASCOT_TEXT_MAX_LENGTH + 20);
  const result = normalizeMascotScript({
    version: 99,
    events: {
      intro: { text: `  ${longText}\r\n  `, pose: "backflip" },
      drag: { text: "should be stripped", pose: "jump" },
      unknownEvent: { text: "ignored", pose: "talk" },
    },
  });

  assert.equal(result.errors.length, 2);
  assert.equal(result.script.version, 1);
  assert.equal(result.script.events.intro.text.length, MASCOT_TEXT_MAX_LENGTH);
  assert.equal(result.script.events.intro.pose, "auto");
  assert.equal(result.script.events.drag.text, "");
  assert.equal(result.script.events.drag.pose, "jump");
  assert.equal("unknownEvent" in result.script.events, false);
  assert.deepEqual(result.script.events.province, DEFAULT_MASCOT_SCRIPT.events.province);
  assert.deepEqual(result.script.promos, DEFAULT_MASCOT_PROMOS);
});

test("normalizeMascotScript falls back to defaults on garbage input", () => {
  assert.deepEqual(normalizeMascotScript(null).script, DEFAULT_MASCOT_SCRIPT);
  assert.deepEqual(normalizeMascotScript("bad").script, DEFAULT_MASCOT_SCRIPT);
  assert.deepEqual(normalizeMascotScript([]).script, DEFAULT_MASCOT_SCRIPT);
});

test("normalizeMascotScript supports unlimited promos, categories, ctaLabel, multiple messages, and legacy text migration", () => {
  const items = Array.from({ length: 7 }, (_, i) => ({
    id: `camp-${i + 1}`,
    name: `Camp ${i + 1}`,
    category: i % 2 === 0 ? "ค่าย" : "คอร์สเรียน",
    enabled: true,
    ctaLabel: `สมัคร Camp ${i + 1}`,
    linkUrl: "https://www.hamsterhub.co/camps",
    expiresAt: "2027-01-01T00:00:00+07:00",
    pose: "point",
    messageOrder: i % 2 === 0 ? "sequential" : "random",
    messages: [
      { id: "m1", text: `ข้อความที่ 1 ของค่าย ${i + 1}`, pose: "talk" },
      { id: "m2", text: `ข้อความที่ 2 ของค่าย ${i + 1}`, pose: "jump" },
    ],
  }));
  const legacyItem = {
    id: "legacy-1",
    name: "Legacy Event",
    category: "กิจกรรม",
    text: "ข้อความเดิมแบบเดี่ยว",
  };

  const result = normalizeMascotScript({
    version: 1,
    events: DEFAULT_MASCOT_SCRIPT.events,
    promos: {
      enabled: true,
      startAfterIntroSeconds: 3,
      intervalSeconds: 20,
      displaySeconds: 12,
      order: "random",
      items: [...items, legacyItem],
    },
  });

  assert.deepEqual(result.errors, []);
  assert.equal(result.script.promos.items.length, 8);
  assert.equal(result.script.promos.startAfterIntroSeconds, 3);
  assert.equal(result.script.promos.order, "random");
  assert.equal(result.script.promos.items[0]?.ctaLabel, "สมัคร Camp 1");
  assert.deepEqual(result.script.promos.items[7]?.messages, [
    { id: "msg-1", text: "ข้อความเดิมแบบเดี่ยว", pose: "auto" },
  ]);
});

test("normalizeMascotScript rejects unsafe promo linkUrl, long ctaLabel, and invalid expiresAt", () => {
  const result = normalizeMascotScript({
    version: 1,
    events: DEFAULT_MASCOT_SCRIPT.events,
    promos: {
      enabled: true,
      startAfterIntroSeconds: 99,
      intervalSeconds: 1,
      displaySeconds: 100,
      order: "weird",
      items: [
        {
          id: "bad-1",
          name: "Bad Promo",
          category: "ค่าย",
          enabled: true,
          ctaLabel: "ก".repeat(MASCOT_PROMO_CTA_MAX_LENGTH + 10),
          linkUrl: "javascript:alert(1)",
          expiresAt: "not-a-date",
          pose: "point",
          messages: [{ id: "m1", text: "Hello", pose: "auto" }],
        },
        {
          id: "bad-2",
          name: "Bad HTTP",
          category: "คอร์สเรียน",
          enabled: true,
          linkUrl: "http://insecure.example.com",
          expiresAt: null,
          pose: "auto",
          messages: [],
        },
      ],
    },
  });

  assert.ok(result.errors.some((e) => e.includes("ctaLabel")));
  assert.ok(result.errors.some((e) => e.includes("linkUrl")));
  assert.ok(result.errors.some((e) => e.includes("expiresAt")));
  assert.equal(result.script.promos.items[0]?.ctaLabel.length, MASCOT_PROMO_CTA_MAX_LENGTH);
  assert.equal(result.script.promos.items[0]?.linkUrl, "");
  assert.equal(result.script.promos.items[0]?.expiresAt, null);
  assert.equal(result.script.promos.items[1]?.linkUrl, "");
  assert.equal(result.script.promos.startAfterIntroSeconds, 30);
  assert.equal(result.script.promos.intervalSeconds, 5);
  assert.equal(result.script.promos.displaySeconds, 30);
});

test("isValidPromoLinkUrl accepts empty or https URLs and rejects unsafe schemes", () => {
  assert.equal(isValidPromoLinkUrl(""), true);
  assert.equal(isValidPromoLinkUrl("https://hamsterhub.co/camp"), true);
  assert.equal(isValidPromoLinkUrl("http://hamsterhub.co/camp"), false);
  assert.equal(isValidPromoLinkUrl("javascript:alert(1)"), false);
  assert.equal(isValidPromoLinkUrl("https://user:pass@hamsterhub.co/camp"), false);
});

test("isPromoExpired, isPromoActive, and resolvePromoPose evaluate correctly", () => {
  const base = createEmptyPromoItem("ค่าย");
  const now = Date.parse("2026-12-06T12:00:00+07:00");

  assert.equal(isPromoExpired({ expiresAt: null }, now), false);
  assert.equal(isPromoExpired({ expiresAt: "2026-12-13T23:59:00+07:00" }, now), false);
  assert.equal(isPromoExpired({ expiresAt: "2026-12-05T23:59:00+07:00" }, now), true);

  assert.equal(isPromoActive({ ...base, expiresAt: "2026-12-13T23:59:00+07:00" }, now), true);
  assert.equal(isPromoActive({ ...base, expiresAt: "2026-12-01T00:00:00+07:00" }, now), false);
  assert.equal(isPromoActive({ ...base, enabled: false }, now), false);
  assert.equal(isPromoActive({ ...base, name: "", messages: [] }, now), false);
  assert.equal(isPromoActive({ ...base, name: "AI Camp", messages: [] }, now), true);

  assert.equal(resolvePromoPose({ pose: "auto" }, { pose: "auto" }), "point");
  assert.equal(resolvePromoPose({ pose: "jump" }, { pose: "auto" }), "jump");
  assert.equal(resolvePromoPose({ pose: "jump" }, { pose: "curious" }), "curious");
});

test("renderMascotText replaces known variables and preserves unknown placeholders", () => {
  const out = renderMascotText("{province} มี {count} คน และ {unknown}", {
    province: "เชียงใหม่",
    count: 5,
  });
  assert.equal(out, "เชียงใหม่ มี 5 คน และ {unknown}");
});

test("splitEmphasis and stripEmphasis handle strong markers and unbalanced markers", () => {
  assert.deepEqual(splitEmphasis("หวัดดี! **Hamster**\nต่อ"), [
    { text: "หวัดดี! ", strong: false },
    { text: "Hamster", strong: true },
    { text: "\nต่อ", strong: false },
  ]);
  assert.equal(stripEmphasis("หวัดดี! **Hamster**"), "หวัดดี! Hamster");
  assert.deepEqual(splitEmphasis("ไม่ปิด **ข้อความ"), [
    { text: "ไม่ปิด **ข้อความ", strong: false },
  ]);
});

test("public/mascot-script.json is valid and normalizes without errors", () => {
  const fileUrl = new URL("../../public/mascot-script.json", import.meta.url);
  const raw = readFileSync(fileUrl, "utf8");
  const parsed: unknown = JSON.parse(raw);
  const { script, errors } = normalizeMascotScript(parsed);
  assert.deepEqual(errors, []);
  assert.equal(script.version, 1);
  assert.ok(script.events.intro.text.length > 0);
  assert.ok(script.promos.items.length >= 1);
  assert.equal(script.promos.items[0]?.name, "AI Kickstarter Camp 3");
});
