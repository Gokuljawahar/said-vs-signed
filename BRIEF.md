# Said vs Signed: brief

Entry for the Sarvam Year-End Hackathon. Online, December 25 to 30, 2026. Solo.
Event page: https://luma.com/b6qvpfh5
Track: Save More Money. The money at stake must be obvious on the results screen.

## Deadline and judging

- Finish and submit on the evening of December 29. The event ends December 30, 12:00 AM IST.
- Judging criteria and submission steps are not published. Gokul is asking on Discord. Don't invent them.

## The idea

Your mother says, in Tamil, what the insurance agent promised. She photographs the policy. The app shows where the paper disagrees and drafts the cancellation letter while she can still get her money back.

- Person: a parent who bought life insurance from an agent or bank and can't comfortably read the English papers.
- Moment: the policy has arrived at home and the cancellation window is still open.
- Input: her spoken memory of the promises, photos of the policy, and the date it arrived.
- Output: a side-by-side list of mismatches, the days left to cancel, and a letter ready to sign.

**What makes it different: get the agent's promise in writing.** She can send the agent a private link that asks them to confirm what she was told.

## Agent confirmation page (planned; waiting for Gokul's decisions on storage, expiry and notes)

- A private link lists only the promises she chose, in neutral words.
- The agent answers Yes or No to each. Each answer is saved with its time and shown beside the policy line.
- She reviews and shares the link herself. The app sends nothing.
- Never accuse the agent, never call the reply legal proof, and never make her wait for it before cancelling.
- Invented people only. No policy numbers or personal details on the page. Links are hard to guess and expire.

## The five promises (version 1 checks only these)

1. How many years she has to pay
2. How much she pays, and how often
3. When she can take the money out
4. Whether the returns are guaranteed
5. How much the life cover is

## The one flow that must work

1. She speaks in turns under 30 seconds: one open question, then a short question only for each promise she didn't mention. "I don't remember" is valid.
2. The app reads each promise back. She confirms or corrects it, especially years and amounts.
3. She photographs the key policy pages and enters the date the policy arrived.
4. Each promise gets one result: Matches, Different, or Not found in these pages.
5. The screen shows "You remember being told" beside "The paper says", with the page and the exact line.
   Below the days left, it shows what she thought she would pay beside what the policy says. Sample 1: ₹50,000 once beside ₹50,000 a year for 10 years, ₹5,00,000 in total.
6. It shows the days left to cancel, at the very top of the results.
7. If she chooses, it creates a letter. She reviews and sends it herself.

## Build decisions

1. **Look-alike terms are a top risk.** A real quote can still be the wrong line. Never compare across these pairs:
   - policy term and premium paying term
   - sum assured (life cover) and maturity benefit
   - yearly premium and total premium
   - guaranteed amounts and illustrated or assumed amounts

   Every policy value must be stored with its field type. Compare only the same field. If the type is unclear, show "please check". Put these pairs in the sample policies and in the tests.
2. **Photo test uses three photos of the same page:** good light, angled, and dim. A wrong digit in the good photo means stop and tell Gokul. Errors in the other two mean the app should ask for a retake.
   **A wrong label and value pair must never be accepted.** Each photo either reads correctly or asks for a retake. If the page edges can't be found, ask for a retake; never guess.
3. **Limit version 1 to 5 policy pages**, and tell her which pages to photograph.
4. **Read-aloud is the first thing to cut** if time runs short. The photo crop is never cut: it appears beside every result, so she can check the line against her own page. Generate the fixed questions once and reuse the audio.
5. **Screens are in simple Tamil**, with an English switch for judges. The policy quote stays in its original English with a short Tamil explanation, labelled as an explanation. The letter is in English with a Tamil summary.
6. **No batch API** for speech.
7. **The policy total is worked out in plain code**, and only when the yearly premium and the paying term were both read correctly. Otherwise no total is shown. Never describe it as a guaranteed saving or refund.
8. **No code from before December 25.** An organiser said existing projects aren't allowed, so the December 24 test scripts were removed and aren't reused. Photo straightening and reading are written fresh; only the lessons carry over.

## Hosting

- Render's free plan, deployed from a GitHub repo. A basic version is live by December 26.
- Keep the repo public: leaderboard points need it. Commit real progress every day. Never commit keys or personal data.
- Never add a payment card or choose a paid plan. If Render asks for a card, stop and tell Gokul.
- The API key goes only in Render's environment variables.
- The free plan sleeps when idle, so show a clear loading state.

## Public demo and credits

- The public demo accepts only our invented sample policies, so no one's real policy is uploaded.
- The home page has a "Try the sample" button that needs no code. It replays saved results from a sample policy, uses no credits, and is labelled as a saved example.
- Live runs need an access code and have a daily limit, both enforced on the server. Start with 10 a day in total, set by an environment variable. Show a friendly message at the limit.

## Cancellation window

- 30 days from the date she received the policy document, for life policies of one year or more. Secondary sources cite section 20 of IRDAI's Protection of Policyholders' Interests, Operations and Allied Matters of Insurers Regulations, 2024. The regulator's own text has not been read yet.
- Use the period printed in her policy. If it differs from 30 days, show both and tell her to confirm with the insurer.
- If no period is found, show 30 days as "usual rule, please confirm".
- Permitted deductions may apply, so never promise a full refund.
- If the window has closed, say so and don't create the letter.

## Rules that must hold

- Plain code does dates, amounts and comparisons. The AI only extracts text and finds candidate lines.
- Every "Different" must quote a line that really appears in the saved document text. Otherwise show "Not found in these pages".
- Never guess a missing value.
- Never call the agent a liar or the sale a fraud.
- Never tell her to cancel. Explain that cancelling ends her life cover and suggest checking with the insurer first.
- Nothing is sent automatically.
- Our app doesn't save uploads. Sarvam may keep them for a limited time, and the app says so before any upload.
- Until Sarvam's retention period is settled, don't show a number of days or claim that photos are deleted immediately.
- No real personal details in demos or the repo.
- The API key stays on the server and out of the repo.
- Saved API responses used in development must come only from the invented samples.

## Sample policies

Three, with an invented insurer and invented people, each marked "SAMPLE - NOT A REAL POLICY":

1. Four of the five promises differ from the paper. It must say 10 yearly payments.
2. Everything matches.
3. Key pages are missing.

They are printable. Gokul will photograph them with his phone. Files and expected results are in `samples/`.

## Test and proof

Run each sample with spoken Tamil, including one noisy recording. Report mismatches found out of those planted, false alarms out of the promises that match, and what it got wrong. Put the real numbers near the top of the README.

## Demo

1. She says: "He told me it's like an FD, I pay once and take it out after five years."
2. She photographs a policy that says 10 yearly payments.
3. The screen shows "Said: pay once" beside "Signed: pay for 10 years".
4. It shows "12 days left to cancel" and the letter.

Product working within 15 seconds. Technology explained in about 30 seconds, after the demo.

## Leave out

Logins, a general chatbot, policy recommendations, claims help, other document types, and sending the letter.

## Build order (decided December 25)

1. Speech to text
2. Days left at the top of the results
3. Agent confirmation page
4. Photo reading, cancellation letter, Tamil read-aloud. If time runs short, cut read-aloud first.

## Schedule

| Day | Aim |
| --- | --- |
| Dec 25 | Photo test, quote checker, comparison code |
| Dec 26 | Speech to results working end to end, basic version live |
| Dec 27 | Days left, letter, read-aloud, rough video |
| Dec 28 | Tests, three real people try it, fixes |
| Dec 29 | Final video, README, submit by evening |
