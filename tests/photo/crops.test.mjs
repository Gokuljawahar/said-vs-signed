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

test("a blurred photo means a retake", async () => {
  await assert.rejects(straighten(await sharp(await photo(GOOD)).blur(7).jpeg().toBuffer()), retake("blurred"));
});

test("a photo becomes typed lines with crops only when both readings agree", async () => {
  const good = await photo(GOOD);
  const p = await readPhoto(good, { read: reader(page(ROWS), reversed) });
  is(p.page, 2);
  same(p.lines.filter((l) => l.field).map((l) => [l.field, l.read]), [["policy_term", 20], ["paying_term", 10], ["premium_count", 10], ["premium", 50000]]);
  assert(p.lines.filter((l) => l.field).every((l) => l.crop.startsWith("data:image/jpeg")));
});

test("9.6: a table without printed lines means a retake", async () => {
  const blank = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="2400"><rect width="1800" height="2400" fill="#4a3526"/><polygon points="${GOOD.join(" ")}" fill="#eee"/>${PRINT}</svg>`)).jpeg().toBuffer();
  await assert.rejects(readPhoto(blank, { read: reader(page(ROWS)) }), retake("rows_unclear"));
});
