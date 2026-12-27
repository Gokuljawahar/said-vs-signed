// Finds the story in a web page. Plain code: menus, links, scripts and comments are left behind.
const MAX_LINES = 3000, LONG = 700;
const BLOCKED = /security service to protect|verify (that )?you are (a )?human|enable javascript and cookies|checking your browser|unusual traffic|access denied|complete the captcha/i;
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", mdash: "—", ndash: "–", hellip: "…", eacute: "é", egrave: "è", shy: "" };
const decode = (s) => s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]+));/gi, (all, hex, dec, name) => { if (name) return NAMED[name.toLowerCase()] ?? all; const n = hex ? parseInt(hex, 16) : +dec; return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ""; });
const clean = (s) => decode(s).replace(/[\s\u200b\ufeff]+/g, " ").trim();
const letters = (s) => (s.match(/[\p{L}\p{M}]/gu) ?? []).length;

const HIDDEN = /\shidden(?=[\s=>/])|style\s*=\s*["'][^"']*(?:display\s*:\s*none|visibility\s*:\s*hidden|(?:left|right|top|text-indent)\s*:\s*-\d{3,})/i;
/** Removes what the page hides from its readers. Sites put advertising words there for search engines. */
function visible(html) {
  let out = "", from = 0; const open = /<([a-z][a-z0-9]*)\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi;
  for (let m; (m = open.exec(html)); ) {
    if (!HIDDEN.test(m[0]) || /\/>$/.test(m[0]) || /^(?:img|br|input|meta|link|hr|body|html)$/i.test(m[1])) continue;
    const tags = new RegExp(`<(/?)${m[1]}\\b[^>]*>`, "gi"); tags.lastIndex = open.lastIndex; let deep = 1, t; while (deep && (t = tags.exec(html))) deep += t[1] ? -1 : 1;
    if (deep) continue; out += html.slice(from, m.index) + "\u0001"; from = open.lastIndex = tags.lastIndex;
  }
  return out + html.slice(from);
}
const ENDS = /[.!?…।]["”’')\]*]*$/;
/** Drops scraps before and after the story, such as "Font size:". A chapter name just before the first sentence stays. */
function trim(lines) {
  let a = lines.findIndex((l) => ENDS.test(l)), b = lines.findLastIndex((l) => ENDS.test(l)) + 1; if (a < 0) return lines; if (a > 0 && lines[a - 1].length < 90 && !lines[a - 1].endsWith(":")) a--;
  // A lone sentence under a row of scraps is the page's footer, not the story's end.
  for (let i = b - 1; i > a + 2 && b - i < 25; i--) if (!ENDS.test(lines[i]) && !ENDS.test(lines[i - 1]) && !ENDS.test(lines[i - 2]) && lines.slice(i + 1, b).join("").length < 400) { b = i - 2; while (b > a && !ENDS.test(lines[b - 1])) b--; i = b; }
  const kept = lines.slice(a, b), size = (l) => l.join("").length; return size(kept) >= size(lines) * 0.6 ? kept : lines; // a poem may have no full stops at all
}

/** Long paragraphs are cut at a sentence, so there is always a line to tap. */
function cut(line) {
  if (line.length <= LONG) return [line]; const out = []; let now = "";
  for (const s of line.match(/[^.!?।…]+(?:[.!?।…]+["”’')]*\s*|$)|[.!?।…]+/gu) ?? [line]) { if (now && now.length + s.length > LONG * 0.7) { out.push(now.trim()); now = ""; } now += s; }
  if (now.trim()) out.push(now.trim()); return out.flatMap((l) => (l.length <= LONG ? [l] : l.match(/.{1,600}(?:\s|$)|.{1,600}/gu).map((x) => x.trim())));
}

export function titleOf(html) {
  const find = (re) => { const m = html.match(re); return m ? clean(m[1].replace(/<[^>]*>/g, " ")) : ""; };
  const h1 = find(/<h1\b[^>]*>([\s\S]{1,400}?)<\/h1>/i), page = find(/<title\b[^>]*>([\s\S]{1,400}?)<\/title>/i), short = page.split(/\s+[|–—\-:»]\s+/)[0], shared = html.match(/<meta\b[^>]*property=["']og:title["'][^>]*>/i)?.[0].match(/content=(?:"([^"]*)"|'([^']*)')/i); return (clean(shared?.[1] ?? shared?.[2] ?? "").replace(/(.{3,})\s[-–—|]\s[^-–—|]+$/, "$1") || (h1 && h1.length < 120 && page.includes(h1) ? h1 : short || h1)).slice(0, 120);
}

export function storyFrom(html) {
  const title = titleOf(html);
  const text = visible(html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")).replace(/(<[a-z][a-z0-9]*)\s(?:"[^"]*"|'[^']*'|[^'">])*>/gi, "$1>").replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|select|button|iframe|table|figure|template|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "\u0001")
    .replace(/\s+/g, " ").replace(/<br\s*\/?>\s*(?:<br\s*\/?>\s*)+/gi, "\u0001").replace(/<\/?(?:p|div|h[1-6]|li|ul|ol|section|article|main|blockquote|center|hr|pre|td|tr|body|dd|dt|dl)\b[^>]*>/gi, "\u0001").replace(/<a\b[^>]*>/gi, "\u0002").replace(/<\/a\s*>/gi, "\u0003").replace(/<sup\b[^>]*>[\s\S]{0,80}?<\/sup>/gi, "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "");
  const found = text.split("\u0001").map((b) => { const linked = [...b.matchAll(/\u0002([^\u0003]*)/g)].reduce((n, m) => n + m[1].length, 0), line = clean(b.replace(/[\u0002\u0003]/g, "")); return { line, menu: linked > line.length * 0.5 }; }).filter((b) => letters(b.line));
  const times = new Map(); for (const b of found) times.set(b.line, (times.get(b.line) ?? 0) + 1); const blocks = found.filter((b) => b.line.length < 60 || times.get(b.line) < 3); // the same long block all over the page
  // The story is the stretch of the page with the most writing. Menus and tiny scraps count against a stretch.
  let best = { score: 0 }, from = 0, score = 0;
  blocks.forEach((b, i) => { const v = b.menu ? -160 : b.line.length >= 60 ? Math.min(b.line.length, 500) : -12; if (score <= 0) { score = 0; from = i; } score += v; if (score > best.score) best = { score, from, to: i + 1 }; });
  if (best.score < 150) return null; const before = blocks[best.from - 1]; if (before && !before.menu && before.line.length < 90 && !before.line.endsWith(":")) best.from--; // a chapter name
  const lines = trim(blocks.slice(best.from, best.to).filter((b) => !b.menu && b.line !== title).map((b) => b.line)).flatMap(cut).slice(0, MAX_LINES);
  const all = lines.join(" "); if (all.length < 1500 && BLOCKED.test(all)) return null;
  return lines.length ? { title: title || lines[0].slice(0, 60), lines } : null;
}

export function storyFromText(text) {
  let parts = text.replace(/\r/g, "").split(/\n\s*\n/); if (parts.length < 4) parts = text.split("\n"); const lines = parts.map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => letters(l)); if (!lines.length) return null;
  const titled = lines.length > 1 && lines[0].length <= 80 && !/[.!?]$/.test(lines[0]); return { title: titled ? lines[0] : lines[0].slice(0, 50), lines: lines.slice(titled ? 1 : 0).flatMap(cut).slice(0, MAX_LINES) };
}

const SCRIPTS = [["ta-IN", /[\u0b80-\u0bff]/g], ["ml-IN", /[\u0d00-\u0d7f]/g], ["te-IN", /[\u0c00-\u0c7f]/g], ["kn-IN", /[\u0c80-\u0cff]/g], ["bn-IN", /[\u0980-\u09ff]/g], ["gu-IN", /[\u0a80-\u0aff]/g], ["pa-IN", /[\u0a00-\u0a7f]/g], ["od-IN", /[\u0b00-\u0b7f]/g], ["hi-IN", /[\u0900-\u097f]/g], ["en-IN", /[a-z]/gi]];
export const languageOf = (lines) => { const t = lines.join(" ").slice(0, 6000); return SCRIPTS.map(([l, re]) => [l, (t.match(re) ?? []).length]).sort((a, b) => b[1] - a[1])[0][0]; };

/** Only ordinary public web addresses: no private machines, ports, passwords or this site itself. */
export function safeUrl(input, own) {
  let u; const s = String(input ?? "").trim(); try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`); } catch { return null; }
  const h = u.hostname.toLowerCase(); if (!/^https?:$/.test(u.protocol) || u.port || u.username || u.password || !/\.[a-z][a-z0-9-]+$/.test(h) || /\.(local|localhost|internal|lan|home|arpa)$/.test(h) || h === own) return null; return u;
}

/** Every link on a page to the same site, with its words. */
function linksOf(html, base) {
  const here = new URL(base), out = [];
  for (const m of html.matchAll(/<(a|link)\b((?:"[^"]*"|'[^']*'|[^'">])*)>(?:([\s\S]{0,300}?)<\/a\s*>)?/gi)) {
    const href = m[2].match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i); if (!href) continue; let u; try { u = new URL(decode(href[1] ?? href[2] ?? href[3]).trim(), here); } catch { continue; }
    u.hash = ""; if (u.host === here.host && /^https?:$/.test(u.protocol) && u.href !== here.href) out.push({ url: u.href, text: clean((m[3] ?? "").replace(/<[^>]*>/g, " ")), next: /rel\s*=\s*["']?[^"'>]*\bnext\b/i.test(m[2]) });
  } return out;
}
/** An address split into its last small number and everything around it. Long numbers are article ids, not parts. */
function numbered(url) {
  const u = new URL(url), s = u.host + u.pathname.replace(/\/$/, "") + u.search, m = [...s.matchAll(/(?<!\d)\d{1,3}(?!\d)/g)].at(-1); if (!m || m.index < u.host.length) return { n: null, shape: s };
  return { n: +m[0], shape: s.slice(0, m.index).replace(/[?&](?:page|paged|p|pg|part|chapter|ch)=$/i, "").replace(/[-_/]+(?:page[-_/]?)?$/i, "") + "#" + s.slice(m.index + m[0].length) };
}
const run = (found, from) => { const out = []; for (let n = from; found.has(n); n++) out.push(found.get(n)); return out; };
const NEXT = /^[\s<«»›→>:]*(?:next|continue|தொடர்ச்சி|அடுத்த|अगला|अगली|आगे|അടുത്ത|తదుపరి|తరువాత|ಮುಂದಿನ|পরবর্তী|આગળ|ਅਗਲਾ|ପରବର୍ତ୍ତୀ)/i, CHAPTER = /chapter|part|book|episode|page|அத்தியாய|பகுதி|பாகம்|பக்க|अध्याय|भाग|അധ്യായ|ഭാഗം|అధ్యాయ|భాగ|ಅಧ್ಯಾಯ|ಭಾಗ|অধ্যায়|পর্ব/i;

/** The pages that seem to carry this story on, in order. The caller still checks the first one. */
export function following(html, url) {
  const here = numbered(url), plain = new URL(url), bare = plain.host + plain.pathname.replace(/\/$/, "") + plain.search, links = linksOf(html, url), same = new Map(), first = new Map();
  for (const l of links) { const x = numbered(l.url); if (x.n === null) continue; if (here.n !== null && x.shape === here.shape) same.set(x.n, l.url); if (x.shape.replace("#", "") === bare) first.set(x.n, l.url); }
  const list = here.n !== null && same.has(here.n + 1) ? run(same, here.n + 1) : run(first, 2); if (list.length) return list;
  const by = links.find((l) => (l.next || (NEXT.test(l.text) && l.text.length < 60)) && CHAPTER.test(decodeURIComponentSafe(l.url)) && CHAPTER.test(decodeURIComponentSafe(url))); return by ? [by.url] : [];
}
const decodeURIComponentSafe = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

/** The chapters listed on a contents page: links numbered 1, 2, 3 and so on. */
export function contents(html, url) {
  const dir = new URL(url), under = dir.host + dir.pathname.replace(/\/[^/]*\.[a-z]+$|\/$/i, ""), groups = new Map();
  for (const l of linksOf(html, url)) { const x = numbered(l.url); if (x.n === null || !x.shape.startsWith(under)) continue; if (!groups.has(x.shape)) groups.set(x.shape, new Map()); if (!groups.get(x.shape).has(x.n)) groups.get(x.shape).set(x.n, l.url); }
  // Volumes differ only by another number: ps_1_1 to ps_1_57, then ps_2_1 and so on.
  const books = new Map(); for (const [shape, g] of [...groups].sort((x, y) => x[0].localeCompare(y[0], "en", { numeric: true }))) { const r = run(g, 1); if (r.length < 2) continue; const k = shape.replace(/\d+/g, "*"); books.set(k, [...(books.get(k) ?? []), ...r]); }
  return [...books.values()].filter((r) => r.length >= 3).sort((x, y) => y.length - x.length)[0] ?? [];
}
