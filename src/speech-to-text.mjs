// Server only. Sends one short recording to Sarvam and returns the words.
const URL_ = "https://api.sarvam.ai/speech-to-text";
export const AUDIO_TYPES = { "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/wav": "wav", "audio/mpeg": "mp3" };
export const MAX_AUDIO_BYTES = 2_000_000;

export class SpeechError extends Error {
  constructor(code) { super(code); this.code = code; }
}
const REASONS = { 400: "audio_not_accepted", 402: "no_credits", 403: "key_rejected", 422: "audio_not_accepted", 429: "busy" };

/** audio: Buffer. type: its MIME type. Never retries, so one call can't cost twice. */
export async function speechToText(audio, type, { key = process.env.SARVAM_API_KEY, send = fetch, timeoutMs = 30_000, language = "ta-IN", mode = "codemix" } = {}) {
  const mime = type?.split(";")[0].trim().toLowerCase();
  if (!Object.hasOwn(AUDIO_TYPES, mime)) throw new SpeechError("audio_not_accepted");
  if (!audio.length) throw new SpeechError("no_speech");
  if (audio.length > MAX_AUDIO_BYTES) throw new SpeechError("too_long");
  if (!key) throw new SpeechError("no_key");

  const form = new FormData();
  form.set("file", new Blob([audio], { type: mime }), `speech.${AUDIO_TYPES[mime]}`);
  form.set("model", "saaras:v4");
  form.set("mode", mode); // Tamil stays in Tamil script, English words stay in English
  form.set("language_code", language);
  let reply;
  try {
    reply = await send(URL_, { method: "POST", headers: { "api-subscription-key": key }, body: form, signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new SpeechError("unreachable");
  }
  // The reply body is never passed on: only a short reason of our own.
  if (!reply.ok) throw new SpeechError(REASONS[reply.status] ?? "service_error");
  const { transcript } = await reply.json().catch(() => ({}));
  if (typeof transcript !== "string") throw new SpeechError("service_error");
  if (!transcript.trim()) throw new SpeechError("no_speech");
  return transcript.trim();
}
