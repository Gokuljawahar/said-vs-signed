// Standalone test script, not app code. Sends each file once and saves the response.
// node --env-file=.env tests/send-to-sarvam.mjs photo|speech <files...>
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname } from "node:path";
import { SarvamAIClient } from "sarvamai";

const [kind, ...files] = process.argv.slice(2);
const OUT = "test-data/responses";
mkdirSync(OUT, { recursive: true });
const client = new SarvamAIClient({ apiSubscriptionKey: process.env.SARVAM_API_KEY });
const once = { maxRetries: 0 };
const DONE = ["completed", "partially_completed", "failed", "rejected"];
const save = (p, d) => writeFileSync(p, JSON.stringify(d, null, 1));

async function photo(file, out) {
  const jobFile = `${out}.job`; // saved at once, so a rerun resumes instead of sending again
  if (!existsSync(jobFile)) {
    const job = await client.docAi.parse({ file: [createReadStream(file)], language: "en-IN", output_format: "json" }, once);
    save(jobFile, job);
  }
  const { job_id } = JSON.parse(readFileSync(jobFile, "utf8"));
  const end = Date.now() + 90_000;
  let st;
  do {
    await new Promise((r) => setTimeout(r, 3000));
    st = await client.docAi.getStatus(job_id);
  } while (!DONE.includes(st.status) && Date.now() < end);
  if (!DONE.includes(st.status)) throw new Error(`still ${st.status}; rerun to resume`);
  save(out, await client.docAi.getResults(job_id));
  return st.status;
}
async function speech(file, out) {
  save(out, await client.speechToText.transcribe(
    { file: createReadStream(file), model: "saaras:v4", mode: "codemix", language_code: "ta-IN" }, once));
  return "ok";
}
await Promise.all(files.map(async (f) => {
  const out = `${OUT}/${basename(dirname(f))}-${basename(f)}.json`;
  if (existsSync(out)) return console.log("already saved", out);
  const t = Date.now();
  try { console.log(f, await (kind === "photo" ? photo : speech)(f, out), ((Date.now() - t) / 1000).toFixed(1) + "s"); }
  catch (e) { console.log(f, "FAILED", e.statusCode ?? "", e.body?.error?.message ?? e.message); process.exitCode = 1; }
}));
