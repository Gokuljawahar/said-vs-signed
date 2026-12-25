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
const line = (l, i, all) => `${l.crop && l.crop !== all[i - 1]?.crop ? `<img class="crop" src="${esc(l.crop)}" alt="">` : ""}<blockquote lang="en">${esc(l.text ?? `${l.label}: ${l.value}`)}</blockquote><p class="page">${two([`பக்கம் ${l.page}`, `Page ${l.page}`])}</p>`;

function costPanel({ thought, paper }, results) {
  const both = paper.amount !== null && paper.every !== null;
  const agree = ["years", "premium"].every((p) => results[p].status === "matches");
  const policySide = both ? `<strong>${two(pay(paper))}</strong>`
    : `<p>${two(["இந்தப் பக்கங்கள்ல இருந்து உறுதியா சொல்ல முடியல", "We can't say for sure from these pages"])}</p>`;
  const total = paper.total !== null
    ? `<p class="total">${two([`மொத்தம் ${rupees(paper.total)}`, `${rupees(paper.total)} in total`])}</p>
       <p class="small">${two(["பாலிசிப்படி எல்லா வருஷமும் கட்டினா வர்ற மொத்தத் தொகை இது. இது சேமிப்போ, திரும்பக் கிடைக்கும் பணமோ இல்ல.", "This is what all the yearly payments in the policy add up to. It is not money saved or money you would get back."])}</p>`
    : paper.every === "once" ? "" : `<p class="small">${two(["வருஷத் தொகையும் எத்தனை வருஷம்ங்கறதும் ரெண்டும் தெளிவா கிடைக்கல. அதனால மொத்தம் காட்டல.", "We didn't get both the yearly amount and the number of years clearly, so no total is shown."])}</p>`;
  return `<section class="cost" aria-label="Cost">
<div><h2>${two(["நீங்க கட்டணும்னு நினைச்சது", "What you thought you would pay"])}</h2>${thought ? `<strong>${two(pay(thought))}</strong>` : `<p>${two(["இன்னும் உறுதி செய்யல", "Not confirmed yet"])}</p>`}</div>
<div class="paper"><h2>${two(["பாலிசியில இருக்கறது", "What the policy says you will pay"])}</h2>${policySide}${total}</div>
${agree ? `<p class="agree">${two(["ரெண்டும் ஒத்துப்போகுது.", "These two agree."])}</p>` : ""}</section>`;
}

const ASK_DATE = {
  arrival_date_unclear: ["பாலிசி எந்தத் தேதி வந்துச்சு?", "On what date did the policy arrive?"], arrival_in_future: ["வந்த தேதி இன்னைக்கு அப்புறம் இருக்க முடியாது. சரிபாருங்க.", "The arrival date can't be after today. Please check it."],
  arrived_before_policy_date: ["வந்த தேதி பாலிசி தேதிக்கு முன்னாடி இருக்கு. சரிபாருங்க.", "The arrival date is before the policy's own date. Please check it."],
};
/** w: from daysLeft(). Says what the dates are, never that she should cancel or will be refunded. */
function daysPanel(w) {
  if (!w) return "";
  const box = (big, notes = []) => `<section class="days ${w.status}"><h2>${two(["ரத்து பண்ண எவ்வளவு நாள் இருக்கு", "Time left to cancel"])}</h2><p class="big">${two(big)}</p>${notes.map((n) => `<p>${two(n)}</p>`).join("")}</section>`;
  if (w.status === "ask") return box(ASK_DATE[w.reason]);
  const usual = showDate(w.usual), printed = w.printed && showDate(w.printed);
  const dates = w.differs ? [`பாலிசிப்படி கடைசி நாள் ${printed}. வழக்கமான 30 நாள் விதிப்படி ${usual}. கம்பெனிகிட்ட உறுதி பண்ணுங்க.`, `The last day is ${printed} by the policy, and ${usual} by the usual 30-day rule. Please confirm with the insurer.`]
    : w.usualRuleOnly ? [`வழக்கமான 30 நாள் விதிப்படி கடைசி நாள் ${usual}. உங்க பாலிசியில நாள் கணக்கு கிடைக்கல. கம்பெனிகிட்ட உறுதி பண்ணுங்க.`, `By the usual 30-day rule, the last day is ${usual}. We didn't find a period in your policy, so please confirm with the insurer.`]
    : [`கடைசி நாள் ${usual}.`, `The last day is ${usual}.`];
  if (w.status === "closed") return box(["ரத்து பண்ற காலம் முடிஞ்சிருச்சு", "The time to cancel has passed"], [dates]);
  const care = [["ரத்து பண்ணா ஆயுள் காப்பீடு நின்னுடும். கொஞ்சம் பணம் பிடிக்கலாம். முடிவு பண்றதுக்கு முன்னாடி கம்பெனிகிட்ட பேசுங்க.", "Cancelling ends the life cover, and some money may be deducted. Please talk to the insurer before you decide."]];
  if (w.reason === "printed_periods_disagree") return box(STATUS.please_check, [["பாலிசியில ரெண்டு வேற நாள் கணக்கு இருக்கு. கம்பெனிகிட்ட கேளுங்க.", "The policy gives two different periods. Please ask the insurer."], ...care]);
  if (w.status === "please_check") return box(["இன்னைக்கே கம்பெனிகிட்ட பேசுங்க", "Contact the insurer today"], [dates, ["ஒரு தேதி முடிஞ்சிருச்சு. அதனால கம்பெனி மறுக்கலாம்.", "One of these dates has passed, so the insurer may refuse."], ...care]);
  return box(w.status === "last_day" ? ["இன்னைக்குதான் கடைசி நாள்", "Today is the last day"] : [`இன்னும் ${w.daysLeft} நாள் இருக்கு`, `${w.daysLeft} ${w.daysLeft === 1 ? "day" : "days"} left`], [dates, ...care]);
}

function card(p, s, r) {
  const note = NOTE[r.reason] ?? (r.sameYearlyTotal ? [`வருஷத்துக்கு மொத்தம் ஒண்ணுதான்: ${rupees(r.paperPerYear)}`, `The yearly total is the same: ${rupees(r.paperPerYear)}`] : null);
  const exit = r.earlyExit?.length ? `<div class="exit"><h3>${two(["முன்கூட்டியே வெளியேறுறது பத்தி (இது வேற விஷயம்)", "About leaving early (a separate matter)"])}</h3>${r.earlyExit.map(line).join("")}</div>` : "";
  return `<article class="${r.status}"><header><h2>${two(TITLE[p])}</h2><span class="badge">${two(STATUS[r.status])}</span></header>
<div class="pair"><div><h3>${two(["உங்களுக்குச் சொன்னதா ஞாபகம்", "You remember being told"])}</h3><p class="said">${two(saidText(p, s))}</p></div>
<div><h3>${two(["பாலிசி சொல்றது", "The paper says"])}</h3>${r.lines.length ? r.lines.map(line).join("") : `<p>${two(["காட்ட வரி எதுவும் இல்ல", "No line to show"])}</p>`}</div></div>
${note ? `<p class="note">${two(note)}</p>` : ""}${exit}</article>`;
}

/** said, doc and options are the same as for compareAll. options.window is the result of daysLeft(). Returns a complete HTML page. */
export function renderResults(said, doc, options = {}) {
  const opts = { quotes: findQuotes(doc), ...options };
  const results = compareAll(said, doc, opts);
  return `<!DOCTYPE html>
<html lang="ta" data-show="ta"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Said vs Signed</title><style>
*{box-sizing:border-box}body{margin:0;background:#f6f5f1;color:#1d1d1b;font:18px/1.5 "Noto Sans Tamil","Nirmala UI",system-ui,sans-serif}
main{max-width:860px;margin:auto;padding:16px}h1{font-size:1.5rem;margin:0}h2{font-size:1.05rem;margin:0}h3{font-size:.85rem;margin:0;color:#55534d}p{margin:.4rem 0}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px}button{font:inherit;padding:8px 16px;border:1px solid #1d1d1b;border-radius:6px;background:#fff;cursor:pointer}
[data-show=ta] .en,[data-show=en] .ta{display:none}
.cost{display:grid;grid-template-columns:1fr 1fr;border:2px solid #1d1d1b;border-radius:8px;overflow:hidden;background:#fff;margin-bottom:24px}.cost>div{padding:18px}.cost .paper{background:#fff3d6}
.cost strong{display:block;font-size:1.45rem;line-height:1.3;margin-top:8px}.total{font-size:1.9rem;font-weight:700;line-height:1.2}.small{font-size:.85rem}.agree{grid-column:1/-1;margin:0;padding:10px 18px;border-top:1px solid #ccc}
article{background:#fff;border:1px solid #d5d2c8;border-radius:8px;padding:16px;margin-bottom:14px}article header{display:flex;justify-content:space-between;gap:12px;align-items:start;margin-bottom:10px}
.badge{border:1px solid;border-radius:6px;padding:2px 10px;font-size:.9rem;font-weight:600;white-space:nowrap}.different .badge{color:#9a3412;background:#fff1e8}.matches .badge{color:#166534;background:#ecf8ef}
.banner{background:#e8eef7;border-radius:8px;padding:12px 16px;margin:0 0 16px}
.crop{display:block;width:100%;border:1px solid #aaa;margin-top:8px}.days{background:#fff;border:1px solid #d5d2c8;border-radius:8px;padding:16px;margin-bottom:24px}.big{font-size:1.45rem;font-weight:700;line-height:1.3}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:16px}.said{font-weight:600}blockquote{margin:.4rem 0 0;font-weight:600}.page{margin:0;font-size:.85rem;color:#55534d}.note{margin-top:12px}.exit{margin-top:12px;padding-top:10px;border-top:1px dashed #aaa}
@media(max-width:560px){.cost,.pair{grid-template-columns:1fr}.cost .paper{border-top:2px solid #1d1d1b}}
</style></head><body><main>
<div class="top"><h1>${two(["சொன்னதும் எழுதினதும்", "Said vs Signed"])}</h1><button type="button" onclick="const r=document.documentElement,e=r.dataset.show==='ta';r.dataset.show=r.lang=e?'en':'ta'">${two(["English", "தமிழ்"])}</button></div>
${options.banner ? `<p class="banner">${two(options.banner)} <a href="/">${two(["முதல் பக்கம்", "Back to the start"])}</a></p>` : ""}
${daysPanel(options.window)}
${costPanel(costSummary(said, doc, opts), results)}
${PROMISES.map((p) => card(p, said[p], results[p])).join("\n")}
</main></body></html>`;
}
