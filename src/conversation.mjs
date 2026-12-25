// Her side of the story: one open question, then only what is missing. Nothing counts until she says yes.
import { hear } from "./speech.mjs";
import { PROMISES } from "./compare.mjs";
import { saidText, TITLE } from "./results.mjs";

const OPEN = ["பாலிசி விக்கும்போது உங்களுக்கு என்ன சொன்னாங்க?", "What were you told when you were sold this policy?"];
const ASK = {
  years: ["எத்தனை வருஷம் பணம் கட்டணும்னு சொன்னாங்க?", "How many years were you told you have to pay?"],
  premium: ["ஒவ்வொரு தடவையும் எவ்வளவு கட்டணும்? எத்தனை மாசம் இல்ல வருஷத்துக்கு ஒரு தடவை?", "How much each time, and how often?"],
  withdraw: ["பணத்தை எப்போ எடுக்கலாம்னு சொன்னாங்க?", "When were you told you can take the money out?"],
  guarantee: ["முழுத் தொகைக்கும் கேரண்டின்னு சொன்னாங்களா?", "Were you told the full amount was guaranteed?"],
  cover: ["ஆயுள் காப்பீட்டுத் தொகை எவ்வளவுன்னு சொன்னாங்க?", "How much life cover were you told you have?"],
};
const HOW_OFTEN = ["அதை எத்தனை மாசம் இல்ல வருஷத்துக்கு ஒரு தடவை கட்டணும்?", "How often do you have to pay that?"];
const HOW_MUCH = ["ஒவ்வொரு தடவையும் எவ்வளவு கட்டணும்?", "How much do you have to pay each time?"];
const EXACT = ["சரியான எண் ஞாபகம் இருக்கா?", "Do you remember the exact number?"];

const WHAT_GUARANTEE = ["கேரண்டி பத்தி என்ன சொன்னாங்க? முழுத் தொகைக்கா, ஒரு பகுதிக்கா, இல்ல கேரண்டியே இல்லையா?", "What were you told about a guarantee: all of it, part of it, or none?"];
const YES = /^(ஆமா|ஆமாம்|ஆமாங்க|ஆம்|yes|yeah)[\s.,!]*(சொன்னாங்க|சொன்னார்|சொன்னாரு)?[\s.!]*$/iu;
const NO = /^(இல்ல|இல்லை|இல்லங்க|இல்லைங்க|no)[\s.,!]*(சொல்லல|சொல்லலை)?[\s.!]*$/iu;

export const newConversation = () => ({ opened: false, said: {}, askedExact: {} });

const settled = (s) => s && (s.confirmed || s.forgot);
function complete(p, s) {
  if (!s || s.ask || s.total) return false;
  if (s.vague) return true;
  if (p === "years") return Boolean(s.once || s.years);
  if (p === "premium") return s.amount !== undefined && Boolean(s.every);
  if (p === "withdraw") return Boolean(s.anyTime || s.parts || s.year || s.afterYears);
  if (p === "guarantee") return Boolean(s.claim);
  return s.amount !== undefined;
}

/** What to show next: { kind: "ask" | "confirm" | "done", promise, question, readBack }. */
export function next(c) {
  if (!c.opened) return { kind: "ask", promise: null, question: OPEN };
  for (const p of PROMISES) {
    const s = c.said[p];
    if (settled(s)) continue;
    if (s?.vague && !c.askedExact[p]) return { kind: "ask", promise: p, title: TITLE[p], question: EXACT };
    if (!complete(p, s)) {
      const question = p === "guarantee" && c.saidNo ? WHAT_GUARANTEE : p === "premium" && !s?.ask && s?.amount !== undefined ? HOW_OFTEN : p === "premium" && !s?.ask && s?.every ? HOW_MUCH : ASK[p];
      return { kind: "ask", promise: p, title: TITLE[p], question };
    }
    return { kind: "confirm", promise: p, title: TITLE[p], readBack: saidText(p, s) };
  }
  return { kind: "done" };
}

/** Adds what she just said. Things she already confirmed are never changed by a later sentence. */
export function listen(c, text) {
  const about = next(c).promise ?? undefined;
  const heard = hear(text, { about });
  // "Yes" to "were you told the full amount was guaranteed?". A plain "no" doesn't say what she was told, so ask.
  if (about === "guarantee" && !c.saidNo && YES.test(text.trim())) heard.guarantee = { claim: "full" };
  else if (about === "guarantee" && NO.test(text.trim())) c.saidNo = true;
  c.opened = true;
  if (about && c.said[about]?.vague) c.askedExact[about] = true;
  for (const p of PROMISES) {
    const fresh = heard[p], old = c.said[p];
    if (!fresh || settled(old)) continue;
    // Only a premium comes in two parts (how much, how often). Every other answer replaces the old one.
    const joins = p === "premium" && old && !old.ask && !old.vague && !old.total && !fresh.ask && !fresh.vague && !fresh.forgot;
    c.said[p] = joins ? { ...old, ...fresh } : { ...fresh };
  }
  // "Pay once" and "every year" can't both be right. Ask again about the one she hasn't confirmed.
  const { years: y, premium: m } = c.said;
  if (y?.once && m && m.amount !== undefined && !m.every) m.every = "once";
  if ((y?.once && typeof m?.every === "number") || (y?.years > 1 && m?.every === "once")) {
    if (!y.confirmed) c.said.years = { ask: true };
    if (!m.confirmed) c.said.premium = { ask: true };
  }
  return next(c);
}

/** Her answer to a read-back. It must be about the promise on screen now. */
export function answer(c, promise, reply) {
  const now = next(c);
  if (!promise || now.promise !== promise) return now;
  if (reply === "forgot") c.said[promise] = { forgot: true };
  else if (now.kind === "confirm" && reply === "yes") c.said[promise].confirmed = true;
  else if (now.kind === "confirm" && reply === "no") { delete c.said[promise]; delete c.askedExact[promise]; }
  return next(c);
}
