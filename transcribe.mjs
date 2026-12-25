// Usage: node --env-file=.env transcribe.mjs <audio file, max 30 seconds>
import { createReadStream } from "node:fs";
import { SarvamAIClient } from "sarvamai";

const file = process.argv[2];
if (!file || !process.env.SARVAM_API_KEY) {
  console.error("Usage: node --env-file=.env transcribe.mjs <audio file> (needs SARVAM_API_KEY in .env)");
  process.exit(1);
}

const client = new SarvamAIClient({ apiSubscriptionKey: process.env.SARVAM_API_KEY });

try {
  const result = await client.speechToText.transcribe({
    file: createReadStream(file),
    model: "saaras:v4",
    mode: "codemix", // Tamil in Tamil script, English words in English
    language_code: "ta-IN",
  });
  console.log(result.transcript);
} catch (err) {
  // Log only status and message: the full error object could include request details.
  console.error("Sarvam request failed:", err.statusCode ?? "", err.body?.error?.message ?? err.message);
  process.exit(1);
}
