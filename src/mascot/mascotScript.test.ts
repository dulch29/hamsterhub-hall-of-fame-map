import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  DEFAULT_MASCOT_SCRIPT,
  MASCOT_TEXT_MAX_LENGTH,
  normalizeMascotScript,
  renderMascotText,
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
  assert.equal(result.script.events.intro.pose, "talk");
  assert.equal(result.script.events.drag.text, "");
  assert.equal(result.script.events.drag.pose, "jump");
  assert.equal("unknownEvent" in result.script.events, false);
  assert.deepEqual(result.script.events.province, DEFAULT_MASCOT_SCRIPT.events.province);
});

test("normalizeMascotScript falls back to defaults on garbage input", () => {
  assert.deepEqual(normalizeMascotScript(null).script, DEFAULT_MASCOT_SCRIPT);
  assert.deepEqual(normalizeMascotScript("bad").script, DEFAULT_MASCOT_SCRIPT);
  assert.deepEqual(normalizeMascotScript([]).script, DEFAULT_MASCOT_SCRIPT);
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

test("public/mascot-script.json matches DEFAULT_MASCOT_SCRIPT", () => {
  const fileUrl = new URL("../../public/mascot-script.json", import.meta.url);
  const raw = readFileSync(fileUrl, "utf8");
  const parsed: unknown = JSON.parse(raw);
  assert.deepEqual(parsed, DEFAULT_MASCOT_SCRIPT);
});
