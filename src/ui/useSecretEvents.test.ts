import assert from "node:assert/strict";
import test from "node:test";
import { addSecretId, parseStoredSecretIds } from "./useSecretEvents";

test("parseStoredSecretIds filters invalid entries, handles corrupt JSON, and deduplicates", () => {
  assert.deepEqual(parseStoredSecretIds(null), []);
  assert.deepEqual(parseStoredSecretIds("not-json"), []);
  assert.deepEqual(parseStoredSecretIds("{}"), []);
  assert.deepEqual(
    parseStoredSecretIds(
      JSON.stringify(["trip-ora-car", "unknown-id", 42, "trip-ora-car", "escape-rolling"]),
    ),
    ["trip-ora-car", "escape-rolling"],
  );
});

test("addSecretId reports isNew only on first discovery and preserves existing order", () => {
  const first = addSecretId([], "re-slash-katana");
  assert.equal(first.isNew, true);
  assert.deepEqual(first.next, ["re-slash-katana"]);

  const duplicate = addSecretId(first.next, "re-slash-katana");
  assert.equal(duplicate.isNew, false);
  assert.deepEqual(duplicate.next, ["re-slash-katana"]);

  const second = addSecretId(first.next, "project-none-x");
  assert.equal(second.isNew, true);
  assert.deepEqual(second.next, ["re-slash-katana", "project-none-x"]);
});
