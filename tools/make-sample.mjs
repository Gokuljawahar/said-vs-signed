// Fills the sample book through the same steps a person uses, then locks it. Run once: node --env-file=.env tools/make-sample.mjs <address> [--remote]
import { readFileSync } from "node:fs"; import { execFileSync } from "node:child_process"; import { speak } from "../src/sarvam.mjs";
const [at, remote] = process.argv.slice(2), call = async (path, o) => { const r = await fetch(at + path, { method: "POST", ...o }), d = await r.json(); if (!r.ok) throw new Error(`${path}: ${d.error}`); return d; };
const LINE = "அட, கண்டுபிடிச்சுட்டீங்களே! இந்தப் பக்கத்துக்கு வந்தா மட்டும்தான் இந்தக் குரல் கேட்கும். ஆலிஸ் முயல் பின்னாடி ஓடின மாதிரி, நீங்களும் தொடர்ந்து படிங்க. அடுத்து என்ன நடக்கும்னு பாருங்க!";
const sound = await speak(LINE, "ta-IN", process.env.SARVAM_API_KEY);
const book = await call("/api/books", { body: JSON.stringify({ title: "Alice's Adventures in Wonderland", name: "Pakkam", language: "en-IN" }) });
const page = await call(`/api/books/${book.id}/photo`, { headers: { "content-type": "image/jpeg" }, body: readFileSync("public/sample/page-7.jpg") }); console.log("page number read:", page.number);
await call(`/api/books/${book.id}/voices?page=${page.page}&number=7&name=Pakkam`, { headers: { "content-type": "audio/mpeg" }, body: sound });
const q = ["DELETE FROM voices WHERE book='alice-sample'", "DELETE FROM pages WHERE book='alice-sample'", "DELETE FROM books WHERE id='alice-sample'", ...[["books", "id"], ["pages", "book"], ["voices", "book"]].map(([t, c]) => `UPDATE ${t} SET ${c}='alice-sample' WHERE ${c}='${book.id}'`), "UPDATE books SET sample=1 WHERE id='alice-sample'"].join(";");
execFileSync(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "d1", "execute", "pakkam", remote ? "--remote" : "--local", "--yes", "--command", q], { stdio: "ignore" }); console.log("sample book ready", sound.length, "bytes");
