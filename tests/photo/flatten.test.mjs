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

test("a whole sheet is flattened and its rows are found", async () => {
  const { clean } = await straighten(await photo(GOOD));
  const m = await sharp(clean).metadata(); same([m.width, m.height], [FLAT_W, FLAT_H]);
  const rows = await findRows(clean, table(ROWS).coordinates);
  is(rows.length, 4);
  rows.forEach((r, i) => assert(Math.abs(r.top - (460 + i * 100)) < 12, String(r.top)));
  assert((await sharp(await upsideDown(clean, rows, table(ROWS).coordinates)).metadata()).height > 400);
});

test("a cut-off, sideways, tiny or missing sheet means a retake", async () => {
  await Promise.all([
    assert.rejects(photo([[200, -80], [1600, -40], [1580, 2200], [180, 2170]]).then(straighten), retake("page_not_whole")),
    assert.rejects(photo([[100, 500], [1700, 500], [1700, 1600], [100, 1600]]).then(straighten), retake("page_sideways")),
    assert.rejects(photo([[500, 500], [1350, 500], [1350, 1750], [500, 1750]]).then(straighten), retake("too_far")),
    assert.rejects(straighten(Buffer.from("not a photo")), retake("not_a_photo")),
  ]);
});
