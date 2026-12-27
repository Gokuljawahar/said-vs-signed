// The whole server. A voice can be played only with its secret, and the secret is given out only when a photo matches the page.
import { findPage, pairsOf, RULE } from "./book/match.mjs"; import { readImage } from "./document-reader.mjs"; import { hear, speak, translate, TYPES, VOICES } from "./sarvam.mjs";

const MAX = { photo: 4_000_000, sound: 1_500_000, voices: 100, pages: 200 };
class Refuse extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
const secret = (n = 16) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s ?? ""))))].map((b) => b.toString(16).padStart(2, "0")).join("");
const words = (s, max) => { const t = typeof s === "string" ? s.trim() : ""; if (!t || t.length > max) throw new Refuse(400, "bad_words"); return t; };
const json = (body, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

async function bytes(request, max) {
  if (Number(request.headers.get("content-length")) > max) throw new Refuse(413, "too_big");
  const b = new Uint8Array(await request.arrayBuffer()); if (b.length > max) throw new Refuse(413, "too_big"); if (!b.length) throw new Refuse(400, "empty"); return b;
}
/** The page number printed on the page, if one block is only a number. It's a suggestion: the person checks it. */
const printedNumber = (blocks) => { const n = blocks.map((b) => b.text.trim()).find((t) => /^\d{1,4}$/.test(t)); return n && +n > 0 ? +n : null; };

/** The four Sarvam calls are passed in, so tests never spend money. */
export function createApp(sarvam) {
  /** Counted before each paid call. One statement, so two people at once can't pass the limit. */
  async function spend(env, paise) {
    const limit = Number(env.DAILY_PAISE), day = new Date(Date.now() + 19_800_000).toISOString().slice(0, 10);
    const row = paise <= limit && await env.DB.prepare("INSERT INTO spending (day, paise) VALUES (?1, ?2) ON CONFLICT (day) DO UPDATE SET paise = paise + ?2 WHERE paise + ?2 <= ?3 RETURNING paise").bind(day, paise, limit).first();
    if (!row) throw new Refuse(503, "daily_limit");
  }
  const bookOf = async (env, id) => { const b = await env.DB.prepare("SELECT * FROM books WHERE id = ?").bind(id).first(); if (!b) throw new Refuse(404, "no_book"); return b; };
  const voiceOf = async (env, open) => { const v = await env.DB.prepare("SELECT * FROM voices WHERE open = ?").bind(open).first(); if (!v) throw new Refuse(404, "no_voice"); return v; };
  const play = (sound, type) => new Response(new Uint8Array(sound), { headers: { "content-type": type, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" } });

  async function newBook({ env, request }) {
    const b = await request.json().catch(() => ({})), id = secret(), key = secret(); if (!VOICES[b.language]) throw new Refuse(400, "bad_language");
    await env.DB.prepare("INSERT INTO books (id, title, starter, language, owner, made) VALUES (?, ?, ?, ?, ?, ?)").bind(id, words(b.title, 120), words(b.name, 40), b.language, await hash(key), Date.now()).run();
    return json({ id, key }, 201);
  }
  async function seeBook({ env, id }) {
    const b = await bookOf(env, id), { results } = await env.DB.prepare("SELECT number FROM voices WHERE book = ? ORDER BY number").bind(id).all();
    return json({ title: b.title, starter: b.starter, language: b.language, sample: !!b.sample, numbers: results.map((r) => r.number) });
  }
  async function photo({ env, id, request }) {
    const book = await bookOf(env, id), image = await bytes(request, MAX.photo); if (image[0] !== 0xff || image[1] !== 0xd8) throw new Refuse(400, "not_a_photo");
    await spend(env, 50);
    const blocks = await sarvam.read(image, { key: env.SARVAM_API_KEY, language: book.language, type: "image/jpeg", limitMs: 45_000 }), text = blocks.map((b) => b.text).join("\n"), pairs = pairsOf(text);
    if (pairs.length < RULE.least) throw new Refuse(422, "few_words");
    const { results } = await env.DB.prepare("SELECT id, pairs FROM pages WHERE book = ?").bind(id).all(), hit = findPage(text, results.map((p) => ({ id: p.id, pairs: JSON.parse(p.pairs) }))), number = printedNumber(blocks);
    if (hit) { const v = await env.DB.prepare("SELECT open, name, number, made FROM voices WHERE page = ? ORDER BY made, rowid").bind(hit.id).all(); return json({ page: hit.id, number: v.results[0]?.number ?? number, voices: v.results }); }
    if (book.sample) return json({ page: null, number, voices: [] });
    if (results.length >= MAX.pages) throw new Refuse(409, "book_full");
    const page = secret(); await env.DB.prepare("INSERT INTO pages (id, book, pairs, made) VALUES (?, ?, ?, ?)").bind(page, id, JSON.stringify(pairs), Date.now()).run();
    return json({ page, number, voices: [] });
  }
  async function leave({ env, id, request, url }) {
    const book = await bookOf(env, id); if (book.sample) throw new Refuse(403, "sample");
    const q = url.searchParams, number = Number(q.get("number")), name = words(q.get("name"), 40), type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (!Number.isInteger(number) || number < 1 || number > 9999) throw new Refuse(400, "bad_number"); if (!Object.hasOwn(TYPES, type)) throw new Refuse(400, "bad_sound");
    const page = await env.DB.prepare("SELECT id FROM pages WHERE id = ? AND book = ?").bind(q.get("page") ?? "", id).first(); if (!page) throw new Refuse(404, "no_page");
    const { n } = await env.DB.prepare("SELECT count(*) AS n FROM voices WHERE book = ?").bind(id).first(); if (n >= MAX.voices) throw new Refuse(409, "book_full");
    const sound = await bytes(request, MAX.sound), open = secret(), key = secret();
    await env.DB.prepare("INSERT INTO voices (id, open, book, page, number, name, type, sound, owner, made) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(secret(), open, id, page.id, number, name, type, sound, await hash(key), Date.now()).run();
    return json({ open, key, number }, 201);
  }
  const kept = (env, v, to) => env.DB.prepare("SELECT * FROM translations WHERE voice = ? AND language = ?").bind(v.id, to).first();
  async function understand({ env, id, url }) {
    const to = url.searchParams.get("to"); if (!VOICES[to]) throw new Refuse(400, "bad_language");
    const v = await voiceOf(env, id), old = await kept(env, v, to); if (old) return json({ heard: old.heard, text: old.text, same: !old.sound });
    const key = env.SARVAM_API_KEY; await spend(env, 30); const said = await sarvam.hear(new Uint8Array(v.sound), v.type, key), same = said.language === to; let text = said.text, sound = null;
    if (!same) { await spend(env, 5); text = await sarvam.translate(said.text, to, key); await spend(env, Math.ceil(text.length * 0.35)); sound = await sarvam.speak(text, to, key); }
    await env.DB.prepare("INSERT OR REPLACE INTO translations (voice, language, heard, text, sound) VALUES (?, ?, ?, ?, ?)").bind(v.id, to, said.text, text, sound).run();
    return json({ heard: said.text, text, same });
  }
  async function dropVoice({ env, id, request }) {
    const v = await voiceOf(env, id), h = await hash(request.headers.get("x-key")), b = await bookOf(env, v.book); if (b.sample || (h !== v.owner && h !== b.owner)) throw new Refuse(403, "not_yours");
    await env.DB.batch([env.DB.prepare("DELETE FROM translations WHERE voice = ?").bind(v.id), env.DB.prepare("DELETE FROM voices WHERE id = ?").bind(v.id)]); return json({ deleted: true });
  }
  async function dropBook({ env, id, request }) {
    const b = await bookOf(env, id); if (b.sample || (await hash(request.headers.get("x-key"))) !== b.owner) throw new Refuse(403, "not_yours");
    await env.DB.batch(["DELETE FROM translations WHERE voice IN (SELECT id FROM voices WHERE book = ?)", "DELETE FROM voices WHERE book = ?", "DELETE FROM pages WHERE book = ?", "DELETE FROM books WHERE id = ?"].map((q) => env.DB.prepare(q).bind(id))); return json({ deleted: true });
  }

  const S = "([A-Za-z0-9_-]{4,40})", ROUTES = [
    ["POST", /^\/api\/books$/, newBook, "slow"], ["GET", RegExp(`^/api/books/${S}$`), seeBook], ["DELETE", RegExp(`^/api/books/${S}$`), dropBook],
    ["POST", RegExp(`^/api/books/${S}/photo$`), photo, "slow"], ["POST", RegExp(`^/api/books/${S}/voices$`), leave, "slow"],
    ["GET", RegExp(`^/api/voices/${S}/sound$`), async ({ env, id }) => { const v = await voiceOf(env, id); return play(v.sound, v.type); }],
    ["POST", RegExp(`^/api/voices/${S}/translation$`), understand, "slow"],
    ["GET", RegExp(`^/api/voices/${S}/translation-sound$`), async ({ env, id, url }) => { const t = await kept(env, await voiceOf(env, id), url.searchParams.get("to") ?? ""); if (!t?.sound) throw new Refuse(404, "no_voice"); return play(t.sound, "audio/mpeg"); }],
    ["DELETE", RegExp(`^/api/voices/${S}$`), dropVoice]];
  return { async fetch(request, env) {
    const url = new URL(request.url);
    try {
      for (const [method, path, run, slow] of ROUTES) {
        const m = request.method === method && url.pathname.match(path); if (!m) continue;
        if (slow && !(await env.LIMITER.limit({ key: request.headers.get("cf-connecting-ip") ?? "here" })).success) throw new Refuse(429, "too_fast");
        return await run({ env, request, url, id: m[1] });
      }
      throw new Refuse(404, "not_found");
    } catch (e) { if (!e.status) console.error(url.pathname.split("/").slice(0, 3).join("/"), e.code ?? e.message); return json({ error: e.code ?? "service_error" }, e.status ?? (e.code ? 502 : 500)); }
  } };
}
export default createApp({ read: readImage, hear, translate, speak });
