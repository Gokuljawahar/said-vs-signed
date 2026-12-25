// Compares her five confirmed promises with the policy. Plain code only: no AI, no guesses.
import { addDays, addYears, sameDate } from "./dates.mjs";
import { findQuotes, lookup } from "./policy.mjs";

export const PROMISES = ["years", "premium", "withdraw", "guarantee", "cover"];
const result = (status, reason, lines = [], extra = {}) => ({ status, reason, lines, ...extra });
const ask = (reason) => result("ask", reason);

/**
 * said: { years, premium, withdraw, guarantee, cover }, each from hear() plus confirmed: true once she says yes.
 * coverConfirmed: the life cover amount she confirmed against the photo crop, if any.
 */
export function compareAll(said, doc, { quotes = findQuotes(doc), coverConfirmed = null } = {}) {
  const get = (field) => lookup(doc, quotes, field);
  const all = { years, premium, withdraw, guarantee, cover };
  return Object.fromEntries(PROMISES.map((p) => [p, before(p, said[p], get) ?? all[p](said[p], get, { coverConfirmed })]));
}

const PAPER = { years: ["paying_term"], premium: ["premium"], withdraw: ["maturity_date"], guarantee: ["guarantee"], cover: ["life_cover"] };

// Reasons not to compare at all, in order. null means go ahead.
function before(p, s, get) {
  if (!s) return ask("not_mentioned");
  if (s.forgot) return result("no_result", "forgot", PAPER[p].flatMap((f) => get(f).lines));
  if (s.ask) return ask(p === "guarantee" ? "was_full_amount_guaranteed" : "unclear");
  if (s.claim === "double") return result("please_check", "which_amount");
  if (s.vague) return result("please_check", "not_exact", PAPER[p].flatMap((f) => get(f).lines));
  if (p === "premium") {
    if (s.total) return ask("how_much_each_time");
    if (s.amount === undefined) return ask("how_much");
    if (!s.every) return ask("how_often");
  }
  if (p === "years" && !s.once && s.years === undefined) return ask("how_many_years");
  if (p === "cover" && s.amount === undefined) return ask("how_much");
  if (!s.confirmed) return ask("confirm_first");
  return null;
}
const unread = (f) => (f.state === "missing" ? result("not_found", "not_in_pages") : result("please_check", f.reason, f.lines));

/** The paying term, checked against the printed number of premiums. */
export function payingTerm(get) {
  const term = get("paying_term"), count = get("premium_count");
  if (term.state !== "ok") return term;
  if (count.state === "check") return { ...count, lines: [...term.lines, ...count.lines] };
  if (count.state === "ok" && count.value !== term.value) return { state: "check", reason: "pages_disagree", lines: [...term.lines, ...count.lines] };
  return term;
}
/** The premium, checked against the printed payment frequency. */
export function premiumFact(get) {
  const p = get("premium"), f = get("frequency");
  if (p.state !== "ok") return p;
  if (f.state === "check" || (f.state === "ok" && f.value !== p.every)) return { state: "check", reason: "pages_disagree", lines: [...p.lines, ...f.lines] };
  return p;
}

function years(s, get) {
  const prem = premiumFact(get);
  if (prem.state === "ok" && prem.every === "once")
    return s.once ? result("matches", "both_once", prem.lines) : s.years === 1 ? result("please_check", "once_or_one_year", prem.lines) : result("different", "years", prem.lines);
  const term = payingTerm(get);
  if (term.state !== "ok") return unread(term);
  if (s.once) return term.value === 1 ? result("please_check", "once_or_one_year", term.lines) : result("different", "years", term.lines);
  return result(s.years === term.value ? "matches" : "different", "years", term.lines);
}

function premium(s, get) {
  const p = premiumFact(get);
  if (p.state !== "ok") return unread(p);
  const often = s.every === p.every, amount = s.amount === p.value;
  const extra = {};
  if (!often && s.every !== "once" && p.every !== "once") {
    extra.saidPerYear = (s.amount * 12) / s.every;
    extra.paperPerYear = (p.value * 12) / p.every;
    extra.sameYearlyTotal = extra.saidPerYear === extra.paperPerYear;
  }
  if (often) return result(amount ? "matches" : "different", "amount", p.lines);
  // With different schedules, the amounts are compared per year where that is possible.
  const amountToo = extra.sameYearlyTotal === undefined ? !amount : !extra.sameYearlyTotal;
  return result("different", amountToo ? "amount_and_how_often" : "how_often", p.lines, extra);
}

function withdraw(s, get) {
  const exit = get("early_exit");
  const exitLines = [...exit.lines, ...get("early_exit_note").lines];
  const early = { earlyExit: exitLines };
  if (s.anyTime) {
    if (exit.state !== "ok") return unread(exit);
    return result("different", "not_any_time", exitLines);
  }
  const end = get("maturity_date");
  if (end.state !== "ok") return { ...unread(end), ...early };
  if (s.parts) return result("please_check", "part_payments", end.lines, early);
  if (s.deduction) return result("please_check", "may_mean_early_exit", [...end.lines, ...exitLines]);
  if (s.year) return result(s.year === end.value.y ? "matches" : "different", "maturity", end.lines, early);
  if (s.afterYears === undefined) return ask("when");
  const start = get("start_date");
  if (start.state !== "ok" || !Number.isInteger(s.afterYears)) return result("please_check", "start_date_unclear", [...end.lines, ...start.lines], early);
  const day = addYears(start.value, s.afterYears);
  const ok = sameDate(end.value, day) || sameDate(end.value, addDays(day, -1));
  return result(ok ? "matches" : "different", "maturity", end.lines, early);
}

function guarantee(s, get) {
  const g = get("guarantee"), m = get("maturity_amount");
  const fixed = m.lines.filter((l) => l.guaranteed);
  if (g.state === "check") return unread(g);
  if (g.state === "missing") {
    const hints = [...fixed, ...get("illustrated").lines];
    return hints.length ? result("please_check", "no_clear_statement", hints) : unread(g);
  }
  const lines = [...g.lines, ...fixed];
  if (g.value === "yes") return s.claim === "full" ? result("matches", "guaranteed", g.lines) : s.claim === "none" ? result("different", "guaranteed", g.lines) : result("please_check", "guaranteed", g.lines);
  if (s.claim === "none") return result("matches", "not_guaranteed", lines);
  if (s.claim === "part") return fixed.length ? result("matches", "part_guaranteed", lines) : result("please_check", "not_guaranteed", lines);
  return result("different", fixed.length ? "only_part_guaranteed" : "not_guaranteed", lines);
}

function cover(s, get, { coverConfirmed }) {
  const c = get("life_cover");
  if (c.state !== "ok") return unread(c);
  // Two different pages must agree, or she must confirm the amount against the photo.
  if (c.pages < 2 && coverConfirmed !== c.value) return result("please_check", "confirm_against_photo", c.lines);
  return result(s.amount === c.value ? "matches" : "different", "amount", c.lines);
}
