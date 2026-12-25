// The three sample policies end to end, and the cost shown at the top of the results.
import test from "node:test";
import assert from "node:assert/strict";
import { compareAll, PROMISES } from "../../src/compare.mjs";
import { costSummary } from "../../src/cost.mjs";
import { daysLeft } from "../../src/dates.mjs";
import { hear } from "../../src/speech.mjs";
import { renderResults } from "../../src/results.mjs";
import { SAID } from "../../src/sample-answers.mjs";
import { policy, sample, yes } from "./helpers.mjs";

const doc = { 1: sample("sample-1-four-differ"), 2: sample("sample-2-all-match"), 3: sample("sample-3-pages-missing") };
const statuses = (n) => PROMISES.map((p) => compareAll(SAID[n], doc[n])[p].status);
const same = assert.deepEqual, is = assert.equal;

test("sample 1: four differ, life cover matches", () => same(statuses(1), ["different", "different", "different", "different", "matches"]));
test("sample 2: everything matches", () => same(statuses(2), Array(5).fill("matches")));
test("sample 3: nothing found", () => same(statuses(3), Array(5).fill("not_found")));

test("the demo sentence", () => {
  const h = hear("He told me it's like an FD, I pay once and take it out after five years.");
  same(h, { guarantee: { ask: "guarantee" }, years: { once: true }, withdraw: { afterYears: 5 } });
});

test("cost, sample 1: ₹50,000 once beside ₹50,000 a year for 10 years, ₹5,00,000 in total", () => {
  const c = costSummary(SAID[1], doc[1]);
  same(c.thought, { amount: 50000, every: "once", years: null });
  same([c.paper.amount, c.paper.every, c.paper.years, c.paper.total], [50000, 12, 10, 500000]);
  const html = renderResults(SAID[1], doc[1]);
  for (const s of ["₹50,000 once", "₹50,000 a year for 10 years", "₹5,00,000 in total"]) assert(html.includes(s), s);
});

const P = ["Yearly premium", "₹50,000"], T = ["Premium paying term", "10 years"];
const total = (rows, bad) => costSummary(SAID[1], policy({ 2: rows }, bad)).paper.total;
test("total: needs both the yearly premium and the paying term", () => {
  is(total([P, T]), 500000);
  is(total([P]), null);
  is(total([T]), null);
  is(total([P, ["Policy term", "20 years"]]), null);
  is(total([["Monthly premium", "₹5,000"], T]), null);
  is(total([["Total premiums payable", "₹5,00,000"]]), null);
});
test("total: hidden when anything about the reading is in doubt", () => {
  is(total([P, T], [2]), null); // rows couldn't be separated
  is(total([P, T, ["Premium paying term", "12 years"]]), null);
  is(total([P, ["Yearly premium", "₹80,000"], T]), null);
  is(total([["Yearly premium", "₹5O,000"], T]), null);
  is(total([P, T, ["Number of yearly premiums payable", "12"]]), null);
  is(total([P, T, ["Premium payment frequency", "Monthly"]]), null);
  is(total([P, T, ["Total premiums payable", "₹6,00,000"]]), null);
  is(total([P, T, ["Total premiums payable", "₹5,00,000"]]), 500000);
});
test("her side stays empty until she confirms", () => is(costSummary(hear("₹50,000 pay once"), doc[1]).thought, null));

test("the page never says saving, refund, fraud or 'you should cancel'", () => {
  for (const n of [1, 2, 3]) {
    const html = renderResults(SAID[n], doc[n]);
    assert(!/you (?:will|can|could) (?:save|get back)|guaranteed (?:saving|refund)|fraud|liar|should cancel/i.test(html));
  }
  assert(!/in total/.test(renderResults(SAID[3], doc[3])));
});
test("text from a policy is escaped", () => {
  const html = renderResults(yes({ cover: { amount: 600000 } }), policy({ 2: [["Sum assured", "&lt;img src=x&gt;"]] }));
  assert(html.includes("&lt;img") && !html.includes("<img src=x"));
});
test("days left come first on the results screen", () => {
  const html = renderResults(SAID[1], doc[1], { window: daysLeft({ arrivedText: "11/12/2026", printedDays: 30, today: { y: 2026, m: 12, d: 29 } }) });
  assert(html.includes("12 days left"));
  assert(html.indexOf("12 days left") < html.indexOf("What you thought you would pay"));
});
