// Speech, confirming and the server. Sarvam is replaced by a stand-in, so these use no credits.
import test from "node:test";
import assert from "node:assert/strict";
import { speechToText } from "../../src/speech-to-text.mjs";
import { answer, listen, newConversation, next } from "../../src/conversation.mjs";
import { makeServer } from "../../src/server.mjs";

const is = assert.equal, same = assert.deepEqual;
const clip = Buffer.from("not real audio");
const reply = (status, data) => async () => new Response(JSON.stringify(data), { status });

test("sends one request with the key in the header and Tamil settings", async () => {
  let seen, calls = 0;
  const text = await speechToText(clip, "audio/webm;codecs=opus", { key: "K", send: async (url, o) => { calls++; seen = { url, ...o }; return new Response('{"transcript":" ஐந்து வருஷம் "}'); } });
  same([text, calls, seen.url, seen.headers["api-subscription-key"]], ["ஐந்து வருஷம்", 1, "https://api.sarvam.ai/speech-to-text", "K"]);
  same(["model", "mode", "language_code"].map((k) => seen.body.get(k)), ["saaras:v4", "codemix", "ta-IN"]);
  same([seen.body.get("file").name, seen.body.get("file").type], ["speech.webm", "audio/webm"]);
});
test("failures become short reasons and never include Sarvam's message", async () => {
  for (const [status, code] of [[402, "no_credits"], [403, "key_rejected"], [429, "busy"], [500, "service_error"]])
    await assert.rejects(speechToText(clip, "audio/wav", { key: "K", send: reply(status, { error: { message: "SECRET" } }) }), (e) => e.code === code && !String(e.stack).includes("SECRET"));
  await assert.rejects(speechToText(clip, "audio/wav", { key: "K", send: reply(200, { transcript: "  " }) }), { code: "no_speech" });
  const never = () => assert.fail("must not call Sarvam");
  await assert.rejects(speechToText(clip, "text/html", { key: "K", send: never }), { code: "audio_not_accepted" });
  await assert.rejects(speechToText(Buffer.alloc(3_000_000), "audio/wav", { key: "K", send: never }), { code: "too_long" });
});

const finish = (c, lines) => { for (const l of lines) l === "yes" || l === "no" || l === "forgot" ? answer(c, next(c).promise, l) : listen(c, l); return c; };
test("the demo story: every promise is read back and confirmed", () => {
  const c = finish(newConversation(), ["FD மாதிரி, ஒரே தடவை கட்டினா போதும், அஞ்சு வருஷம் கழிச்சு எடுக்கலாம்", "yes"]);
  is(next(c).promise, "premium");
  finish(c, ["ஐம்பதாயிரம்"]);
  same(next(c).readBack[1], "₹50,000 once");
  finish(c, ["yes", "yes"]);
  same([next(c).kind, next(c).promise], ["ask", "guarantee"]); // "like an FD" is not enough
  finish(c, ["முழுசா கேரண்டி", "yes", "ஆறு லட்சம்", "yes"]);
  is(next(c).kind, "done");
  assert(Object.values(c.said).every((s) => s.confirmed));
});
test("no means ask again, and nothing is kept", () => {
  const c = finish(newConversation(), ["பத்து வருஷம் கட்டணும்", "no"]);
  same([next(c).kind, next(c).promise, c.said.years], ["ask", "years", undefined]);
});
test("a confirmed promise isn't changed by a later sentence", () => {
  const c = finish(newConversation(), ["பத்து வருஷம் கட்டணும்", "yes", "I pay ₹50,000 every year for 12 years"]);
  same(c.said.years, { years: 10, confirmed: true });
});
test("a vague amount is asked once more, then kept as vague", () => {
  const c = finish(newConversation(), ["x", "forgot", "forgot", "forgot", "forgot", "சுமார் 6 லட்சம்"]);
  is(next(c).question[1], "Do you remember the exact number?");
  same(finish(c, ["6 லட்சம்"]).said.cover, { amount: 600000 });
});
test("an amount and how often can come separately", () => {
  const c = finish(newConversation(), ["x", "10 வருஷம்", "yes", "50000"]);
  is(next(c).question[1], "How often do you have to pay that?");
  is(next(finish(c, ["வருஷா வருஷம்"])).readBack[1], "₹50,000 a year");
});
test("pay once and every year can't both stand", () => {
  const c = finish(newConversation(), ["ஒரே தடவை கட்டினா போதும்", "yes", "₹50,000 every year"]);
  same([next(c).kind, next(c).promise], ["ask", "premium"]);
});
test("answering a different promise from the one on screen does nothing", () => {
  const c = finish(newConversation(), ["பத்து வருஷம் கட்டணும்"]);
  answer(c, "cover", "yes"); answer(c, null, "yes");
  same(c.said, { years: { years: 10 } });
});
test("both words for guarantee are understood; the screen says கேரண்டி", () => {
  for (const w of ["கேரண்டி", "உத்தரவாதம்"]) {
    const c = finish(newConversation(), ["x", "forgot", "forgot", "forgot", w]);
    is(next(c).readBack[0], "முழுத் தொகைக்கும் கேரண்டி");
  }
});

async function withServer(opts, fn) {
  const s = makeServer(opts); await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${s.address().port}`;
  const post = async (path, body, h = {}) => { const r = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json", ...h }, body: Buffer.isBuffer(body) ? body : JSON.stringify(body ?? {}) }); return { status: r.status, text: await r.text() }; };
  try { await fn(post, base); } finally { s.closeAllConnections(); s.close(); }
}
test("server: recording to results", () => withServer({ code: "", transcribe: async () => "பத்து வருஷம் கட்டணும்" }, async (post) => {
  const { run } = JSON.parse((await post("/api/start")).text), h = { "x-run": run };
  const d = JSON.parse((await post("/api/speak", clip, { ...h, "content-type": "audio/webm" })).text);
  same([d.heard, d.next.kind, d.next.promise], ["பத்து வருஷம் கட்டணும்", "confirm", "years"]);
  is((await post("/api/results", {}, h)).status, 409); // not before she has answered everything
  await post("/api/answer", { promise: "years", reply: "yes" }, h);
  for (const promise of ["premium", "withdraw", "guarantee", "cover"]) await post("/api/answer", { promise, reply: "forgot" }, h);
  is((await post("/api/results", {}, h)).status, 409); // no policy chosen yet
  await post("/api/sample", {}, h);
  is((await post("/api/date", { date: "31/11/2026" }, h)).status, 400);
  const r = await post("/api/results", {}, h);
  is(r.status, 200); assert(r.text.includes("Premium paying term: 10 years"));
}));
test("server: access code, daily limit, and no speech without a run", () => withServer({ code: "abc", dailyRuns: 1, transcribe: () => assert.fail("must not be called") }, async (post) => {
  is((await post("/api/start", { code: "no" })).status, 403);
  is((await post("/api/start", { code: "abc" })).status, 200);
  same(JSON.parse((await post("/api/start", { code: "abc" })).text), { error: "daily_limit" });
  is((await post("/api/speak", clip, { "content-type": "audio/webm" })).status, 404);
}));
test("server: files such as .env are never served", () => withServer({ code: "" }, async (_, base) => {
  for (const p of ["/.env", "/../.env", "/src/server.mjs", "/public/index.html"]) is((await fetch(base + p)).status, 404);
}));
test("the sentence Sarvam returned for our real test clip (December 25)", () => {
  const c = finish(newConversation(), ["Agent சொன்னார், 5 வருஷம் premium கட்டினா போதும், 10 வருஷம் கழிச்சு ₹10,00,000 கிடைக்கும்னு சொன்னார்."]);
  same(c.said, { years: { years: 5 }, withdraw: { afterYears: 10 } }); // the ₹10 lakh is not life cover
});
test("yes or no to the guarantee question", () => {
  const at = () => finish(newConversation(), ["x", "forgot", "forgot", "forgot"]);
  same(finish(at(), ["ஆமா"]).said.guarantee, { claim: "full" });
  const c = finish(at(), ["இல்ல"]);
  same([c.said.guarantee, next(c).kind], [undefined, "ask"]);
  assert(next(c).question[1].startsWith("What were you told about a guarantee"));
  same(finish(c, ["ஆமா"]).said.guarantee, undefined); // "yes" doesn't answer that one
});
