// Draws photos of a sheet of paper for the tests.
import sharp from "sharp";
import assert from "node:assert/strict";
import { FLAT_H, FLAT_W } from "../../src/straighten.mjs";

export const ROWS = [["Policy term", "20 years"], ["Premium paying term", "10 years"], ["Number of yearly premiums payable", "10"], ["Yearly premium", "₹50,000"]];
export const table = (rows) => ({ text: `<table>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`, coordinates: { x1: 140, y1: 460, x2: 1514, y2: 860 } });
export const page = (rows, mark = "SAMPLE - NOT A REAL POLICY") => [{ text: mark }, table(rows), { text: "Page 2 of 4" }];
export const reversed = [table([...ROWS].reverse())];

/** A sheet with four ruled rows on a dark desk. pts: the sheet's corners in a 1800 x 2400 photo. */
export const photo = (pts, desk = "#4a3526") => {
  const [a, b, c, d] = pts, at = (u, v) => [0, 1].map((k) => (1 - v) * ((1 - u) * a[k] + u * b[k]) + v * ((1 - u) * d[k] + u * c[k]));
  const line = (y) => { const p = at(140 / FLAT_W, y / FLAT_H), q = at(1514 / FLAT_W, y / FLAT_H); return `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="#111" stroke-width="3"/>`; };
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="2400"><rect width="1800" height="2400" fill="${desk}"/><polygon points="${pts.join(" ")}" fill="#eee"/>${[460, 560, 660, 760, 860].map(line).join("")}${PRINT}</svg>`)).jpeg().toBuffer();
};
export const PRINT = Array.from({ length: 22 }, (_, i) => `<text x="330" y="${960 + i * 48}" font-family="serif" font-size="34" fill="#111">Printed words on the page, enough to judge how sharp the photo is</text>`).join("");
export const GOOD = [[200, 150], [1600, 190], [1580, 2200], [180, 2170]];
export const retake = (reason) => ({ reason });

export const reader = (...replies) => { let n = 0; return async () => replies[n++] ?? assert.fail("too many readings"); };
