import { readPages } from "../../src/policy.mjs";
export { samplePolicy as sample } from "../../src/sample-policy.mjs";

/** pages: { 2: [["Policy term", "20 years"], "A sentence."] } */
export const policy = (pages, unreliable = []) => readPages(Object.entries(pages).map(([n, items]) => ({
  unreliable: unreliable.includes(+n),
  blocks: [...items.map((x) => ({ text: Array.isArray(x) ? `<table><tr>${x.map((c) => `<td>${c}</td>`).join("")}</tr></table>` : x })), { text: `Page ${n} of 9` }],
})));
export const yes = (said) => Object.fromEntries(Object.entries(said).map(([k, v]) => [k, { ...v, confirmed: true }]));
