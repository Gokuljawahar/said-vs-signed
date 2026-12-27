// Finds the story in a web page. Plain code: menus, links, scripts and comments are left behind.
const MAX_LINES = 3000, LONG = 700;
const BLOCKED = /security service to protect|verify (that )?you are (a )?human|enable javascript and cookies|checking your browser|unusual traffic|access denied|complete the captcha/i;
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", mdash: "—", ndash: "–", hellip: "…", eacute: "é", egrave: "è", shy: "" };
const decode = (s) => s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]+));/gi, (all, hex, dec, name) => { if (name) return NAMED[name.toLowerCase()] ?? all; const n = hex ? parseInt(hex, 16) : +dec; return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ""; });
const clean = (s) => decode(s).replace(/[\s\u200b\ufeff]+/g, " ").trim();
const letters = (s) => (s.match(/[\p{L}\p{M}]/gu) ?? []).length;

/** Long paragraphs are cut at a sentence, so there is always a line to tap. */
function cut(line) {
  if (line.length <= LONG) return [line]; const out = []; let now = "";
  for (const s of line.match(/[^.!?।…]+(?:[.!?।…]+["”’')]*\s*|$)|[.!?।…]+/gu) ?? [line]) { if (now && now.length + s.length > LONG * 0.7) { out.push(now.trim()); now = ""; } now += s; }
  if (now.trim()) out.push(now.trim()); return out.flatMap((l) => (l.length <= LONG ? [l] : l.match(/.{1,600}(?:\s|$)|.{1,600}/gu).map((x) => x.trim())));
}

export function storyFrom(html) {
  const find = (re) => { const m = html.match(re); return m ? clean(m[1].replace(/<[^>]*>/g, " ")) : ""; };
  const h1 = find(/<h1\b[^>]*>([\s\S]{1,400}?)<\/h1>/i), page = find(/<title\b[^>]*>([\s\S]{1,400}?)<\/title>/i), short = page.split(/\s+[|–—\-:»]\s+/)[0], shared = html.match(/<meta\b[^>]*property=["']og:title["'][^>]*>/i)?.[0].match(/content=(?:"([^"]*)"|'([^']*)')/i), title = (clean(shared?.[1] ?? shared?.[2] ?? "") || (h1 && h1.length < 120 && page.includes(h1) ? h1 : short || h1)).slice(0, 120);
  const text = html.replace(/<!--[\s\S]*?-->/g, " ").replace(/(<[a-z][a-z0-9]*)\s(?:"[^"]*"|'[^']*'|[^'">])*>/gi, "$1>").replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|select|button|iframe|table|figure|template|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "\u0001")
    .replace(/\s+/g, " ").replace(/<br\s*\/?>\s*(?:<br\s*\/?>\s*)+/gi, "\u0001").replace(/<\/?(?:p|div|h[1-6]|li|ul|ol|section|article|main|blockquote|center|hr|pre|td|tr|body|dd|dt|dl)\b[^>]*>/gi, "\u0001").replace(/<a\b[^>]*>/gi, "\u0002").replace(/<\/a\s*>/gi, "\u0003").replace(/<sup\b[^>]*>[\s\S]{0,80}?<\/sup>/gi, "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "");
  const blocks = text.split("\u0001").map((b) => { const linked = [...b.matchAll(/\u0002([^\u0003]*)/g)].reduce((n, m) => n + m[1].length, 0), line = clean(b.replace(/[\u0002\u0003]/g, "")); return { line, menu: linked > line.length * 0.5 }; }).filter((b) => letters(b.line));
  // The story is the stretch of the page with the most writing. Menus and tiny scraps count against a stretch.
  let best = { score: 0 }, from = 0, score = 0;
  blocks.forEach((b, i) => { const v = b.menu ? -160 : b.line.length >= 60 ? Math.min(b.line.length, 500) : -12; if (score <= 0) { score = 0; from = i; } score += v; if (score > best.score) best = { score, from, to: i + 1 }; });
  if (best.score < 150) return null;
  const lines = blocks.slice(best.from, best.to).filter((b) => !b.menu && b.line !== title).flatMap((b) => cut(b.line)).slice(0, MAX_LINES);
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
