// Finds the printed lines of a table, and rebuilds the table upside down for a second reading.
import sharp from "sharp";
import { FLAT_H, FLAT_W, matFrom, picture, withCv } from "./straighten.mjs";

/** Rows as { top, bottom } between printed lines inside box. Empty if the lines aren't all there. */
export async function findRows(clean, box) {
  const left = Math.max(0, Math.round(box.x1)), top = Math.max(0, Math.round(box.y1) - 14);
  const width = Math.min(FLAT_W, Math.round(box.x2)) - left, height = Math.min(FLAT_H, Math.round(box.y2) + 14) - top;
  if (width < 200 || height < 40) return [];
  const part = await picture(clean).extract({ left, top, width, height }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const lines = await withCv((cv, keep) => {
    const ink = keep(new cv.Mat()), shapes = keep(new cv.MatVector()), tree = keep(new cv.Mat());
    const bar = (w, h) => keep(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(w, h)));
    cv.threshold(keep(matFrom(cv, part)), ink, 205, 255, cv.THRESH_BINARY_INV);
    cv.morphologyEx(ink, ink, cv.MORPH_CLOSE, bar(9, 3));
    cv.morphologyEx(ink, ink, cv.MORPH_OPEN, bar(Math.round(width * 0.12), 1)); // no word is this long without a gap
    cv.findContours(ink, shapes, tree, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    const found = [];
    for (let i = 0; i < shapes.size(); i++) {
      const r = cv.boundingRect(keep(shapes.get(i))), y = r.y + r.height / 2;
      const near = found.find((f) => Math.abs(f.y - y) < 9);
      if (near) near.width += r.width; else found.push({ y, width: r.width });
    }
    return found.filter((f) => f.width > width * 0.8).map((f) => f.y).sort((a, b) => a - b);
  });
  const rows = [];
  for (let i = 1; i < lines.length; i++) if (lines[i] - lines[i - 1] >= 24) rows.push({ top: Math.round(top + lines[i - 1]), bottom: Math.round(top + lines[i]) });
  return rows;
}

/** The same rows cut out and stacked last to first, with white space between them. */
export async function upsideDown(clean, rows, box) {
  const left = Math.max(0, Math.round(box.x1) + 5), width = Math.min(FLAT_W, Math.round(box.x2) - 5) - left, gap = 34;
  let y = 90;
  const pieces = await Promise.all([...rows].reverse().map(async ({ top, bottom }) => ({
    left, height: bottom - top - 10, input: await picture(clean).extract({ left, top: top + 5, width, height: bottom - top - 10 }).png().toBuffer(),
  })));
  const composite = pieces.map(({ height, ...p }) => { const at = { ...p, top: y }; y += height + gap; return at; });
  return sharp({ create: { width: FLAT_W, height: y + 90, channels: 3, background: "#fff" } }).composite(composite).greyscale().png({ compressionLevel: 3 }).toBuffer();
}
