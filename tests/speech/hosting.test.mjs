// The free server: the sample needs nothing, limits hold, and a restart is explained.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeServer, runLimit } from "../../src/server.mjs";

const never = () => assert.fail("must not use credits");
async function open(opts, fn) {
  const s = makeServer({ transcribe: never, readPage: never, ...opts });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  try { await fn((path, o) => fetch(`http://127.0.0.1:${s.address().port}${path}`, o)); } finally { s.closeAllConnections(); s.close(); }
}
const start = (get, body = {}) => get("/api/start", { method: "POST", body: JSON.stringify(body) });

test("Try the sample works with no code, no key, no live runs and no credits", () => open({ code: "abc", dailyRuns: 0, hosted: true }, async (get) => {
  const r = await get("/sample"), html = await r.text();
  assert.equal(r.status, 200);
  for (const s of ["This is a saved example", "12 days left", "₹50,000 once", "₹5,00,000 in total", 'class="crop"']) assert(html.includes(s), s);
  assert.deepEqual([...html.matchAll(/<article class="(\w+)"/g)].map((m) => m[1]), ["different", "different", "different", "different", "matches"]);
  assert((await (await get("/")).text()).includes('href="/sample"'));
}));
test("a session from before a restart gets its own message", () => open({ code: "" }, async (get) => {
  const say = (run) => get("/api/type", { method: "POST", headers: { "x-run": run }, body: '{"text":"x"}' });
  const old = await say("0000beef.1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed");
  assert.deepEqual([old.status, await old.json()], [410, { error: "session_lost" }]);
}));
test("a session that ran out of time says so", () => {
  let t = new Date("2026-12-26T06:00:00Z");
  return open({ code: "", now: () => t }, async (get) => {
    const { run } = await (await start(get)).json();
    t = new Date("2026-12-26T07:01:00Z");
    assert.deepEqual(await (await get("/api/type", { method: "POST", headers: { "x-run": run }, body: '{"text":"x"}' })).json(), { error: "run_ended" });
  });
});
test("online without an access code, live runs stay off", () => open({ code: "", hosted: true }, async (get) => {
  assert.deepEqual(await (await start(get)).json(), { error: "live_off" });
  assert.equal((await get("/health")).status, 200);
}));
test("a blank or mistyped daily limit falls back to 10", () => assert.deepEqual([undefined, "", " ", "ten", "-1", "0", "25"].map(runLimit), [10, 10, 10, 10, 10, 0, 25]));
test("render.yaml holds no secret values", () => {
  const y = readFileSync(new URL("../../render.yaml", import.meta.url), "utf8");
  for (const k of ["SARVAM_API_KEY", "ACCESS_CODE", "DAILY_RUNS"]) assert.match(y, new RegExp(`key: ${k}\\s+sync: false`));
});

test("the page's own style, script and fonts are served, and nothing else in the folder", async () => {
  const { makeServer } = await import("../../src/server.mjs");
  const s = makeServer({ code: "" });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const get = (p) => fetch(`http://127.0.0.1:${s.address().port}${p}`);
  try {
    for (const page of ["/", "/sample"]) {
      const html = await (await get(page)).text();
      for (const [, link] of html.matchAll(/(?:href|src)="(\/[^"]+\.(?:css|js|woff2))"/g)) assert.equal((await get(link)).status, 200, link);
    }
    const css = await (await get("/app.css")).text();
    for (const [, link] of css.matchAll(/url\((\/[^)]+)\)/g)) assert.equal((await get(link)).status, 200, link);
    for (const p of ["/fonts/", "/fonts/LICENSE.txt", "/fonts/..%2f..%2fpackage.json", "/index.html"]) assert.equal((await get(p)).status, 404, p);
  } finally { s.closeAllConnections(); s.close(); }
});

test("pages are sent compressed only to browsers that accept it, with the same content", () => open({ code: "" }, async (get) => {
  const small = await get("/sample", { headers: { "accept-encoding": "gzip" } }), full = await get("/sample", { headers: { "accept-encoding": "identity" } });
  assert.deepEqual([small.headers.get("content-encoding"), full.headers.get("content-encoding")], ["gzip", null]);
  assert.equal(await small.text(), await full.text());
}));
