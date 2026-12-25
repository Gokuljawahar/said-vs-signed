// Find the page, flatten it, find ruled rows, and build two versions. Local only: no API calls.
import sharp from "sharp";
import cvModule from "@techstark/opencv-js";

let cv = cvModule instanceof Promise ? await cvModule : cvModule;
if (!cv.Mat) await new Promise((r) => (cv.onRuntimeInitialized = r));

export const W = 1654, H = 2339; // A4 at 200 dpi
const GAP = 90;
export class Retake extends Error {}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

const cross = (p, d, q, e) => { // intersection of two lines (point, direction)
  const k = d[0] * e[1] - d[1] * e[0], t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / k;
  return [p[0] + t * d[0], p[1] + t * d[1]];
};

// Page = the largest region whose outline really is four straight sides, fully inside the photo.
function findPage(rgb, w, h) {
  const k = 1000 / Math.max(w, h), sw = Math.round(w * k), sh = Math.round(h * k);
  const small = new cv.Mat(), bl = new cv.Mat();
  cv.resize(rgb, small, new cv.Size(sw, sh), 0, 0, cv.INTER_AREA);
  cv.GaussianBlur(small, bl, new cv.Size(5, 5), 0);
  const val = new cv.Mat(sh, sw, cv.CV_8UC1), sat = new cv.Mat(sh, sw, cv.CV_8UC1);
  for (let i = 0; i < sw * sh; i++) {
    const r = bl.data[3 * i], g = bl.data[3 * i + 1], b = bl.data[3 * i + 2], M = Math.max(r, g, b);
    val.data[i] = M; sat.data[i] = 255 - (255 * (M - Math.min(r, g, b))) / (M + 8);
  }
  let best = null, reason = "page edges not found";
  for (const src of [sat, val]) {
    const bin = new cv.Mat(), cs = new cv.MatVector(), hier = new cv.Mat();
    cv.threshold(src, bin, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
    const ker = cv.Mat.ones(9, 9, cv.CV_8U);
    cv.morphologyEx(bin, bin, cv.MORPH_CLOSE, ker); cv.morphologyEx(bin, bin, cv.MORPH_OPEN, ker);
    cv.findContours(bin, cs, hier, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_NONE);
    for (let c = 0; c < cs.size(); c++) {
      const cnt = cs.get(c), area = cv.contourArea(cnt);
      if (area < 0.2 * sw * sh) continue;
      const pts = []; for (let i = 0; i < cnt.rows; i++) pts.push([cnt.data32S[2 * i], cnt.data32S[2 * i + 1]]);
      if (pts.some(([x, y]) => x < 3 || y < 3 || x > sw - 4 || y > sh - 4)) { reason = "part of the page is outside the photo"; continue; }
      const hull = new cv.Mat(), ap = new cv.Mat(); cv.convexHull(cnt, hull);
      cv.approxPolyDP(hull, ap, 0.02 * cv.arcLength(hull, true), true);
      if (ap.rows !== 4) { reason = "page does not have four clear corners"; continue; }
      const q = [0, 1, 2, 3].map((i) => [ap.data32S[2 * i], ap.data32S[2 * i + 1]]);
      const sides = q.map((a, i) => { // refit each side to the outline, away from corners
        const b = q[(i + 1) % 4], L = dist(a, b), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
        const near = pts.filter(([x, y]) => {
          const t = ((x - a[0]) * d[0] + (y - a[1]) * d[1]) / L, o = Math.abs((x - a[0]) * d[1] - (y - a[1]) * d[0]);
          return t > 0.06 && t < 0.94 && o < 12;
        });
        if (near.length < 0.6 * L * 0.88 * 0.7) return null;
        const m = near.reduce((s, p) => [s[0] + p[0] / near.length, s[1] + p[1] / near.length], [0, 0]);
        let xx = 0, xy = 0, yy = 0; for (const [x, y] of near) { xx += (x - m[0]) ** 2; xy += (x - m[0]) * (y - m[1]); yy += (y - m[1]) ** 2; }
        const th = 0.5 * Math.atan2(2 * xy, xx - yy), e = [Math.cos(th), Math.sin(th)];
        const off = near.map(([x, y]) => Math.abs((x - m[0]) * e[1] - (y - m[1]) * e[0])).sort((x, y) => x - y);
        return off[Math.floor(off.length * 0.95)] < 3 ? [m, e] : null; // bent or ragged edge
      });
      if (sides.includes(null)) { reason = "a page edge is not straight or not clear"; continue; }
      const corners = sides.map((s, i) => cross(...sides[(i + 3) % 4], ...s));
      const quad = corners.reduce((s, p, i) => { const n = corners[(i + 1) % 4]; return s + p[0] * n[1] - p[1] * n[0]; }, 0) / 2;
      if (Math.abs(area / Math.abs(quad) - 1) > 0.03) { reason = "page outline is not four-sided"; continue; }
      if (!best || area > best.area) best = { area, corners: corners.map(([x, y]) => [(x + 0.5) / k, (y + 0.5) / k]), cw: quad > 0 };
    }
  }
  if (!best) throw new Retake(reason);
  let c = best.cw ? best.corners : [...best.corners].reverse();
  const s = c.reduce((m, p, i) => (p[0] + p[1] < c[m][0] + c[m][1] ? i : m), 0); // start near top-left
  c = [0, 1, 2, 3].map((i) => c[(s + i) % 4]);
  const len = c.map((p, i) => dist(p, c[(i + 1) % 4]));
  if (len[0] + len[2] > len[1] + len[3]) { c = [c[3], c[0], c[1], c[2]]; len.unshift(len.pop()); } // lay it portrait
  const tilt = Math.min(len[0], len[2]) / Math.max(len[0], len[2]), tilt2 = Math.min(len[1], len[3]) / Math.max(len[1], len[3]);
  if (Math.min(tilt, tilt2) < 0.45) throw new Retake("photo is too tilted");
  if (Math.min(len[0], len[2]) < 900) throw new Retake("page is too small in the photo");
  return { corners: c, tilt: Math.min(tilt, tilt2) };
}

function flatten(rgb, corners) {
  const M = cv.getPerspectiveTransform(cv.matFromArray(4, 1, cv.CV_32FC2, corners.flat()), cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, W, 0, W, H, 0, H]));
  const flat = new cv.Mat(), gray = new cv.Mat(), bg = new cv.Mat();
  cv.warpPerspective(rgb, flat, M, new cv.Size(W, H), cv.INTER_AREA);
  cv.cvtColor(flat, gray, cv.COLOR_RGB2GRAY);
  cv.morphologyEx(gray, bg, cv.MORPH_CLOSE, cv.Mat.ones(41, 41, cv.CV_8U)); // paper brightness, text removed
  cv.GaussianBlur(bg, bg, new cv.Size(61, 61), 0);
  const even = new cv.Mat(H, W, cv.CV_8UC1);
  for (let i = 0; i < W * H; i++) even.data[i] = Math.min(255, (245 * gray.data[i]) / Math.max(8, bg.data[i]));
  return { flat, even };
}

// Long horizontal rules, as y positions.
function findRules(even) {
  const sm = new cv.Mat(), bin = new cv.Mat(), op = new cv.Mat();
  cv.GaussianBlur(even, sm, new cv.Size(3, 3), 0);
  cv.adaptiveThreshold(sm, bin, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY_INV, 41, 9);
  cv.morphologyEx(bin, op, cv.MORPH_OPEN, cv.Mat.ones(1, 60, cv.CV_8U));
  cv.dilate(op, op, cv.Mat.ones(5, 25, cv.CV_8U));
  const lab = new cv.Mat(), st = new cv.Mat(), ce = new cv.Mat(), n = cv.connectedComponentsWithStats(op, lab, st, ce);
  const ys = [];
  for (let i = 1; i < n; i++) {
    const [x, , w] = [st.intAt(i, 0), 0, st.intAt(i, 2)];
    if (w < 0.4 * W || x < 5 && w > 0.98 * W) continue;
    const rows = new Map(); // a box merges with its sides, so take rows that are mostly line
    for (let y = st.intAt(i, 1); y < st.intAt(i, 1) + st.intAt(i, 3); y++) {
      let c = 0; for (let q = 0; q < W; q++) if (lab.intAt(y, q) === i) c++;
      if (c > 0.35 * W) rows.set(y, c);
    }
    let run = []; for (const y of [...rows.keys(), Infinity]) { if (run.length && y !== run.at(-1) + 1) { ys.push(Math.round((run[0] + run.at(-1)) / 2)); run = []; } run.push(y); }
  }
  ys.sort((a, b) => a - b);
  return ys.filter((y, i) => i === 0 || y - ys[i - 1] > 12).filter((y) => y > 15 && y < H - 15);
}

const png = (data, width, height) => sharp(Buffer.from(data), { raw: { width, height, channels: 1 } }).png();

export async function prepare(file, out) {
  const { data, info } = await sharp(file).rotate().removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const rgb = new cv.Mat(info.height, info.width, cv.CV_8UC3); rgb.data.set(data);
  const page = findPage(rgb, info.width, info.height);
  const { flat, even } = flatten(rgb, page.corners);
  const rules = findRules(even);
  // Version B: same pixels, cut at every rule and spread apart, so rows can't run into each other.
  const cuts = [0, ...rules, H], Hb = H + GAP * rules.length, b = Buffer.alloc(W * Hb, 255);
  const bands = []; let o = 0;
  for (let i = 0; i + 1 < cuts.length; i++) {
    // leave the rule itself out, so rows no longer look like one table
    const y0 = i ? cuts[i] + 4 : 0, y1 = i + 2 < cuts.length ? cuts[i + 1] - 4 : H;
    Buffer.from(even.data.buffer, even.data.byteOffset + y0 * W, (y1 - y0) * W).copy(b, o * W);
    bands.push({ y0, y1, by0: o }); o += y1 - y0 + GAP;
  }
  await png(even.data, W, H).toFile(`${out}-A.png`);
  await png(b, W, Hb).toFile(`${out}-B.png`);
  await sharp(Buffer.from(flat.data), { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 88 }).toFile(`${out}-flat.jpg`);
  for (const m of [rgb, flat, even]) m.delete();
  return { ...page, rules, bands, Hb };
}
