// The phone's side. Whispers are fetched before reading starts, so no turn ever waits for the network.
import { LINES } from "/amma/lines.mjs";
import { Telling, Turns, turnsOf } from "/amma/turns.mjs";

const $ = (id) => document.getElementById(id), key = location.hash.slice(1);
const saved = JSON.parse(localStorage.getItem("amma") ?? "{}");
const set = { lang: "ml", size: "medium", speed: "1", pause: 700, preview: "yes", phones: "wired", ...saved };
const MISSED = 0.3; // fixed before the test: clear misses scored about 0.02, her own words 0.33 and above
const asked = new URLSearchParams(location.search), tester = asked.get("by")?.slice(0, 30); // ?by=name marks a result that didn't come from a stranger
const testing = asked.has("test"); // the settings and numbers are only for Gokul's own tests
let ctx, turns, stream, ear, source, devices = [], page, clips = [], run = null, now = null, frames = [], playing = null, lock = null, leak = null, bellPeak = 0;

const show = (id) => { for (const s of document.querySelectorAll("section")) s.hidden = s.id !== id; document.body.dataset.state = id; $("msg").textContent = ""; scrollTo(0, 0); };
const say = (t, bad) => { $("msg").textContent = t; $("msg").className = bad ? "error" : "soft"; };
const ERR = testing ? { unclear_photo: "The page isn't clear. Hold the phone straight above it, in good light, and try again.", not_a_photo: "That file couldn't be opened.", test_limit: "The test's credit limit has been reached.", wrong_link: "Open the full link, with the part after #." } : { test_limit: "இன்றைய சோதனை முடிந்துவிட்டது. நன்றி!", wrong_link: "இணைப்பு முழுமையாக இல்லை. அனுப்பிய முழு இணைப்பைத் திறக்கவும்." };
async function api(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "x-key": key }, body });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(ERR[d.error] ?? (testing ? `Something went wrong (${d.error ?? r.status}).` : "ஏதோ தவறு நடந்தது. மீண்டும் முயலவும்."));
  return d;
}

// Speed, pause and earphones apply to every test, so they sit outside the older test's box
for (const el of [...document.querySelectorAll('details > *')]) if (el.matches('[data-set=speed],[data-set=phones],#pause') || /speed|Pause that|Earphones/.test(el.tagName === 'H2' ? el.textContent : '') || /Whispers come too early/.test(el.textContent) && el.tagName === 'P') $('shared').append(el);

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
  if (!r.ok) throw new Error(testing ? "A whisper didn't arrive. Please try again." : "கதை முழுதாக வரவில்லை. மீண்டும் முயலவும்.");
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
  ear?.disconnect(); source?.disconnect(); if (ear) ear.port.onmessage = null; // the microphone changed: forget the old one
  stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, autoGainControl: true, noiseSuppression: true, channelCount: 1 } });
  await ctx.audioWorklet.addModule("/amma/ear.js");
  const cut = new BiquadFilterNode(ctx, { type: "highpass", frequency: 120 }); ear = new AudioWorkletNode(ctx, "ear", { numberOfOutputs: 0 });
  source = ctx.createMediaStreamSource(stream); source.connect(cut).connect(ear);
  turns ??= new Turns(); devices = await audioDevices();
  ear.port.onmessage = ({ data }) => hearFrame(data);
}
const audioDevices = async () => (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind.startsWith("audio") && d.deviceId).map((d) => d.kind + d.deviceId);
function hearFrame(f) {
  frames.push(f); if (frames.length > 4000) frames.shift();
  if (document.body.dataset.state === "check") bellPeak = Math.max(bellPeak, f.level);
  $("again").style.setProperty("--level", turns.state === "speaking" ? Math.min(1, f.level * 8).toFixed(2) : 0);
  if (tell) {
    const piece = tell.frame(f.t, f.level), part = run.parts[run.at];
    $("ring").style.setProperty("--level", tell.from === null ? 0 : Math.min(1, f.level * 8).toFixed(2));
    mind(f.t, tell.from !== null);
    if (tell.first !== null && part.silence === undefined) part.silence = Math.round((tell.first - run.lastTalk) * 1000);
    if (tell.first !== null && !part.noticed) { part.noticed = true; $("turnText").textContent = TELL.heard; }
    part.loudest = Math.max(part.loudest ?? 0, +f.level.toFixed(4));
    if (tell.last !== null) run.lastTalk = tell.last;
    if (piece) hearPiece(run.at, piece);
    return;
  }
  if (now && turns.state === "off" && playing && f.level >= turns.startAt) now.over += 10;
  const what = turns.frame(f.t, f.level);
  if (!what || !now) return;
  if (what === "start") { now.waited = Math.round((turns.startedAt - now.whisperEnd) * 1000); sign("speaking"); }
  if (what === "early" && !run.story) now.check = askMeaning(now, f.t);
  if (what === "again") { now.check = null; now.breaths++; }
  if (what === "end") finished(f.t);
}
/** Sixteen thousand samples a second is what speech to text needs. */
function wav(from, to) {
  const pcm = frames.filter((f) => f.t >= from && f.t <= to).flatMap((f) => f.pcm), all = new Float32Array(pcm.reduce((n, p) => n + p.length, 0));
  let at = 0; for (const p of pcm) { all.set(p, at); at += p.length; }
  let peak = 0; for (const x of all) peak = Math.max(peak, Math.abs(x));
  const gain = peak > 0 && peak < 0.4 ? Math.min(20, 0.4 / peak) : 1; // a quiet phone microphone is made louder before it is read
  const step = ctx.sampleRate / 16000, n = Math.floor(all.length / step), v = new DataView(new ArrayBuffer(44 + n * 2));
  [["RIFF", 0], ["WAVE", 8], ["fmt ", 12], ["data", 36]].forEach(([s, p]) => [...s].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0))));
  v.setUint32(4, 36 + n * 2, true); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.floor(i * step); j < (i + 1) * step && j < all.length; j++) { s += all[j]; c++; } v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, (gain * s) / c)) * 32767, true); }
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
  if (run.story) showPicture(page.phrases[i].part);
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
  const turn = now, check = run.story ? { done: Promise.resolve(), result: null } : turn.check ?? askMeaning(turn, t);
  turn.spokeMs = Math.round((turns.lastVoice - turns.startedAt) * 1000);
  // What the child hears between two phrases: her pause, the whisper, any repeat she asked for, and her reaction time
  if (run.lastTalk !== null && turn.silence === undefined) turn.silence = Math.round((turns.startedAt - run.lastTalk) * 1000);
  run.lastTalk = turns.lastVoice;
  turn.verdictInTime = Boolean(check.result);
  if (run.story) {
    const part = page.phrases[turn.i].part, next = page.phrases[turn.i + 1];
    hearPiece(part, { from: turns.startedAt - 0.25, to: turns.lastVoice + 0.3 });
    if (next?.part !== part) checkPart(part);
    return next ? whisperPhrase(turn.i + 1, "next") : endStory(true);
  }
  turn.judging = check.done.then(() => { const r = check.result; Object.assign(turn, { phrase: r.phrase, heard: r.heard, kept: r.kept, error: r.error }); });
  // Only before the next whisper has begun, and only once. After that the story goes on.
  if (check.result && !check.result.error && check.result.kept < MISSED && !turn.missedRepeat) return whisperPhrase(turn.i, "missed");
  if (turn.i + 1 < clips.length) whisperPhrase(turn.i + 1, "next"); else endRun(true);
}
$("again").onclick = () => { if (now) whisperPhrase(now.i, "button"); };
$("next").onclick = () => { if (!now) return; now.skipped = true; if (run.story && page.phrases[now.i + 1]?.part !== page.phrases[now.i].part) checkPart(page.phrases[now.i].part); if (now.i + 1 < clips.length) whisperPhrase(now.i + 1, "skip"); else endRun(true); };
$("stop").onclick = () => endRun(false);

// The whole story, told in one of two ways
let tell = null, playTurn = null;
const TELL = testing ? { listen: "Listen. Let your child look at the picture.", yours: "Tell it your way. Tap when you're ready.", heard: "I can hear you. Tap when you've finished.", next: "Next picture ➜", more: "Hear more 👂", last: "Finish ✓" }
  : { listen: "கேளுங்க", yours: "உங்க வார்த்தையில சொல்லுங்க", heard: "உங்க குரல் கேட்குது ✓", next: "அடுத்த படம் ➜", more: "இன்னும் கேளுங்க 👂", last: "கதை முடிஞ்சது ✓" };
const EVENT_KEPT = 0.5; // fixed before the test
function showPicture(part) { const src = `/story/${page.pictures[part]}.jpg`; if (!$("picture").src.endsWith(src)) $("picture").src = src; }
/** Sends one stretch of sound to become words, while she carries on. */
function hearPiece(part, { from, to }) {
  run.parts[part].pieces.push(api("/amma/told", wav(from, to)).then((d) => d.said, (e) => { run && (run.unheard = e.message); return null; }));
}
const came = (text, ids) => api("/amma/came", JSON.stringify({ text, ids })).then((d) => d.kept);
/** Looks for this part's events in what she said, in the background. Nothing on the screen changes. */
function checkPart(i) {
  const part = run.parts[i], ids = page.events.flatMap((e, k) => (e.part === i ? [k] : []));
  part.checking = Promise.all(part.pieces).then(async (said) => { part.lost = said.filter((s) => s === null).length; part.said = said.filter(Boolean).join(" "); part.kept = ids.length && part.said ? await came(part.said, ids).catch(() => null) : null; });
}
// What the app says to her. Made in advance, so it never waits for the network once the page is open.
const lineBytes = Object.fromEntries(Object.keys(LINES).map((k) => [k, fetch(`/amma/voice/${k}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)])), lineSound = {};
let talking = null, chain = null;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Speaks one line and waits for its end. False if something else took over. */
async function speak(name) {
  talking?.stop?.();
  const mine = (talking = { name });
  try {
    ctx ??= new AudioContext({ latencyHint: "interactive" }); await ctx.resume();
    if (!lineSound[name]) { const b = await lineBytes[name]; if (!b) return true; lineSound[name] = await ctx.decodeAudioData(b.slice(0)); }
  } catch { return true; } // the words are on the screen too
  if (talking !== mine) return false;
  document.body.dataset.spoke = `${document.body.dataset.spoke ?? ""} ${name}`.slice(-600);
  return new Promise((r) => { mine.stop = () => r(false); play(lineSound[name], () => { if (talking === mine) talking = null; r(true); }); });
}
/** Several lines, one after another, until she does something else. */
async function speakAll(names, then) { const mine = (chain = {}); for (const n of names) { if (!(await speak(n)) || chain !== mine) return; await wait(300); if (chain !== mine) return; } then?.(); }
function quiet() { chain = null; const t = talking; talking = null; if (t) { document.body.dataset.cut = t.name; hush(); t.stop?.(); } }
/** A soft two-note sound: your turn. */
function chime() { [[523, 0], [784, 0.16]].forEach(([hz, at]) => { const o = new OscillatorNode(ctx, { frequency: hz }), g = new GainNode(ctx, { gain: 0 }), t = ctx.currentTime + at; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.55); }); }

const GUIDED = 2, SILENT_S = 8; // full instructions for the first turns only, then one reminder a turn at most
function look(turn, side) { document.body.dataset.turn = side; $("turnText").textContent = side === "whisper" ? TELL.listen : TELL.yours; $("hearAgain").hidden = $("go").hidden = side === "whisper"; }
async function playPart(why) {
  const mine = (playTurn = {}), turn = page.turns[run.turn], i = (run.at = turn.part), part = run.parts[i];
  restTelling(); quiet();
  if (why === "button") part.asked++;
  now = null; turns.stop(); hush();
  $("scene").src = `/story/${page.pictures[i]}.jpg`; look(turn, "whisper");
  [...$("pips").children].forEach((d, k) => { d.className = k < i ? "done" : k === i ? "now" : ""; });
  const same = page.turns.filter((t) => t.part === i); $("halves").replaceChildren(...(same.length > 1 ? same.map((t) => Object.assign(document.createElement("i"), { className: t === turn ? "now" : same.indexOf(t) < same.indexOf(turn) ? "done" : "" })) : []));
  const after = page.turns[run.turn + 1]; $("go").className = !after ? "end" : turn.last ? "" : "more";
  $("goText").textContent = !after ? TELL.last : turn.last ? TELL.next : TELL.more; $("goPicture").hidden = !after; if (after) $("goPicture").src = `/story/${page.pictures[after.part]}.jpg`;
  document.body.dataset.phrase = run.turn;
  const guided = run.turn < GUIDED && why !== "button";
  if (guided) { await speak("listen"); if (playTurn !== mine) return; await wait(250); if (playTurn !== mine) return; }
  for (const k of turn.phrases) {
    await new Promise((r) => play(clips[k], r));
    await wait(page.phrases[k].ends ? 350 : 80);
    if (playTurn !== mine) return;
  }
  chime(); look(turn, "yours"); await wait(500); if (playTurn !== mine) return;
  // She may start at any moment, even over the instruction. Then the instruction stops.
  tell = new Telling(turns); tell.since = tell.quietFrom = ctx.currentTime; part.noticed = false;
  if (guided) speak("yours").then((all) => { if (all && tell && playTurn === mine) tell.quietFrom = ctx.currentTime; });
}
/** Every moment of her turn: never talk over her, and remind her once if nothing has happened for a while. */
function mind(t, speaking) {
  if (speaking) { if (talking) quiet(); return; }
  if (talking || tell.reminded || t - Math.max(tell.quietFrom, tell.last ?? 0) < SILENT_S) return;
  tell.reminded = true; run.reminders = (run.reminders ?? 0) + 1; speak(tell.first === null ? "remindStart" : "remindDone");
}
function restTelling() {
  if (!tell) return;
  const t = tell, piece = t.finish(ctx.currentTime), part = run.parts[run.at]; part.stretches.push(...t.stretches); tell = null;
  if (piece) hearPiece(run.at, piece);
  // Nothing was loud enough to count as speech. Send the sound anyway, so a quiet voice is never lost.
  else if (t.first === null && ctx.currentTime - t.since > 1.5) { part.tooQuiet = true; hearPiece(run.at, { from: Math.max(t.since, ctx.currentTime - 27), to: ctx.currentTime }); }
}
$("go").onclick = () => { if (!tell) return; const turn = page.turns[run.turn]; quiet(); restTelling(); if (turn.last) checkPart(run.at); if (++run.turn < page.turns.length) playPart("next"); else { run.turn--; endStory(true); } };
$("hearAgain").onclick = () => { if (run?.story === "picture") playPart("button"); };
$("close").onclick = () => { if (!run) return; playTurn = null; quiet(); hush(); restTelling(); turns.stop(); $("sure").hidden = false; speak("stop"); };
$("sureStop").onclick = () => { quiet(); $("sure").hidden = true; endStory(false); };
$("sureGo").onclick = () => { quiet(); $("sure").hidden = true; playPart("back"); };

async function getStory(how) {
  $("start").disabled = true; say(""); quiet();
  try {
    if (testing) say("Getting your microphone…");
    else if (!stream?.active && !(await micAllowed())) await speak(/iPhone|iPad|Macintosh/.test(navigator.userAgent) ? "allowIphone" : "allow");
    await openMic();
    if (testing) say("Getting the story ready…"); page = await api("/amma/story"); page.story = how;
    clips = await Promise.all(page.phrases.map((p) => loadClip(p.clip))); page.turns = turnsOf(page.phrases, clips.map((c) => c.duration * Number(set.speed))); page.pictures.forEach((n) => { new Image().src = `/story/${n}.jpg`; });
    set.heardIt = false; checkPhones();
  } catch (e) { if (!testing) speak(["NotAllowedError", "NotFoundError"].includes(e.name) ? "blocked" : "offline"); say(e.name === "NotAllowedError" ? (testing ? "The microphone is blocked. Allow it for this site, then try again." : "மைக்கிற்கு அனுமதி தேவை. அனுமதி கொடுத்துவிட்டு மீண்டும் தொடங்குங்கள்.") : e.name === "TypeError" && !testing ? "இணைய இணைப்பு இல்லை. மீண்டும் முயலவும்." : e.message, true); } finally { $("start").disabled = false; }
}
const micAllowed = () => Promise.resolve(navigator.permissions?.query({ name: "microphone" })).then((p) => p?.state === "granted", () => false);
$("start").onclick = () => getStory("picture");
$("hello").onclick = () => speak("hello");
$("byPicture").onclick = () => getStory("picture"); $("byPhrase").onclick = () => getStory("phrase");
function startStory() {
  Object.assign(run, { story: page.story, id: page.id, size: "medium", photo: "none", at: 0, turn: 0, turnCount: page.turns.length, tester, lastTalk: ctx.currentTime, parts: page.pictures.map(() => ({ pieces: [], stretches: [], asked: 0 })) });
  if (page.story === "phrase") return whisperPhrase(0, "first");
  $("pips").replaceChildren(...page.pictures.map(() => document.createElement("i"))); show("tell"); playPart("first");
}
async function endStory(whole) {
  quiet(); if (tell) restTelling();
  const r = run; playTurn = null;
  r.parts.forEach((p, i) => { if (!p.checking && p.pieces.length) checkPart(i); });
  run = now = null; turns.stop(); hush(); lock?.release(); lock = null;
  r.wholePage = whole; show("done"); $("numbers").replaceChildren(); $("events").replaceChildren(); $("missed").replaceChildren(); $("end").hidden = true; $("looking").hidden = testing; if (testing) say("Listening back to your story…");
  await Promise.all(r.parts.map((p) => p.checking));
  const score = page.events.map((e, k) => { const p = r.parts[e.part], at = page.events.flatMap((x, j) => (x.part === e.part ? [j] : [])).indexOf(k); return p.kept?.[at] ?? 0; });
  const all = r.parts.map((p) => p.said).filter(Boolean).join(" "), left = score.flatMap((s, k) => (s < EVENT_KEPT ? [k] : []));
  if (left.length && all) await came(all, left).then((k) => left.forEach((id, j) => { score[id] = Math.max(score[id], k[j]); }), (e) => { r.unheard = e.message; }); // she may have told it with another picture
  const mid = (a) => { const s = a.filter((x) => typeof x === "number").sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; }, most = (a) => Math.max(0, ...a.filter((x) => typeof x === "number"));
  const phrases = r.phrases.map(({ check, judging, whisperEnd, ...p }) => p), silences = r.story === "picture" ? r.parts.map((p) => p.silence) : phrases.map((p) => p.silence), stretches = r.story === "picture" ? r.parts.flatMap((p) => p.stretches) : phrases.map((p) => p.spokeMs);
  const spoken = stretches.reduce((a, b) => a + (b ?? 0), 0), silent = silences.reduce((a, b) => a + (b ?? 0), 0);
  const events = page.events.map((e, k) => ({ ...e, score: score[k], kept: score[k] >= EVENT_KEPT }));
  const result = { ...r, phrases, parts: r.parts.map(({ pieces, checking, ...p }) => p), silence: { usual: mid(silences), longest: most(silences), total: silent }, speaking: { usual: mid(stretches), longest: most(stretches), total: spoken }, events, eventsKept: events.filter((e) => e.kept).length, asks: r.story === "picture" ? r.parts.reduce((n, p) => n + p.asked, 0) : phrases.reduce((n, p) => n + p.asked, 0) };
  const s = (ms) => (ms === null ? "–" : `${(ms / 1000).toFixed(1)} s`), unit = r.story === "picture" ? "picture" : "phrase";
  const rows = [["Way of telling", r.story === "picture" ? "One picture at a time" : "Phrase by phrase"], [`Silence before each ${unit}, usual`, s(result.silence.usual)], ["Longest silence", s(result.silence.longest)], ["You spoke without a break, usual", s(result.speaking.usual)], ["Longest without a break", s(result.speaking.longest)], ["Main events that came through", `${result.eventsKept} of ${events.length}`], ["You asked again", result.asks], ["Earphones", r.phones]];
  $("numbers").replaceChildren(...rows.map((x) => { const tr = document.createElement("tr"); tr.append(...x.map((c) => Object.assign(document.createElement("td"), { textContent: c }))); return tr; }));
  if (!testing) showEnd(r, events, whole);
  const list = (title, items) => { if (!items.length) return []; const ul = document.createElement("ul"); ul.append(...items.map((e) => Object.assign(document.createElement("li"), { textContent: e.event }))); return [Object.assign(document.createElement("h2"), { textContent: title }), ul]; };
  if (testing) $("events").replaceChildren(...list("✓ Your child heard", events.filter((e) => e.kept)), ...list("For another time", events.filter((e) => !e.kept)), Object.assign(document.createElement("h2"), { textContent: "Ask your child" }), Object.assign(document.createElement("p"), { textContent: page.question }), Object.assign(document.createElement("p"), { className: "soft", textContent: page.credit }));
  document.body.dataset.result = JSON.stringify(result); say(r.unheard && testing ? (testing ? `Some of your telling couldn't be checked: ${r.unheard}` : "நீங்கள் சொன்னதில் சில பகுதிகளைச் சரிபார்க்க முடியவில்லை.") : "", Boolean(r.unheard)); r.continues = result.id = crypto.randomUUID(); endRun.last = result; answers = {}; drawAnswers();
  // Saved at once: many people close the page here. Their answers follow, with the same id.
  const { lastTalk, ...whole_ } = result; result.saved = true;
  keep([...unsent(), { ...whole_, story: r.story, storyId: r.id, id: result.id, stranger: !testing }]); sendAll().catch(() => {});
}

async function playAll() {
  show("read"); sign("whisper"); $("signText").textContent = "The whole page, just for you"; $("again").hidden = $("next").hidden = true;
  const mine = (playAll.turn = {});
  for (const c of clips) { await new Promise((r) => play(c, r)); await new Promise((r) => setTimeout(r, 250)); if (playAll.turn !== mine) return; }
  toStart(true);
}
/** The end, for someone who can't read: praise she hears, the pictures that came through, one question, two faces. */
function showEnd(r, events, whole) {
  const told_ = r.parts.flatMap((_, i) => (events.some((e) => e.part === i && e.kept) ? [i] : [])), share = events.filter((e) => e.kept).length / events.length;
  const praise = !whole ? "early" : share >= 0.8 ? "wonderful" : share > 0 ? "good" : "over";
  $("praise").textContent = LINES[praise]; $("looking").hidden = true; $("end").hidden = false; $("carryOn").hidden = whole; $("askChild").hidden = !whole; // she may not have reached what the question is about
  $("told").replaceChildren(...told_.map((i) => { const f = document.createElement("figure"); f.append(Object.assign(new Image(), { src: `/story/${page.pictures[i]}.jpg`, alt: "" }), "✓"); return f; }));
  $("question").textContent = LINES.question; $("credit").textContent = page.credit; r.ease = null; for (const b of $("faces").children) b.setAttribute("aria-pressed", "false");
  ended = r; speakAll(whole ? [praise, ...(told_.length ? ["ticks"] : []), "ask"] : [praise]);
}
let ended = null;
$("askChild").onclick = () => { quiet(); speakAll(["question"], async () => { const c = (chain = {}); await wait(6000); if (chain === c && document.body.dataset.state === "done") speak("faces"); }); };
$("faces").onclick = (e) => {
  const b = e.target.closest("button"); if (!b || !endRun.last) return;
  for (const x of $("faces").children) x.setAttribute("aria-pressed", String(x === b));
  quiet(); speak(b.value); if (ended.ease === b.value) return; ended.ease = b.value;
  keep([...unsent(), { answersFor: endRun.last.id, ease: b.value, tester }]); sendAll().catch(() => {});
};
/** Carries on from the turn she stopped at. The longer telling is saved as its own result, which names the first. */
$("carryOn").onclick = () => {
  quiet(); run = ended; const part = run.parts[page.turns[run.turn].part]; part.checking = undefined; run.lastTalk = ctx.currentTime; ended = null; delete document.body.dataset.result;
  navigator.wakeLock?.request("screen").then((l) => { lock = l; }, () => {}); show("tell"); playPart("back");
};
$("home").onclick = () => { quiet(); show("setup"); };
function toStart(heardIt) { if (page.story === "picture") return startRun();
  if (!testing && page.story) return startRun(); playAll.turn = null; hush(); show("ready2"); set.heardIt ||= heardIt; $("readyTitle").textContent = "Ready"; $("hearAll").hidden = Boolean(page.story); $("readyText").textContent = page.story === "picture" ? "For each picture, listen to the whole part while your child looks. Then tell it in your own words, as long as you like. Tap Next picture when you have finished." : "Listen, then say it your way. The next whisper comes when you pause."; }
function startRun() {
  run = { lang: set.lang, size: set.size, speed: Number(set.speed), pauseMs: set.pause, previewed: Boolean(set.heardIt), phones: set.phones, photo: page.ready ? "none" : { agree: page.agree, printed: page.printed }, cutBy: page.by, leak, outputLatencyMs: Math.round(late() * 1000), asked: 0, lastTalk: null, phrases: [] };
  turns.pauseMs = set.pause; turns.earlyMs = Math.min(350, set.pause - 100);
  $("dots").replaceChildren(...clips.map(() => document.createElement("i"))); $("again").hidden = $("next").hidden = false;
  show("read"); navigator.wakeLock?.request("screen").then((l) => { lock = l; }, () => {});
  document.body.classList.toggle("story", Boolean(page.story)); $("picture").hidden = !page.story; $("events").replaceChildren();
  if (page.story) startStory(); else whisperPhrase(0, "first");
}
async function endRun(whole) {
  if (run?.story) return endStory(whole);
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
let sending = Promise.resolve();
const sendAll = () => (sending = sending.catch(() => {}).then(sendWaiting)); // one at a time, so nothing is sent twice
async function sendWaiting() {
  let d = null;
  for (let list = unsent(); list.length; list = unsent()) { d = await api("/amma/run", JSON.stringify(list[0])); keep(unsent().slice(1)); }
  return d;
}
$("save").onclick = async () => {
  if (!endRun.last) return;
  const { lastTalk, ...result } = endRun.last;
  keep([...unsent(), result.saved ? { answersFor: result.id, ...answers, note: $("note").value } : { id: crypto.randomUUID(), ...result, ...answers, note: $("note").value }]); endRun.last = null; $("note").value = ""; show("setup");
  try { const d = await sendAll(); say(testing ? `✓ Saved on the computer. About ${d.spent.toFixed(1)} of ${d.limit} credits used.` : "✓ நன்றி!"); } catch { say(!testing ? "இணைப்பு இல்லை. உங்கள் பதில் இந்த ஃபோனில் உள்ளது; இந்தப் பக்கத்தை மீண்டும் திறந்தால் அனுப்பப்படும்." : "The computer can't be reached. Your result is safe on this phone and will be sent when you reopen this page.", true); }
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
function checkPhones() { show("check"); bellPeak = 0; const room = turns.floor; setTimeout(() => { bell(); setTimeout(() => { leak = { room: +room.toFixed(4), withBell: +bellPeak.toFixed(4) }; if (!testing && document.body.dataset.state === "check") speak(paused ? "unplugged" : "bell"); }, 1300); }, 400); }
$("bell").onclick = () => { quiet(); bell(); if (!testing) setTimeout(() => document.body.dataset.state === "check" && speak("bell"), 1400); };
$("hear").onclick = async () => {
  quiet();
  if (paused) { // carry on with the same picture
    try { await openMic(); } catch { return say(testing ? "The microphone is blocked." : "மைக்கிற்கு அனுமதி தேவை.", true); }
    paused = false; show("tell"); return playPart("back");
  }
  return firstHear();
};
let paused = false;
const firstHear = () => (set.preview === "yes" && !page.story ? playAll() : toStart(false));
$("begin").onclick = startRun; $("hearAll").onclick = playAll;
// Earphones pulled out: stop at once, before the phone's speaker can talk to the child
navigator.mediaDevices?.addEventListener("devicechange", async () => {
  // Bluetooth earphones report changes when the microphone opens. Only a device that has gone matters.
  const now_ = await audioDevices(), gone = devices.some((d) => !now_.includes(d)); devices = now_;
  if (!gone) return;
  if (run?.story === "picture" && document.body.dataset.state === "tell") {
    $("sure").hidden = true; playTurn = null; quiet(); hush(); restTelling(); turns.stop(); stream?.getTracks().forEach((t) => t.stop()); paused = true; checkPhones();
    return say(testing ? "Your earphones changed, so we paused. Your story is safe." : LINES.unplugged, true);
  }
  if (["read", "ready2"].includes(document.body.dataset.state) && clips.length) { playAll.turn = playTurn = tell = null; hush(); turns.stop(); run = now = null; checkPhones(); say("Your earphones changed, so we stopped.", true); } });
document.addEventListener("visibilitychange", () => { if (document.hidden) { quiet(); return hush(); } ctx?.resume(); if (paused || !$("sure").hidden) return; if (run?.story === "picture" && !tell) playPart("back"); else if (run && now) whisperPhrase(now.i, "back"); });
drawSettings();
$("test").hidden = !testing; $("stranger").hidden = testing; document.body.classList.toggle("testing", testing);
if (testing) for (const el of document.querySelectorAll("[data-en]")) el.textContent = el.dataset.en;
if (unsent().length) sendAll().then(() => testing && say("✓ Your earlier results have now been saved."), () => {});
