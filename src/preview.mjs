// Writes the results screen for the three sample policies to preview/. Uses no API and no credits.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { samplePolicy } from "./sample-policy.mjs";
import { renderResults } from "./results.mjs";
import { SAID } from "./sample-answers.mjs";

const own = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8").replaceAll("url(/fonts/", "url(../public/fonts/");
// These files open without the server, so the style and script go inside them
const inline = (html) => html.replace('<link rel="stylesheet" href="/app.css">', () => `<style>${own("app.css")}</style>`).replace('<script src="/lang.js"></script>', () => `<script>${own("lang.js")}</script>`);
mkdirSync("preview", { recursive: true });
["sample-1-four-differ", "sample-2-all-match", "sample-3-pages-missing"].forEach((name, i) => writeFileSync(`preview/${name}.html`, inline(renderResults(SAID[i + 1], samplePolicy(name)))));
console.log("Wrote preview/*.html");
