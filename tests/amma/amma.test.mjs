import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { Telling, Turns, turnsOf } from "../../src/amma/page/turns.mjs";
import { LINES } from "../../src/amma/page/lines.mjs";
import { cut, plainCut, sameWords, storyText, tidy, words } from "../../src/amma/phrases.mjs";
import { BOOKS } from "../../src/amma/books.mjs";
import { STORY, partsOf } from "../../src/amma/story.mjs";
import { makeAmma } from "../../src/amma/server.mjs";

/** plan: [milliseconds, loudness] pairs after a whisper ends. Returns what happened and when, in ms. */
function hear(plan, options) {
  const t = new Turns(options), out = [];
  let ms = 0;
  for (; ms < 1000; ms += 10) t.frame(ms / 1000, 0.002);
  t.listen();
  const zero = ms;
  for (const [n, level] of plan) for (let k = 0; k < n; k += 10, ms += 10) { const w = t.frame(ms / 1000, level); if (w) out.push([w, ms - zero]); }
  return out;
}
const names = (l) => l.map(([w]) => w);

test("silence before she speaks never ends her turn", () => assert.deepEqual(hear([[60_000, 0.002]]), []));
test("a pause after speaking ends the turn, once", () => {
  const e = hear([[3000, 0.002], [1500, 0.08], [3000, 0.002]], { pauseMs: 700 });
  assert.deepEqual(names(e), ["start", "early", "end"]);
  assert.ok(Math.abs(e[2][1] - 5200) <= 20, String(e[2][1]));
});
test("a breath in the middle does not end the turn", () => assert.deepEqual(names(hear([[1000, 0.08], [500, 0.002], [1000, 0.08], [2000, 0.002]], { pauseMs: 700 })), ["start", "early", "again", "early", "end"]));
test("the pause length is adjustable", () => {
  const plan = [[1000, 0.08], [900, 0.002], [1000, 0.08], [2000, 0.002]];
  assert.equal(names(hear(plan, { pauseMs: 700 }))[2], "end");
  assert.equal(names(hear(plan, { pauseMs: 1200 })).filter((n) => n === "end").length, 1);
});
test("a click or a cough is not a turn", () => assert.ok(!names(hear([[500, 0.002], [150, 0.2], [5000, 0.002]])).includes("end")));
test("a steady fan is not speech", () => {
  const t = new Turns(); let ms = 0; const out = [];
  for (; ms < 4000; ms += 10) t.frame(ms / 1000, 0.012);
  t.listen();
  for (; ms < 20_000; ms += 10) { const w = t.frame(ms / 1000, 0.012 + (ms % 70 ? 0 : 0.004)); if (w) out.push(w); }
  assert.deepEqual(out, []);
});

test("Document AI's own picture description is never read as story", () => {
  const story = BOOKS.ml.text[0];
  assert.equal(storyText([{ layout_tag: "image", text: "ചിത്രത്തിൽ ഒരു കൂട്ടം കുട്ടികൾ" }, { layout_tag: "paragraph", text: story }, { layout_tag: "footer", text: "Ammu's Puppy" }, { layout_tag: "paragraph", text: "12" }], BOOKS.ml.script), story.normalize("NFC"));
});
test("a phrase list that adds, drops or changes a word is refused", () => {
  const l = words("ஒரு நாள் பசு கேட்டது. பீமா தூங்கியது.");
  assert.deepEqual(cut(l, "ஒரு நாள் | பசு கேட்டது. பீமா | தூங்கியது.", "short"), ["ஒரு நாள்", "பசு கேட்டது.", "பீமா தூங்கியது."]);
  assert.equal(cut(l, "ஒரு நாள் | பசு கேட்டது. | பீமா நன்றாக தூங்கியது.", "short"), null);
  assert.equal(cut(l, "ஒரு நாள் | பசு கேட்டது.", "short"), null);
  assert.equal(cut(l, null, "short"), null);
  assert.deepEqual(cut(words("എൻറ്റെ നായ ഓടി."), "എന്റെ നായ | ഓടി.", "short"), ["എൻറ്റെ നായ ഓടി."]);
});
test("cutting by code keeps every word, in every size and both books", () => {
  for (const b of Object.values(BOOKS)) for (const s of ["short", "medium", "long"]) { const l = words(b.text.join(" ")); assert.equal(tidy(l, plainCut(l, s), s).join(" "), l.join(" ")); }
});
test("two readings that differ are noticed", () => {
  assert.equal(sameWords("ഒരു നായ.", "ഒരു നായ"), 1);
  for (const w of ["എൻറ്റെ", "എൻ്റെ", "എൻറെ"]) assert.equal(sameWords(w, "എന്റെ"), 1, w);
  assert.ok(sameWords(BOOKS.ta.text[0], BOOKS.ta.text[0].replace("மிகவும்", "கொஞ்சம்")) < 0.95);
});

const photo = () => sharp({ create: { width: 600, height: 800, channels: 3, background: "#fff" } }).jpeg().toBuffer();
async function withServer(api, limit, work) {
  const dir = pathToFileURL(mkdtempSync(join(tmpdir(), "amma-")) + "/"), s = makeAmma({ key: "abc", dir, limit, api });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const go = (p, body, key = "abc") => fetch(`http://127.0.0.1:${s.address().port}${p}`, { method: "POST", body, headers: { "x-key": key } }).then(async (r) => [r.status, await r.json()]);
  try { await work(go, dir, s); } finally { s.close(); s.closeAllConnections(); }
}
const fake = { readImage: async () => [{ layout_tag: "paragraph", text: BOOKS.ml.text.join("\n") }], markPhrases: async () => null, whisper: async () => Buffer.alloc(100), speechToText: async () => "ശങ്കർ", meaningKept: async () => 0.9 };

test("photo to phrases to meaning, and her voice is never written down", () => withServer(fake, 9, async (go, dir) => {
  const [s, p] = await go("/amma/page?lang=ml", await photo());
  assert.equal(s, 200); assert.equal(p.printed, 1);
  const [, made] = await go(`/amma/prepare?page=${p.page}&size=short`);
  assert.ok(made.phrases.length >= 10); assert.equal(made.by, "code"); assert.equal(made.text, undefined);
  const before = readdirSync(dir, { recursive: true }).length;
  assert.deepEqual((await go(`/amma/heard?page=${p.page}&size=short&i=0`, Buffer.alloc(40_000)))[1].kept, 0.9);
  assert.equal(readdirSync(dir, { recursive: true }).length, before);
}));
test("two readings that disagree ask for another photo", () => { let n = 0; return withServer({ ...fake, readImage: async () => [{ layout_tag: "paragraph", text: BOOKS.ml.text[n++ ? 1 : 0] }] }, 9, async (go) => assert.deepEqual(await go("/amma/page?lang=ml", await photo()), [422, { error: "unclear_photo" }])); });
test("the credit limit stops a request before it is sent", () => { let called = 0; return withServer({ ...fake, readImage: async () => { called++; return []; } }, 0.5, async (go) => { assert.equal((await go("/amma/page?lang=ml", await photo()))[1].error, "test_limit"); assert.equal(called, 0); }); });
test("a stranger without the link's key can't spend credits", () => withServer(fake, 9, async (go) => assert.equal((await go("/amma/ready-page?lang=ml", "", "nope"))[0], 403)));

/** plan: [milliseconds, loudness] pairs. Returns the pieces sent, the unbroken stretches and when she first spoke. */
function tellIt(plan) {
  const room = new Turns(), t = new Telling(room), pieces = [];
  let ms = 0;
  for (; ms < 1000; ms += 10) room.learnRoom(0.002);
  for (const [n, level] of plan) for (let k = 0; k < n; k += 10, ms += 10) { const p = t.frame(ms / 1000, level); if (p) pieces.push(p); }
  const last = t.finish(ms / 1000);
  return { pieces: last ? [...pieces, last] : pieces, stretches: t.stretches, first: t.first };
}
test("a storyteller's long pause never ends the picture", () => {
  const r = tellIt([[4000, 0.002], [5000, 0.08], [20_000, 0.002], [3000, 0.08], [500, 0.002]]);
  assert.equal(r.stretches.length, 2); assert.equal(r.pieces.length, 2); assert.ok(Math.abs(r.first - 5) < 0.2);
  assert.ok(r.pieces[0].to - r.pieces[0].from < 6, "a long silence isn't sent or paid for");
});
test("short breaths don't break a stretch of speech", () => assert.equal(tellIt([[3000, 0.08], [600, 0.002], [3000, 0.08], [500, 0.002]]).stretches.length, 1));
test("a telling longer than Sarvam's 30 seconds is sent in pieces, with nothing lost", () => {
  const { pieces } = tellIt([[70_000, 0.08], [500, 0.002]]);
  assert.equal(pieces.length, 3); assert.ok(pieces.every((p) => p.to - p.from < 28));
  for (let i = 1; i < pieces.length; i++) assert.ok(pieces[i].from <= pieces[i - 1].to);
});
test("silence sends nothing", () => assert.deepEqual(tellIt([[60_000, 0.002]]).pieces, []));
test("the story's parts keep every word, in order, with 1 to 3 sentences each", () => {
  const parts = partsOf(STORY.pages);
  assert.equal(parts.length, 11); assert.equal(parts.map((p) => p.text).join(" "), STORY.pages.join(" "));
  const long = partsOf(["A b. C d. E f. G h. I j. K l. M n."]);
  assert.deepEqual(long.map((p) => (p.text.match(/\./g) ?? []).length), [3, 2, 2]); assert.ok(long.every((p) => p.picture === 1));
});
test("events the story doesn't tell are dropped, and a phrase never crosses a picture", () => withServer({ ...fake, listEvents: async () => [{ part: 1, event: "true" }, { part: 2, event: "made up" }], askQuestion: async () => "?", eventsIn: async (_, e) => e.map((x) => (x === "true" ? 0.9 : 0.1)) }, 9, async (go) => {
  const [s, d] = await go("/amma/story");
  assert.equal(s, 200); assert.deepEqual(d.events, [{ part: 0, event: "true" }]);
  assert.deepEqual([...new Set(d.phrases.map((p) => p.part))], [...Array(11).keys()]);
  assert.deepEqual((await go("/amma/came", JSON.stringify({ text: "x", ids: [0] })))[1].kept, [0.9]);
}));
test("a faint voice is still heard", () => { const r = tellIt([[2000, 0.0005], [4000, 0.009], [2000, 0.0005]]); assert.equal(r.stretches.length, 1); assert.ok(r.pieces.length); });
test("a stranger gets one Tamil start button, and the test settings stay hidden", () => withServer(fake, 9, async (go, dir, s) => {
  const html = await fetch(`http://127.0.0.1:${s.address().port}/amma`).then((r) => r.text());
  assert.match(html, /id="start" class="go">.*தொடங்கலாம்/); assert.match(html, /<div id="test" hidden>/);
  assert.equal((await fetch(`http://127.0.0.1:${s.address().port}/amma/tamil-400.woff2`)).status, 200);
}));
test("long pictures become two turns, cut only where a sentence ends, with every phrase kept in order", () => {
  const ends = (s) => [...s].map((c) => ({ part: Number(c), ends: true }));
  const t = turnsOf(ends("011122"), [2.5, 3.5, 2.8, 2.7, 1.4, 2.8]);
  assert.deepEqual(t.map((x) => x.phrases), [[0], [1], [2, 3], [4, 5]]);
  assert.deepEqual(t.map((x) => [x.first, x.last]), [[true, true], [true, false], [false, true], [true, true]]);
  const mid = ends("000"); mid[0].ends = false;
  assert.deepEqual(turnsOf(mid, [2.2, 3.8, 2]).map((x) => x.phrases), [[0, 1], [2]]);
  assert.deepEqual(turnsOf([{ part: 0, ends: false }, { part: 0, ends: true }], [5, 5]).map((x) => x.phrases), [[0, 1]]); // never inside a sentence
});
test("every line the app speaks can be fetched, and nothing else in the folder", () => withServer(fake, 9, async (go, dir, s) => {
  const get = (n) => fetch(`http://127.0.0.1:${s.address().port}/amma/voice/${n}`).then((r) => r.status);
  for (const n of Object.keys(LINES)) assert.equal(await get(`${n}.mp3`), 200, n);
  assert.notEqual(await get("index.json"), 200);
}));
test("a saved run keeps its date and time, and the picture she reached has its own name", () => withServer(fake, 9, async (go, dir) => {
  assert.equal((await go("/amma/run", JSON.stringify({ id: "x", at: 10, eventsKept: 9 })))[0], 200);
  assert.equal((await go("/amma/run", JSON.stringify({ answersFor: "x", ease: "easy" })))[1].runs, 2);
  const [run, answer] = readFileSync(new URL("runs.jsonl", dir), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.ok(Math.abs(Date.now() - Date.parse(run.at)) < 60_000); assert.equal(run.lastPicture, 11); assert.equal(run.eventsKept, 9);
  assert.ok(Date.parse(answer.at)); assert.equal(answer.lastPicture, undefined);
}));
