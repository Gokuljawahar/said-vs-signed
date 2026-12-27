# Amma Reads (அம்மா சொல்லும் கதை)

**A mother who can't read a storybook can still be the one who tells it.**

She wears earphones. The app tells her one picture's story in her ear, in Tamil. Her child looks at the picture while she tells it in her own words. At the end she sees which pictures' stories came through, and hears one question to ask her child. The child hears their mother, not a phone.

Entry for the Sarvam Year-End Hackathon, December 25 to 30, 2026. Track: Read More Books.

## Who it is for

Tamil-speaking parents and grandparents who find reading hard, and a young child beside them. She should be able to finish without reading anything or asking for help, so every instruction is spoken, and the text on the screen is only a backup.

## How a story goes

1. She taps the speaker to hear what the app does, puts on earphones and taps the red button.
2. She hears a bell, to check that the sound is only in her ear.
3. **Listening** (purple, an ear): she hears one short part of the story. There is no main button to press.
4. **Her turn** (orange, a ring that moves with her voice): she tells it her own way, for as long as she likes, then taps the big button. A small round button plays the part again.
5. Full instructions are spoken only for the first two turns. After that, one short reminder comes if she is silent for about 8 seconds. An instruction stops as soon as she starts speaking.
6. At the end: spoken praise, small pictures with ticks, a question for the child, and two faces for easy or hard. Missed parts are never listed.

The story has 11 pictures, told in 14 turns. Long parts are split only where a sentence ends, and none of the book's words are changed.

## The five Sarvam products, and where each is used

| Product | What it does here | Where |
| --- | --- | --- |
| **Bulbul** text to speech (`bulbul:v4-flash`) | The voice in her ear: the story and all 22 spoken instructions | `whisper` in `src/amma/sarvam.mjs`, `src/amma/record-lines.mjs` |
| **Saaras** speech to text (`saaras:v4`) | Turns her telling into Tamil text | `src/speech-to-text.mjs`, called by `told` in `src/amma/server.mjs` |
| **Prism** (`sarvam-prism`) | For each main event of the story, how likely it is that she told it, in any words. An event listed from the book is also checked against the book first | `eventsIn` in `src/amma/sarvam.mjs` |
| **Sarvam 105B** (`sarvam-105b-conversations`) | Lists the story's main events, suggests where to pause and writes a question. Done once, when the story is prepared | `listEvents`, `markPhrases` and `askQuestion` in `src/amma/sarvam.mjs` |
| **Document AI** Parse | Reads a photographed book page in Malayalam or Tamil. It reads twice at two sizes, and asks for a new photo if the readings differ | `src/document-reader.mjs`, called by `readPage` in `src/amma/server.mjs` |

The first four run in the main story. **Document AI is only in the test view (`?test`) for now.** The main story doesn't use photos yet.

The model never writes what she hears from the book. Code cuts the book's own text, and a model answer that changes a word is refused.

## Set it up

You need [Node 24](https://nodejs.org) and a [Sarvam API key](https://indus.sarvam.ai/). ffmpeg is needed only to record the spoken instructions again.

1. Get the code and install it:

   ```
   git clone https://github.com/Gokuljawahar/said-vs-signed.git
   cd said-vs-signed
   npm ci
   ```

2. Make a file called `.env` in that folder with one line:

   ```
   SARVAM_API_KEY=your-key
   ```

3. Start it:

   ```
   npm start
   ```

4. The first start creates a private link key in `test-data/amma/link-key.txt`, which git ignores. Open this address, with that key after the `#`:

   ```
   http://localhost:3100/amma#THE-KEY
   ```

5. Put on earphones and tap **▶ தொடங்கலாம்**. The first story takes longer, because its voice and events are being made. They are then kept on disk and reused.

To use it on a phone, the page needs an HTTPS address, because phones allow the microphone only over HTTPS. Any HTTPS tunnel to port 3100 works.

| Address | What it is for |
| --- | --- |
| `/amma#KEY` | The page for her |
| `/amma?by=name#KEY` | The same page, with the saved result marked as `name`'s test |
| `/amma?test#KEY` | English test view: settings, numbers, phrase-by-phrase telling and the photo test |

The app stops using Sarvam when its own estimate reaches ₹100. The limit is in `src/amma/server.mjs`.

Run the tests with `npm test`. They need no key and use no credits.

## What we know so far

- With a **computer voice** telling the whole story in its own words in a real browser, 9 of 10 main events were found. The tenth had been left out on purpose. We checked this at 360x640 and 412x915.
- Stopping early and carrying on, a blocked microphone, a very quiet voice and earphones coming out were tested in the same way.
- **No real mother has tried it yet.** We don't know if it feels like telling a story or like a lesson. That is the next test.

Limits today: one story, in Tamil. The main events and the child's question on our own copy were corrected by hand, so a fresh copy may list slightly different events. The spoken question is fixed for this story.

## Privacy

- Her voice goes to Sarvam to be turned into text, and Sarvam may keep it for a time. The app never saves her voice.
- What she said is saved as text in `test-data/amma/` on the computer running the app. Git ignores that folder.
- Keys, links and results are not in this repo.

## What changed on December 27

- One picture at a time became the way to tell the story, in place of phrase by phrase.
- A Tamil page with one Start button. The test settings moved to a separate view.
- All 22 instructions are spoken, recorded once with Bulbul.
- Two turns that look and sound different, on one phone screen without scrolling.
- Long parts split into shorter turns, with a "hear more" button for the same picture.
- A new end screen: praise, ticked pictures, a question to hear, and two faces.
- Very quiet voices are picked up, and a change of earphones pauses the story instead of losing it.
- Results are saved as soon as a story ends, with the date and time.
- Amma Reads became the main version of this repo.

## What was reused

- **From Said vs Signed**, our earlier idea in this same hackathon, written from December 25: speech to text (`src/speech-to-text.mjs`), Document AI reading (`src/document-reader.mjs`), the Mukta Malar font files and the project setup. Everything in `src/amma/` was written for Amma Reads from December 26.
- **The story:** *The Moon and the Cap*. Text: Rohini Nilekani. Illustration: Angie & Upesh. Tamil translation: S. Jayaraman. Pratham Books, [StoryWeaver](https://storyweaver.org.in/stories/608-nillavum-toppiyum). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The words are unchanged; the pictures are small web-size copies.
- **The two test pages:** *Ammu's Puppy* and *Sleepyhead Bheema*, also Pratham Books, CC BY 4.0. Full credits are in `src/amma/books.mjs`.
- **Font:** Mukta Malar, with its licence in `public/fonts/LICENSE.txt`. **Library:** sharp, for preparing photos. OpenCV is used only by Said vs Signed.
- The code was written with Claude Code.
- Some test scripts from December 24 are still in the git history. None of their code is used.

## Said vs Signed

This repo began as Said vs Signed, which compares what a parent was told about an insurance policy with what the paper says. Its last version is tagged [`said-vs-signed-final`](https://github.com/Gokuljawahar/said-vs-signed/tree/said-vs-signed-final), with its own README. Its code is still here, `npm run said-vs-signed` starts it, and `BRIEF.md`, `render.yaml` and `samples/` belong to it.
