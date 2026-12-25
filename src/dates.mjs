// Dates are plain { y, m, d } values. No time zones except in todayInIndia.
const MONTHS = "january february march april may june july august september october november december".split(" ");
const ms = ({ y, m, d }) => Date.UTC(y, m - 1, d);
const from = (t) => { const x = new Date(t); return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() }; };
const DAY = 86_400_000;

export const addDays = (a, n) => from(ms(a) + n * DAY);
export const addYears = (a, n) => from(Date.UTC(a.y + n, a.m - 1, a.d));
export const daysBetween = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
export const sameDate = (a, b) => ms(a) === ms(b);
export const showDate = ({ y, m, d }) => `${d} ${MONTHS[m - 1][0].toUpperCase()}${MONTHS[m - 1].slice(1)} ${y}`;
export const todayInIndia = (now = new Date()) => from(now.getTime() + 5.5 * 3_600_000);

/** Day first, or "7 December 2026". Anything else, or a date that doesn't exist, is null. */
export function readDate(text) {
  const s = text.trim().replace(/\s+/g, " ");
  let y, m, d;
  const n = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/);
  const w = s.match(/^(\d{1,2}) ([A-Za-z]+),? (\d{4})$/);
  if (n) [d, m, y] = [+n[1], +n[2], n[3].length === 2 ? 2000 + +n[3] : +n[3]];
  else if (w) [d, m, y] = [+w[1], MONTHS.indexOf(w[2].toLowerCase()) + 1, +w[3]];
  else return null;
  if (m < 1 || m > 12 || d < 1) return null;
  const date = from(Date.UTC(y, m - 1, d));
  return date.m === m && date.d === d ? date : null;
}

export const USUAL_DAYS = 30;

/** policyDate is optional. printedDays is null when no period was found, "conflict" when pages disagree. */
export function daysLeft({ arrivedText, policyDate = null, printedDays = null, today = todayInIndia() }) {
  const arrived = readDate(arrivedText);
  const ask = (reason) => ({ status: "ask", reason, letter: false });
  if (!arrived) return ask("arrival_date_unclear");
  if (daysBetween(today, arrived) > 0) return ask("arrival_in_future");
  if (policyDate && daysBetween(arrived, policyDate) > 0) return ask("arrived_before_policy_date");
  const usual = addDays(arrived, USUAL_DAYS);
  const left = (last) => daysBetween(today, last);
  if (printedDays === "conflict") return { status: "please_check", reason: "printed_periods_disagree", usual, letter: left(usual) >= 0 };
  const printed = printedDays === null ? null : addDays(arrived, printedDays);
  const lasts = printed ? [printed, usual] : [usual];
  const open = lasts.filter((x) => left(x) >= 0);
  const base = { printed, usual, usualRuleOnly: !printed, differs: printed !== null && printedDays !== USUAL_DAYS };
  if (!open.length) return { ...base, status: "closed", letter: false };
  if (open.length < lasts.length) return { ...base, status: "please_check", reason: "one_date_passed", contactToday: true, mayBeRefused: true, letter: true };
  const days = Math.min(...open.map(left));
  return { ...base, status: days === 0 ? "last_day" : "open", daysLeft: days, letter: true };
}
