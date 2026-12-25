// node --env-file=.env tests/photo-fix-test.mjs <run-name> <photos...>   Standalone test, not app code.
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname } from "node:path";
import sharp from "sharp"; import { SarvamAIClient } from "sarvamai";
import { prepare, Retake, W, H } from "./straighten.mjs"; import { read, check } from "./check-reading.mjs";
const [run, ...files] = process.argv.slice(2), ROOT = "test-data/fix", OUT = `${ROOT}/${run}`, MAX_PAGES = 30; // 30 x Rs 0.50 = Rs 15
mkdirSync(OUT, { recursive: true });
const client = new SarvamAIClient({ apiSubscriptionKey: process.env.SARVAM_API_KEY });
const spent = () => readdirSync(ROOT, { recursive: true }).filter((f) => String(f).endsWith(".job")).length;

async function parse(img) {
  const res = img.replace(".png", ".json"), jf = img.replace(".png", ".job");
  if (existsSync(res)) return JSON.parse(readFileSync(res));
  if (!existsSync(jf)) {
    if (spent() >= MAX_PAGES) throw new Error("BUDGET REACHED");
    writeFileSync(jf, "{}"); // counted before sending
    writeFileSync(jf, JSON.stringify(await client.docAi.parse({ file: [createReadStream(img)], language: "en-IN", output_format: "json" }, { maxRetries: 0 })));
  }
  const { job_id } = JSON.parse(readFileSync(jf)), end = Date.now() + 60000;
  for (;;) { await new Promise((r) => setTimeout(r, 2500)); const s = (await client.docAi.getStatus(job_id)).status;
    if (s === "completed") break; if (["failed", "rejected", "partially_completed"].includes(s) || Date.now() > end) throw new Retake(`reading ${s}`); }
  const r = await client.docAi.getResults(job_id); writeFileSync(res, JSON.stringify(r, null, 1)); return r;
}
const strip = (s) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
function truth(f) { // from the source of the PDFs
  const l2 = f.includes("layout2"); let h = readFileSync(l2 ? "tests/layouts/layout-2.html" : "samples/sample-1-four-differ.html", "utf8"); if (!l2) h = h.split("<section>")[2];
  return { rows: [...h.matchAll(/<tr>(.*?)<\/tr>/gs)].map((r) => [...r[1].matchAll(/<t[dh]>(.*?)<\/t[dh]>/g)].map((c) => strip(c[1]))), para: strip(h.match(/<p>(.*?)<\/p>/s)[1]), page: h.match(/Page \d of \d/)[0] };
}
async function crops(base, A, prep) { // photo crop for each row; null if rows can't be matched to rules
  const t = A.blocks.find((b) => b.rows?.length > 2); if (!t) return null;
  const y1 = (t.coordinates.y1 / A.h) * H, y2 = (t.coordinates.y2 / A.h) * H;
  for (const flip of [false, true]) {
    const bands = prep.bands.map((b) => (flip ? [H - b.y1, H - b.y0] : [b.y0, b.y1])).sort((p, q) => p[0] - q[0]).filter(([p, q]) => (p + q) / 2 > y1 && (p + q) / 2 < y2);
    if (bands.length !== t.rows.length || Math.abs(bands[0][0] - y1) > 30 || Math.abs(bands.at(-1)[1] - y2) > 30) continue;
    const img = await sharp(`${base}-flat.jpg`).rotate(flip ? 180 : 0).toBuffer();
    return Promise.all(bands.map(async ([p, q], i) => { const f = `${base}-row${String(i + 1).padStart(2, "0")}.jpg`; await sharp(img).extract({ left: 0, top: Math.max(0, p - 4), width: W, height: Math.min(H, q + 4) - Math.max(0, p - 4) }).toFile(f); return f; }));
  }
  return null;
}
const table = [];
const prepped = []; for (const f of files) { const base = `${OUT}/${basename(dirname(f))}-${basename(f, ".jpg")}`; let prep = null, reason = null; try { prep = await prepare(f, base); } catch (e) { if (!(e instanceof Retake)) throw e; reason = e.message; } prepped.push({ f, base, prep, reason }); }
await Promise.all(prepped.map(async (p) => {
  const row = { photo: basename(p.f, ".jpg"), tilt: p.prep?.tilt.toFixed(2) ?? "-", outcome: "retake", detail: p.reason };
  table.push(row); if (!p.prep) return;
  try {
    const [A, B] = (await Promise.all([parse(`${p.base}-A.png`), parse(`${p.base}-B.png`)])).map(read), c = check(A, B), T = truth(p.f);
    const same = JSON.stringify(A.rows) === JSON.stringify(T.rows), sent = A.text.join(" ").includes(T.para), page = A.text.join(" ").includes(T.page);
    row.readingA = same && sent && page ? "right" : "WRONG";
    if (!c.ok) { row.detail = c.reason; return; }
    row.outcome = same && sent && page ? "correct" : "WRONG BUT ACCEPTED";
    row.detail = `${A.rows.length}/${T.rows.length} rows, sentence ${sent}, page no. ${page}`;
    const cr = await crops(p.base, A, p.prep); row.crops = cr?.length ?? "none";
    writeFileSync(`${p.base}-result.json`, JSON.stringify({ ...c, crops: cr }, null, 1));
  } catch (e) { row.detail = e.message; if (!(e instanceof Retake)) row.outcome = "ERROR"; }
}));
console.table(table); console.log("wrong but accepted:", table.filter((r) => r.outcome.startsWith("WRONG")).length, "| pages sent so far:", spent(), "= Rs", spent() * 0.5);
