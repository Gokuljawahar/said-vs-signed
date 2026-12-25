// The web server. The Sarvam key is read here and never sent to the browser.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { pathToFileURL } from "node:url";
import { MAX_AUDIO_BYTES, SpeechError, speechToText } from "./speech-to-text.mjs";
import { answer, listen, newConversation, next } from "./conversation.mjs";
import { renderResults } from "./results.mjs";
import { todayInIndia } from "./dates.mjs";
import { samplePolicy } from "./sample-policy.mjs";

const PAGE = readFileSync(new URL("../public/index.html", import.meta.url));
const RUN_MINUTES = 60, CLIPS_PER_RUN = 15;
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
export function makeServer({ code = process.env.ACCESS_CODE, dailyRuns = Number(process.env.DAILY_RUNS ?? 10), transcribe = speechToText, now = () => new Date() } = {}) {
  const runs = new Map();
  let day = "", used = 0, wrong = 0;
  const today = () => { const d = JSON.stringify(todayInIndia(now())); if (d !== day) { day = d; used = 0; wrong = 0; } };

  const start = async (req) => {
    const given = (await json(req)).code ?? "";
    today();
    if (code) {
      if (wrong >= 50) throw new Refused(429, "daily_limit");
      if (!timingSafeEqual(hash(given), hash(code))) { wrong++; throw new Refused(403, "wrong_code"); }
    }
    if (used >= dailyRuns) throw new Refused(429, "daily_limit");
    used++;
    for (const [id, r] of runs) if (now() - r.at > RUN_MINUTES * 60_000) runs.delete(id);
    const id = randomUUID();
    runs.set(id, { at: now(), clips: 0, busy: false, talk: newConversation() });
    return { run: id, next: next(runs.get(id).talk) };
  };
  const find = (id) => {
    const r = runs.get(id);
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

  return createServer(async (req, res) => {
    const send = (status, type, data) => res.writeHead(status, {
      "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer",
    }).end(data);
    const reply = (status, data) => send(status, "application/json; charset=utf-8", JSON.stringify(data));
    try {
      const url = new URL(req.url, "http://localhost"), route = `${req.method} ${url.pathname}`;
      const run = () => find(req.headers["x-run"]);
      if (route === "GET /") send(200, "text/html; charset=utf-8", PAGE);
      else if (route === "GET /health") reply(200, { ok: true });
      else if (route === "POST /api/start") reply(200, await start(req));
      else if (route === "POST /api/speak") reply(200, await speak(req, run()));
      else if (route === "POST /api/type") {
        const r = run(), { text } = await json(req);
        if (typeof text !== "string" || !text.trim() || text.length > 500) throw new Refused(400, "bad_request");
        reply(200, { heard: text.trim(), next: listen(r.talk, text) });
      } else if (route === "POST /api/answer") { const r = run(), a = await json(req); reply(200, { next: answer(r.talk, a.promise, a.reply) }); }
      else if (route === "POST /api/results") {
        const r = run();
        if (next(r.talk).kind !== "done") throw new Refused(409, "not_finished");
        send(200, "text/html; charset=utf-8", renderResults(r.talk.said, samplePolicy("sample-1-four-differ")));
      } else throw new Refused(404, "not_found");
    } catch (e) {
      // Only our own short codes go out or into the log. Never her words, the key or a full error.
      const known = e instanceof Refused || e instanceof SpeechError;
      const code = known ? e.code : "server_error";
      if (!(e instanceof Refused)) console.error("request failed:", known ? code : e.name);
      if (!res.headersSent) reply(e.status ?? (known ? 502 : 500), { error: code });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Without an access code, only this computer can open the app.
  const host = process.env.ACCESS_CODE ? "0.0.0.0" : "127.0.0.1", port = Number(process.env.PORT ?? 3000);
  makeServer().listen(port, host, () => console.log(`Open http://localhost:${port}${process.env.ACCESS_CODE ? "" : " (this computer only: ACCESS_CODE is not set)"}`));
}
