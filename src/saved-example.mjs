// "Try the sample": a saved result. No code, no Sarvam call, no credits.
import { readFileSync } from "node:fs";
import { daysLeft } from "./dates.mjs";
import { renderResults } from "./results.mjs";
import { SAID } from "./sample-answers.mjs";

const ARRIVED = "11/12/2026", SEEN = { y: 2026, m: 12, d: 29 };
const BANNER = ["இது சேமிச்சு வச்ச உதாரணம். மாதிரி பாலிசி 1, கற்பனை நபர்கள், 29 டிசம்பர் 2026 தேதிப்படி.", "This is a saved example: sample policy 1, with invented people, as seen on 29 December 2026."];
let page;
export function savedExample() {
  if (page) return page;
  const doc = JSON.parse(readFileSync(new URL("../samples/saved-example.json", import.meta.url), "utf8"));
  const window = daysLeft({ arrivedText: ARRIVED, printedDays: 30, today: SEEN });
  return (page = renderResults(SAID[1], doc, { window, banner: BANNER }));
}
