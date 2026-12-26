// Decides when she has started and when she has finished a phrase. Plain rules on loudness: no network, no AI.
export const FRAME_MS = 10;
const START_MS = 120, SPOKEN_MS = 250; // a click or a cough is not a turn

export class Turns {
  constructor({ pauseMs = 700, earlyMs = 350 } = {}) { Object.assign(this, { pauseMs, earlyMs, recent: [], floor: 0.002, state: "off" }); }
  /** Call when a whisper has finished. Silence from here on never ends the turn until she has spoken. */
  listen() { this.state = "waiting"; this.loud = []; this.voiced = 0; }
  stop() { this.state = "off"; }
  #learnRoom(level) {
    this.recent.push(level);
    if (this.recent.length > 300) this.recent.shift();
    if (this.recent.length >= 30 && this.recent.length % 10 === 0 || this.recent.length === 300) this.floor = [...this.recent].sort((a, b) => a - b)[Math.floor(this.recent.length * 0.1)];
    this.startAt = Math.min(0.06, Math.max(0.008, this.floor * 3.5));
  }
  /** t: time of this frame in seconds. Returns "start", "early" (a short quiet, maybe a breath), "again" (it was a breath), "end" or null. */
  frame(t, level) {
    this.#learnRoom(level);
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
