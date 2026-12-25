// The results screen. Tamil first, with an English switch. Policy lines stay in their original English.
import { compareAll, PROMISES } from "./compare.mjs";
import { costSummary } from "./cost.mjs";
import { showDate } from "./dates.mjs";
import { rupees } from "./numbers.mjs";
import { findQuotes } from "./policy.mjs";

const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`).replace(/&#60;/g, "&lt;").replace(/&#62;/g, "&gt;");
const two = ([ta, en]) => `<span class="ta" lang="ta">${esc(ta)}</span><span class="en" lang="en">${esc(en)}</span>`;

const EVERY = {
  once: (a) => [`ஒரே தடவை ${a}`, `${a} once`], 12: (a) => [`வருஷத்துக்கு ${a}`, `${a} a year`], 6: (a) => [`6 மாசத்துக்கு ஒரு தடவை ${a}`, `${a} every 6 months`],
  3: (a) => [`3 மாசத்துக்கு ஒரு தடவை ${a}`, `${a} every 3 months`], 1: (a) => [`மாசம் ${a}`, `${a} a month`],
};
const pay = ({ amount, every, years }) => {
  const [ta, en] = EVERY[every](rupees(amount));
  return years ? [`${ta}, ${years} வருஷம்`, `${en} for ${years} ${years === 1 ? "year" : "years"}`] : [ta, en];
};

export const TITLE = {
  years: ["எத்தனை வருஷம் கட்டணும்", "How many years to pay"], premium: ["எவ்வளவு, எப்போ கட்டணும்", "How much, and how often"],
  withdraw: ["பணம் எப்போ கிடைக்கும்", "When the money can be taken out"], guarantee: ["வருமானத்துக்கு கேரண்டி இருக்கா", "Whether returns are guaranteed"],
  cover: ["ஆயுள் காப்பீட்டுத் தொகை", "Life cover"],
};
const STATUS = {
  matches: ["ஒத்துப்போகுது", "Matches"], different: ["வேற மாதிரி இருக்கு", "Different"], not_found: ["இந்தப் பக்கங்கள்ல இல்ல", "Not found in these pages"],
  please_check: ["தயவுசெஞ்சு சரிபாருங்க", "Please check"], ask: ["இன்னும் கேட்கணும்", "We still need to ask you"], no_result: ["ஒப்பிடல", "Not compared"],
};
const NOTE = {
  only_part_guaranteed: ["ஒரு பகுதிக்கு மட்டும்தான் கேரண்டி.", "Only part of the amount is guaranteed."],
  confirm_against_photo: ["இந்தத் தொகை ஒரே இடத்துல தான் இருக்கு. உங்க பக்கத்தோட சரிபாருங்க.", "We found this amount in one place only. Please check it against your page."],
  pages_disagree: ["பாலிசியில ரெண்டு இடத்துல வேற வேற மாதிரி இருக்கு.", "Two places in the policy don't agree."],
  page_unreliable: ["இந்தப் பக்கம் தெளிவா படிக்க முடியல. மறுபடி போட்டோ எடுங்க.", "We couldn't read this page clearly. Please take the photo again."],
  value_unreadable: ["இந்த வரி தெளிவா படிக்க முடியல.", "We couldn't read this line clearly."],
  field_unclear: ["இந்த வரி எதைக் குறிக்குதுன்னு தெளிவா இல்ல.", "It isn't clear what this line refers to."],
  not_exact: ["நீங்க சொன்னது சரியான எண் இல்ல.", "What you remember isn't an exact number."],
  which_amount: ["எவ்வளவு தொகைன்னு சொன்னாங்க?", "Which amount were you told?"],
};

export function saidText(p, s) {
  if (!s || s.ask) return ["இன்னும் சொல்லல", "Not answered yet"];
  if (s.forgot) return ["ஞாபகம் இல்ல", "You don't remember"];
  if (s.vague) return ["சரியான எண் இல்ல", "Not an exact number"];
  if (p === "years") return s.once ? ["ஒரே தடவை கட்டினா போதும்", "Pay once"] : s.years ? [`${s.years} வருஷம்`, `${s.years} years`] : ["இன்னும் சொல்லல", "Not answered yet"];
  if (p === "premium") return s.amount && s.every ? pay({ ...s, years: null }) : s.amount ? [rupees(s.amount), rupees(s.amount)] : ["இன்னும் சொல்லல", "Not answered yet"];
  if (p === "withdraw") {
    if (s.anyTime) return ["எப்ப வேணா எடுக்கலாம்", "Any time"];
    if (s.parts) return ["அப்பப்போ கொஞ்சம் பணம்", "Some money at intervals"];
    if (s.year) return [`${s.year}-ல`, `In ${s.year}`];
    return s.afterYears ? [`${s.afterYears} வருஷம் கழிச்சு`, `After ${s.afterYears} years`] : ["இன்னும் சொல்லல", "Not answered yet"];
  }
  if (p === "guarantee") return { full: ["முழுத் தொகைக்கும் கேரண்டி", "The full amount is guaranteed"], part: ["ஒரு பகுதிக்கு கேரண்டி", "Some of it is guaranteed"], none: ["கேரண்டி இல்ல", "Not guaranteed"], double: ["டபுள் ஆகும்", "It will double"] }[s.claim];
  return s.amount ? [rupees(s.amount), rupees(s.amount)] : ["இன்னும் சொல்லல", "Not answered yet"];
}

// Two sentences from one paragraph share a crop, so it is shown once
const line = (l, i, all) => `<div class="slip">${l.crop && l.crop !== all[i - 1]?.crop ? `<img class="crop" src="${esc(l.crop)}" alt="">` : ""}<blockquote lang="en">${esc(l.text ?? `${l.label}: ${l.value}`)}</blockquote><p class="page">${two([`பக்கம் ${l.page}`, `Page ${l.page}`])}</p></div>`;
const more = (title, lines) => (lines.length ? `<details><summary>${two(title)}</summary>${lines.map(line).join("")}</details>` : "");

function costPanel({ thought, paper }, results) {
  const both = paper.amount !== null && paper.every !== null;
  const agree = ["years", "premium"].every((p) => results[p].status === "matches");
  const policySide = both ? `<strong>${two(pay(paper))}</strong>`
    : `<p>${two(["இந்தப் பக்கங்கள்ல இருந்து உறுதியா சொல்ல முடியல", "We can't say for sure from these pages"])}</p>`;
  const total = paper.total !== null
    ? `<p class="total">${two([`மொத்தம் ${rupees(paper.total)}`, `${rupees(paper.total)} in total`])}</p>
       <p class="small">${two(["பாலிசிப்படி எல்லா வருஷமும் கட்டினா வர்ற மொத்தத் தொகை இது. இது சேமிப்போ, திரும்பக் கிடைக்கும் பணமோ இல்ல.", "This is what all the yearly payments in the policy add up to. It is not money saved or money you would get back."])}</p>`
    : paper.every === "once" ? "" : `<p class="small">${two(["வருஷத் தொகையும் எத்தனை வருஷம்ங்கறதும் ரெண்டும் தெளிவா கிடைக்கல. அதனால மொத்தம் காட்டல.", "We didn't get both the yearly amount and the number of years clearly, so no total is shown."])}</p>`;
  return `<section class="cost${agree ? " agrees" : ""}"><div class="duo">
<div class="said-box"><h2>${two(["நீங்க கட்டணும்னு நினைச்சது", "What you thought you would pay"])}</h2>${thought ? `<strong>${two(pay(thought))}</strong>` : `<p>${two(["இன்னும் உறுதி செய்யல", "Not confirmed yet"])}</p>`}</div>
<div class="signed-box"><h2>${two(["பாலிசியில இருக்கறது", "What the policy says you will pay"])}</h2>${policySide}${total}</div></div>
${agree ? `<p class="agree">${two(["ரெண்டும் ஒத்துப்போகுது.", "These two agree."])}</p>` : ""}</section>`;
}

const ASK_DATE = {
  arrival_date_unclear: ["பாலிசி எந்தத் தேதி வந்துச்சு?", "On what date did the policy arrive?"], arrival_in_future: ["வந்த தேதி இன்னைக்கு அப்புறம் இருக்க முடியாது. சரிபாருங்க.", "The arrival date can't be after today. Please check it."],
  arrived_before_policy_date: ["வந்த தேதி பாலிசி தேதிக்கு முன்னாடி இருக்கு. சரிபாருங்க.", "The arrival date is before the policy's own date. Please check it."],
};
const TA_MONTHS = ["ஜனவரி", "பிப்ரவரி", "மார்ச்", "ஏப்ரல்", "மே", "ஜூன்", "ஜூலை", "ஆகஸ்ட்", "செப்டம்பர்", "அக்டோபர்", "நவம்பர்", "டிசம்பர்"];
const taDate = ({ y, m, d }) => `${d} ${TA_MONTHS[m - 1]} ${y}`;
/** w: from daysLeft(). Says what the dates are, never that she should cancel or will be refunded. */
function daysPanel(w) {
  if (!w) return "";
  const box = (big, notes = []) => `<section class="days ${w.status}"><h2>${two(["ரத்து பண்ண எவ்வளவு நாள் இருக்கு", "Time left to cancel"])}</h2><p class="big">${two(big)}</p>${notes.map((n) => `<p>${two(n)}</p>`).join("")}</section>`;
  if (w.status === "ask") return box(ASK_DATE[w.reason]);
  const usual = showDate(w.usual), printed = w.printed && showDate(w.printed);
  const dates = w.differs ? [`பாலிசிப்படி கடைசி நாள் ${taDate(w.printed)}. வழக்கமான 30 நாள் விதிப்படி ${taDate(w.usual)}. கம்பெனிகிட்ட உறுதி பண்ணுங்க.`, `The last day is ${printed} by the policy, and ${usual} by the usual 30-day rule. Please confirm with the insurer.`]
    : w.usualRuleOnly ? [`வழக்கமான 30 நாள் விதிப்படி கடைசி நாள் ${taDate(w.usual)}. உங்க பாலிசியில நாள் கணக்கு கிடைக்கல. கம்பெனிகிட்ட உறுதி பண்ணுங்க.`, `By the usual 30-day rule, the last day is ${usual}. We didn't find a period in your policy, so please confirm with the insurer.`]
    : [`கடைசி நாள் ${taDate(w.usual)}.`, `The last day is ${usual}.`];
  if (w.status === "closed") return box(["ரத்து பண்ற காலம் முடிஞ்சிருச்சு", "The time to cancel has passed"], [dates]);
  const care = [["ரத்து பண்ணா ஆயுள் காப்பீடு நின்னுடும். கொஞ்சம் பணம் பிடிக்கலாம். முடிவு பண்றதுக்கு முன்னாடி கம்பெனிகிட்ட பேசுங்க.", "Cancelling ends the life cover, and some money may be deducted. Please talk to the insurer before you decide."]];
  if (w.reason === "printed_periods_disagree") return box(STATUS.please_check, [["பாலிசியில ரெண்டு வேற நாள் கணக்கு இருக்கு. கம்பெனிகிட்ட கேளுங்க.", "The policy gives two different periods. Please ask the insurer."], ...care]);
  if (w.status === "please_check") return box(["இன்னைக்கே கம்பெனிகிட்ட பேசுங்க", "Contact the insurer today"], [dates, ["ஒரு தேதி முடிஞ்சிருச்சு. அதனால கம்பெனி மறுக்கலாம்.", "One of these dates has passed, so the insurer may refuse."], ...care]);
  return box(w.status === "last_day" ? ["இன்னைக்குதான் கடைசி நாள்", "Today is the last day"] : [`இன்னும் ${w.daysLeft} நாள் இருக்கு`, `${w.daysLeft} ${w.daysLeft === 1 ? "day" : "days"} left`], [dates, ...care]);
}

function card(p, s, r) {
  const note = NOTE[r.reason] ?? (r.sameYearlyTotal ? [`வருஷத்துக்கு மொத்தம் ஒண்ணுதான்: ${rupees(r.paperPerYear)}`, `The yearly total is the same: ${rupees(r.paperPerYear)}`] : null);
  // One line of each kind up front. The same fact from another page is a tap away.
  const main = r.lines.filter((l, i, all) => r.status === "please_check" || all.findIndex((m) => m.field === l.field) === i), rest = r.lines.filter((l) => !main.includes(l));
  return `<article class="${r.status}"><header><h2>${two(TITLE[p])}</h2><span class="badge">${two(STATUS[r.status])}</span></header>
<div class="duo"><div class="said-box"><h3>${two(["உங்களுக்குச் சொன்னதா ஞாபகம்", "You remember being told"])}</h3><p class="said">${two(saidText(p, s))}</p></div>
<div class="signed-box"><h3>${two(["பாலிசி சொல்றது", "The paper says"])}</h3>${main.length ? main.map(line).join("") : `<p>${two(["காட்ட வரி எதுவும் இல்ல", "No line to show"])}</p>`}${more(["இதையே சொல்ற வேற இடம்", "Also found here"], rest)}</div></div>
${note ? `<p class="note">${two(note)}</p>` : ""}${more(["முன்கூட்டியே வெளியேறுறது பத்தி (இது வேற விஷயம்)", "About leaving early (a separate matter)"], r.earlyExit ?? [])}</article>`;
}

function summary(results) {
  const n = Object.values(results).filter((r) => r.status === "different").length, m = Object.values(results).filter((r) => r.status === "matches").length;
  return n ? [`5-ல ${n} விஷயம் வேற மாதிரி இருக்கு`, `${n} of 5 ${n === 1 ? "is" : "are"} different`] : m === 5 ? ["அஞ்சுமே ஒத்துப்போகுது", "All 5 match"] : ["ஒவ்வொண்ணா பாக்கலாம்", "The five promises"];
}

/** said, doc and options are the same as for compareAll. options.window is the result of daysLeft(). Returns a complete HTML page. */
export function renderResults(said, doc, options = {}) {
  const opts = { quotes: findQuotes(doc), ...options };
  const results = compareAll(said, doc, opts);
  return `<!DOCTYPE html>
<html lang="ta" data-show="ta"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#17234d"><title>Said vs Signed</title><link rel="stylesheet" href="/app.css"><script src="/lang.js"></script></head><body>
<header class="bar"><div><a class="brand" href="/">${two(["சொன்னதும் எழுதினதும்", "Said vs Signed"])}</a><div class="langs"><button type="button" data-lang="ta" lang="ta">தமிழ்</button><button type="button" data-lang="en" lang="en">English</button></div></div></header>
<main class="wrap">
${options.banner ? `<p class="banner">${two(options.banner)} <a href="/">${two(["முதல் பக்கம்", "Back to the start"])}</a></p>` : ""}
<div class="top${options.window ? "" : " one"}">${daysPanel(options.window)}
${costPanel(costSummary(said, doc, opts), results)}</div>
<h2 class="sum">${two(summary(results))}</h2>
${PROMISES.map((p) => card(p, said[p], results[p])).join("\n")}
</main></body></html>`;
}
