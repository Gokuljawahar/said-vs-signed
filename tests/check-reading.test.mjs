// Offline: no API calls. Deliberately wrong readings must be refused.
import { test } from "node:test"; import assert from "node:assert"; import { readFileSync } from "node:fs"; import { read, check } from "./check-reading.mjs";
const load = (f) => read(JSON.parse(readFileSync(f)));
const good = () => load("test-data/responses/simulated-good.jpg.json");
const mut = (fn) => { const g = good(); fn(g.rows); return g; };
const N = good().rows.length;
const swaps = []; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) swaps.push([i, j]);
const swap = (i, j) => (r) => ([r[i][1], r[j][1]] = [r[j][1], r[i][1]]);
const shift = (d) => (r) => { const v = r.map((x) => x[1]); r.forEach((x, i) => (x[1] = v[(i + d + N) % N])); };
test("the correct reading is accepted", () => assert.equal(check(good(), good()).ok, true));
test("the real failed reading is refused", () => assert.equal(check(load("tests/evidence/angled-before-fix.json"), good()).ok, false));
test("every possible swap of two values in one reading is refused", () => { for (const [i, j] of swaps) { const m = mut(swap(i, j)); if (JSON.stringify(m.rows) === JSON.stringify(good().rows)) continue; assert.equal(check(m, good()).ok, false, `${i},${j}`); assert.equal(check(good(), m).ok, false, `B ${i},${j}`); } });
test("a shifted column is refused, even if both readings shift the same way", () => { for (const d of [1, -1, 2]) { assert.equal(check(mut(shift(d)), good()).ok, false); assert.equal(check(mut(shift(d)), mut(shift(d))).ok, false); } });
test("one changed digit is refused", () => { for (let i = 1; i < N; i++) { const m = mut((r) => (r[i][1] = r[i][1].replace(/\d/, (d) => (+d % 9) + 1))); if (/\d/.test(good().rows[i][1])) assert.equal(check(m, good()).ok, false, i); } });
test("info: the same swap in BOTH readings", () => { const miss = swaps.filter(([i, j]) => check(mut(swap(i, j)), mut(swap(i, j))).ok).map(([i, j]) => good().rows[i][0] + " <-> " + good().rows[j][0]); console.log(`refused ${swaps.length - miss.length} of ${swaps.length}; not caught:`, miss); });
