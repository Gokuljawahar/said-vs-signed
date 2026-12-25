// The saved policy text, the field type of each line, and the quote checker.
import { digits } from "./numbers.mjs";
import { readDate } from "./dates.mjs";

export const tidy = (s) => s.normalize("NFC").replace(/\s+/g, " ").trim();
export const plain = (html) => tidy(html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&"));

/** The table rows in a block, as lists of cell text. Empty if it isn't a table. */
export const cellsOf = (html) => (/<table/i.test(html) ? [...html.matchAll(/<tr[^>]*>(.*?)<\/tr>/gis)] : [])
  .map(([, row]) => [...row.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gis)].map((m) => plain(m[1])));

/**
 * Pages of blocks ({ layout_tag, text }, tables as HTML) become pages of lines.
 * A block may carry crop, or rows: [{ ok, crop }], from read-photo.mjs.
 * unreliable: set on a page whose table rows couldn't be separated safely.
 */
export function readPages(pages) {
  return pages.map(({ blocks, unreliable = false }, i) => {
    const printed = blocks.map((b) => b.text.match(/Page (\d+) of \d+/)?.[1]).find(Boolean);
    const page = printed ? +printed : `photo ${i + 1}`;
    const lines = [];
    for (const b of blocks) {
      const rows = cellsOf(b.text);
      if (rows.length) {
        rows.forEach((cells, r) => {
          const extra = { crop: b.rows?.[r]?.crop, doubtful: b.rows?.[r]?.ok === false };
          // Label and value pairs only. A three-column row is an illustration, so it has no single value.
          if (cells.length === 2 || cells.length === 4) for (let c = 0; c < cells.length; c += 2) lines.push({ label: cells[c], value: cells[c + 1], ...extra });
          else lines.push({ label: cells[0] ?? "", value: cells.slice(1).join(" | "), columns: true, ...extra });
        });
      } else for (const s of plain(b.text).split(/(?<=[.!?])\s+(?=\p{Lu})/u)) if (s) lines.push({ text: s, crop: b.crop });
    }
    return { page, unreliable, lines: lines.map((l) => ({ ...l, ...typeOf(l), page, unreliable: unreliable || l.doubtful === true })) };
  });
}

const amount = (s) => { const m = s.match(/^(?:₹|Rs\.?)?\s*([\d,]+(?:\.\d+)?)(?:\/-)?$/i); return m ? digits(m[1]) : null; };
const years = (s) => { const m = s.match(/^(\d{1,2}) years?$/i); return m ? +m[1] : null; };
const SCHEDULE = { yearly: 12, annual: 12, annually: 12, "half-yearly": 6, "half yearly": 6, quarterly: 3, monthly: 1, single: "once", "one-time": "once" };
const often = (s) => SCHEDULE[s.toLowerCase()] ?? null;

// Exact labels only. The first match wins, so illustrated amounts can never pass as guaranteed ones.
const LABELS = [
  [/illustrat|assumed|not guaranteed/i, "illustrated", (s) => s],
  [/^policy term$/i, "policy_term", years],
  [/^premium pay(?:ing|ment) term$/i, "paying_term", years],
  [/^number of yearly premiums(?: payable)?$/i, "premium_count", (s) => (/^\d{1,2}$/.test(s) ? +s : null)],
  [/^(?:premium )?payment frequency$/i, "frequency", often],
  [/^(yearly|annual|half-yearly|quarterly|monthly|single) premium$/i, "premium", amount],
  [/^total (?:of all )?premiums? payable(?: over the premium paying term)?$/i, "total_premium", amount],
  [/^(?:sum assured on death(?: \(life cover\))?|life cover)$/i, "life_cover", amount],
  [/^(?:guaranteed )?(?:sum assured on maturity|maturity benefit)$/i, "maturity_amount", amount],
  [/^maturity date$/i, "maturity_date", readDate],
  [/^(?:date of commencement|risk start date|policy start date)$/i, "start_date", readDate],
  // Real lines whose type isn't clear enough to compare
  [/^(?:basic )?sum assured$/i, "unclear_life_cover", amount],
  [/^(?:instal?lment )?premium(?: amount)?$/i, "unclear_premium", amount],
  [/^term$/i, "unclear_paying_term", years],
];
const SENTENCES = [
  [/sum assured on death of (₹[\d,]+)/i, "life_cover", (m) => amount(m[1])],
  [/(?:sum assured on maturity|maturity benefit) of (₹[\d,]+)/i, "maturity_amount", (m) => amount(m[1])],
  [/maturity benefit is payable on (\d{1,2} [A-Za-z]+ \d{4}|[\d/]+)/i, "maturity_date", (m) => readDate(m[1])],
  [/returns under this policy are (not )?guaranteed\.$/i, "guarantee", (m) => (m[1] ? "no" : "yes")],
  [/may be surrendered .*after premiums have been paid for (\d+) full years/i, "early_exit", (m) => +m[1]],
  [/^the surrender value may be less than the total premiums paid\.$/i, "early_exit_note", () => true],
  [/cancel this policy within (\d+) days from the date you receive/i, "cancel_days", (m) => +m[1]],
];

function typeOf(line) {
  if (line.columns) return { field: "illustrated", read: line.value };
  if (line.text !== undefined) {
    for (const [re, field, read] of SENTENCES) { const m = line.text.match(re); if (m) return { field, read: read(m), guaranteed: field === "maturity_amount" && /guaranteed sum/i.test(line.text) }; }
    return { field: null, read: null };
  }
  for (const [re, field, read] of LABELS) {
    const m = line.label.match(re);
    if (m) return { field, read: read(line.value), ...(field === "premium" && { every: often(m[1]) }), guaranteed: field === "maturity_amount" && /^guaranteed/i.test(line.label) };
  }
  return { field: null, read: null };
}

export const allLines = (doc) => doc.flatMap((p) => p.lines);
const same = (a, b) => a.page === b.page && a.label === b.label && a.value === b.value && a.text === b.text;

/**
 * A quote is { field, page, label, value } for a table row or { field, page, text } for a sentence.
 * It passes only if the whole line is on that page and really is that field. Only spacing may differ.
 */
export function checkQuote(doc, quote) {
  const no = (reason) => ({ ok: false, reason });
  const q = { page: quote.page };
  for (const k of ["label", "value", "text"]) if (quote[k] !== undefined) q[k] = tidy(quote[k]);
  if (q.text === undefined && (!q.label || !q.value)) return no("incomplete");
  const hits = allLines(doc).filter((l) => same(l, q));
  if (!hits.length) return no("line_not_on_page");
  const line = hits.find((l) => l.field === quote.field);
  return line ? { ok: true, line } : no("wrong_field");
}

/** Every line whose type the code recognises, as quotes. Used when no quotes are supplied. */
export const findQuotes = (doc) => allLines(doc).filter((l) => l.field)
  .map(({ field, page, label, value, text }) => (text === undefined ? { field, page, label, value } : { field, page, text }));

const key = (v) => JSON.stringify(v);

/**
 * One field's value, only from quotes that pass. { state: "ok" | "missing" | "check", value, lines }.
 * All saved lines are searched for disagreement, even ones that weren't quoted.
 */
export function lookup(doc, quotes, field) {
  const passed = quotes.filter((q) => q.field === field).map((q) => checkQuote(doc, q)).filter((r) => r.ok).map((r) => r.line);
  if (!passed.length) {
    const unclear = allLines(doc).filter((l) => l.field === `unclear_${field}`);
    return unclear.length ? { state: "check", reason: "field_unclear", lines: unclear } : { state: "missing", lines: [] };
  }
  const lines = allLines(doc).filter((l) => l.field === field);
  const bad = (reason) => ({ state: "check", reason, lines });
  if (lines.some((l) => l.unreliable)) return bad("page_unreliable");
  if (lines.some((l) => l.read === null)) return bad("value_unreadable");
  if (new Set(lines.map((l) => key([l.read, l.every]))).size > 1) return bad("pages_disagree");
  return { state: "ok", value: lines[0].read, every: lines[0].every, lines, pages: new Set(lines.map((l) => l.page)).size };
}
