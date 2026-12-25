// Phrasings that aren't in comparison-cases.md. Each was tried because it could be heard wrongly.
import test from "node:test";
import assert from "node:assert/strict";
import { hear } from "../../src/speech.mjs";
import { readAmount } from "../../src/numbers.mjs";
import { compareAll } from "../../src/compare.mjs";
import { sample, yes } from "./helpers.mjs";

for (const [text, want] of [
  ["வருஷம் ஐம்பதாயிரம் பத்து வருஷம் கட்டணும்", { premium: { every: 12, amount: 50000 }, years: { years: 10 } }],
  ["வருஷத்துக்கு 50000 கட்டணும்", { premium: { every: 12, amount: 50000 } }],
  ["ஒரே தடவை ஐம்பதாயிரம் கட்டினா போதும், அஞ்சு வருஷம் கழிச்சு எடுக்கலாம்", { years: { once: true }, premium: { amount: 50000, every: "once" }, withdraw: { afterYears: 5 } }],
  ["இறந்தா ஆறு லட்சம் கிடைக்கும்", { cover: { amount: 600000 } }],
  ["மாசா மாசம் 5000 கிடைக்கும்", { withdraw: { parts: true } }],
  ["I have to pay 50,000 every year for 10 years", { premium: { every: 12, amount: 50000 }, years: { years: 10 } }],
  ["அஞ்சு வருஷத்துக்கு அப்புறம் கட்ட வேண்டாம்", { years: { ask: true } }],
  ["ஒரு தடவை இல்ல, பத்து வருஷம் கட்டணும்", { years: { ask: true, years: 10 } }],
  ["I don't have to pay every year", { years: { ask: true } }],
  ["5 முதல் 6 வருஷம் கட்டணும்", { years: { vague: true } }],
]) test(text, () => assert.deepEqual(hear(text), want));

test("an unclear answer is never compared, even if marked confirmed", () => {
  for (const t of ["ஒரு தடவை இல்ல, பத்து வருஷம் கட்டணும்", "I pay once, I pay for 10 years"])
    assert.equal(compareAll(yes(hear(t)), sample("sample-1-four-differ")).years.status, "ask");
});
for (const [t, v] of [["இருபத்தி அஞ்சாயிரம்", 25000], ["இருபத்தைந்தாயிரம்", 25000], ["ரெண்டாயிரத்து ஐநூறு", 2500], ["one lakh twenty five thousand", 125000]])
  test(t, () => assert.deepEqual(readAmount(t), { status: "ok", value: v }));
test("bad comma grouping is asked again", () => assert.equal(readAmount("1,2345").status, "ask"));
