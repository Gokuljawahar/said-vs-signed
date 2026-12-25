import { readFileSync } from "node:fs";
import { readPages } from "../../src/policy.mjs";

/** Builds a policy from the sample HTML, in the same block shape Sarvam returns. */
export function sample(name) {
  const html = readFileSync(new URL(`../../samples/${name}.html`, import.meta.url), "utf8");
  return readPages([...html.matchAll(/<section>(.*?)<\/section>/gs)].map(([, s]) => ({
    blocks: [...s.matchAll(/<table>.*?<\/table>|<(p|h1|h2|footer)>.*?<\/\1>/gs)].map((m) => ({ text: m[0] })),
  })));
}
/** pages: { 2: [["Policy term", "20 years"], "A sentence."] } */
export const policy = (pages, unreliable = []) => readPages(Object.entries(pages).map(([n, items]) => ({
  unreliable: unreliable.includes(+n),
  blocks: [...items.map((x) => ({ text: Array.isArray(x) ? `<table><tr>${x.map((c) => `<td>${c}</td>`).join("")}</tr></table>` : x })), { text: `Page ${n} of 9` }],
})));
export const yes = (said) => Object.fromEntries(Object.entries(said).map(([k, v]) => [k, { ...v, confirmed: true }]));
