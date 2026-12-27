# Pakkam (பக்கம்)

A voice chat that lives between the paragraphs of a story. You talk at a line, your friend hears you when they read that far, and answers right there.

**Paste a story link. Leave your voice on any line. Your friend hears you when they get there.**

Live: https://pakkam.gokuljawahar.workers.dev

*Pakkam* is Tamil for "page". It also means "beside you". Made for the Read More Books track of the Sarvam Year-End Hackathon, December 2026.

## How it works
1. Paste a link to a story. Pakkam brings in the text, leaves the menus and ads behind, and fetches the other chapters by itself. A link to a contents page works too.
2. Tap a line and talk for up to 30 seconds.
3. Send the link. As your friend reads, your voice starts by itself at your line.
4. They can answer on the same line, read the story in 11 languages, or ask what a voice says.

There is no sign-up, summary or quiz.

## What Sarvam does
| Job | Service |
|---|---|
| Checks that the next page really continues the same story | Sarvam 105B |
| Translates the story, only as far as it's read | Sarvam 105B |
| Writes down what a voice says | Saaras v4 |
| Translates that message | Sarvam 105B |
| Speaks the translation, marked as not the friend's voice | Bulbul |

We tried the translation API first. In our tests it turned "I cried a lot at this part" into "I'm such a crybaby", so the 105B model does it.

[`src/story.mjs`](src/story.mjs) finds the story in a web page with plain code, and leaves out text the page hides from readers.

## Good to know
- It works with any public page. There is no list of sites. If the plain page has no story, a real browser (Cloudflare Browser Run, free plan, 10 minutes a day) opens it. If a site still refuses, or needs a login, Pakkam asks you to paste the text.
- Each story shows a link to where it came from, and pages ask search engines not to list them.
- Anyone with a story's link can open it and hear its voices. Whoever added it can delete it, and people can delete their own voices.
- A recording goes to Sarvam only if someone asks what it says.
- Paid calls stop at a daily limit.
- The voices in the sample were made with Bulbul. In your story, they're yours.

## Run it
Needs Node 24 and a Sarvam key in `.env` as `SARVAM_API_KEY=`.

```
npm install
npx wrangler d1 execute pakkam --local --file=schema.sql
npm start
npm test
```

## Earlier projects in this repo
Two earlier ideas from this hackathon are kept as tags: [`said-vs-signed-final`](../../tree/said-vs-signed-final) and [`amma-reads-final`](../../tree/amma-reads-final). Pakkam reuses only the Mukta Malar font files from them.

Fonts: Kavivanar and Mukta Malar (Open Font License). Sample story: *The Gift of the Magi* by O. Henry, public domain in the US and India.
