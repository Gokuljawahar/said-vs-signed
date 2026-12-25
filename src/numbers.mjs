// Reads amounts and counts from Tamil, English or mixed text. Unknown words are never guessed.
const U = "ு";
const SIGN = { அ: "", ஆ: "ா", இ: "ி", எ: "ெ", ஏ: "ே", ஐ: "ை", ஒ: "ொ" };
const ONES = {
  1: ["ஒன்று", "ஒண்ணு", "ஒன்னு"], 2: ["இரண்டு", "ரெண்டு"], 3: ["மூன்று", "மூணு"], 4: ["நான்கு", "நாலு"],
  5: ["ஐந்து", "அஞ்சு"], 6: ["ஆறு"], 7: ["ஏழு"], 8: ["எட்டு"], 9: ["ஒன்பது", "ஒம்பது"],
};
const TEENS = {
  10: ["பத்து"], 11: ["பதினொன்று", "பதினொண்ணு", "பதினொன்னு"], 12: ["பன்னிரண்டு", "பன்னிரெண்டு", "பன்னெண்டு"],
  13: ["பதிமூன்று", "பதிமூணு"], 14: ["பதினான்கு", "பதினாலு"], 15: ["பதினைந்து", "பதினஞ்சு"], 16: ["பதினாறு"],
  17: ["பதினேழு"], 18: ["பதினெட்டு"], 19: ["பத்தொன்பது", "பத்தொம்பது"],
};
const TENS = {
  20: ["இருப"], 30: ["முப்ப"], 40: ["நாற்ப", "நாப்ப"], 50: ["ஐம்ப", "அம்ப"], 60: ["அறுப"], 70: ["எழுப"], 80: ["எண்ப", "எம்ப"],
};
const nfc = (s) => s.normalize("NFC");
const small = new Map(); // whole numbers below 100
const joining = new Map(); // forms that must be followed by a smaller number
const put = (map, word, n) => map.set(nfc(word), n);

for (const table of [ONES, TEENS]) for (const [n, words] of Object.entries(table)) for (const w of words) put(small, w, +n);
put(small, "ஒரு", 1);
for (const [t, stems] of Object.entries(TENS)) for (const s of stems) {
  put(small, s + "து", +t);
  for (const j of ["த்து", "த்தி"]) put(joining, s + j, +t);
  for (const [n, words] of Object.entries(ONES)) for (const w of words) {
    for (const j of ["த்து", "த்தி"]) put(small, s + j + w, +t + +n);
    if (w[0] in SIGN) put(small, s + "த்த" + SIGN[w[0]] + w.slice(1), +t + +n);
  }
}
put(small, "தொண்ணூறு", 90);
for (const j of ["தொண்ணூற்று", "தொண்ணூத்தி"]) {
  put(joining, j, 90);
  for (const [n, words] of Object.entries(ONES)) for (const w of words) put(small, j + w, 90 + +n);
}
"one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen"
  .split(" ").forEach((w, i) => small.set(w, i + 1));
"twenty thirty forty fifty sixty seventy eighty ninety".split(" ").forEach((w, i) => joining.set(w, (i + 2) * 10));
const canEnd = new Set("twenty thirty forty fifty sixty seventy eighty ninety".split(" "));

const fractions = new Map();
put(fractions, "கால்", 0.25); put(fractions, "அரை", 0.5); put(fractions, "முக்கால்", 0.75);
for (const table of [ONES, { 10: TEENS[10] }]) for (const [n, words] of Object.entries(table)) for (const w of words) {
  const stem = w.slice(0, -1);
  put(fractions, stem + "ரை", +n + 0.5);
  put(fractions, stem + "ேகால்", +n + 0.25);
  put(fractions, stem + "ேமுக்கால்", +n + 0.75);
}

const hundreds = new Map();
for (const [n, stems] of Object.entries({
  100: ["நூ"], 200: ["இருநூ", "எரநூ"], 300: ["முந்நூ", "முன்னூ", "முநூ"], 400: ["நானூ"], 500: ["ஐநூ", "ஐந்நூ", "அஞ்சுநூ", "அஞ்நூ"],
  600: ["அறுநூ"], 700: ["எழுநூ"], 800: ["எண்ணூ", "எட்நூ"],
})) for (const s of stems) {
  put(hundreds, s + "று", +n);
  put(joining, s + "ற்று", +n); put(joining, s + "த்தி", +n);
}
put(hundreds, "தொள்ளாயிரம்", 900); put(joining, "தொள்ளாயிரத்து", 900);

const ODD_THOUSANDS = new Map([["ஓர", 1], ["ஈர", 2], ["மூவ", 3], ["ஐய", 5]].map(([s, n]) => [nfc(s), n]));

export function tokens(text) {
  return nfc(text).toLowerCase().replace(/\/-/g, " ").replace(/(?<![\p{L}\p{M}])rs\.?(?=\s*\d)/gu, "₹")
    .match(/₹|\d+(?:,\d+)*(?:\.\d+)?|[\p{L}\p{M}'’]+|[-–]/gu) ?? [];
}

/** Digits with no commas, Indian commas or Western commas. Any other grouping is refused. */
export function digits(s) {
  if (!/^(\d+|\d{1,2}(,\d{2})*,\d{3}|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(s)) return null;
  return Number(s.replace(/,/g, ""));
}

// A scale word: { by, joins }. "joins" means a smaller part must follow.
function scale(t) {
  if (/^(இ?லட்ச|lakhs?$|lacs?$)/.test(t)) return { by: 1e5, joins: /^இ?லட்சத்(து|தி)$/.test(t) };
  if (/^(கோடி|crores?$)/.test(t)) return { by: 1e7, joins: t === "கோடியே" };
  if (/^(ஆயிர|thousand$)/.test(t)) return { by: 1e3, joins: /^ஆயிரத்(து|தி)$/.test(t) };
  if (t === "hundred") return { by: 100, joins: false };
  return null;
}
// ஐம்பதாயிரம் = ஐம்பது + ஆயிரம்
function joinedThousand(t) {
  const m = t.match(/^(.+)ாயிர(.*)$/u);
  if (!m || hundreds.has(t) || joining.has(t)) return null;
  const n = small.get(m[1] + U) ?? ODD_THOUSANDS.get(m[1]);
  return n ? { value: n * 1000, joins: /^த்(து|தி)$/.test(m[2]) } : { bad: true };
}

/**
 * Reads one number starting at token i.
 * null: no number here. { bad }: looks like a number but can't be read. { range }: two numbers side by side.
 */
export function numberAt(ts, i) {
  let total = 0, cur = null, open = false, last = Infinity, k = i, range = false, scaled = false, bad = false;
  if (ts[k] === "₹") k++;
  const first = k;
  for (; k < ts.length; k++) {
    const t = ts[k];
    // A finished Tamil amount ("...ஆயிரம்", "...லட்சம்") doesn't run on into the next number
    if (scaled && !open && cur === null && /(யிரம்|லட்சம்)$/.test(ts[k - 1])) break;
    const add = (v, joins) => {
      if (cur !== null && !(open && v < 100 * (cur % 100 ? 0.1 : 1))) { range = true; cur = v; } else cur = (cur ?? 0) + v;
      open = joins;
    };
    const close = (v, by, joins) => { if (by >= last) bad = true; total += v; last = by; cur = null; open = joins; scaled = true; };
    if (/^\d/.test(t)) { const v = digits(t); if (v === null) bad = true; add(v ?? 0, false); continue; }
    if (small.has(t)) { add(small.get(t), false); continue; }
    if (fractions.has(t)) { add(fractions.get(t), false); continue; }
    if (hundreds.has(t)) { add(hundreds.get(t), false); continue; }
    if (joining.has(t)) { add(joining.get(t), true); if (canEnd.has(t) && !nextIsNumber(ts[k + 1])) open = false; continue; }
    const th = joinedThousand(t);
    if (th) { if (th.bad) { bad = true; continue; } 
      // இருபத்தி அஞ்சாயிரம் = 25 thousand
      if (cur !== null && open && th.value < 1e4) close(cur * 1000 + th.value, 1e3, th.joins);
      else { if (cur !== null) range = true; close(th.value, 1e3, th.joins); }
      continue;
    }
    const sc = scale(t);
    if (sc) {
      if (sc.by === 100) { if (cur === null) bad = true; else cur *= 100; continue; }
      if (cur === null && !(sc.by === 1e3 && t.startsWith("ஆ"))) bad = true;
      close((cur ?? 1) * sc.by, sc.by, sc.joins); continue;
    }
    if (/^([-–]|to|or|முதல்|அல்லது)$/.test(t) && k > first && /^\d/.test(ts[k + 1] ?? "")) { range = true; cur = null; continue; }
    break;
  }
  if (k === first) return null;
  if (open) bad = true; // the smaller part is missing or unknown
  const value = Math.round((total + (cur ?? 0)) * 100) / 100;
  return { value, end: k, range, scaled, bad };
}
const nextIsNumber = (t) => t !== undefined && small.has(t);

const word = (src) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${src})(?![\\p{L}\\p{M}])`, "iu");
const VAGUE = word("சுமார்|சுமாரா|கிட்டத்தட்ட|ஏறக்குறைய|ஏறத்தாழ|மேல|மேலே|மேல்|அதிகமா|அதிகமாக|குறைவா|குறைவாக|வரை|வரைக்கும்|about|around|approximately|roughly|nearly|almost|over|more than|less than|at least|up to|or so");
export const isVague = (text) => VAGUE.test(nfc(text));

/** An amount in rupees: { status: "ok", value }, "vague" (about, more than, a range) or "ask". */
export function readAmount(text) {
  const ts = tokens(text);
  const found = [];
  for (let i = 0; i < ts.length; i++) {
    const n = numberAt(ts, i);
    if (n) { found.push(n); i = n.end - 1; }
  }
  return amountFrom(found, isVague(text));
}
export function amountFrom(found, vague) {
  if (found.length !== 1 || found[0].bad) return { status: "ask" };
  const [n] = found;
  if (n.range) return { status: "vague" };
  if (!n.scaled && n.value < 100) return { status: "ask" }; // "ஆறு" alone: never assume lakh
  return vague ? { status: "vague" } : { status: "ok", value: n.value };
}

export const rupees = (n) => "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
