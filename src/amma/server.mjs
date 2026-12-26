// Amma Reads, Stage 1: a separate small server for one test page. It never touches Said vs Signed.
import { createServer } from "node:http";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { BOOKS, sheet } from "./books.mjs";
import { SIZES, cut, plainCut, sameWords, storyText, tidy, words } from "./phrases.mjs";
import { PRICE, markPhrases, meaningKept, purse, whisper } from "./sarvam.mjs";
import { readImage } from "../document-reader.mjs";
import { speechToText } from "../speech-to-text.mjs";

const DIR = new URL("../../test-data/amma/", import.meta.url); // ignored by git
const here = (f) => new URL(f, import.meta.url), id16 = (s) => createHash("sha256").update(s).digest("hex").slice(0, 16);
const FILES = { "/amma": ["page/index.html", "text/html; charset=utf-8"], "/amma/reader.mjs": ["page/reader.mjs", "text/javascript"], "/amma/turns.mjs": ["page/turns.mjs", "text/javascript"], "/amma/ear.js": ["page/ear.js", "text/javascript"], "/sheet/ml.jpg": ["sheets/ml.jpg", "image/jpeg"], "/sheet/ta.jpg": ["sheets/ta.jpg", "image/jpeg"] };
class Refused extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }

export function makeAmma({ key, dir = DIR, limit = 9.5, api = { readImage, speechToText, markPhrases, whisper, meaningKept } } = {}) {
  mkdirSync(new URL("clips/", dir), { recursive: true });
  const wallet = purse(new URL("spent.json", dir), limit), pages = new Map(), making = new Map();
  const once = (name, work) => { if (!making.has(name)) making.set(name, work().finally(() => making.delete(name))); return making.get(name); };

  /** Two readings at different sizes must agree, or she is asked for another photo. */
  async function readPage(photo, lang) {
    const book = BOOKS[lang];
    let a, b;
    try {
      const turned = sharp(photo).rotate();
      [a, b] = await Promise.all([2200, 1700].map((s) => turned.clone().resize({ width: s, height: s, fit: "inside", withoutEnlargement: true }).png({ compressionLevel: 3 }).toBuffer()));
    } catch { throw new Refused(422, "not_a_photo"); }
    wallet.spend("page", PRICE.page * 2);
    const [x, y] = (await Promise.all([a, b].map((i) => api.readImage(i, { language: book.code })))).map((bl) => storyText(bl, book.script));
    const agree = sameWords(x, y), found = words(x).length;
    if (found < 6 || agree < 0.95) throw new Refused(422, "unclear_photo");
    const id = id16(lang + x);
    pages.set(id, { lang, text: x });
    return { page: id, words: found, agree: +agree.toFixed(3), printed: +sameWords(x, book.text.join(" ")).toFixed(3) };
  }

  /** The phrases and their whispers. Made once, then kept on disk, so practice runs are free. */
  const prepare = (id, size) => once(id + size, async () => {
    const { lang, text } = pages.get(id) ?? (() => { throw new Refused(404, "no_page"); })(), book = BOOKS[lang], list = words(text);
    const file = new URL(`phrases-${id}-${size}.json`, dir);
    if (!existsSync(file)) {
      let phrases = null, by = "model";
      for (let i = 0; i < 2 && !phrases; i++) { wallet.spend("chat", PRICE.chat); phrases = cut(list, await api.markPhrases(list, book.name, SIZES[size]).catch(() => null), size); }
      if (!phrases) { by = "code"; phrases = tidy(list, plainCut(list, size), size); }
      writeFileSync(file, JSON.stringify({ by, phrases }));
    }
    const { by, phrases } = JSON.parse(readFileSync(file, "utf8"));
    const clips = phrases.map((p) => id16(book.voice + p));
    for (let i = 0; i < clips.length; i += 4) await Promise.all(clips.slice(i, i + 4).map((c, k) => once(c, async () => {
      const wav = new URL(`clips/${c}.wav`, dir);
      if (existsSync(wav)) return;
      wallet.spend("voice", phrases[i + k].length * PRICE.voiceChar);
      writeFileSync(wav, await api.whisper(phrases[i + k], book));
    })));
    return { lang, by, phrases: phrases.map((p, i) => ({ clip: clips[i], words: words(p).length })), text: phrases };
  });

  /** Her words are checked and forgotten: the sound is never written anywhere. */
  async function heard(wav, id, size, i) {
    if (wav.length < 3244 || wav.length > 1_000_000) throw new Refused(400, "bad_sound");
    const { lang, text } = await prepare(id, size), phrase = text[i];
    if (!phrase) throw new Refused(400, "bad_phrase");
    wallet.spend("speech", ((wav.length - 44) / 32000) * PRICE.speechSecond);
    const said = await api.speechToText(wav, "audio/wav", { language: BOOKS[lang].code, mode: "transcribe" }).catch((e) => { if (e.code === "no_speech") return ""; throw e; });
    if (!said) return { phrase, heard: "", kept: 0 };
    wallet.spend("check", PRICE.check);
    return { phrase, heard: said, kept: +(await api.meaningKept(phrase, said)).toFixed(3) };
  }

  const allowed = (k) => !key || (typeof k === "string" && k.length === key.length && timingSafeEqual(Buffer.from(k), Buffer.from(key)));
  const server = createServer(async (req, res) => {
    const send = (status, type, data) => res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" }).end(data);
    const reply = (status, d) => send(status, "application/json; charset=utf-8", JSON.stringify(d));
    const body = async (max) => { const parts = []; let n = 0; for await (const p of req) { if ((n += p.length) > max) throw new Refused(413, "too_big"); parts.push(p); } return Buffer.concat(parts); };
    try {
      const url = new URL(req.url, "http://x"), q = url.searchParams, route = `${req.method} ${url.pathname}`;
      if (req.method === "GET" && Object.hasOwn(FILES, url.pathname)) return send(200, FILES[url.pathname][1], readFileSync(here(FILES[url.pathname][0])));
      const s = url.pathname.match(/^\/sheet\/(ml|ta)$/);
      if (req.method === "GET" && s) return send(200, "text/html; charset=utf-8", sheet(s[1]));
      if (!allowed(req.headers["x-key"])) throw new Refused(403, "wrong_link");
      const size = Object.hasOwn(SIZES, q.get("size") ?? "") ? q.get("size") : "medium", lang = Object.hasOwn(BOOKS, q.get("lang") ?? "") ? q.get("lang") : null;
      if (route === "POST /amma/page" && lang) return reply(200, await readPage(await body(15_000_000), lang));
      if (route === "POST /amma/ready-page" && lang) { // the page as printed, for runs where the photo isn't being tested
        const text = words(BOOKS[lang].text.join(" ")).join(" "), id = id16(lang + text);
        pages.set(id, { lang, text }); return reply(200, { page: id, words: words(text).length, ready: true });
      }
      if (route === "POST /amma/prepare") { const { text, ...safe } = await prepare(q.get("page"), size); return reply(200, safe); }
      const c = url.pathname.match(/^\/amma\/clip\/([0-9a-f]{16})$/);
      if (req.method === "GET" && c && existsSync(new URL(`clips/${c[1]}.wav`, dir))) return send(200, "audio/wav", readFileSync(new URL(`clips/${c[1]}.wav`, dir)));
      if (route === "POST /amma/heard") return reply(200, await heard(await body(1_000_000), q.get("page"), size, Number(q.get("i"))));
      if (route === "POST /amma/run") { appendFileSync(new URL("runs.jsonl", dir), JSON.stringify({ at: new Date().toISOString(), ...JSON.parse(await body(200_000)) }) + "\n"); return reply(200, { spent: wallet.spent, limit, runs: readFileSync(new URL("runs.jsonl", dir), "utf8").trim().split("\n").length }); }
      throw new Refused(404, "not_found");
    } catch (e) {
      if (!(e instanceof Refused)) console.error("request failed:", e.code ?? e.name);
      if (!res.headersSent) reply(e.status ?? 502, { error: e.code && typeof e.code === "string" ? e.code : "server_error" });
    }
  });
  return Object.assign(server, { wallet, prepare });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync(DIR, { recursive: true });
  const f = new URL("link-key.txt", DIR); // keeps strangers who find the tunnel from spending credits
  if (!existsSync(f)) writeFileSync(f, randomBytes(9).toString("base64url"));
  const key = readFileSync(f, "utf8").trim();
  makeAmma({ key }).listen(3100, "127.0.0.1", () => console.log("Amma Reads test on http://localhost:3100/amma (the link needs #key)"));
}
