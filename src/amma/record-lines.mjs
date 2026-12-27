// Run by hand after LINES change: node --env-file=.env src/amma/record-lines.mjs. Needs ffmpeg. Records only new or changed lines.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { LINES } from "./page/lines.mjs";
import { BOOKS } from "./books.mjs";
import { whisper } from "./sarvam.mjs";

const dir = new URL("voice/", import.meta.url), index = new URL("index.json", dir);
mkdirSync(dir, { recursive: true });
const made = existsSync(index) ? JSON.parse(readFileSync(index, "utf8")) : {};
for (const [name, text] of Object.entries(LINES)) {
  const id = createHash("sha256").update(BOOKS.ta.voice + text).digest("hex").slice(0, 16), file = new URL(`${name}.mp3`, dir);
  if (made[name] === id && existsSync(file)) continue;
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", "pipe:0", "-ac", "1", "-b:a", "64k", fileURLToPath(file)], { input: await whisper(text, BOOKS.ta) });
  if (r.status) throw new Error(`${name}: ${r.stderr}`);
  made[name] = id; writeFileSync(index, JSON.stringify(made, null, 1) + "\n");
  console.log("recorded", name);
}
