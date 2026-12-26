// The phone's side. Whispers are fetched before reading starts, so no turn ever waits for the network.
import { Turns } from "/amma/turns.mjs";

const $ = (id) => document.getElementById(id), key = location.hash.slice(1);
const saved = JSON.parse(localStorage.getItem("amma") ?? "{}");
const set = { lang: "ml", size: "medium", speed: "1", pause: 700, preview: "yes", phones: "wired", ...saved };
const MISSED = 0.3; // fixed before the test: clear misses scored about 0.02, her own words 0.33 and above
let ctx, turns, stream, page, clips = [], run = null, now = null, frames = [], playing = null, lock = null, leak = null, bellPeak = 0;

const show = (id) => { for (const s of document.querySelectorAll("section")) s.hidden = s.id !== id; document.body.dataset.state = id; $("msg").textContent = ""; scrollTo(0, 0); };
const say = (t, bad) => { $("msg").textContent = t; $("msg").className = bad ? "error" : "soft"; };
const ERR = { unclear_photo: "The page isn't clear. Hold the phone straight above it, in good light, and try again.", not_a_photo: "That file couldn't be opened.", test_limit: "The test's credit limit has been reached.", wrong_link: "Open the full link, with the part after #." };
async function api(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "x-key": key }, body });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(ERR[d.error] ?? `Something went wrong (${d.error ?? r.status}).`);
  return d;
}

// Settings
function drawSettings() {
  for (const row of document.querySelectorAll("[data-set]")) for (const b of row.children) b.setAttribute("aria-pressed", String(set[row.dataset.set] === b.value));
  $("pause").value = set.pause; $("pauseText").textContent = `${(set.pause / 1000).toFixed(2)} s`;
  localStorage.setItem("amma", JSON.stringify(set));
}
for (const row of document.querySelectorAll("[data-set]")) row.onclick = (e) => { const b = e.target.closest("button"); if (b) { set[row.dataset.set] = b.value; drawSettings(); } };
$("pause").oninput = () => { set.pause = Number($("pause").value); drawSettings(); };

/** Changes speed without changing pitch, by overlapping short pieces where they match best. */
function stretch(x, rate, speed) {
  if (speed === 1) return x;
  const win = Math.round(rate * 0.04), hop = win >> 1, seek = Math.round(rate * 0.01), out = new Float32Array(Math.ceil(x.length / speed) + win * 2);
  const shape = Float32Array.from({ length: win }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win));
  let from = 0, o = 0;
  for (let k = 0; ; k++) {
    const want = Math.round(k * hop * speed);
    if (want + win + seek >= x.length) break;
    let best = want;
    if (k) {
      let top = -Infinity;
      for (let d = -seek; d <= seek; d += 2) {
        const a = want + d; if (a < 0) continue;
        let s = 0; for (let i = 0; i < hop; i += 4) s += x[a + i] * x[from + hop + i];
        if (s > top) { top = s; best = a; }
      }
    }
    for (let i = 0; i < win; i++) out[o + i] += x[best + i] * shape[i];
    from = best; o += hop;
  }
  return out.subarray(0, o + hop);
}
/** Silence at the ends of a whisper would make every gap longer than it looks. */
function trim(x) {
  let a = 0, b = x.length - 1;
  while (a < b && Math.abs(x[a]) < 0.012) a++;
  while (b > a && Math.abs(x[b]) < 0.012) b--;
  return x.subarray(a, b + 1);
}
async function loadClip(id) {
  const r = await fetch(`/amma/clip/${id}`, { headers: { "x-key": key } });
  if (!r.ok) throw new Error("A whisper didn't arrive. Please try again.");
  const raw = await ctx.decodeAudioData(await r.arrayBuffer()), x = stretch(trim(raw.getChannelData(0)), raw.sampleRate, Number(set.speed));
  const b = ctx.createBuffer(1, x.length, raw.sampleRate);
  b.copyToChannel(Float32Array.from(x), 0);
  return b;
}
const late = () => ctx.outputLatency || ctx.baseLatency || 0;
/** Returns when it becomes audible and when it ends, in the sound clock's time. */
function play(buffer, onEnd) {
  hush();
  const s = ctx.createBufferSource(); s.buffer = buffer; s.connect(ctx.destination);
  const at = ctx.currentTime; s.start(); playing = s;
  s.onended = () => { if (playing === s) { playing = null; setTimeout(onEnd, late() * 1000); } };
  return at + late();
}
function hush() { const s = playing; playing = null; try { s?.stop(); } catch { /* already over */ } }

// Microphone
async function openMic() {
  ctx ??= new AudioContext({ latencyHint: "interactive" });
  await ctx.resume();
  if (stream?.active) return;
  stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, autoGainControl: false, noiseSuppression: true, channelCount: 1 } });
  await ctx.audioWorklet.addModule("/amma/ear.js");
  const cut = new BiquadFilterNode(ctx, { type: "highpass", frequency: 120 }), ear = new AudioWorkletNode(ctx, "ear", { numberOfOutputs: 0 });
  ctx.createMediaStreamSource(stream).connect(cut).connect(ear);
  turns = new Turns();
  ear.port.onmessage = ({ data }) => hearFrame(data);
}
function hearFrame(f) {
  frames.push(f); if (frames.length > 4000) frames.shift();
  if (document.body.dataset.state === "check") bellPeak = Math.max(bellPeak, f.level);
  $("again").style.setProperty("--level", turns.state === "speaking" ? Math.min(1, f.level * 8).toFixed(2) : 0);
  if (now && turns.state === "off" && playing && f.level >= turns.startAt) now.over += 10;
  const what = turns.frame(f.t, f.level);
  if (!what || !now) return;
  if (what === "start") { now.waited = Math.round((turns.startedAt - now.whisperEnd) * 1000); sign("speaking"); }
  if (what === "early") now.check = askMeaning(now, f.t);
  if (what === "again") { now.check = null; now.breaths++; }
  if (what === "end") finished(f.t);
}
/** Sixteen thousand samples a second is what speech to text needs. */
function wav(from, to) {
  const pcm = frames.filter((f) => f.t >= from && f.t <= to).flatMap((f) => f.pcm), all = new Float32Array(pcm.reduce((n, p) => n + p.length, 0));
  let at = 0; for (const p of pcm) { all.set(p, at); at += p.length; }
  const step = ctx.sampleRate / 16000, n = Math.floor(all.length / step), v = new DataView(new ArrayBuffer(44 + n * 2));
  [["RIFF", 0], ["WAVE", 8], ["fmt ", 12], ["data", 36]].forEach(([s, p]) => [...s].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0))));
  v.setUint32(4, 36 + n * 2, true); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.floor(i * step); j < (i + 1) * step && j < all.length; j++) { s += all[j]; c++; } v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s / c)) * 32767, true); }
  return v.buffer;
}
/** Goes to the server while she carries on. Nothing waits for it. */
function askMeaning(turn, upTo) {
  const job = { result: null };
  run.asked++;
  job.done = api(`/amma/heard?page=${page.page}&size=${set.size}&i=${turn.i}`, wav(Math.max(turn.whisperEnd - 0.3, turns.startedAt - 0.25), upTo)).then((d) => { job.result = d; }, (e) => { job.result = { error: e.message }; });
  return job;
}

// Taking turns
const SIGN = { whisper: ["👂", "Listen"], waiting: ["🗣️", "Your turn. Take your time."], speaking: ["🗣️", ""], end: ["🌙", ""] };
function sign(s) { $("sign").textContent = SIGN[s][0]; $("signText").textContent = SIGN[s][1]; document.body.dataset.turn = s; }
function whisperPhrase(i, why) {
  const lastVoice = why === "next" || why === "missed" ? turns.lastVoice : null;
  turns.stop();
  const row = run.phrases[i] ??= { i, words: page.phrases[i].words, gap: null, asked: 0, missedRepeat: 0, skipped: false, over: 0, breaths: 0 };
  now = Object.assign(row, { check: null });
  if (why === "button") row.asked++;
  if (why === "missed") row.missedRepeat++;
  [...$("dots").children].forEach((d, k) => { d.className = k < i ? "done" : k === i ? "now" : ""; });
  document.body.dataset.phrase = i; sign("whisper");
  row.whisperMs = Math.round(clips[i].duration * 1000);
  const audible = play(clips[i], () => { if (now !== row || !run) return; row.whisperEnd = ctx.currentTime; turns.listen(); sign("waiting"); });
  if (lastVoice) { const gap = Math.round((audible - lastVoice) * 1000); if (why === "next") row.gap = gap; else row.repeatGap = gap; }
}
function finished(t) {
  const turn = now, check = turn.check ?? askMeaning(turn, t);
  turn.spokeMs = Math.round((turns.lastVoice - turns.startedAt) * 1000);
  // What the child hears between two phrases: her pause, the whisper, any repeat she asked for, and her reaction time
  if (run.lastTalk !== null && turn.silence === undefined) turn.silence = Math.round((turns.startedAt - run.lastTalk) * 1000);
  run.lastTalk = turns.lastVoice;
  turn.verdictInTime = Boolean(check.result);
  turn.judging = check.done.then(() => { const r = check.result; Object.assign(turn, { phrase: r.phrase, heard: r.heard, kept: r.kept, error: r.error }); });
  // Only before the next whisper has begun, and only once. After that the story goes on.
  if (check.result && !check.result.error && check.result.kept < MISSED && !turn.missedRepeat) return whisperPhrase(turn.i, "missed");
  if (turn.i + 1 < clips.length) whisperPhrase(turn.i + 1, "next"); else endRun(true);
}
$("again").onclick = () => now && whisperPhrase(now.i, "button");
$("next").onclick = () => { if (!now) return; now.skipped = true; if (now.i + 1 < clips.length) whisperPhrase(now.i + 1, "skip"); else endRun(true); };
$("stop").onclick = () => endRun(false);

async function playAll() {
  show("read"); sign("whisper"); $("signText").textContent = "The whole page, just for you"; $("again").hidden = $("next").hidden = true;
  const mine = (playAll.turn = {});
  for (const c of clips) { await new Promise((r) => play(c, r)); await new Promise((r) => setTimeout(r, 250)); if (playAll.turn !== mine) return; }
  toStart(true);
}
function toStart(heardIt) { playAll.turn = null; hush(); show("ready2"); set.heardIt ||= heardIt; $("readyTitle").textContent = "Ready"; $("readyText").textContent = "Listen, then say it your way. The next whisper comes when you pause."; }
function startRun() {
  run = { lang: set.lang, size: set.size, speed: Number(set.speed), pauseMs: set.pause, previewed: Boolean(set.heardIt), phones: set.phones, photo: page.ready ? "none" : { agree: page.agree, printed: page.printed }, cutBy: page.by, leak, outputLatencyMs: Math.round(late() * 1000), asked: 0, lastTalk: null, phrases: [] };
  turns.pauseMs = set.pause; turns.earlyMs = Math.min(350, set.pause - 100);
  $("dots").replaceChildren(...clips.map(() => document.createElement("i"))); $("again").hidden = $("next").hidden = false;
  show("read"); navigator.wakeLock?.request("screen").then((l) => { lock = l; }, () => {});
  whisperPhrase(0, "first");
}
async function endRun(whole) {
  if (!run) { toStart(false); return; }
  const r = run; run = now = null; turns.stop(); hush(); lock?.release(); lock = null; sign("end");
  r.wholePage = whole; show("done"); $("numbers").replaceChildren(); say("Checking the last phrase…");
  await Promise.all(r.phrases.map((p) => p.judging));
  const mid = (a) => { const s = a.filter((x) => typeof x === "number").sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
  const judged = r.phrases.filter((p) => typeof p.kept === "number");
  r.phrases = r.phrases.map(({ check, judging, whisperEnd, ...p }) => p);
  r.gap = { usual: mid(r.phrases.map((p) => p.gap)), longest: Math.max(0, ...r.phrases.map((p) => p.gap ?? 0)) };
  r.silence = { usual: mid(r.phrases.map((p) => p.silence)), longest: Math.max(0, ...r.phrases.map((p) => p.silence ?? 0)) };
  r.kept = judged.filter((p) => p.kept >= MISSED).length; r.judged = judged.length;
  r.repeatsByButton = r.phrases.reduce((n, p) => n + p.asked, 0); r.repeatsForMiss = r.phrases.reduce((n, p) => n + p.missedRepeat, 0); r.skips = r.phrases.filter((p) => p.skipped).length;
  const rows = [["Usual gap before the next whisper", r.gap.usual === null ? "–" : `${(r.gap.usual / 1000).toFixed(2)} s`], ["Longest gap", `${(r.gap.longest / 1000).toFixed(2)} s`], ["Silence your child hears, usual", r.silence.usual === null ? "–" : `${(r.silence.usual / 1000).toFixed(1)} s`], ["Silence your child hears, longest", `${(r.silence.longest / 1000).toFixed(1)} s`], ["Phrases that kept their meaning", `${r.kept} of ${r.judged}`], ["You asked again", r.repeatsByButton], ["Repeated after a miss", r.repeatsForMiss], ["Skipped", r.skips], ["Earphones", r.phones]];
  $("numbers").replaceChildren(...rows.map((x) => { const tr = document.createElement("tr"); tr.append(...x.map((c) => Object.assign(document.createElement("td"), { textContent: c }))); return tr; }));
  $("missed").replaceChildren(...judged.filter((p) => p.kept < MISSED).map((p) => Object.assign(document.createElement("p"), { className: "soft", textContent: `Lost: ${p.phrase} → heard: ${p.heard || "nothing"}` })));
  document.body.dataset.result = JSON.stringify(r); say(""); endRun.last = r; answers = {}; drawAnswers();
}
let answers = {};
const drawAnswers = () => { for (const row of document.querySelectorAll("[data-ask]")) for (const b of row.children) b.setAttribute("aria-pressed", String(answers[row.dataset.ask] === b.value)); };
for (const row of document.querySelectorAll("[data-ask]")) row.onclick = (e) => { const b = e.target.closest("button"); if (b) { answers[row.dataset.ask] = b.value; drawAnswers(); } };
// A result that can't be sent stays on the phone and goes with the next one
const unsent = () => JSON.parse(localStorage.getItem("amma-unsent") ?? "[]"), keep = (list) => localStorage.setItem("amma-unsent", JSON.stringify(list));
async function sendAll() {
  let d = null;
  for (let list = unsent(); list.length; list = unsent()) { d = await api("/amma/run", JSON.stringify(list[0])); keep(unsent().slice(1)); }
  return d;
}
$("save").onclick = async () => {
  if (!endRun.last) return;
  const { lastTalk, ...result } = endRun.last;
  keep([...unsent(), { id: crypto.randomUUID(), ...result, ...answers, note: $("note").value }]); endRun.last = null; $("note").value = ""; show("setup");
  try { const d = await sendAll(); say(`✓ Saved on the computer (${d.runs} so far). About ${d.spent.toFixed(1)} of ${d.limit} credits used.`); } catch { say("The computer can't be reached. Your result is safe on this phone and will be sent when you reopen this page.", true); }
};

// Getting ready
async function getPage(send) {
  try {
    say("Getting your microphone…"); await openMic();
    say("Reading the page…"); page = await send();
    say("Making the whispers… this can take half a minute"); Object.assign(page, await api(`/amma/prepare?page=${page.page}&size=${set.size}`));
    clips = await Promise.all(page.phrases.map((p) => loadClip(p.clip)));
    set.heardIt = false; checkPhones();
  } catch (e) { say(e.name === "NotAllowedError" ? "The microphone is blocked. Allow it for this site, then try again." : e.message, true); }
}
$("ready").onclick = () => getPage(() => api(`/amma/ready-page?lang=${set.lang}`));
$("photo").onclick = () => $("file").click();
$("file").onchange = () => { const f = $("file").files[0]; $("file").value = ""; if (f) getPage(() => api(`/amma/page?lang=${set.lang}`, f)); };
function bell() {
  const o = new OscillatorNode(ctx, { frequency: 880 }), g = new GainNode(ctx, { gain: 0 }), t = ctx.currentTime;
  g.gain.setValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 1.2); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 1.3);
}
function checkPhones() { show("check"); bellPeak = 0; const quiet = turns.floor; setTimeout(() => { bell(); setTimeout(() => { leak = { room: +quiet.toFixed(4), withBell: +bellPeak.toFixed(4) }; }, 1300); }, 400); }
$("bell").onclick = bell;
$("hear").onclick = () => (set.preview === "yes" ? playAll() : toStart(false));
$("begin").onclick = startRun; $("hearAll").onclick = playAll;
// Earphones pulled out: stop at once, before the phone's speaker can talk to the child
navigator.mediaDevices?.addEventListener("devicechange", () => { if (["read", "ready2"].includes(document.body.dataset.state) && clips.length) { playAll.turn = null; hush(); turns.stop(); run = now = null; checkPhones(); say("Your earphones changed, so we stopped.", true); } });
document.addEventListener("visibilitychange", () => { if (document.hidden) hush(); else if (run && now) whisperPhrase(now.i, "back"); });
drawSettings();
if (unsent().length) sendAll().then(() => say("✓ Your earlier results have now been saved."), () => {});
