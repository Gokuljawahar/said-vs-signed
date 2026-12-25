// Photos are drawn here and Sarvam is replaced by a stand-in, so these use no credits.
import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { FLAT_H, FLAT_W, straighten } from "../../src/straighten.mjs";
import { findRows, upsideDown } from "../../src/table-rows.mjs";
import { agree, readPhoto } from "../../src/read-photo.mjs";
import { readImage } from "../../src/document-reader.mjs";

import { GOOD, page, photo, PRINT, reader, retake, reversed, ROWS, table } from "./draw.mjs";

const is = assert.equal, same = assert.deepEqual;

test("readings that differ, or a page that isn't our sample, are refused", async () => {
  const good = await photo(GOOD);
  const shifted = ROWS.map(([l], i) => [l, ROWS[i + 1]?.[1] ?? "x"]);
  await assert.rejects(readPhoto(good, { read: reader(page(shifted), reversed) }), retake("rows_unclear"));
  await assert.rejects(readPhoto(good, { read: reader(page(ROWS.slice(1))) }), retake("rows_unclear")); // printed rows and read rows differ
  await assert.rejects(readPhoto(good, { read: reader(page(ROWS, "A real policy")) }), retake("not_our_sample"));
});
