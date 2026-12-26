// Runs beside the page: hands over the sound in 10 ms pieces with its loudness and time.
registerProcessor("ear", class extends AudioWorkletProcessor {
  constructor() { super(); this.size = Math.round(sampleRate / 100); this.buf = new Float32Array(this.size); this.n = 0; }
  process([input]) {
    const x = input[0];
    if (!x) return true;
    for (let i = 0; i < x.length; i++) {
      this.buf[this.n++] = x[i];
      if (this.n === this.size) {
        let s = 0; for (const v of this.buf) s += v * v;
        const pcm = this.buf.slice();
        this.port.postMessage({ t: currentTime + i / sampleRate, level: Math.sqrt(s / this.size), pcm }, [pcm.buffer]);
        this.n = 0;
      }
    }
    return true;
  }
});
