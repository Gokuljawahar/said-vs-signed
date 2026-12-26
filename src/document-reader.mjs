// Server only. Sends one page image to Sarvam Document AI and returns its blocks.
import { randomUUID } from "node:crypto";

const JOBS = "https://api.sarvam.ai/doc-ai/v1/job";
const ENDED = new Set(["completed", "partially_completed", "failed", "rejected"]);
export class ReadError extends Error { constructor(code) { super(code); this.code = code; } }
const REASONS = { 402: "no_credits", 403: "key_rejected", 401: "key_rejected", 429: "busy" };

/** image: PNG bytes. The same job is never paid for twice: a repeat uses the same idempotency key. */
export async function readImage(image, { key = process.env.SARVAM_API_KEY, send = fetch, language = "en-IN", waitMs = 1200, limitMs = 90_000 } = {}) {
  if (!key) throw new ReadError("no_key");
  const headers = { "api-subscription-key": key }, end = Date.now() + limitMs;
  const ask = async (url, options = {}) => {
    let r;
    try { r = await send(url, { ...options, headers: { ...headers, ...options.headers }, signal: AbortSignal.timeout(30_000) }); } catch { throw new ReadError("unreachable"); }
    if (!r.ok) throw new ReadError(REASONS[r.status] ?? "service_error");
    return r.json().catch(() => { throw new ReadError("service_error"); });
  };
  const form = new FormData();
  form.set("file", new Blob([image], { type: "image/png" }), "page.png");
  form.set("language", language);
  form.set("output_format", "json");
  form.set("content_type", "printed");
  const { job_id: id } = await ask(`${JOBS}/parse`, { method: "POST", body: form, headers: { "Idempotency-Key": randomUUID() } });
  if (typeof id !== "string") throw new ReadError("service_error");
  const job = `${JOBS}/${encodeURIComponent(id)}`;
  let status;
  do {
    if (Date.now() > end) throw new ReadError("too_slow");
    await new Promise((r) => setTimeout(r, waitMs));
    ({ status } = await ask(`${job}/status`));
  } while (!ENDED.has(status));
  if (status !== "completed") throw new ReadError("service_error");
  const page = (await ask(`${job}/results`)).documents?.[0]?.pages?.[0];
  if (!Array.isArray(page?.blocks)) throw new ReadError("service_error");
  // Only what we use. The reply also holds temporary links to the upload.
  return page.blocks.map((b) => ({ layout_tag: b.layout_tag, text: String(b.text ?? ""), coordinates: b.coordinates }));
}
