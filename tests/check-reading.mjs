// Accept a page only if two different readings agree row by row. Plain code, no AI.
const clean = (s) => s.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, " ").trim();
const key = (s) => s.replace(/[\s|]+/g, "");
const tableRows = (t) => [...t.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)].map((r) => [...r[1].matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gs)].map((c) => clean(c[1]))).filter((r) => r.some(Boolean));

export function read(res) {
  const page = res.documents[0].pages[0], rows = [], text = [], blocks = [];
  for (const b of page.blocks) {
    if (b.text.includes("<tr")) { const r = tableRows(b.text); rows.push(...r); blocks.push({ ...b, rows: r }); }
    else { const t = b.text.split("\n").map(clean).filter(Boolean); text.push(...t); blocks.push({ ...b, lines: t }); }
  }
  return { rows, text, blocks, w: page.image_width, h: page.image_height };
}
// Version B as single rows. Blocks side by side on the same height are one row.
function bLines(b) {
  const out = [...b.rows.map((r) => r.join(" ")), ...b.text];
  const s = b.blocks.filter((x) => x.lines).map((x) => ({ t: x.lines.join(" "), y: (x.coordinates.y1 + x.coordinates.y2) / 2, x: x.coordinates.x1 })).sort((p, q) => p.y - q.y);
  let g = [];
  for (const x of [...s, { y: Infinity }]) {
    if (g.length && x.y - g[0].y > 25) { if (g.length > 1) out.push(g.sort((p, q) => p.x - q.x).map((p) => p.t).join(" ")); g = []; }
    g.push(x);
  }
  return new Set(out.map(key));
}
const nums = (r) => new Set([...r.rows.flat(), ...r.text].flatMap((s) => s.match(/\d+(?:[.,/]\d+)*/g) ?? []));

const MON = "january february march april may june july august september october november december".split(" ");
export function date(s) {
  let m = s.match(/^(\d{1,2}) ([A-Za-z]+) (\d{4})$/); if (m && MON.includes(m[2].toLowerCase())) return [+m[1], MON.indexOf(m[2].toLowerCase()) + 1, +m[3]];
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/); return m && +m[2] <= 12 ? [+m[1], +m[2], +m[3]] : null;
}
const years = (s) => { const m = s.match(/^(\d{1,2}) years?$/i); return m ? +m[1] : null; };
const rupees = (s) => (/^(₹|Rs\.?) ?\d{1,3}(,\d{2,3})*$/.test(s) ? +s.replace(/\D/g, "") : null);
const whole = (s) => (/^\d{1,3}$/.test(s) ? +s : null);
const FIELDS = [ // first match wins; look-alike labels stay separate fields
  [/^number of .*premium/i, "premium_count", whole], [/^total .*premium/i, "total_premium", rupees], [/frequency|mode$/i, "frequency", (s) => (/^(yearly|annual|half.?yearly|quarterly|monthly|single)$/i.test(s) ? s : null)],
  [/^(yearly|annual\w*) premium$/i, "yearly_premium", rupees], [/^premium paying term$/i, "premium_paying_term", years], [/^policy term$/i, "policy_term", years],
  [/^maturity date$/i, "maturity_date", date], [/^(date of commencement|risk start date)$/i, "start_date", date],
  [/sum assured on death/i, "life_cover", rupees], [/(sum assured|benefit) (on|at) maturity|maturity benefit/i, "maturity_amount", rupees],
];

export function check(A, B) {
  const no = (reason) => ({ ok: false, reason });
  if (!A.rows.length && !A.text.length) return no("nothing could be read");
  const lines = bLines(B);
  for (const r of A.rows) if (!lines.has(key(r.join(" ")))) return no(`the two readings disagree on "${r[0]}"`);
  if (!A.rows.length && B.rows.length > 2) return no("a table was seen in only one reading");
  const a = nums(A), b = nums(B);
  if ([...a].some((n) => !b.has(n)) || [...b].some((n) => !a.has(n))) return no("the two readings have different numbers");
  const f = {}, pairs = [];
  for (const [row, r] of A.rows.entries()) {
    if (r.length % 2) continue; // tables with several value columns: agreement check only
    for (let i = 0; i < r.length; i += 2) {
      const d = FIELDS.find(([re]) => re.test(r[i])); let v = null;
      if (d) {
        v = d[2](r[i + 1]); if (v === null) return no(`"${r[i + 1]}" does not fit "${r[i]}"`);
        if (d[1] in f && String(f[d[1]]) !== String(v)) return no(`two values for ${d[1]}`);
        f[d[1]] = v;
      }
      pairs.push({ row, label: r[i], value: r[i + 1], field: d?.[1] ?? null });
    }
  }
  const has = (...k) => k.every((x) => x in f);
  if (has("yearly_premium", "premium_paying_term", "total_premium") && f.yearly_premium * f.premium_paying_term !== f.total_premium) return no("yearly premium x years is not the total premium");
  if (has("premium_count", "premium_paying_term") && f.premium_count !== f.premium_paying_term) return no("number of premiums does not fit the paying term");
  if (has("start_date", "policy_term", "maturity_date") && (f.start_date[2] + f.policy_term !== f.maturity_date[2] || f.start_date[1] !== f.maturity_date[1])) return no("start date + policy term is not the maturity date");
  if (has("premium_paying_term", "policy_term") && f.premium_paying_term > f.policy_term) return no("paying term is longer than the policy term");
  return { ok: true, pairs, fields: f };
}
