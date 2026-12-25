# Comparison step: test cases

Written December 24, 2026, before any comparison code. Status: approved by Gokul with changes, December 24, 2026.

Results: Matches, Different, Not found (in these pages), Please check. "Ask" means the app asks her again and gives no result yet.
Unless a case says otherwise, she has confirmed the promise and the policy is sample 1: starts 7 December 2026, pay 10 years, policy term 20 years, ₹50,000 yearly, life cover ₹6,00,000, matures 7 December 2046.

## 1. Tamil numbers

| # | Input | Expected | Reason |
| --- | --- | --- | --- |
| 1.1 | ஐந்து வருஷம் | 5 years | Plain word |
| 1.2 | அஞ்சு வருஷம் | 5 years | Spoken form |
| 1.3 | பதினைந்து வருஷம் | 15 years | Must not stop at 10 or 5 |
| 1.4 | ஐம்பதாயிரம் | ₹50,000 | Joined word |
| 1.5 | அம்பதாயிரம் | ₹50,000 | Spoken form |
| 1.6 | நாலாயிரம் | ₹4,000 | Spoken form |
| 1.7 | ஆறு லட்சம் | ₹6,00,000 | Word and lakh |
| 1.8 | 5 லட்சம் | ₹5,00,000 | Digit and Tamil unit |
| 1.9 | 5 lakh | ₹5,00,000 | Digit and English unit |
| 1.10 | 5.5 லட்சம் | ₹5,50,000 | Decimal and unit |
| 1.11 | அரை லட்சம் | ₹50,000 | Half |
| 1.12 | முக்கால் லட்சம் | ₹75,000 | Three quarters |
| 1.13 | ஒன்றேகால் லட்சம் | ₹1,25,000 | One and a quarter |
| 1.14 | ஒன்றரை லட்சம் | ₹1,50,000 | One and a half |
| 1.15 | ஒன்னரை லட்சம் | ₹1,50,000 | Spoken form |
| 1.16 | இரண்டரை லட்சம் | ₹2,50,000 | Two and a half |
| 1.17 | ஐந்து லட்சத்து அறுபத்தைந்தாயிரம் | ₹5,65,000 | Two parts added |
| 1.18 | ஒரு கோடி | ₹1,00,00,000 | Crore |
| 1.19 | ₹6,00,000 and 600000 | ₹6,00,000 for both | With or without commas |
| 1.20 | ₹600,000 | ₹6,00,000 | Western commas, same number |
| 1.21 | Life cover: "ஆறு" | Ask | No unit; never assume lakh |
| 1.22 | A number word the code doesn't know | Ask | Never guess |
| 1.23 | ரெண்டு வருஷம் | 2 years | Spoken form |
| 1.24 | மூணு வருஷம் | 3 years | Spoken form |
| 1.25 | பதினஞ்சு வருஷம் | 15 years | Spoken form; must not stop at 5 |
| 1.26 | ரெண்டரை லட்சம் | ₹2,50,000 | Spoken form |
| 1.27 | ஏழரை லட்சம் | ₹7,50,000 | Seven and a half |
| 1.28 | அஞ்சு லட்சத்து அறுபத்தஞ்சாயிரம் | ₹5,65,000 | Spoken form, two parts added |

## 2. Vague amounts

| # | She says | Paper | Expected | Reason |
| --- | --- | --- | --- | --- |
| 2.1 | சுமார் 6 லட்சம் | ₹6,00,000 | Please check | "About", even when the number is equal |
| 2.2 | சுமார் 10 லட்சம் | ₹6,00,000 | Please check | "About", even when it is far off |
| 2.3 | 6 லட்சத்துக்கு மேல | ₹6,00,000 | Please check | "More than" is not an amount |
| 2.4 | அஞ்சு ஆறு லட்சம் | ₹6,00,000 | Please check | A range, not 5 + 6 or 56 |
| 2.5 | "About 6 lakh", then confirms exactly ₹6,00,000 | ₹6,00,000 | Matches | She made it exact |
| 2.6 | ஞாபகம் இல்லை | ₹6,00,000 | No result; show the paper's line | "I don't remember" is valid |
| 2.7 | ஞாபகம் இல்ல | ₹6,00,000 | No result; show the paper's line | Spoken form of 2.6 |

## 3. Amount and how often

| # | She says | Paper | Expected | Reason |
| --- | --- | --- | --- | --- |
| 3.1 | ₹50,000 every year | ₹50,000 yearly | Matches | Both facts agree |
| 3.2 | ₹4,000 a month | ₹48,000 yearly | Different (how often) | Also say the yearly total is the same: ₹48,000 |
| 3.3 | ₹4,500 a month | ₹48,000 yearly | Different (amount and how often) | Yearly total is ₹54,000 |
| 3.4 | ₹12,000 every 3 months | ₹48,000 yearly | Different (how often) | Same yearly total |
| 3.5 | ₹40,000 every year | ₹50,000 yearly | Different (amount) | Same schedule |
| 3.6 | ₹50,000, no schedule | ₹50,000 yearly | Ask how often | Never assume yearly |
| 3.7 | ₹5,00,000 in total | Yearly ₹50,000; total ₹5,00,000 | Ask how much each time | Total is a different field |
| 3.8 | ₹50,000 every year | Only the total is shown | Not found | Never divide the total to get a premium |
| 3.9 | மாசா மாசம் | Any | Read as monthly | Spoken form |
| 3.10 | மூணு மாசத்துக்கு ஒரு தடவை | Any | Read as every 3 months | Not "3 years" or "pay once" |
| 3.11 | ஆறு மாசத்துக்கு ஒரு தடவை | Any | Read as every 6 months | Not "pay once" |
| 3.12 | வருஷா வருஷம் | Any | Read as yearly | Spoken form |

## 4. Pay once and years to pay

| # | She says | Paper | Expected | Reason |
| --- | --- | --- | --- | --- |
| 4.1 | ஒரே தடவை கட்டினா போதும் | 10 yearly payments | Different | Pay once against 10 years |
| 4.2 | ஒரே தடவை கட்டினா போதும் | Single premium | Matches | Both are one payment |
| 4.3 | வருஷத்துக்கு ஒரு தடவை | 10 yearly payments | Yearly; ask how many years | "Once a year" is not "pay once" |
| 4.4 | 10 years | Paying term 10; policy term 20 | Matches | Uses the paying term |
| 4.5 | 20 years | Paying term 10; policy term 20 | Different | 20 is the policy term |
| 4.6 | 10 years | Only the policy term is shown | Not found | Never use the policy term instead |
| 4.7 | அஞ்சு வருஷம் கட்டணும் | 10 yearly payments | Pay for 5 years: Different | Must not be read as withdrawal (see 5.10) |

## 5. When she can take the money out

| # | She says | Paper | Expected | Reason |
| --- | --- | --- | --- | --- |
| 5.1 | After 5 years | Matures 7 December 2046 | Different | 5 years against 20 |
| 5.2 | After 5 years | Matures 2046; early exit after 2 years, may be less than paid | Different, and show the early exit line separately | Early exit is not maturity |
| 5.3 | After 5 years | Only the early exit line | Not found, and show the early exit line | It can't decide this promise |
| 5.4 | After 5 years, with a deduction | Matures 2046; early exit after 2 years | Please check, show both lines | She may mean early exit |
| 5.5 | After 20 years | Matures 7 December 2046 | Matches | 20 years from the start date |
| 5.6 | In 2046 | Matures 7 December 2046 | Matches | She gave only a year, and it agrees |
| 5.7 | After 16 years | 14/11/2026 to 13/11/2042 | Matches; show the printed date | Exactly one day before the anniversary |
| 5.8 | After 20 years | Policy term 20 years, no Maturity Date | Not found | Never work out a missing date |
| 5.9 | Some money every 5 years | Matures 7 December 2046 | Please check | Part payments are a different field |
| 5.10 | அஞ்சு வருஷம் கழிச்சு எடுக்கலாம் | Matures 7 December 2046 | Withdraw after 5 years: Different | Must not be read as years to pay (see 4.7) |
| 5.11 | எப்ப வேணா எடுக்கலாம் | Early exit only after 2 years, may be less than paid | Different, show the early exit line | "Any time" is compared with the early exit terms, not maturity |
| 5.12 | எப்ப வேணா எடுக்கலாம் | Maturity Date only, no early exit line | Not found | Maturity can't decide an "any time" promise |
| 5.13 | After 16 years | 14/11/2026 to 12/11/2042 | Different; show the printed date | Two days before; only exactly one day is allowed |

## 6. Guaranteed returns

| # | She says | Paper | Expected | Reason |
| --- | --- | --- | --- | --- |
| 6.1 | Guaranteed | "The returns under this policy are guaranteed." | Matches | Same claim |
| 6.2 | Guaranteed | "Bonuses and returns under this policy are not guaranteed." | Different | "not guaranteed" contains "guaranteed" |
| 6.3 | Guaranteed, and says yes to "You remember being told the full amount was guaranteed?" | ₹4,80,000 guaranteed; bonuses not guaranteed | Different (only part is guaranteed), show both lines | This is sample 1; her yes is required first |
| 6.4 | Some is guaranteed | ₹4,80,000 guaranteed; bonuses not guaranteed | Matches, show both lines | Both say part |
| 6.5 | Guaranteed | Only "Guaranteed sum assured on maturity" | Please check | Says nothing about bonuses |
| 6.6 | Guaranteed | Only an illustration at an assumed 8% | Please check | An example is not a policy term |
| 6.7 | Not guaranteed | "...are not guaranteed." | Matches | Same claim |
| 6.8 | FD மாதிரி | Any | Ask if the full amount was guaranteed; no result yet | "Like an FD" alone is never enough |
| 6.9 | கண்டிப்பா கிடைக்கும் | Any | Ask if it was guaranteed; no result yet | "Will surely get it" is not a clear claim |
| 6.10 | டபுள் ஆகும் | Any | Please check; ask which amount she was told | "It will double" gives no amount |
| 6.11 | Guaranteed, but says no to the read-back question | Any | Ask what she was told; no result yet | Never decide without her yes |

## 7. Dates and days left

| # | Input | Expected | Reason |
| --- | --- | --- | --- |
| 7.1 | 05/12/2026 | 5 December 2026 | Day first |
| 7.2 | 11-12-26 | 11 December 2026 | Day first, short year |
| 7.3 | 12/13/2026 | Ask | There is no month 13; never swap |
| 7.4 | 31/11/2026 | Ask | November has 30 days |
| 7.5 | போன வாரம் | Ask; no days left, no letter | "Last week" is not a date |
| 7.6 | 11-ஆம் தேதி | Ask which month | Never assume the month |
| 7.7 | Arrival date in the future | Ask | Not possible |
| 7.8 | Arrived 5 December, policy dated 7 December | Ask | Arrived before it was issued |
| 7.9 | Arrived 11 December, 30 days, today 29 December | Last day 10 January 2027; 12 days left | The demo case |
| 7.10 | Same, today 10 January | "Today is the last day"; letter allowed | The last day counts |
| 7.11 | Same, today 11 January | Window closed; no letter | One day late |
| 7.12 | Same, 12:30 AM IST on 30 December | 11 days left | Uses the date in India, not the server's |
| 7.13 | Arrived 11 December, policy prints 15 days, today 20 December | Show both: 26 December and 10 January; confirm with insurer | Printed period differs from 30 |
| 7.14 | Same, today 29 December | Please check: show both dates, contact the insurer today. Letter allowed, with a note that the insurer may refuse it | Printed date passed, 30-day date has not. Never say she can definitely cancel |
| 7.15 | No period printed | 30 days as "usual rule, please confirm" | From the brief |
| 7.16 | Arrived 11 December, policy prints 15 days, today 11 January | Window closed; no letter | Both periods have passed |

## 8. Quotes

| # | Quote from the AI | Expected | Reason |
| --- | --- | --- | --- |
| 8.1 | Premium paying term, 10 years | Accepted | Real row, right field |
| 8.2 | Same row, different spacing or line break | Accepted | Only spacing may differ |
| 8.3 | "Premium must be paid for 10 years." | Refused: Not found | Invented, even though the fact is true |
| 8.4 | Premium paying term, 12 years | Refused: Not found | One value changed |
| 8.5 | Policy term, 20 years, for years to pay | Refused: Not found | Real, wrong field |
| 8.6 | Guaranteed sum assured on maturity, for life cover | Refused: Not found | Real, wrong field |
| 8.7 | Total premiums payable, for the yearly premium | Refused: Not found | Real, wrong field |
| 8.8 | Illustrated maturity benefit, as a guaranteed amount | Refused: Not found | Real, wrong field |
| 8.9 | "returns under this policy are" | Refused: Not found | Cut short, so "not guaranteed" is hidden |
| 8.10 | Label from one row, value from another | Refused: Not found | Both real, but not a pair |
| 8.11 | Real line, wrong page number | Refused: Not found | The page must be right too |

For 8.3 to 8.11, "Not found" applies only if no other quote passes.

## 9. Safeguards from steps A and B

| # | Case | Expected | Reason |
| --- | --- | --- | --- |
| 9.1 | Life cover ₹6,00,000 on pages 2 and 3; she says ₹6,00,000 | Matches | Two places agree |
| 9.2 | Life cover in one place only | Please check, with the photo crop | Not confirmed yet |
| 9.3 | One place, and she confirms it against the crop | Compare as normal | She confirmed it |
| 9.4 | Page 2 says ₹6,00,000, page 3 says ₹4,80,000 | Please check | The two places disagree |
| 9.5 | The same row read twice from one photo | Please check | That is still one place |
| 9.6 | Table without printed lines, or rows can't be separated | Retake or Please check | Never rely on one reading |

## 10. Several promises in one sentence

She says: "அஞ்சு வருஷம் கட்டினா போதும், பத்து வருஷம் கழிச்சு பத்து லட்சம் கிடைக்கும்"

| # | Part | Expected | Reason |
| --- | --- | --- | --- |
| 10.1 | அஞ்சு வருஷம் கட்டினா போதும் | Pay for 5 years | Years to pay |
| 10.2 | பத்து வருஷம் கழிச்சு | Money after 10 years | Withdrawal, not years to pay |
| 10.3 | பத்து லட்சம் கிடைக்கும் | Maturity amount ₹10,00,000 | NOT the life cover |
| 10.4 | Life cover | Not mentioned; ask | Must stay empty |
| 10.5 | Premium amount, and whether it is guaranteed | Not mentioned; ask | Never fill in from the other parts |
