// The web server. The Sarvam key is read here and never sent to the browser.
import { gzip } from "node:zlib";
import { createServer } from "node:http";
import { readdirSync, readFileSync } from "node:fs";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { pathToFileURL } from "node:url";
import { MAX_AUDIO_BYTES, SpeechError, speechToText } from "./speech-to-text.mjs";
import { answer, listen, newConversation, next } from "./conversation.mjs";
import { renderResults } from "./results.mjs";
import { daysLeft, readDate, todayInIndia } from "./dates.mjs";
import { compareAll } from "./compare.mjs";
import { findQuotes, lookup } from "./policy.mjs";
import { Retake } from "./straighten.mjs";
import { ReadError } from "./document-reader.mjs";
import { readPhotoAside, warmUp } from "./photo-worker.mjs";
import { savedExample } from "./saved-example.mjs";
import { samplePolicy } from "./sample-policy.mjs";

const PAGE = readFileSync(new URL("../public/index.html", import.meta.url));
// The only files anyone can fetch, listed at the start, so no address can reach anything else
const open = (name, type) => [`GET /${name}`, { type, data: readFileSync(new URL(`../public/${name}`, import.meta.url)) }];
const FILES = new Map([open("app.css", "text/css; charset=utf-8"), open("lang.js", "text/javascript; charset=utf-8"),
  ...readdirSync(new URL("../public/fonts/", import.meta.url)).filter((f) => f.endsWith(".woff2")).map((f) => open(`fonts/${f}`, "font/woff2"))]);
const RUN_MINUTES = 60, CLIPS_PER_RUN = 15, PAGES = 5, PHOTOS_PER_RUN = 10, MAX_PHOTO_BYTES = 15_000_000;
// Changes at every restart, so a session from before it can be told apart from one that ran out of time
const BOOT = randomUUID().slice(0, 8);
/** A blank or mistyped limit must never mean "no limit". */
export const runLimit = (s) => (/^\d{1,4}$/.test(String(s ?? "").trim()) ? Number(s) : 10);
const hash = (s) => createHash("sha256").update(String(s)).digest();
class Refused extends Error { constructor(status, code) { super(code); Object.assign(this, { status, code }); } }

async function body(req, limit) {
  const parts = [];
  let size = 0;
  for await (const part of req) { size += part.length; if (size > limit) throw new Refused(413, "too_long"); parts.push(part); }
  return Buffer.concat(parts);
}
async function json(req) {
  try { return JSON.parse((await body(req, 5_000)).toString()) ?? {}; } catch (e) { if (e instanceof Refused) throw e; throw new Refused(400, "bad_request"); }
}

/** transcribe can be replaced in tests, so tests never use credits. */
export function makeServer({ code = process.env.ACCESS_CODE, dailyRuns = runLimit(process.env.DAILY_RUNS), hosted = Boolean(process.env.RENDER), transcribe = speechToText, readPage = readPhotoAside, now = () => new Date() } = {}) {
  const runs = new Map();
  let turn = Promise.resolve(); // photos are handled one at a time, because the free server has little memory
  let day = "", used = 0, wrong = 0;
  const today = () => { const d = JSON.stringify(todayInIndia(now())); if (d !== day) { day = d; used = 0; wrong = 0; } };

  const start = async (req) => {
    const given = (await json(req)).code ?? "";
    today();
    if (!code && hosted) throw new Refused(503, "live_off"); // online, live runs need a code
    if (code) {
      if (wrong >= 50) throw new Refused(429, "daily_limit");
      if (!timingSafeEqual(hash(given), hash(code))) { wrong++; throw new Refused(403, "wrong_code"); }
    }
    if (used >= dailyRuns) throw new Refused(429, "daily_limit");
    used++;
    for (const [id, r] of runs) if (now() - r.at > RUN_MINUTES * 60_000) runs.delete(id);
    const id = `${BOOT}.${randomUUID()}`;
    runs.set(id, { at: now(), clips: 0, busy: false, talk: newConversation(), photos: 0, pages: new Map(), sample: false, arrived: null, coverConfirmed: null });
    if (readPage === readPhotoAside) warmUp();
    return { run: id, next: next(runs.get(id).talk) };
  };
  const find = (id) => {
    const r = runs.get(id);
    if (!r && id && !id.startsWith(`${BOOT}.`)) throw new Refused(410, "session_lost");
    if (!r || now() - r.at > RUN_MINUTES * 60_000) throw new Refused(404, "run_ended");
    return r;
  };
  const speak = async (req, r) => {
    if (r.busy) throw new Refused(409, "busy");
    if (r.clips >= CLIPS_PER_RUN) throw new Refused(429, "too_many_clips");
    r.busy = true;
    try {
      const audio = await body(req, MAX_AUDIO_BYTES);
      if (audio.length) r.clips++;
      const heard = await transcribe(audio, req.headers["content-type"]);
      return { heard, next: listen(r.talk, heard) };
    } finally { r.busy = false; }
  };

  const docOf = (r) => (r.sample ? samplePolicy("sample-1-four-differ") : [...r.pages.values()].sort((a, b) => a.page - b.page));
  const policyState = (r) => {
    const doc = docOf(r), cover = doc.length ? compareAll(r.talk.said, doc, r).cover : null;
    const line = cover?.reason === "confirm_against_photo" ? cover.lines[0] : null;
    return { pages: doc.map((p) => p.page), sample: r.sample, left: PHOTOS_PER_RUN - r.photos, date: Boolean(r.arrived), checkCover: line && { text: line.text ?? `${line.label}: ${line.value}`, crop: line.crop ?? null } };
  };
  const addPhoto = async (req, r) => {
    if (r.busy) throw new Refused(409, "busy");
    if (r.photos >= PHOTOS_PER_RUN) throw new Refused(429, "too_many_photos");
    r.busy = true;
    try {
      const photo = await body(req, MAX_PHOTO_BYTES);
      const work = turn.then(() => readPage(photo));
      turn = work.catch(() => {});
      r.photos++;
      const page = await work;
      if (!r.pages.has(page.page) && r.pages.size >= PAGES) throw new Refused(409, "too_many_pages");
      r.pages.set(page.page, page); // a new photo of the same page replaces the old one
      r.sample = false; r.coverConfirmed = null;
      return policyState(r);
    } finally { r.busy = false; }
  };
  const results = (r) => {
    const doc = docOf(r), get = (f) => lookup(doc, findQuotes(doc), f);
    if (next(r.talk).kind !== "done" || !doc.length) throw new Refused(409, "not_finished");
    const period = get("cancel_days"), start = get("start_date");
    const window = r.arrived && daysLeft({ arrivedText: r.arrived, today: todayInIndia(now()), policyDate: start.state === "ok" ? start.value : null, printedDays: period.state === "ok" ? period.value : period.state === "missing" ? null : "conflict" });
    return renderResults(r.talk.said, doc, { coverConfirmed: r.coverConfirmed, window });
  };

  return createServer(async (req, res) => {
    const send = (status, type, data) => {
      const head = { "content-type": type, "cache-control": type === "font/woff2" ? "public, max-age=604800" : "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", vary: "accept-encoding" };
      const plain = () => res.writeHead(status, head).end(data);
      if (!type.startsWith("text/") || !/\bgzip\b/.test(req.headers["accept-encoding"] ?? "")) return plain();
      gzip(data, { level: 4 }, (err, small) => (err ? plain() : res.writeHead(status, { ...head, "content-encoding": "gzip" }).end(small)));
    };
    const reply = (status, data) => send(status, "application/json; charset=utf-8", JSON.stringify(data));
    try {
      const url = new URL(req.url, "http://localhost"), route = `${req.method} ${url.pathname}`;
      const run = () => find(req.headers["x-run"]);
      if (route === "GET /") send(200, "text/html; charset=utf-8", PAGE);
      else if (FILES.has(route)) send(200, FILES.get(route).type, FILES.get(route).data);
      else if (route === "GET /sample") send(200, "text/html; charset=utf-8", savedExample());
      else if (route === "GET /health") reply(200, { ok: true });
      else if (route === "POST /api/start") reply(200, await start(req));
      else if (route === "POST /api/speak") reply(200, await speak(req, run()));
      else if (route === "POST /api/type") {
        const r = run(), { text } = await json(req);
        if (typeof text !== "string" || !text.trim() || text.length > 500) throw new Refused(400, "bad_request");
        reply(200, { heard: text.trim(), next: listen(r.talk, text) });
      } else if (route === "POST /api/answer") { const r = run(), a = await json(req); reply(200, { next: answer(r.talk, a.promise, a.reply) }); }
      else if (route === "POST /api/photo") reply(200, await addPhoto(req, run()));
      else if (route === "POST /api/sample") { const r = run(); r.sample = true; r.coverConfirmed = null; reply(200, policyState(r)); }
      else if (route === "POST /api/cover") {
        const r = run(), { yes } = await json(req), line = policyState(r).checkCover;
        if (yes === true && line) r.coverConfirmed = lookup(docOf(r), findQuotes(docOf(r)), "life_cover").value;
        reply(200, policyState(r));
      } else if (route === "POST /api/date") {
        const r = run(), { date } = await json(req);
        if (typeof date !== "string" || !readDate(date)) throw new Refused(400, "date_unclear");
        r.arrived = date; reply(200, policyState(r));
      } else if (route === "POST /api/results") send(200, "text/html; charset=utf-8", results(run()));
      else throw new Refused(404, "not_found");
    } catch (e) {
      // Only our own short codes go out or into the log. Never her words, the key or a full error.
      if (e instanceof Retake) return reply(422, { error: "retake", reason: e.reason });
      const known = e instanceof ReadError || e instanceof Refused || e instanceof SpeechError;
      const code = known ? e.code : "server_error";
      if (!(e instanceof Refused)) console.error("request failed:", known ? code : e.name);
      if (!res.headersSent) reply(e.status ?? (known ? 502 : 500), { error: code });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // On your own computer without an access code, nobody else can open the app.
  const host = process.env.ACCESS_CODE || process.env.RENDER ? "0.0.0.0" : "127.0.0.1", port = Number(process.env.PORT ?? 3000);
  makeServer().listen(port, host, () => console.log(`Open http://localhost:${port}${host === "0.0.0.0" ? "" : " (this computer only: ACCESS_CODE is not set)"}`));
}
