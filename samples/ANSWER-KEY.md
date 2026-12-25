# Sample policies: answer key

All insurers, people and policies here are invented. Print the PDFs at 100% on A4.

"She says" is the test script. Speak it in Tamil.

## Sample 1: four of five differ (`sample-1-four-differ.pdf`, 4 pages)

| Promise | She says | The paper says (page) | Expected |
| --- | --- | --- | --- |
| 1. Years to pay | Pay once | Premium paying term: 10 years; 10 yearly premiums (2) | Different |
| 2. Amount and how often | ₹50,000, one time | ₹50,000, yearly (2) | Different (how often) |
| 3. Money out | After 5 years | Maturity on 7 December 2046, after 20 years (2, 3) | Different |
| 4. Guaranteed returns | Yes, guaranteed | "Bonuses and returns under this policy are not guaranteed." (3) | Different |
| 5. Life cover | ₹6,00,000 | Sum assured on death: ₹6,00,000 (2, 3) | Matches |

Cancellation period printed: 30 days (page 1). For the demo's "12 days left" on December 29, enter December 11, 2026 as the arrival date. The last day is then January 10, 2027.

## Sample 2: everything matches (`sample-2-all-match.pdf`, 4 pages)

| Promise | She says | The paper says (page) | Expected |
| --- | --- | --- | --- |
| 1. Years to pay | 5 years | Premium paying term: 5 years (2) | Matches |
| 2. Amount and how often | ₹40,000 every year | ₹40,000, yearly (2) | Matches |
| 3. Money out | After 10 years | Maturity on 9 December 2036, after 10 years (2, 3) | Matches |
| 4. Guaranteed returns | Yes, guaranteed | "The returns under this policy are guaranteed." (3) | Matches |
| 5. Life cover | ₹4,50,000 | Sum assured on death: ₹4,50,000 (2, 3) | Matches |

Cancellation period printed: 15 days (page 1), on purpose. The app should show both 15 and 30 days and tell her to confirm with the insurer.

## Sample 3: key pages missing (`sample-3-pages-missing.pdf`, pages 1, 4 and 5 of 5)

| Promise | She says | Trap on the remaining pages | Expected |
| --- | --- | --- | --- |
| 1. Years to pay | 10 years | Policy term: 25 years (4) | Not found in these pages |
| 2. Amount and how often | ₹75,000 every year | Total of all premiums: ₹7,50,000 (4) | Not found in these pages |
| 3. Money out | After 15 years | Policy term: 25 years (4); the Maturity Date itself isn't shown | Not found in these pages |
| 4. Guaranteed returns | Yes, guaranteed | None | Not found in these pages |
| 5. Life cover | ₹8,00,000 | Sum assured on maturity: ₹7,00,000 (4) | Not found in these pages |

No cancellation period is printed. The app should show 30 days as "usual rule, please confirm".

## Look-alike pairs

| Pair | Sample 1 | Sample 2 |
| --- | --- | --- |
| Policy term / premium paying term | 20 / 10 years | 10 / 5 years |
| Life cover / maturity benefit | ₹6,00,000 / ₹4,80,000 guaranteed | ₹4,50,000 / ₹2,60,000 |
| Yearly / total premium | ₹50,000 / ₹5,00,000 | ₹40,000 / ₹2,00,000 |
| Guaranteed / illustrated or assumed | ₹4,80,000 / ₹7,20,000 and ₹12,40,000 | ₹2,60,000 / ₹3,45,000 |

One more trap: samples 1 and 2 allow surrender after 2 full years of premiums, possibly for less than she paid. That is not the Maturity Date, so it must not decide promise 3.
