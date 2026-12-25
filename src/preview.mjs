// Writes the results screen for the three sample policies to preview/. Uses no API and no credits.
import { mkdirSync, writeFileSync } from "node:fs";
import { sample } from "../tests/comparison/helpers.mjs";
import { renderResults } from "./results.mjs";
import { SAID } from "./sample-answers.mjs";

mkdirSync("preview", { recursive: true });
["sample-1-four-differ", "sample-2-all-match", "sample-3-pages-missing"].forEach((name, i) => writeFileSync(`preview/${name}.html`, renderResults(SAID[i + 1], sample(name))));
console.log("Wrote preview/*.html");
