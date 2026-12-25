// Reads one of our invented sample policies, in the same block shape Sarvam returns.
import { readFileSync } from "node:fs";
import { readPages } from "./policy.mjs";

export function samplePolicy(name) {
  if (!/^sample-[\w-]+$/.test(name)) throw new Error("unknown sample");
  const html = readFileSync(new URL(`../samples/${name}.html`, import.meta.url), "utf8");
  return readPages([...html.matchAll(/<section>(.*?)<\/section>/gs)].map(([, s]) => ({
    blocks: [...s.matchAll(/<table>.*?<\/table>|<(p|h1|h2|footer)>.*?<\/\1>/gs)].map((m) => ({ text: m[0] })),
  })));
}
