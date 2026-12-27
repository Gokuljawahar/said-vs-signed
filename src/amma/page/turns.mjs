// Decides when she has started and when she has finished a phrase. Plain rules on loudness: no network, no AI.
export const FRAME_MS = 10;
const START_MS = 120, SPOKEN_MS = 250; // a click or a cough is not a turn

export class Turns {
  constructor({ pauseMs = 700, earlyMs = 350 } = {}) { Object.assign(this, { pauseMs, earlyMs, recent: [], floor: 0.002, state: "off" }); }
  /** Call when a whisper has finished. Silence from here on never ends the turn until she has spoken. */
  listen() { this.state = "waiting"; this.loud = []; this.voiced = 0; }
  stop() { this.state = "off"; }
  learnRoom(level) {
    this.recent.push(level);
    if (this.recent.length > 300) this.recent.shift();
    if (this.recent.length >= 30 && this.recent.length % 10 === 0 || this.recent.length === 300) this.floor = [...this.recent].sort((a, b) => a - b)[Math.floor(this.recent.length * 0.1)];
    this.startAt = Math.min(0.06, Math.max(0.003, this.floor * 3.5));
  }
  /** t: time of this frame in seconds. Returns "start", "early" (a short quiet, maybe a breath), "again" (it was a breath), "end" or null. */
  frame(t, level) {
    this.learnRoom(level);
    if (this.state === "off") return null;
    if (this.state === "waiting") {
      this.loud.push(level >= this.startAt ? 1 : 0);
      if (this.loud.length > 20) this.loud.shift();
      if (this.loud.reduce((a, b) => a + b, 0) * FRAME_MS < START_MS) return null;
      Object.assign(this, { state: "speaking", stopAt: this.startAt * 0.5, startedAt: t - 0.2, lastVoice: t, voiced: START_MS, early: false });
      return "start";
    }
    if (level >= this.stopAt) {
      this.lastVoice = t; this.voiced += FRAME_MS;
      if (this.early) { this.early = false; return "again"; }
      return null;
    }
    const quiet = (t - this.lastVoice) * 1000;
    if (quiet >= this.pauseMs) {
      if (this.voiced < SPOKEN_MS) { this.listen(); return null; }
      this.state = "off"; return "end";
    }
    if (!this.early && quiet >= this.earlyMs && this.voiced >= SPOKEN_MS) { this.early = true; return "early"; }
    return null;
  }
}

/** Follows a longer telling. It never decides that she has finished: only her tap does. It notes her unbroken stretches of speech
 *  (a pause of a second breaks one) and says when a piece of sound is ready to be sent, always at a pause if there is one. */
export class Telling {
  constructor(room, { breakMs = 1000, sendMs = 1200, mostMs = 27_000 } = {}) { Object.assign(this, { room, breakMs, sendMs, mostMs, loud: [], first: null, last: null, piece: null, stretches: [], from: null }); }
  /** Returns { from, to } when a piece should be sent, otherwise null. */
  frame(t, level) {
    this.room.learnRoom(level);
    const start = this.room.startAt;
    this.loud.push(level >= start ? 1 : 0); if (this.loud.length > 20) this.loud.shift();
    const speaking = this.from !== null && level >= start * 0.5, begins = this.from === null && this.loud.reduce((a, b) => a + b, 0) * FRAME_MS >= START_MS;
    if (begins) { this.from = t - 0.2; this.first ??= this.from; this.piece ??= this.from; }
    if (begins || speaking) this.last = t;
    if (this.from !== null && (t - this.last) * 1000 >= this.breakMs) this.#rest();
    if (this.piece === null) return null;
    const quiet = (t - this.last) * 1000, long = (t - this.piece) * 1000;
    return long >= this.mostMs || (quiet >= this.sendMs && ((this.last - this.piece) >= 4 || quiet >= 3000)) ? this.#take(t) : null;
  }
  #rest() { this.stretches.push(Math.round((this.last - this.from) * 1000)); this.from = null; this.loud = []; }
  #take(t) { const p = { from: this.piece - 0.25, to: Math.min(t, this.last + 0.3) }; this.piece = this.from !== null && t - this.last < 0.3 ? t : null; return p; }
  /** Call when she taps. Returns the last piece, if there is one. */
  finish(t) { if (this.from !== null) this.#rest(); return this.piece === null ? null : this.#take(t); }
}

/** Cuts long pictures into turns she can remember, only where a sentence ends. phrases: [{ part, ends }], seconds: how long each one lasts.
 *  Uses as few turns as possible, then makes the longest one as short as it can. Returns [{ part, phrases, first, last }]. */
export function turnsOf(phrases, seconds, most = 6.3) {
  const byPart = [], out = [];
  phrases.forEach((p, i) => (byPart[p.part] ??= []).push(i));
  const long = (g) => g.reduce((s, i) => s + seconds[i], 0) + (g.length - 1) * 0.35;
  for (const [part, all] of byPart.entries()) {
    if (!all) continue;
    const spots = all.slice(0, -1).flatMap((i, k) => (phrases[i].ends ? [k + 1] : []));
    let best = null;
    for (let set = 0; set < 2 ** spots.length; set++) {
      const cuts = [0, ...spots.filter((_, b) => set & (2 ** b)), all.length], groups = cuts.slice(1).map((to, k) => all.slice(cuts[k], to)), top = Math.max(...groups.map(long)), fits = top <= most;
      if (!best || (fits !== best.fits ? fits : fits && groups.length !== best.groups.length ? groups.length < best.groups.length : top < best.top)) best = { groups, top, fits };
    }
    best.groups.forEach((g, k) => out.push({ part, phrases: g, first: k === 0, last: k === best.groups.length - 1 }));
  }
  return out;
}
