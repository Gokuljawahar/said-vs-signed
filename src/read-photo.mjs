// One photo of a policy page to typed lines with crops. Either everything that matters was read twice
// with the same result, or she is asked to take the photo again.
import { FLAT_H, FLAT_W, picture, Retake, straighten } from "./straighten.mjs";
import { findRows, upsideDown } from "./table-rows.mjs";
import { cellsOf, plain, readPages } from "./policy.mjs";
import { readImage } from "./document-reader.mjs";

export const MARK = "SAMPLE - NOT A REAL POLICY";

/**
 * Sarvam can give every value to the row above and still report success. The second reading has the rows in
 * the opposite order, so that mistake can't produce the same pairs twice. Returns true or false for each row.
 */
export function agree(rows, secondBlocks) {
  const second = plain(secondBlocks.map((b) => b.text.replace(/<\/t[dhr]>/gi, " ")).join(" "));
  const whole = rows.map((r) => plain(r.join(" ")));
  const starts = rows.map((r) => plain(r[0])), ends = rows.map((r) => plain(r.at(-1)));
  return whole.map((row) => {
    const at = second.indexOf(row);
    if (!row || at < 0 || second.indexOf(row, at + 1) >= 0) return false;
    const before = second.slice(0, at).trim(), after = second.slice(at + row.length);
    // "10" must not pass because the page says "10 years": another row, or nothing, has to follow
    return (!before || ends.some((e) => e && before.endsWith(e))) && (!after.trim() || (after.startsWith(" ") && starts.some((s) => s && after.trim().startsWith(s))));
  });
}

async function crop(clean, { x1, y1, x2, y2 }) {
  const left = Math.max(0, Math.round(x1) - 12), top = Math.max(0, Math.round(y1) - 8);
  const width = Math.min(FLAT_W, Math.round(x2) + 12) - left, height = Math.min(FLAT_H, Math.round(y2) + 8) - top;
  if (width < 10 || height < 10) return null;
  const jpg = await picture(clean).extract({ left, top, width, height }).resize({ width: 1000, withoutEnlargement: true }).jpeg({ quality: 72 }).toBuffer();
  return `data:image/jpeg;base64,${jpg.toString("base64")}`;
}

/** Returns one page, as readPages does. Throws Retake when the photo can't be trusted. */
export async function readPhoto(photo, { read = readImage } = {}) {
  const clean = await straighten(photo);
  const blocks = await read(await picture(clean).png({ compressionLevel: 3 }).toBuffer());
  if (!blocks.some((b) => plain(b.text).includes(MARK))) throw new Retake("not_our_sample");
  // Without the printed number, two photos of one page would look like two pages
  if (!blocks.some((b) => /Page \d+ of \d+/.test(b.text))) throw new Retake("page_number_unclear");

  for (const b of blocks) {
    const rows = cellsOf(b.text), c = b.coordinates;
    const lines = readPages([{ blocks: [b] }])[0].lines;
    if (!lines.some((l) => l.field)) continue; // nothing here is ever compared
    if (!rows.length) { if (c) b.crop = await crop(clean, c); continue; }
    const printed = c ? await findRows(clean, c) : [];
    if (printed.length !== rows.length) throw new Retake("rows_unclear");
    const same = agree(rows, await read(await upsideDown(clean, printed, c)));
    b.rows = [];
    for (const [i, cells] of rows.entries()) {
      const used = lines.some((l) => l.field && l.label !== undefined && cells.includes(l.label));
      b.rows.push({ ok: same[i], crop: used ? await crop(clean, { x1: c.x1, x2: c.x2, y1: printed[i].top, y2: printed[i].bottom }) : null });
    }
  }
  const [page] = readPages([{ blocks }]);
  if (page.lines.some((l) => l.field && (l.unreliable || l.read === null))) throw new Retake("rows_unclear");
  return page;
}
