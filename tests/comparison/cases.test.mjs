// One test per row of tests/comparison-cases.md, with the same numbers.
import test from "node:test";
import assert from "node:assert/strict";
import { readAmount } from "../../src/numbers.mjs";
import { hear } from "../../src/speech.mjs";
import { compareAll } from "../../src/compare.mjs";
import { checkQuote, findQuotes } from "../../src/policy.mjs";
import { daysLeft, readDate, showDate, todayInIndia } from "../../src/dates.mjs";
import { policy, sample, yes } from "./helpers.mjs";

const s1 = sample("sample-1-four-differ");
const is = assert.equal, same = assert.deepEqual;
const run = (key, said, doc = s1, opts) => compareAll(yes({ [key]: said }), doc, opts)[key];
const say = (key, text, doc, opts) => run(key, hear(text, { about: key })[key], doc, opts);
const START = ["Date of commencement", "7 December 2026"], END = ["Maturity Date", "7 December 2046"];
const EXIT = "The policy may be surrendered for a surrender value after premiums have been paid for 2 full years.";
const NOTE = "The surrender value may be less than the total premiums paid.";
const yearly = (a) => policy({ 2: [["Yearly premium", a], ["Premium payment frequency", "Yearly"]] });

// 1
for (const [n, text, want] of [
  ["1.1", "ஐந்து வருஷம்", 5], ["1.2", "அஞ்சு வருஷம்", 5], ["1.3", "பதினைந்து வருஷம்", 15],
  ["1.23", "ரெண்டு வருஷம்", 2], ["1.24", "மூணு வருஷம்", 3], ["1.25", "பதினஞ்சு வருஷம்", 15],
]) test(n, () => is(hear(text, { about: "years" }).years.years, want));
for (const [n, text, want] of [
  ["1.4", "ஐம்பதாயிரம்", 50000], ["1.5", "அம்பதாயிரம்", 50000], ["1.6", "நாலாயிரம்", 4000], ["1.7", "ஆறு லட்சம்", 600000],
  ["1.8", "5 லட்சம்", 500000], ["1.9", "5 lakh", 500000], ["1.10", "5.5 லட்சம்", 550000], ["1.11", "அரை லட்சம்", 50000],
  ["1.12", "முக்கால் லட்சம்", 75000], ["1.13", "ஒன்றேகால் லட்சம்", 125000], ["1.14", "ஒன்றரை லட்சம்", 150000],
  ["1.15", "ஒன்னரை லட்சம்", 150000], ["1.16", "இரண்டரை லட்சம்", 250000], ["1.17", "ஐந்து லட்சத்து அறுபத்தைந்தாயிரம்", 565000],
  ["1.18", "ஒரு கோடி", 10000000], ["1.19a", "₹6,00,000", 600000], ["1.19b", "600000", 600000], ["1.20", "₹600,000", 600000],
  ["1.26", "ரெண்டரை லட்சம்", 250000], ["1.27", "ஏழரை லட்சம்", 750000], ["1.28", "அஞ்சு லட்சத்து அறுபத்தஞ்சாயிரம்", 565000],
]) test(n, () => same(readAmount(text), { status: "ok", value: want }));
test("1.21", () => is(say("cover", "ஆறு").status, "ask"));
test("1.22", () => { for (const t of ["பிம்பு லட்சம்", "பிம்பாயிரம்", "ஐந்து லட்சத்து பிம்பாயிரம்"]) is(readAmount(t).status, "ask", t); });

// 2
for (const [n, t] of [["2.1", "சுமார் 6 லட்சம்"], ["2.2", "சுமார் 10 லட்சம்"], ["2.3", "6 லட்சத்துக்கு மேல"], ["2.4", "அஞ்சு ஆறு லட்சம்"]])
  test(n, () => is(say("cover", t).status, "please_check"));
test("2.5", () => is(run("cover", { amount: 600000 }).status, "matches"));
for (const [n, t] of [["2.6", "ஞாபகம் இல்லை"], ["2.7", "ஞாபகம் இல்ல"]])
  test(n, () => { const r = say("cover", t); is(r.status, "no_result"); is(r.lines[0].value, "₹6,00,000"); });

// 3
const p48 = yearly("₹48,000");
test("3.1", () => is(say("premium", "₹50,000 every year").status, "matches"));
test("3.2", () => { const r = say("premium", "₹4,000 a month", p48); same([r.status, r.reason, r.sameYearlyTotal, r.saidPerYear], ["different", "how_often", true, 48000]); });
test("3.3", () => { const r = say("premium", "₹4,500 a month", p48); same([r.status, r.reason, r.saidPerYear], ["different", "amount_and_how_often", 54000]); });
test("3.4", () => { const r = say("premium", "₹12,000 every 3 months", p48); same([r.status, r.reason, r.sameYearlyTotal], ["different", "how_often", true]); });
test("3.5", () => { const r = say("premium", "₹40,000 every year"); same([r.status, r.reason], ["different", "amount"]); });
test("3.6", () => { const r = say("premium", "₹50,000"); same([r.status, r.reason], ["ask", "how_often"]); });
test("3.7", () => { const r = say("premium", "₹5,00,000 in total"); same([r.status, r.reason], ["ask", "how_much_each_time"]); });
test("3.8", () => is(say("premium", "₹50,000 every year", policy({ 2: [["Total premiums payable", "₹5,00,000"]] })).status, "not_found"));
for (const [n, t, every] of [["3.9", "மாசா மாசம்", 1], ["3.10", "மூணு மாசத்துக்கு ஒரு தடவை", 3], ["3.11", "ஆறு மாசத்துக்கு ஒரு தடவை", 6], ["3.12", "வருஷா வருஷம்", 12]])
  test(n, () => { for (const about of ["premium", undefined]) same(hear(t, { about }), { premium: { every } }); });

// 4
const single = policy({ 2: [["Single premium", "₹50,000"]] });
test("4.1", () => is(say("years", "ஒரே தடவை கட்டினா போதும்").status, "different"));
test("4.2", () => is(say("years", "ஒரே தடவை கட்டினா போதும்", single).status, "matches"));
test("4.3", () => { const h = hear("வருஷத்துக்கு ஒரு தடவை", { about: "years" }); same(h, { premium: { every: 12 } }); is(compareAll(yes(h), s1).years.status, "ask"); });
test("4.4", () => is(say("years", "10 years").status, "matches"));
test("4.5", () => is(say("years", "20 years").status, "different"));
test("4.6", () => is(say("years", "10 years", policy({ 2: [["Policy term", "20 years"]] })).status, "not_found"));
test("4.7", () => { const h = hear("அஞ்சு வருஷம் கட்டணும்"); same(h, { years: { years: 5 } }); is(run("years", h.years).status, "different"); });

// 5
const early = (r) => r.earlyExit.map((l) => l.text);
const dates = (a, b) => policy({ 2: [["Risk start date", a], ["Maturity Date", b]] });
test("5.1", () => is(run("withdraw", { afterYears: 5 }, policy({ 2: [START, END] })).status, "different"));
test("5.2", () => { const r = say("withdraw", "after 5 years"); is(r.status, "different"); same(early(r), [EXIT, NOTE]); assert(r.lines.every((l) => l.field === "maturity_date")); });
test("5.3", () => { const r = run("withdraw", { afterYears: 5 }, policy({ 3: [EXIT] })); is(r.status, "not_found"); same(early(r), [EXIT]); });
test("5.4", () => { const r = say("withdraw", "after 5 years, with a deduction"); is(r.status, "please_check"); assert(r.lines.some((l) => l.field === "early_exit") && r.lines.some((l) => l.field === "maturity_date")); });
test("5.5", () => is(say("withdraw", "after 20 years").status, "matches"));
test("5.6", () => { for (const t of ["in 2046", "2046ல"]) is(say("withdraw", t).status, "matches", t); });
test("5.7", () => { const r = run("withdraw", { afterYears: 16 }, dates("14/11/2026", "13/11/2042")); is(r.status, "matches"); is(r.lines[0].value, "13/11/2042"); });
test("5.8", () => is(run("withdraw", { afterYears: 20 }, policy({ 2: [START, ["Policy term", "20 years"]] })).status, "not_found"));
test("5.9", () => { const h = hear("Some money every 5 years"); same(h, { withdraw: { parts: true } }); is(run("withdraw", h.withdraw).status, "please_check"); });
test("5.10", () => { const h = hear("அஞ்சு வருஷம் கழிச்சு எடுக்கலாம்"); same(h, { withdraw: { afterYears: 5 } }); is(run("withdraw", h.withdraw).status, "different"); });
test("5.11", () => { const r = say("withdraw", "எப்ப வேணா எடுக்கலாம்", policy({ 3: [EXIT, NOTE] })); is(r.status, "different"); is(r.lines[0].text, EXIT); });
test("5.12", () => is(say("withdraw", "எப்ப வேணா எடுக்கலாம்", policy({ 2: [START, END] })).status, "not_found"));
test("5.13", () => { const r = run("withdraw", { afterYears: 16 }, dates("14/11/2026", "12/11/2042")); is(r.status, "different"); is(r.lines[0].value, "12/11/2042"); });

// 6
const NOT = "Bonuses and returns under this policy are not guaranteed.", ALL = "The returns under this policy are guaranteed.";
const FIXED = ["Guaranteed sum assured on maturity", "₹4,80,000"];
test("6.1", () => is(say("guarantee", "guaranteed", policy({ 3: [ALL] })).status, "matches"));
test("6.2", () => is(say("guarantee", "guaranteed", policy({ 3: [NOT] })).status, "different"));
const both = (r) => assert(r.lines.some((l) => l.text === NOT) && r.lines.some((l) => l.value === "₹4,80,000"));
test("6.3", () => { const r = say("guarantee", "guaranteed"); same([r.status, r.reason], ["different", "only_part_guaranteed"]); both(r); is(compareAll({ guarantee: { claim: "full" } }, s1).guarantee.status, "ask"); });
test("6.4", () => { const r = say("guarantee", "some is guaranteed"); is(r.status, "matches"); both(r); });
test("6.5", () => is(say("guarantee", "guaranteed", policy({ 2: [FIXED] })).status, "please_check"));
test("6.6", () => is(say("guarantee", "guaranteed", policy({ 4: [["Illustrated maturity benefit at assumed 8%", "₹12,40,000"]] })).status, "please_check"));
test("6.7", () => is(say("guarantee", "not guaranteed").status, "matches"));
for (const [n, t] of [["6.8", "FD மாதிரி"], ["6.9", "கண்டிப்பா கிடைக்கும்"]])
  test(n, () => { const r = say("guarantee", t); same([r.status, r.reason], ["ask", "was_full_amount_guaranteed"]); });
test("6.10", () => { const r = say("guarantee", "டபுள் ஆகும்"); same([r.status, r.reason], ["please_check", "which_amount"]); });
test("6.11", () => is(compareAll({ guarantee: { claim: "full", confirmed: false } }, s1).guarantee.status, "ask"));

// 7
const D = (s) => readDate(s), show = (d) => showDate(d);
const left = (today, printedDays = 30, arrivedText = "11/12/2026", more = {}) => daysLeft({ arrivedText, printedDays, today: D(today), ...more });
test("7.1", () => is(show(D("05/12/2026")), "5 December 2026"));
test("7.2", () => is(show(D("11-12-26")), "11 December 2026"));
for (const [n, t] of [["7.3", "12/13/2026"], ["7.4", "31/11/2026"], ["7.5", "போன வாரம்"], ["7.6", "11-ஆம் தேதி"]])
  test(n, () => { is(D(t), null); const r = left("29/12/2026", 30, t); same([r.status, r.letter, r.daysLeft], ["ask", false, undefined]); });
test("7.7", () => is(left("10/12/2026").status, "ask"));
test("7.8", () => is(left("29/12/2026", 30, "05/12/2026", { policyDate: D("07/12/2026") }).status, "ask"));
test("7.9", () => { const r = left("29/12/2026"); same([r.status, r.daysLeft, show(r.usual)], ["open", 12, "10 January 2027"]); });
test("7.10", () => { const r = left("10/01/2027"); same([r.status, r.letter], ["last_day", true]); });
test("7.11", () => { const r = left("11/01/2027"); same([r.status, r.letter], ["closed", false]); });
test("7.12", () => is(daysLeft({ arrivedText: "11/12/2026", printedDays: 30, today: todayInIndia(new Date("2026-12-29T19:00:00Z")) }).daysLeft, 11));
test("7.13", () => { const r = left("20/12/2026", 15); same([show(r.printed), show(r.usual), r.differs, r.daysLeft], ["26 December 2026", "10 January 2027", true, 6]); });
test("7.14", () => { const r = left("29/12/2026", 15); same([r.status, r.contactToday, r.letter, r.mayBeRefused], ["please_check", true, true, true]); });
test("7.15", () => { const r = left("29/12/2026", null); same([r.usualRuleOnly, r.daysLeft], [true, 12]); });
test("7.16", () => { const r = left("11/01/2027", 15); same([r.status, r.letter], ["closed", false]); });

// 8
const q = (field, label, value, page = 2) => ({ field, page, label, value });
test("8.1", () => assert(checkQuote(s1, q("paying_term", "Premium paying term", "10 years")).ok));
test("8.2", () => assert(checkQuote(s1, q("paying_term", "Premium  paying\nterm", " 10  years")).ok));
for (const [n, key, said, quote] of [
  ["8.3", "years", { years: 10 }, { field: "paying_term", page: 2, text: "Premium must be paid for 10 years." }],
  ["8.4", "years", { years: 10 }, q("paying_term", "Premium paying term", "12 years")],
  ["8.5", "years", { years: 10 }, q("paying_term", "Policy term", "20 years")],
  ["8.6", "cover", { amount: 600000 }, q("life_cover", "Guaranteed sum assured on maturity", "₹4,80,000")],
  ["8.7", "premium", { amount: 50000, every: 12 }, q("premium", "Total premiums payable over the premium paying term", "₹5,00,000")],
  ["8.8", "guarantee", { claim: "full" }, q("guarantee", "Illustrated maturity benefit (not guaranteed)", "₹7,20,000 | ₹12,40,000", 4)],
  ["8.9", "guarantee", { claim: "full" }, { field: "guarantee", page: 3, text: "returns under this policy are" }],
  ["8.10", "years", { years: 10 }, q("paying_term", "Premium paying term", "20 years")],
  ["8.11", "years", { years: 10 }, q("paying_term", "Premium paying term", "10 years", 3)],
]) test(n, () => {
  assert(!checkQuote(s1, quote).ok);
  is(run(key, said, s1, { quotes: [quote] }).status, "not_found");
  is(run(key, said, s1, { quotes: [quote, ...findQuotes(s1)] }).status === "not_found", false);
});

// 9
const L = (v) => ["Sum assured on death", v];
const six = { amount: 600000 }, one = policy({ 2: [L("₹6,00,000")] });
test("9.1", () => is(run("cover", six).status, "matches"));
test("9.2", () => is(run("cover", six, one).status, "please_check"));
test("9.3", () => { is(run("cover", six, one, { coverConfirmed: 600000 }).status, "matches"); is(run("cover", { amount: 5 }, one, { coverConfirmed: 600000 }).status, "different"); });
test("9.4", () => is(run("cover", six, policy({ 2: [L("₹6,00,000")], 3: ["The sum assured on death of ₹4,80,000 is payable."] })).status, "please_check"));
test("9.5", () => is(run("cover", six, policy({ 2: [L("₹6,00,000"), L("₹6,00,000")] })).status, "please_check"));
test("9.6", () => is(run("years", { years: 10 }, policy({ 2: [["Premium paying term", "10 years"]] }, [2])).status, "please_check"));

// 10
const h10 = hear("அஞ்சு வருஷம் கட்டினா போதும், பத்து வருஷம் கழிச்சு பத்து லட்சம் கிடைக்கும்");
test("10.1", () => same(h10.years, { years: 5 }));
test("10.2", () => same(h10.withdraw, { afterYears: 10 }));
test("10.3", () => same(h10.maturityAmount, { amount: 1000000 }));
test("10.4", () => { is(h10.cover, undefined); is(compareAll(yes(h10), s1).cover.status, "ask"); });
test("10.5", () => { is(h10.premium, undefined); is(h10.guarantee, undefined); });
