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

test("the shifted reading (December 24 evidence) is caught", () => {
  const shifted = ROWS.map(([l], i) => [l, ROWS[i + 1]?.[1] ?? ""]);
  same(agree(shifted, reversed), [false, false, false, false]);
  same(agree(ROWS, reversed), [true, true, true, true]);
});

test("a changed or cut value doesn't agree", () => {
  is(agree(ROWS, [table([...ROWS].reverse().map(([l, v]) => [l, v === "₹50,000" ? "₹80,000" : v]))])[3], false);
  is(agree([["Premium paying term", "10"]], [table([["Premium paying term", "10 years"]])])[0], false);
});

test("document reader: waits for the job, drops upload links, hides Sarvam's messages", async () => {
  const urls = [], send = async (url) => { urls.push(url.split("/job/")[1]); return new Response(JSON.stringify(url.endsWith("/parse") ? { job_id: "J" } : url.endsWith("/status") ? { status: urls.length < 3 ? "running" : "completed" } : { documents: [{ source_file: { url: "LINK" }, pages: [{ blocks: [{ text: "hi", extra: "LINK" }] }] }] })); };
  same(await readImage(Buffer.from("x"), { key: "K", send, waitMs: 1 }), [{ layout_tag: undefined, text: "hi", coordinates: undefined }]);
  same(urls, ["parse", "J/status", "J/status", "J/results"]);
  await assert.rejects(readImage(Buffer.from("x"), { key: "K", send: async () => new Response("SECRET", { status: 402 }) }), { code: "no_credits" });
});
