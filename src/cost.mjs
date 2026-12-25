// What she thought she would pay beside what the policy says. Never a saving and never a refund.
import { findQuotes, lookup } from "./policy.mjs";
import { payingTerm, premiumFact } from "./compare.mjs";

/**
 * paper.total appears only when the yearly premium and the paying term were both read
 * without any doubt, and the policy's own printed total (if there is one) agrees.
 */
export function costSummary(said, doc, { quotes = findQuotes(doc) } = {}) {
  const get = (f) => lookup(doc, quotes, f);
  const p = said.premium, y = said.years;
  const okPremium = p?.confirmed && !p.vague && !p.ask && !p.total && p.amount !== undefined && p.every;
  const okYears = y?.confirmed && !y.vague && !y.ask && (y.once || y.years !== undefined);
  const thought = okPremium ? { amount: p.amount, every: p.every, years: okYears && !y.once && p.every !== "once" ? y.years : null } : null;

  const prem = premiumFact(get), term = payingTerm(get), printed = get("total_premium");
  const paper = { amount: null, every: null, years: null, total: null, lines: [] };
  if (prem.state === "ok") { paper.amount = prem.value; paper.every = prem.every; paper.lines.push(...prem.lines); }
  if (term.state === "ok" && prem.every !== "once") { paper.years = term.value; paper.lines.push(...term.lines); }
  if (prem.state === "ok" && prem.every === 12 && term.state === "ok") {
    const total = prem.value * term.value;
    if (printed.state === "missing" || (printed.state === "ok" && printed.value === total)) paper.total = total;
  }
  return { thought, paper };
}
