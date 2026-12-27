import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { WORDS } from "../public/words.mjs";
test("every word the page asks for exists in both languages", () => {
  const app = readFileSync(new URL("../public/app.mjs", import.meta.url), "utf8"), used = new Set([...app.matchAll(/\bt\(([^)]*)/g)].flatMap((m) => [...m[1].split(", {")[0].matchAll(/"([a-z0-9]+)"/g)].map((x) => x[1])));
  assert.ok(used.size > 30); for (const l of ["en", "ta"]) assert.deepEqual([...used].filter((k) => typeof WORDS[l][k] !== "string"), [], l);
  assert.deepEqual(Object.keys(WORDS.en).sort(), Object.keys(WORDS.ta).sort()); assert.deepEqual(Object.keys(WORDS.en.e).sort(), Object.keys(WORDS.ta.e).sort());
});
