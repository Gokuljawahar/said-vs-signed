// Decides whether a photo shows a saved page. Plain code: no model has a say.
// A page is kept only as its neighbouring word pairs, never as a photo.
export const RULE = { share: 0.35, least: 15 }; // set on 27 December 2026, before any real photo was tried

export const pairsOf = (text) => { const w = text.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []; return [...new Set(w.slice(1).map((x, i) => `${w[i]} ${x}`))]; };

/** How much of the shorter one is in the other, so half a page still counts. */
export function likeness(seen, page) { const a = new Set(seen), shared = page.filter((p) => a.has(p)).length; return { shared, share: shared / Math.max(1, Math.min(seen.length, page.length)) }; }

/** The best page, or null. pages: [{ id, pairs }] */
export function findPage(text, pages) {
  const seen = pairsOf(text); let best = null;
  for (const p of pages) { const l = likeness(seen, p.pairs); if (l.shared >= RULE.least && l.share >= RULE.share && (!best || l.shared > best.shared)) best = { id: p.id, ...l }; }
  return best;
}
