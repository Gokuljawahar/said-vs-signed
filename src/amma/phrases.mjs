// The page's own words, cut into phrases. The model only says where to cut; code does the cutting, so no word can change.
export const SIZES = { short: [2, 4], medium: [4, 7], long: [7, 12] };
export const words = (text) => text.normalize("NFC").trim().split(/\s+/).filter(Boolean);

/** Joins the printed text. Picture blocks must go: Document AI writes its own description of a picture, in the same script. */
export function storyText(blocks, script) {
  const lines = blocks.filter((b) => !/image|figure|picture|caption|header|footer/i.test(b.layout_tag ?? "")).flatMap((b) => String(b.text ?? "").replace(/<[^>]+>/g, " ").replace(/^#+\s*/gm, "").split(/\n+/));
  return lines.map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => {
    const letters = [...l].filter((c) => /\p{L}/u.test(c));
    return letters.length && letters.filter((c) => script.test(c)).length / letters.length > 0.6;
  }).map((l) => l.replace(/ +([.,!?])/g, "$1")).join(" ").normalize("NFC");
}

/** Malayalam "nte" is typed in several ways, and some fonts add invisible joiners. None of it changes a word. */
const sameSpelling = (t) => t.normalize("NFC").replace(/[\u200b-\u200d]/g, "").replace(/(?:ൻ്?റ്റ|ൻ്?റ|ന്റ)/gu, "ന്റ");

/** Two readings of one photo must give nearly the same words. Punctuation doesn't count, nor do the usual spellings of Malayalam "nte". */
export function sameWords(a, b) {
  const bare = (t) => words(sameSpelling(t).replace(/[^\p{L}\p{M}\p{N}\s]/gu, " "));
  const x = bare(a), y = bare(b);
  if (!x.length || !y.length) return 0;
  let row = new Array(y.length + 1).fill(0); // longest common run of words, in order
  for (const w of x) { const next = [0]; for (let j = 0; j < y.length; j++) next[j + 1] = w === y[j] ? row[j] + 1 : Math.max(row[j + 1], next[j]); row = next; }
  return row.at(-1) / Math.max(x.length, y.length);
}

const ENDS = /[.!?।][’”"')]*$/u, PAUSES = /[,;:][’”"')]*$/u;
/** Cuts by punctuation and length alone. Used when the model's answer can't be used. */
export function plainCut(list, size) {
  const [min, max] = SIZES[size], out = [];
  for (let start = 0; start < list.length;) {
    let end = Math.min(start + max, list.length);
    for (let i = start; i < end; i++) if (ENDS.test(list[i])) { end = i + 1; break; }
    if (!ENDS.test(list[end - 1]) || end - start > (min + max) / 2) for (let i = end - 1; i >= start + Math.max(1, min - 2); i--) if (PAUSES.test(list[i])) { end = i + 1; break; }
    out.push(end); start = end;
  }
  return out;
}

/** marked: the model's copy of the story with | between phrases. Returns phrases, or null if any word was changed. */
export function cut(list, marked, size, mustEnd = []) {
  if (typeof marked !== "string") return null;
  const parts = marked.split("|").map(words).filter((p) => p.length);
  if (sameSpelling(parts.flat().join(" ")) !== sameSpelling(list.join(" "))) return null; // the phrases below use the book's own words
  const ends = [];
  let at = 0;
  for (const p of parts) { p.forEach((w, i) => { if (ENDS.test(w) || i === p.length - 1) ends.push(at + i + 1); }); at += p.length; }
  return tidy(list, [...new Set([...ends, ...mustEnd])].sort((a, b) => a - b), size, mustEnd);
}
/** Word numbers to phrases. A word left alone joins the phrase before it, unless a sentence ended there. */
export function tidy(list, ends, size, mustEnd = []) {
  const out = [];
  let from = 0;
  for (const e of ends) {
    const p = list.slice(from, e), before = out.at(-1);
    if (p.length === 1 && before && !ENDS.test(before.at(-1)) && !mustEnd.includes(from)) before.push(...p); else out.push(p);
    from = e;
  }
  return out.some((p) => p.length > SIZES[size][1] + 3) ? null : out.map((p) => p.join(" "));
}
