// Server only. The language model, the voice and the meaning check, plus a spending limit that survives a restart.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const API = "https://api.sarvam.ai";
export class SpendError extends Error { constructor() { super("test_limit"); this.code = "test_limit"; } }
export class SarvamError extends Error { constructor(code) { super(code); this.code = code; } }

/** Rupees, from the published prices on 26 December 2026. An estimate, always rounded up. */
export const PRICE = { page: 0.5, speechSecond: 0.49 / 60, voiceChar: 2 / 1000, chat: 0.05, check: 0.005 };
export function purse(file, limit) {
  const read = () => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { spent: 0, by: {} });
  let now = read();
  return {
    get spent() { return now.spent; }, get by() { return now.by; }, limit,
    /** Called before each request, so a failure can never be free by mistake. */
    spend(kind, rupees) {
      if (now.spent + rupees > limit) throw new SpendError();
      now = { spent: +(now.spent + rupees).toFixed(4), by: { ...now.by, [kind]: +((now.by[kind] ?? 0) + rupees).toFixed(4) } };
      writeFileSync(file, JSON.stringify(now));
    },
  };
}

async function post(path, body, { key = process.env.SARVAM_API_KEY, send = fetch, timeoutMs = 45_000 } = {}) {
  let r;
  try { r = await send(API + path, { method: "POST", headers: { "api-subscription-key": key, "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) }); } catch { throw new SarvamError("unreachable"); }
  if (!r.ok) throw new SarvamError(`${path.split("/").at(-1)}_${r.status}`);
  return r.json();
}

/** Asks for the story copied with | between phrases. The caller must check that no word was changed: it sometimes adds some. */
export async function markPhrases(list, language, [min, max], options) {
  const d = await post("/v2/chat/completions", {
    model: "sarvam-105b-conversations", temperature: 0.1, max_tokens: 1500, // the plain sarvam-105b spent every token on reasoning
    messages: [{ role: "system", content: `You help a mother tell a ${language} children's story aloud, one phrase at a time. Copy the story exactly, changing nothing, and put a | between phrases. Each phrase has ${min} to ${max} words. Put the | where a storyteller would naturally pause: at the end of a sentence, after a quotation, or between complete thoughts. Never leave a verb alone. Reply with only the story.` },
      { role: "user", content: list.join(" ") }],
  }, options);
  return d.choices?.[0]?.message?.content ?? null;
}

/** Returns WAV bytes. */
export async function whisper(text, { code, voice }, options) {
  const d = await post("/text-to-speech", { text, language_code: code, model: "bulbul:v4-flash", speaker: voice, speech_sample_rate: 24000, temperature: 0.5 }, options);
  if (!d.audios?.[0]) throw new SarvamError("no_audio");
  return Buffer.from(d.audios[0], "base64");
}

const chat = async (system, user, options) => (await post("/v2/chat/completions", { model: "sarvam-105b-conversations", temperature: 0.1, max_tokens: 1500, messages: [{ role: "system", content: system }, { role: "user", content: user }] }, options)).choices?.[0]?.message?.content ?? "";
/** The things that happen in each part, as [{ part, event }]. The caller checks each one against the story. */
export async function listEvents(parts, language, options) {
  const text = await chat(`Below is a ${language} children's story in numbered parts. List the main events: what a listener must know to follow the story. Take 1 or 2 events from each part, and none from a part that only asks the reader a question. Each event is one single happening: never join two with a comma or "and"; list them separately, and leave out small details. Write each event as one short, plain ${language} sentence that names who did what, using only facts in that part. Reply with only a JSON array like [{"part":1,"event":"..."}].`, parts.map((p, i) => `${i + 1}. ${p}`).join("\n"), options);
  try { return JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1)).filter((e) => Number.isInteger(e.part) && parts[e.part - 1] && typeof e.event === "string"); } catch { return null; }
}
export const askQuestion = (parts, language, options) => chat(`Below is a ${language} children's story. Write exactly one short question in simple spoken ${language} that a mother asks her small child after telling it. Speak to the child, never to the mother. Call the storyteller in the story "the boy" or "the girl", never "you" or "I". Ask how a character felt or why something happened; the story must contain the answer. One question mark only. Reply with only the question.`, parts.join("\n"), options).then((t) => t.trim());
/** For each event, how likely it is (0 to 1) that the text tells it. */
export async function eventsIn(text, events, options) {
  const d = await post("/v2/systemone", { model: "sarvam-prism", state: { mother_said: text },
    questions: Object.fromEntries(events.map((e, i) => [`e${i}`, { type: "noul", instructions: `mother_said is a speech-to-text transcript of a mother telling a children's story in her own words, so ignore spelling, order and dialect. Does she tell the listener this event, in any words: "${e}"?` }])) }, options);
  return events.map((_, i) => { const p = d.answers?.[`e${i}`]?.noul; if (typeof p !== "number") throw new SarvamError("no_answer"); return p; });
}

/** How likely it is, from 0 to 1, that her words carry the phrase's meaning. */
export async function meaningKept(phrase, heard, options) {
  const d = await post("/v2/systemone", { model: "sarvam-prism", state: { story_phrase: phrase, mother_said: heard },
    questions: { kept: { type: "noul", instructions: "A mother retells a story to her child one phrase at a time. mother_said is a speech-to-text transcript, so ignore spelling, spacing, punctuation and spoken or dialect forms. Does mother_said carry the same meaning as story_phrase? Her own words are fine. Answer no if the main person, action or fact is missing or different." } } }, options);
  const p = d.answers?.kept?.noul;
  if (typeof p !== "number") throw new SarvamError("no_answer");
  return p;
}
