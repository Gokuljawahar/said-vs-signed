// Finds the sheet of paper in a photo and flattens it. If the sheet isn't clearly there, asks for a retake.
import sharp from "sharp";
import { createRequire } from "node:module";

export const FLAT_W = 1654, FLAT_H = 2339; // A4 at 200 dots an inch
// The free server has 512 MB. A 48-megapixel photo needs 150 MB for each full-size colour copy,
// so it is shrunk and made grey while it is being opened.
const LONGEST = 3000;
sharp.cache(false);
sharp.concurrency(1);
const FIND_AT = 900; // the sheet is looked for in a small copy
const MIN_SIDE = 1000; // fewer photo pixels than this across the page is too small to read safely
const EDGE = 0.006; // a corner this close to the photo's edge may be cut off

export class Retake extends Error { constructor(reason) { super(reason); this.reason = reason; } }

let loading;
export function opencv() {
  return (loading ??= (async () => {
    const m = createRequire(import.meta.url)("@techstark/opencv-js");
    const cv = typeof m?.then === "function" ? await m : m;
    if (!cv.Mat) await new Promise((r) => { cv.onRuntimeInitialized = r; });
    return { cv }; // wrapped, because the module itself looks like a promise
  })());
}
/** Frees every OpenCV object made through keep(), even after an error. */
export async function withCv(work) {
  const { cv } = await opencv(), held = [];
  const keep = (x) => (held.push(x), x);
  try { return await work(cv, keep); } finally { for (const x of held) x.delete(); }
}
export const matFrom = (cv, { data, info }) => { const m = new cv.Mat(info.height, info.width, info.channels === 1 ? cv.CV_8UC1 : cv.CV_8UC3); m.data.set(data); return m; };

const len = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Four corners, clockwise from the top left, in small-copy pixels. */
function corners(cv, keep, small) {
  const mask = keep(new cv.Mat()), shapes = keep(new cv.MatVector()), tree = keep(new cv.Mat());
  cv.GaussianBlur(small, mask, new cv.Size(7, 7), 0);
  cv.threshold(mask, mask, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
  // Cut thin bridges to other bright things. Print inside the sheet doesn't matter: only the outline is used.
  cv.morphologyEx(mask, mask, cv.MORPH_OPEN, keep(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(9, 9))));
  cv.findContours(mask, shapes, tree, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_NONE);
  let best = null, area = 0;
  for (let i = 0; i < shapes.size(); i++) { const c = keep(shapes.get(i)), a = cv.contourArea(c); if (a > area) { best = c; area = a; } }
  const { cols: w, rows: h } = small;
  if (!best || area < 0.2 * w * h) throw new Retake("page_not_found");
  const hull = keep(new cv.Mat()), quad = keep(new cv.Mat());
  cv.convexHull(best, hull);
  const round = cv.arcLength(hull, true);
  for (const e of [0.01, 0.015, 0.02, 0.03]) { cv.approxPolyDP(hull, quad, e * round, true); if (quad.rows <= 4) break; }
  if (quad.rows !== 4) throw new Retake("page_not_found");
  const p = [0, 1, 2, 3].map((i) => ({ x: quad.data32S[i * 2], y: quad.data32S[i * 2 + 1] }));
  // A real sheet fills its own four corners. A cut-off or folded one doesn't.
  if (area / Math.abs(cv.contourArea(quad)) < 0.96) throw new Retake("page_not_whole");
  if (p.some(({ x, y }) => x < EDGE * w || y < EDGE * h || x > w * (1 - EDGE) - 1 || y > h * (1 - EDGE) - 1)) throw new Retake("page_not_whole");
  const mid = { x: p.reduce((s, q) => s + q.x, 0) / 4, y: p.reduce((s, q) => s + q.y, 0) / 4 };
  p.sort((a, b) => Math.atan2(a.y - mid.y, a.x - mid.x) - Math.atan2(b.y - mid.y, b.x - mid.x));
  const first = p.reduce((m, q, i) => (q.x + q.y < p[m].x + p[m].y ? i : m), 0);
  return [...p.slice(first), ...p.slice(0, first)];
}

/** photo: JPEG, PNG or WebP bytes. Returns the flat page as { data, info }: grey pixels with shadows evened out. */
export async function straighten(photo) {
  let full;
  try {
    full = await sharp(photo, { limitInputPixels: 60_000_000 }).rotate().resize(LONGEST, LONGEST, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#fff" }).greyscale().raw().toBuffer({ resolveWithObject: true });
  } catch { throw new Retake("not_a_photo"); }
  return withCv(async (cv, keep) => {
    const whole = keep(matFrom(cv, full)), small = keep(new cv.Mat()), { width, height } = full.info;
    full = null; // OpenCV has its own copy now
    const k = Math.max(1, Math.max(width, height) / FIND_AT);
    cv.resize(whole, small, new cv.Size(Math.round(width / k), Math.round(height / k)), 0, 0, cv.INTER_AREA);
    const c = corners(cv, keep, small).map(({ x, y }) => ({ x: (x + 0.5) * k, y: (y + 0.5) * k }));
    const across = Math.min(len(c[0], c[1]), len(c[3], c[2])), down = Math.min(len(c[0], c[3]), len(c[1], c[2]));
    if (across > 1.15 * down) throw new Retake("page_sideways");
    if (across < MIN_SIDE) throw new Retake("too_far");

    const from = keep(cv.matFromArray(4, 1, cv.CV_32FC2, c.flatMap(({ x, y }) => [x, y])));
    const to = keep(cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, FLAT_W, 0, FLAT_W, FLAT_H, 0, FLAT_H]));
    const flat = keep(new cv.Mat()), paper = keep(new cv.Mat());
    cv.warpPerspective(whole, flat, keep(cv.getPerspectiveTransform(from, to)), new cv.Size(FLAT_W, FLAT_H), cv.INTER_LINEAR, cv.BORDER_REPLICATE);

    // Even out shadows: divide by the paper's own brightness nearby. Shadows are smooth, so a small copy is enough.
    cv.resize(flat, paper, new cv.Size(Math.round(FLAT_W / 4), Math.round(FLAT_H / 4)), 0, 0, cv.INTER_AREA);
    cv.dilate(paper, paper, keep(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(9, 9))));
    cv.GaussianBlur(paper, paper, new cv.Size(13, 13), 0);
    cv.resize(paper, paper, new cv.Size(FLAT_W, FLAT_H), 0, 0, cv.INTER_LINEAR);
    cv.divide(flat, paper, flat, 245);
    if (sharpness(cv, keep, flat) < 60) throw new Retake("blurred");
    return { data: Buffer.from(flat.data), info: { width: FLAT_W, height: FLAT_H, channels: 1 } };
  });
}

/** The flat page, ready for sharp without unpacking a file each time. */
export const picture = ({ data, info }) => sharp(data, { raw: info });

/** How crisp the print is: the strength of the sharpest 1% of edges. */
export function sharpness(cv, keep, gray) {
  const e = keep(new cv.Mat());
  cv.Laplacian(gray, e, cv.CV_8U, 3);
  const count = new Uint32Array(256);
  for (const v of e.data) count[v]++;
  let left = e.data.length * 0.01, v = 255;
  while (v > 0 && (left -= count[v]) > 0) v--;
  return v;
}
