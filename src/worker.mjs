// The whole server: brings in a story from a link, keeps voices on its lines, and translates both when asked.
import { languageOf, safeUrl, storyFrom, storyFromText } from "./story.mjs"; import { extras, hear, speak, translate, translateLines, TYPES, VOICES } from "./sarvam.mjs";

const MAX = { page: 2_000_000, text: 300_000, sound: 1_500_000, notes: 200 }, PART = 2200;
class Refuse extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
const secret = (n = 16) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s ?? ""))))].map((b) => b.toString(16).padStart(2, "0")).join("");
const json = (body, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const play = (sound, type) => new Response(new Uint8Array(sound), { headers: { "content-type": type, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" } });

/** Reads at most max bytes. strict: refuse a longer one instead of cutting it. */
async function bytes(source, max, strict = true) {
  const parts = []; let n = 0; const reader = source.body?.getReader(); if (!reader) throw new Refuse(400, "empty");
  for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > max && strict) { await reader.cancel(); throw new Refuse(413, "too_big"); } parts.push(value); if (n > max) { await reader.cancel(); break; } }
  if (!n) throw new Refuse(400, "empty"); const all = new Uint8Array(n); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return all;
}

/** Opens a public link. Every jump is checked again, so a link can't lead somewhere private. */
async function openLink(web, browser, input, own) {
  let url = safeUrl(input, own), found = null; if (!url) throw new Refuse(400, "bad_link"); const enough = (s) => s && s.lines.join("").length >= 250;
  try {
    for (let hop = 0; hop < 5; hop++) {
      const r = await web(url.href, { redirect: "manual", headers: { "user-agent": "Mozilla/5.0 (compatible; PakkamReader/1.0)", accept: "text/html,text/plain;q=0.9" }, signal: AbortSignal.timeout(15_000) });
      if (r.status >= 300 && r.status < 400) { url = safeUrl(new URL(r.headers.get("location") ?? "", url).href, own); if (!url) throw new Refuse(422, "no_story"); continue; }
      const type = r.headers.get("content-type") ?? "text/html"; if (!r.ok || !/text\/(html|plain)|xhtml/i.test(type)) break;
      const raw = await bytes(r, MAX.page, false), name = type.match(/charset=["']?([\w-]+)/i)?.[1] ?? new TextDecoder("latin1").decode(raw.subarray(0, 2048)).match(/charset=["']?([\w-]+)/i)?.[1] ?? "utf-8";
      let decoder; try { decoder = new TextDecoder(name); } catch { decoder = new TextDecoder(); } const text = decoder.decode(raw), story = /text\/plain/i.test(type) ? storyFromText(text) : storyFrom(text); if (enough(story)) return { ...story, url: url.href }; found = story; break;
    }
  } catch (e) { if (e.code === "no_story") throw e; if (!e.status) console.error("link", e.name); }
  // Many sites build their page with JavaScript, so nothing is there until a browser runs it. Slower, so it's the second try.
  try { const seen = browser && storyFrom(await browser(url.href)); if (seen && (!found || seen.lines.join("").length > found.lines.join("").length)) found = seen; } catch (e) { console.error("browser", e.message); }
  if (found) return { ...found, url: url.href };
  throw new Refuse(422, "no_story");
}
/** Where each part of a story starts, so a long one is translated only as far as it's read. */
function partsOf(lines) { const parts = []; let n = Infinity; lines.forEach((l, i) => { if (n + l.length > PART) { parts.push(i); n = 0; } n += l.length; }); return parts; }

/** The web and the Sarvam calls are passed in, so tests never spend money. */
export function createApp({ web, browser, ...sarvam }) {
  /** Counted before each paid call. One statement, so two people at once can't pass the limit. */
  async function spend(env, paise) {
    const limit = Number(env.DAILY_PAISE), day = new Date(Date.now() + 19_800_000).toISOString().slice(0, 10);
    const row = paise <= limit && await env.DB.prepare("INSERT INTO spending (day, paise) VALUES (?1, ?2) ON CONFLICT (day) DO UPDATE SET paise = paise + ?2 WHERE paise + ?2 <= ?3 RETURNING paise").bind(day, paise, limit).first();
    if (!row) throw new Refuse(503, "daily_limit");
  }
  const storyOf = async (env, id) => { const s = await env.DB.prepare("SELECT * FROM stories WHERE id = ?").bind(id).first(); if (!s) throw new Refuse(404, "gone"); return s; };
  const noteOf = async (env, id) => { const n = await env.DB.prepare("SELECT * FROM notes WHERE id = ?").bind(id).first(); if (!n) throw new Refuse(404, "gone"); return n; };
  const language = (url) => { const to = url.searchParams.get("to"); if (!Object.hasOwn(VOICES, to)) throw new Refuse(400, "bad_language"); return to; };

  /** A last look by Sarvam. It can only remove lines, never write them, and the story is kept as it is if anything goes wrong. */
  async function tidy(env, lines) {
    try { await spend(env, 5); const drop = new Set(await sarvam.extras(lines, env.SARVAM_API_KEY)), kept = lines.filter((_, i) => !drop.has(i)), size = (l) => l.join("").length; if (size(kept) >= size(lines) * 0.6) return kept; } catch (e) { console.error("tidy", e.code ?? e.message); }
    return lines;
  }
  async function add({ env, request, url }) {
    let b; try { b = JSON.parse(new TextDecoder().decode(await bytes(request, MAX.text))); } catch (e) { throw e.status ? e : new Refuse(400, "bad_link"); }
    const story = typeof b?.text === "string" ? storyFromText(b.text) : await openLink(web, browser && ((u) => browser(env, u)), b?.url, url.hostname); if (!story) throw new Refuse(422, "no_story"); if (story.url) story.lines = await tidy(env, story.lines);
    const id = secret(), key = secret(); await env.DB.prepare("INSERT INTO stories (id, title, url, language, lines, owner, made) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, story.title, story.url ?? null, languageOf(story.lines), JSON.stringify(story.lines), await hash(key), Date.now()).run();
    return json({ id, key, title: story.title }, 201);
  }
  async function read({ env, id }) {
    const s = await storyOf(env, id), lines = JSON.parse(s.lines), { results } = await env.DB.prepare("SELECT id, line, name FROM notes WHERE story = ? ORDER BY line, made, rowid").bind(id).all();
    return json({ title: s.title, url: s.url, language: s.language, sample: !!s.sample, lines, parts: partsOf(lines), notes: results });
  }
  async function leave({ env, id, request, url }) {
    const s = await storyOf(env, id); if (s.sample) throw new Refuse(403, "sample");
    const line = Number(url.searchParams.get("line")), name = (url.searchParams.get("name") ?? "").trim(), type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (!Number.isInteger(line) || line < 0 || line >= JSON.parse(s.lines).length) throw new Refuse(400, "bad_line"); if (!name || name.length > 40) throw new Refuse(400, "bad_name"); if (!Object.hasOwn(TYPES, type)) throw new Refuse(400, "bad_sound");
    if ((await env.DB.prepare("SELECT count(*) AS n FROM notes WHERE story = ?").bind(id).first()).n >= MAX.notes) throw new Refuse(409, "full");
    const sound = await bytes(request, MAX.sound), note = secret(), key = secret(); await env.DB.prepare("INSERT INTO notes (id, story, line, name, type, sound, owner, made) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(note, id, line, name, type, sound, await hash(key), Date.now()).run();
    return json({ id: note, key, line, name }, 201);
  }
  async function storyIn({ env, id, url }) {
    const to = language(url), s = await storyOf(env, id), lines = JSON.parse(s.lines), parts = partsOf(lines), part = Number(url.searchParams.get("part")), from = parts[part]; if (from === undefined) throw new Refuse(404, "gone");
    const old = await env.DB.prepare("SELECT lines FROM story_translations WHERE story = ? AND language = ? AND part = ?").bind(id, to, part).first(); if (old) return json({ from, lines: JSON.parse(old.lines) });
    await spend(env, 10); const out = await sarvam.translateLines(lines.slice(from, parts[part + 1]), to, env.SARVAM_API_KEY);
    await env.DB.prepare("INSERT OR REPLACE INTO story_translations (story, language, part, lines) VALUES (?, ?, ?, ?)").bind(id, to, part, JSON.stringify(out)).run(); return json({ from, lines: out });
  }
  const kept = (env, note, to) => env.DB.prepare("SELECT * FROM note_translations WHERE note = ? AND language = ?").bind(note, to).first();
  async function noteIn({ env, id, url }) {
    const to = language(url), n = await noteOf(env, id), old = await kept(env, id, to); if (old) return json({ heard: old.heard, text: old.text, same: !old.sound });
    const key = env.SARVAM_API_KEY; await spend(env, 30); const said = await sarvam.hear(new Uint8Array(n.sound), n.type, key), same = said.language === to; let text = said.text, sound = null;
    if (!same) { await spend(env, 5); text = await sarvam.translate(said.text, to, key); await spend(env, Math.ceil(text.length * 0.35)); sound = await sarvam.speak(text, to, key); }
    await env.DB.prepare("INSERT OR REPLACE INTO note_translations (note, language, heard, text, sound) VALUES (?, ?, ?, ?, ?)").bind(id, to, said.text, text, sound).run(); return json({ heard: said.text, text, same });
  }
  async function dropNote({ env, id, request }) {
    const n = await noteOf(env, id), s = await storyOf(env, n.story), h = await hash(request.headers.get("x-key")); if (s.sample || (h !== n.owner && h !== s.owner)) throw new Refuse(403, "not_yours");
    await env.DB.batch(["DELETE FROM note_translations WHERE note = ?", "DELETE FROM notes WHERE id = ?"].map((q) => env.DB.prepare(q).bind(id))); return json({ deleted: true });
  }
  async function dropStory({ env, id, request }) {
    const s = await storyOf(env, id); if (s.sample || (await hash(request.headers.get("x-key"))) !== s.owner) throw new Refuse(403, "not_yours");
    await env.DB.batch(["DELETE FROM note_translations WHERE note IN (SELECT id FROM notes WHERE story = ?)", "DELETE FROM story_translations WHERE story = ?", "DELETE FROM notes WHERE story = ?", "DELETE FROM stories WHERE id = ?"].map((q) => env.DB.prepare(q).bind(id))); return json({ deleted: true });
  }

  const at = (path) => RegExp(`^/api/${path.replace(":id", "([A-Za-z0-9_-]{4,40})")}$`), ROUTES = [
    ["POST", at("stories"), add, "slow"], ["GET", at("stories/:id"), read], ["DELETE", at("stories/:id"), dropStory], ["POST", at("stories/:id/notes"), leave, "slow"], ["POST", at("stories/:id/translation"), storyIn, "slow"],
    ["GET", at("notes/:id/sound"), async ({ env, id }) => { const n = await noteOf(env, id); return play(n.sound, n.type); }], ["POST", at("notes/:id/translation"), noteIn, "slow"],
    ["GET", at("notes/:id/translation-sound"), async ({ env, id, url }) => { const t = await kept(env, id, language(url)); if (!t?.sound) throw new Refuse(404, "gone"); return play(t.sound, "audio/mpeg"); }], ["DELETE", at("notes/:id"), dropNote]];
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
/** Cloudflare's browser. It says it's a bot, so a site can still refuse it. */
async function browser(env, url) {
  const open = () => env.BROWSER.quickAction("content", { url, rejectResourceTypes: ["image", "media", "font", "stylesheet"], gotoOptions: { waitUntil: "networkidle2", timeout: 20_000 } }).catch((e) => new Response(e.message, { status: 500 })); let r = await open();
  for (let i = 0; !r.ok && i < (r.status === 429 ? 3 : 1); i++) { await r.body?.cancel(); await new Promise((ok) => setTimeout(ok, Math.min(Number(r.headers.get("retry-after")) || (r.status === 429 ? 5 : 2), 10) * 1000)); r = await open(); } // the free plan opens only a few at once
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 120)}`); const t = await r.text(); if (!t.startsWith("{")) return t.slice(0, MAX.page); const d = JSON.parse(t); return String(d.result ?? "").slice(0, MAX.page);
}
export default createApp({ web: (u, o) => fetch(u, o), browser, extras, hear, translate, translateLines, speak });
