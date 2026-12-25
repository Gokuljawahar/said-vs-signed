# Said vs Signed

Your mother says, in Tamil, what the insurance agent promised. She photographs the policy. The app shows where the paper disagrees, while she can still cancel.

Entry for the Sarvam Year-End Hackathon, December 25 to 30, 2026. Track: Save More Money.

For the first sample policy, the results screen starts with:

| What she thought she would pay | What the policy says she will pay |
| --- | --- |
| ₹50,000 once | ₹50,000 a year for 10 years, **₹5,00,000 in total** |

The total is what the yearly payments add up to. It is not a saving or a refund. It is shown only when the yearly premium and the paying term were both read clearly and nothing else in the policy contradicts them.

## Status, December 25

| Part | State |
| --- | --- |
| Recording speech and turning it into text with Sarvam (`saaras:v4`) | Working |
| Understanding Tamil and English promises, and confirming each one | Working |
| Quote checker, comparison, policy total, days-left calculation | Working |
| Straightening and reading photos | Working on simulated photos; real phone photos not tested yet |
| Results screen with photo crops and days left | Working |
| Cancellation letter, read-aloud, hosting | Not written yet |

All the approved cases in [tests/comparison-cases.md](tests/comparison-cases.md) pass. These tests use typed sentences and the text of the sample policies, not recordings or photos.

Live checks with Sarvam on December 25:

- **Speech:** one 7-second Tamil clip, sent once clean and once with loud background noise added. Every number was right both times.
- **Photos:** three photos of sample 1 (page 2 at an angle, pages 1 and 3 nearly flat) gave the expected result for all five promises. Two more tilted photos, one with a different table layout, had every value the app uses read correctly. All were made on a computer, not taken with a phone.

## Run it

Needs Node 22 or later. The tests and the preview need no API key.

```
npm test
npm run preview
```

To run the app, put `SARVAM_API_KEY=...` in a `.env` file, then:

```
npm start
```

Open http://localhost:3000. The key stays on the server. Without an `ACCESS_CODE` setting, only your own computer can open the app. `DAILY_RUNS` limits live runs (10 a day unless you change it).

`npm run preview` writes the results screen for each sample to `preview/`. Open those files in a browser.

## How it decides

- Plain code does every comparison, date and amount.
- A policy line counts only if the whole line is on that page and is the right kind of line. "Policy term" can never stand in for "Premium paying term".
- Every table is read twice, the second time with its rows in the opposite order. If the two readings differ, or the page's corners or printed lines can't be found, she is asked to take the photo again.
- If two places in the policy disagree, or a line is unclear, the answer is "Please check".
- If she is vague, or says two different things, the app asks her again.

The code recognises the wording used in the sample policies. Other wording gives "Not found" or "Please check".

## What was made when

A brief, sample policies and test scripts were made on December 24, 2026, along with the test case list and one saved test result. The app code was written from December 25. The December 24 scripts were removed from the current version and none of their code is reused. They are still in the git history.

Every insurer, person and policy in this repo is invented.
