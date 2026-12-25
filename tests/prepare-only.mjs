import { mkdirSync } from "node:fs"; import { basename, dirname } from "node:path"; import { prepare } from "./straighten.mjs";
mkdirSync("test-data/flat", { recursive: true });
for (const f of process.argv.slice(2)) { const t = Date.now();
  try { const r = await prepare(f, `test-data/flat/${basename(dirname(f))}-${basename(f, ".jpg")}`); console.log(f, "tilt", r.tilt.toFixed(2), "rules", r.rules.join(","), Date.now() - t + "ms"); }
  catch (e) { console.log(f, e.constructor.name, e.message?.slice(0, 300) ?? e); } }
