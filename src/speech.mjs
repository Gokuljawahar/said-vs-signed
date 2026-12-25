// Turns what she said into separate promises. Anything unclear becomes a question, never a guess.
import { amountFrom, isVague, numberAt, tokens } from "./numbers.mjs";

const word = (src, flags = "iu") => new RegExp(`(?<![\\p{L}\\p{M}\\d])(?:${src})(?![\\p{L}\\p{M}\\d])`, flags);
const FORGOT = word("(?:ஞாபகம்|நினைவு|நியாபகம்) ?(?:இல்ல|இல்லே)[\\p{L}\\p{M}]*|தெரியாது[\\p{L}\\p{M}]*|தெரியல[\\p{L}\\p{M}]*|மறந்து[\\p{L}\\p{M}]*|(?:don['’]?t|do not) (?:remember|know)");
const ONE_TIME = "(?:ஒரு|ஒரே) ?(?:தடவை|தடவ|முறை|தரம்)";
const ONCE = word(`${ONE_TIME}|once|one[- ]time|single premium|single payment`);
const PAY = /கட்ட|கட்டி|கட்டு|பிரீமியம்|ப்ரீமியம்|(?<!\p{L})(?:pay|paying|premium)(?!\p{L})/iu;
const GET = /கிடை|வரும்|தருவா|எடுக்க|எடுத்து|(?<!\p{L})(?:get|receive|take|withdraw|returns?)(?!\p{L})/iu;
const COVER = /கவர்|காப்பீடு|இறந்த|செத்த|(?<!\p{L})(?:life cover|cover|sum assured|if i die|on death)(?!\p{L})/iu;
// Tamil adds endings to "no" (இல்லன்னு, இல்லங்க) and joins it to the word before (கேரண்டியில்ல)
const NO_TA = /இல்ல|ில்ல|கிடையா|வேண்டாம்|வேணாம்/u;
const NOT = word("not|no|don['’]?t|won['’]?t|never");
const TOTAL = word("மொத்தம்|மொத்தமா|மொத்தமாக|in total|total|altogether");
const DEDUCT = /பிடித்த|பிடிச்சு|பிடிப்பா|deduct|penalty|charge/iu;
const YEAR = /^(வருஷ|வருட|ஆண்டு|years?$)/;
const MONTH = /^(மாச|மாத(?!ிரி)|months?$)/;
const AFTER = /^(கழிச்சு|கழித்து|அப்புறம்|அப்பறம்|பிறகு|பின்னாடி)/;
const EVERY = { month: 1, year: 12 };

/** about: the promise being asked for, used only when her words don't say which one. */
export function hear(text, { about } = {}) {
  const said = {};
  const t = text.normalize("NFC");
  if (FORGOT.test(t)) return about ? { [about]: { forgot: true } } : { forgot: true };
  for (const clause of t.split(/[,.](?=\s|$)|[;!?]|(?<!\p{L})and(?!\p{L})/iu)) hearClause(clause.trim(), said, about);
  if (said.years?.once && typeof said.premium?.every === "number") said.years = { ask: true };
  if (said.years?.once && said.premium?.amount && !said.premium.every) said.premium.every = "once";
  if (said.premium?.every === "once" && !said.years) said.years = { once: true };
  return said;
}

function hearClause(c, said, about) {
  if (!c) return;
  const pays = PAY.test(c), gets = GET.test(c);
  // Two different answers to the same question: ask her again
  const set = (key, v) => {
    const old = said[key] ?? {};
    const clash = Object.keys(v).some((k) => k in old && old[k] !== v[k]) || ("once" in old && "years" in v) || ("years" in old && "once" in v);
    said[key] = clash ? { ask: true } : { ...old, ...v };
  };

  if (word("எப்(?:ப|போ|போது) ?(?:வேணா|வேணாலும்|வேணும்னாலும்|வேண்டுமானாலும்)|any ?time").test(c)) set("withdraw", { anyTime: true });
  hearGuarantee(c, set, about);

  if ((pays || ONCE.test(c)) && (NOT.test(c) || NO_TA.test(c))) { set("years", { ask: true }); return; } // "I don't have to pay every year"

  // How often. Handled first, so that "once a year" is never heard as "pay once".
  let rest = c, every = null;
  const take = (re, value) => { if (every === null && re.test(rest)) { every = value; rest = rest.replace(re, " "); } };
  take(word("மாசா ?மாசம்|மாசம் ?மாசம்|மாதா ?மாதம்|மாத(?:ம்|ந்)தோறும்|every month|(?:a|per|each) month|monthly"), 1);
  take(word("வருஷா ?வருஷம்|வருஷம் ?வருஷம்|வருடா ?வருடம்|வருட(?:ம்|ந்)தோறும்|ஆண்டுதோறும்|once a year|every year|(?:a|per|each) year|yearly|annually"), 12);
  take(word("half[- ]yearly"), 6);
  take(word("quarterly"), 3);

  let ts = tokens(rest);
  const found = []; // { kind: "year" | "month" | "amount", n, i }
  for (let i = 0; i < ts.length; i++) {
    const n = numberAt(ts, i);
    if (!n) continue;
    const next = ts[n.end] ?? "";
    found.push({ kind: YEAR.test(next) ? "year" : MONTH.test(next) ? "month" : "amount", n, i, end: n.end });
    i = n.end - 1;
  }
  const oneTimeAfter = (k) => word(`^${ONE_TIME}`).test(ts.slice(k, k + 2).join(" "));
  let parts = null;
  for (const f of [...found]) {
    if (f.kind === "amount") continue;
    const isEvery = ts[f.i - 1] === "every" || (/க்கு$/.test(ts[f.end]) && oneTimeAfter(f.end + 1));
    if (!isEvery || f.n.bad || f.n.range) continue;
    const months = f.n.value * (f.kind === "year" ? 12 : 1);
    if (months > 12) parts = f.n.value; else every = months;
    found.splice(found.indexOf(f), 1);
    const stop = oneTimeAfter(f.end + 1) ? f.end + 2 : f.end; // "...க்கு ஒரு தடவை" is part of how often
    ts = ts.map((x, k) => (k >= f.i && k <= stop ? "·" : x));
  }
  // "வருஷத்துக்கு ஒரு தடவை", "மாசம் 4000": a bare year or month word is how often, not how long
  ts.forEach((x, k) => {
    const unit = YEAR.test(x) ? "year" : MONTH.test(x) ? "month" : null;
    if (!unit || found.some((f) => f.end === k)) return;
    if (every === null && !/^in$|^the$/.test(ts[k - 1] ?? "")) every = EVERY[unit];
    ts[k] = "·";
    if (oneTimeAfter(k + 1)) ts[k + 1] = ts[k + 2] = "·";
  });
  const usable = found.filter((f) => ts[f.i] !== "·");
  const oneTime = ONCE.test(ts.join(" "));

  if (parts !== null || (every !== null && gets && !pays)) { set("withdraw", { parts: true }); return; }
  if (every !== null && (pays || about === "premium" || about === "years" || usable.some((f) => f.kind === "amount"))) set("premium", { every });
  else if (every !== null && !about) set("premium", { every });
  if (oneTime && !(gets && !pays)) set("years", { once: true });

  const vague = isVague(c);
  for (const f of usable) {
    if (oneTime && /^(ஒரு|ஒரே|one)$/.test(ts[f.i])) continue;
    if (f.kind === "month") continue;
    if (f.kind === "year") {
      const after = AFTER.test(ts[f.end + 1] ?? "") || ts[f.i - 1] === "after";
      const v = f.n.bad || f.n.scaled || f.n.value > 99 ? { ask: true } : f.n.range || vague ? { vague: true } : null;
      if (after && pays && !gets) set("withdraw", { ask: true }); // "no need to pay after 5 years"
      else if (after) set("withdraw", v ?? { afterYears: f.n.value });
      else if (pays) set("years", v ?? { years: f.n.value });
      else if (about === "years") set("years", v ?? { years: f.n.value });
      else if (about === "withdraw") set("withdraw", v ?? { afterYears: f.n.value });
      continue;
    }
    // "10" in answer to "how many years?"
    if (about === "years" && !pays && !gets && !f.n.scaled && !f.n.bad && !f.n.range && Number.isInteger(f.n.value) && f.n.value < 100 && ts[f.i] !== "₹") {
      set("years", vague ? { vague: true } : { years: f.n.value }); continue;
    }
    const plainYear = !f.n.scaled && /^20\d\d$/.test(ts[f.i]) && (/^(ல|இல்|லே)$/.test(ts[f.end] ?? "") || ts[f.i - 1] === "in" || about === "withdraw");
    if (plainYear) { set("withdraw", { year: f.n.value }); continue; }
    const a = amountFrom([f.n], vague);
    const v = a.status === "ok" ? { amount: a.value } : { [a.status]: true };
    if (COVER.test(c)) set("cover", v);
    else if (pays) set("premium", TOTAL.test(c) ? { total: true } : v);
    else if (gets) set("maturityAmount", v); // money she gets back is never the life cover
    else if (about === "premium" && TOTAL.test(c)) set("premium", { total: true });
    else if (about === "premium" || about === "cover") set(about, v);
    else if (every !== null || oneTime) set("premium", v);
  }
  if (DEDUCT.test(c) && said.withdraw) set("withdraw", { deduction: true });
}

function hearGuarantee(c, set, about) {
  if (/guarant|கேரண்ட|கியாரண்ட|உத்தரவாத/iu.test(c)) {
    const no = NO_TA.test(c) || word("not|no|isn['’]?t|aren['’]?t|wasn['’]?t|without").test(c);
    const some = word("some|part|partly|கொஞ்சம்|பகுதி|பாதி").test(c);
    set("guarantee", no && some ? { ask: "guarantee" } : { claim: no ? "none" : some ? "part" : "full" });
  } else if (word("டபுள்|இரட்டிப்பு|double|doubles").test(c)) set("guarantee", { claim: "double" });
  else if (word("fd|எஃப்டி|எஃப் ?டி|fixed deposit").test(c)) set("guarantee", { ask: "guarantee" });
  else if (/கண்டிப்பா|நிச்சயம|(?<!\p{L})(?:surely|definitely)(?!\p{L})/iu.test(c) && (GET.test(c) || about === "guarantee")) set("guarantee", { ask: "guarantee" });
}
