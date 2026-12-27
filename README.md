# Pakkam (பக்கம்)

**Leave your voice on a page of a paper book. Whoever reads it next hears you when they get there.**

*Pakkam* is Tamil for "page". It also means "beside you".

Made for the Read More Books track of the Sarvam Year-End Hackathon, December 2026.

## How it works
1. Photograph a page and record up to 30 seconds.
2. Put the book's link or QR card inside the cover and give the book away.
3. The reader photographs a page. If your voice is there, it plays. Any other page stays locked.
4. They can ask what it says in 11 languages, and add their own voice for the next reader.

There is no summary, quiz or chatbot. You still read the book.

## What Sarvam does
| Step | Service |
|---|---|
| Reads the words on the photographed page | Document AI |
| Writes down what the friend said | Saaras v4 |
| Translates it | Sarvam 105B |
| Speaks the translation, always marked as not the friend's voice | Bulbul |

**Plain code decides whether a page matches**, by comparing neighbouring word pairs: [`src/book/match.mjs`](src/book/match.mjs). No model has a say in what opens.

The first version used the translation API. In our tests it turned "I cried a lot at this part" into "I'm such a crybaby", so the 105B model translates instead.

## Privacy
- Page photos aren't stored, only the word pairs used for matching.
- The server gives out a voice only after a photo matches its page. Until then the book shows only page numbers.
- A recording goes to Sarvam only if someone asks what it says.
- Anyone with a book's link can open that book. Whoever started it can delete it, and people can delete their own voices.

## Limits
- It matches words, so a translated edition won't open, and pages with very few words won't work.
- The voice in the sample book was made with Bulbul. In a real book it's a real person.
- Paid calls stop at a daily limit.

## Run it
Needs Node 24 and a Sarvam key in `.env` as `SARVAM_API_KEY=`.

```
npm install
npx wrangler d1 execute pakkam --local --file=schema.sql
npm start
npm test
```

## Earlier projects in this repo
This repo held two earlier ideas from the same hackathon, kept as tags: [`said-vs-signed-final`](../../tree/said-vs-signed-final) and [`amma-reads-final`](../../tree/amma-reads-final). The page reader and the fonts were carried over.

Fonts: Kavivanar and Mukta Malar (Open Font License). QR codes: qrcode-generator (MIT). The sample pages are from *Alice's Adventures in Wonderland*, which is in the public domain.
