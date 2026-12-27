import { LANGUAGES, WORDS } from "/words.mjs";
const SAMPLE = "sample-story", LIMIT = 30, $ = (id) => document.getElementById(id), main = $("main"), say = (t = "") => ($("say").textContent = t);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window: the page still works */ } } };
let lang = store.get("lang", navigator.language?.startsWith("ta") ? "ta" : "en"), cleanup = () => {}, visit = 0;
const t = (k, v = {}) => WORDS[lang][k].replace(/\{(\w)\}/g, (_, x) => v[x] ?? ""), fail = (code) => Object.assign(new Error(code), { code }), tell = (e) => { if (e.code === "moved") return; if (!e.code) console.error(e); say(WORDS[lang].e[e.code] ?? WORDS[lang].e.other); };

/** Builds an element. Text always goes in as text, so nothing from a story or a name can become code. */
function el(tag, props = {}, ...kids) { const [name, ...cls] = tag.split("."), n = document.createElement(name); if (cls.length) n.className = cls.join(" "); for (const [k, v] of Object.entries(props)) if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else if (k in n) n[k] = v; else n.setAttribute(k, v); n.append(...real(kids)); return n; }
const real = (kids) => kids.flat(Infinity).filter((k) => k != null && k !== false);
const show = (...kids) => { visit++; cleanup(); cleanup = () => {}; say(); main.replaceChildren(...real(kids)); scrollTo(0, 0); main.focus({ preventScroll: true }); };
async function api(path, options = {}) { let r; try { r = await fetch(path, options); } catch { throw fail("offline"); } const d = await r.json().catch(() => ({})); if (!r.ok) throw fail(d.error ?? "other"); return d; }
/** Waits for the server, unless the person has already moved to another screen: a late answer must not replace it. */
async function during(work) { const now = visit, d = await work; if (now !== visit) throw fail("moved"); return d; }
const act = (run) => async (e) => { const b = e.currentTarget; if (b.classList.contains("busy")) return; b.classList.add("busy"); try { await run(b); } catch (x) { tell(x); } finally { b.classList.remove("busy"); } };
const go = (path) => { history.pushState(null, "", path); route(); }, button = (cls, text, run) => el(`button${cls}`, { type: "button", onclick: act(run) }, text);
const link = (cls, path, text) => el(`a${cls}`, { href: path, onclick: (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go(path); } }, text);
const twice = (text, run) => { let armed = false; return button(".quiet", text, async () => { if (!armed) { armed = true; return say(t("sure")); } await run(); }); };
const SHAPES = { play: "M4 2l10 6-10 6z", pause: "M3 2h4v12H3zM9 2h4v12H9z", mic: "M8 1a2.5 2.5 0 0 1 2.5 2.5v4a2.5 2.5 0 0 1-5 0v-4A2.5 2.5 0 0 1 8 1zM3 7h1.5a3.5 3.5 0 0 0 7 0H13a5 5 0 0 1-4.2 4.9V15H7.2v-3.1A5 5 0 0 1 3 7z", stop: "M3 3h10v10H3z" };
const icon = (name) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path"); s.setAttribute("viewBox", "0 0 16 16"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", SHAPES[name]); s.append(p); return s; };
const BARS = 26, clock = (s) => `${Math.floor(s / 60)}:${String(Math.max(1, Math.round(s)) % 60).padStart(2, "0")}`;
/** The real shape of a recording, so every voice looks different. */
async function shape(data) { const sound = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(data), x = sound.getChannelData(0), n = Math.floor(x.length / BARS), out = []; for (let i = 0; i < BARS; i++) { let m = 0; for (let k = i * n; k < (i + 1) * n; k += 8) m = Math.max(m, Math.abs(x[k])); out.push(m); } const top = Math.max(...out, 0.02); return { bars: out.map((v) => v / top), seconds: sound.duration }; }
const wave = () => { const w = el("span.wave", { "aria-hidden": "true" }); for (let i = 0; i < BARS; i++) w.append(el("i")); return w; };
const heights = (w, bars) => bars.forEach((v, i) => { w.children[i].style.height = `${Math.round(14 + v * 86)}%`; });

/** One player for the whole page, so two voices never talk over each other. */
const player = new Audio(); let now = null;
const halt = () => { player.pause(); now?.show(false, 0); now = null; }; player.onended = halt; player.ontimeupdate = () => now && player.duration && now.show(true, player.currentTime / player.duration);
async function play(src, by) { if (now === by) return halt(); halt(); now = by; by.show(true, 0); player.src = src; try { await player.play(); } catch { if (now === by) halt(); } }
/** A voice you can play: a button, its wave and its length. */
function voice(src, name, onplay) {
  const w = wave(), time = el("span.time"), face = el("span.face"), b = el("button.play", { type: "button", "aria-label": `${t("play")}: ${name}`, onclick: () => { onplay?.(); play(src, me); } }, face, w, time), me = { b, show(on, part) { face.replaceChildren(icon(on ? "pause" : "play")); b.classList.toggle("now", on); [...w.children].forEach((x, i) => x.classList.toggle("done", on && i / BARS < part)); } }; me.show(false, 0);
  me.load = async () => { me.load = () => {}; try { const s = await shape(await (await fetch(src)).arrayBuffer()); heights(w, s.bars); time.textContent = clock(s.seconds); } catch { /* the plain bars stay, and it still plays */ } }; return me;
}

function home() {
  const mine = store.get("stories", []), url = el("input", { type: "text", inputMode: "url", placeholder: t("link"), autocomplete: "off", autocapitalize: "off", spellcheck: false, "aria-label": t("link") }), extra = el("div.stack"), open = el("button.go", { type: "submit" }, t("go"));
  const form = el("form", { onsubmit: async (e) => { e.preventDefault(); if (open.disabled) return; const area = extra.querySelector("textarea"), body = area?.value.trim() ? { text: area.value } : { url: url.value }; open.disabled = true; open.textContent = t("opening"); say();
    try { const s = await during(api("/api/stories", { method: "POST", body: JSON.stringify(body) })); store.set("stories", [{ id: s.id, key: s.key, title: s.title }, ...store.get("stories", [])]); go(`/s/${s.id}`); }
    catch (x) { open.disabled = false; open.textContent = t("go"); if (x.code !== "no_story") return tell(x); if (!area) { const a = el("textarea", { "aria-label": t("text") }); extra.replaceChildren(el("p", {}, t("paste")), a); a.focus(); } else tell(x); } } }, url, extra, open);
  url.addEventListener("paste", () => setTimeout(() => { if (/^https?:\/\/\S+\.\S+$/.test(url.value.trim())) form.requestSubmit(); })); // pasting the link is enough
  const demo = el("a.demo", { href: `/s/${SAMPLE}`, "aria-label": t("tryit"), onclick: (e) => { e.preventDefault(); go(`/s/${SAMPLE}`); } }, el("p", {}, "One dollar and eighty-seven cents. That was all."), bubble("Meena", [3, 6, 9, 5, 8, 10, 7, 4, 8, 9, 6, 3, 5, 8, 10, 6]), bubble(t("you"), [4, 8, 6, 9, 10, 5, 7, 3, 6, 8], true), el("p", {}, "And sixty cents of it was in pennies."));
  show(el("div.stack", {}, el("h1", {}, t("h1")), el("p.lead", {}, t("sub"))), form, mine.length > 0 && el("section.stack", {}, el("h2", {}, t("yours")), el("ul.list", {}, mine.map((s) => el("li", {}, link("", `/s/${s.id}`, s.title))))), demo, link(".alt", `/s/${SAMPLE}`, t("tryit")));
}
const bubble = (name, bars, mine) => { const w = el("span.wave"); bars.forEach((v) => { const i = el("i"); i.style.height = `${v * 10}%`; w.append(i); }); return el(`div.note${mine ? ".mine" : ""}`, { "aria-hidden": "true" }, el("span.who", {}, name), el("span.play", {}, el("span.face", {}, icon("play")), w)); };

async function story(id) {
  const s = await during(api(`/api/stories/${id}`)); s.lines = s.pages.flatMap((p) => p.lines); s.parts = s.pages.flatMap((p) => p.parts.map((n) => n + p.start)); const mine = store.get("stories", []).find((x) => x.id === id), names = [...new Set(s.notes.map((n) => n.name))].join(", "), been = store.get("place", {})[id] > 0;
  if (mine || !s.notes.length) return reading(id, s, mine);
  show(el("div.corners.stack", {}, el("h1", {}, s.title), el("p.lead", {}, t(s.notes.length === 1 ? "waiting1" : "waiting", { x: s.notes.length, n: names })), el("p", {}, t("hear"))), button(".go", t(been ? "go2" : "start"), async () => reading(id, s, mine, true)), s.sample && el("p.soft", {}, t("samplenote")));
}

function reading(id, s, mine, aloud = false) {
  const keys = store.get("notes", {}), heard = new Set(store.get("heard", [])), slots = [], lines = [], texts = [], boxes = new Map(); let sheet = null, inLang = "", closeSheet = () => {}, alive = true;
  if (aloud) { player.src = "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA=="; player.play().catch(() => {}); } // this tap lets later voices start by themselves
  const known = (n) => { if (heard.has(n.id)) return; heard.add(n.id); store.set("heard", [...new Set([...store.get("heard", []), n.id])].slice(-2000)); boxes.get(n.id)?.classList.remove("fresh"); count(); };

  function note(n) {
    const src = `/api/notes/${n.id}/sound`, own = keys[n.id], v = voice(src, n.name, () => known(n)), out = el("div.stack", { "aria-live": "polite" });
    const box = el(`div.note${own ? ".mine" : ""}${own || heard.has(n.id) ? "" : ".fresh"}`, {}, el("span.who", {}, own ? t("you") : n.name), v.b, el("div.acts", {}, !s.sample && button(".quiet", t("reply"), async () => record(n.line)), button(".quiet", t("what"), async (x) => { x.textContent = t("understanding"); const to = inLang || (lang === "ta" ? "ta-IN" : "en-IN"); try { const r = await api(`/api/notes/${n.id}/translation?to=${to}`, { method: "POST" }), said = voice(`/api/notes/${n.id}/translation-sound?to=${to}`, "Sarvam"); if (!r.same) said.load(); out.replaceChildren(...real([el("p.words", { lang: to }, r.text), !r.same && said.b, !r.same && el("p.soft.small", {}, t("notvoice", { n: n.name }))])); } finally { x.textContent = t("what"); } }),
      (own ?? mine?.key) && !s.sample && twice(t("del"), async () => { await api(`/api/notes/${n.id}`, { method: "DELETE", headers: { "x-key": own ?? mine.key } }); if (now === v) halt(); gone(n); say(t("deleted")); })), out);
    box.reach = () => { v.load(); }; box.arrive = () => { if (own || heard.has(n.id) || now || sheet || !aloud) return; known(n); play(src, v); }; boxes.set(n.id, box); soon.observe(box); watch.observe(box); return box;
  }
  const gone = (n) => { boxes.get(n.id)?.remove(); boxes.delete(n.id); s.notes = s.notes.filter((x) => x.id !== n.id); count(); };
  const put = (n) => { if (slots[n.line] && !boxes.has(n.id)) slots[n.line].append(note(n)); };
  const soon = new IntersectionObserver((seen) => seen.filter((x) => x.isIntersecting).forEach((x) => x.target.reach?.()), { rootMargin: "400px 0px" });
  // A voice starts when its line reaches the middle of the screen.
  const watch = new IntersectionObserver((seen) => seen.filter((x) => x.isIntersecting).forEach((x) => x.target.arrive?.()), { rootMargin: "-35% 0px -35% 0px" });

  function record(i) {
    if (s.sample) return; closeSheet(); halt(); let recorder, stream, ears, timer, blob, url, over = false; const left = el("p.left", {}, t("tapmic")), live = wave(), take = el("div"), saved = store.get("name", ""), name = el("input", { maxLength: 40, value: saved, autocomplete: "given-name" }), who = el("label.field", { hidden: true }, t("name"), name); live.classList.add("live");
    const quiet = () => { clearInterval(timer); ears?.close().catch(() => {}); ears = null; stream?.getTracks().forEach((x) => x.stop()); stream = null; };
    const look = (on, text) => { rec.replaceChildren(icon(on ? "stop" : "mic"), el("span", {}, text)); rec.classList.toggle("on", on); };
    const rec = button(".rec", "", async () => {
      if (recorder?.state === "recording") return recorder.stop();
      say(); try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { throw fail("mic"); } if (over) return quiet();
      const type = ["audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((x) => MediaRecorder.isTypeSupported(x)), parts = [], began = Date.now(); recorder = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 48_000 }); recorder.ondataavailable = (e) => e.data.size && parts.push(e.data); // the first kind plays on every phone, iPhones too
      recorder.onstop = () => { quiet(); live.hidden = true; if (over) return; if (Date.now() - began < 1000) { look(false, t("record")); left.textContent = t("tapmic"); return tell(fail("short")); } look(false, t("again")); left.hidden = true; blob = new Blob(parts, { type: recorder.mimeType.split(";")[0] }); URL.revokeObjectURL(url); url = URL.createObjectURL(blob); const v = voice(url, t("you")); v.load(); take.replaceChildren(v.b); keep.hidden = false; who.hidden = !!saved; };
      try { ears = new AudioContext(); const a = ears.createAnalyser(), d = new Float32Array(1024); a.fftSize = 1024; ears.createMediaStreamSource(stream).connect(a); ears.level = () => { a.getFloatTimeDomainData(d); return Math.min(1, Math.max(...d.map(Math.abs)) * 2.5); }; } catch { ears = null; }
      halt(); recorder.start(); take.replaceChildren(); keep.hidden = who.hidden = true; live.hidden = left.hidden = false; left.textContent = LIMIT; look(true, t("stop")); const levels = Array(BARS).fill(0);
      timer = setInterval(() => { const x = LIMIT - Math.floor((Date.now() - began) / 1000); left.textContent = Math.max(0, x); levels.shift(); levels.push(ears?.level?.() ?? 0.3); heights(live, levels); if (x <= 0 && recorder.state === "recording") recorder.stop(); }, 90);
    }), keep = button(".go", t("keep"), async () => { const by = name.value.trim(); if (!by) return name.focus(); keep.textContent = t("saving"); try { const n = await during(api(`/api/stories/${id}/notes?${new URLSearchParams({ line: i, name: by })}`, { method: "POST", headers: { "content-type": blob.type }, body: blob })); store.set("name", by); keys[n.id] = n.key; store.set("notes", { ...store.get("notes", {}), [n.id]: n.key }); s.notes.push(n); put(n); closeSheet(); tip.hidden = true; count(); say(t("kept")); setTimeout(() => $("say").textContent === t("kept") && say(), 2500); boxes.get(n.id).scrollIntoView({ block: "center", behavior: "smooth" }); } finally { keep.textContent = t("keep"); } }); keep.hidden = live.hidden = true; look(false, t("record"));
    const back = el("div.back", { onclick: () => closeSheet() }); sheet = el("div.sheet", { role: "dialog", "aria-modal": "true", "aria-label": t("record"), onkeydown: (e) => e.key === "Escape" && closeSheet() }, el("div", {}, el("p.quote", {}, texts[i].textContent), live, take, left, rec, who, keep, el("p.soft.small", {}, t("who")), button(".quiet", t("close"), async () => closeSheet()))); lines[i].classList.add("on"); main.append(back, sheet); rec.focus({ preventScroll: true });
    closeSheet = () => { over = true; if (recorder?.state === "recording") recorder.stop(); quiet(); halt(); URL.revokeObjectURL(url); sheet?.remove(); back.remove(); sheet = null; lines[i].classList.remove("on"); lines[i].focus({ preventScroll: true }); closeSheet = () => {}; };
  }

  const heads = new Set(s.pages.map((p) => p.start)), draw = (text, i) => {
    texts[i] = el("span", {}, text); lines[i] = el(`p.line${heads.has(i) && text.length < 90 && !/[.!?…”"]$/.test(text) ? ".chapter" : ""}`, s.sample ? {} : { tabIndex: 0, role: "button", onclick: () => { if (!String(getSelection())) record(i); }, onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); record(i); } } }, texts[i], !s.sample && icon("mic")); lines[i].dataset.line = i; slots[i] = el("div.thread"); placed.observe(lines[i]); return [lines[i], slots[i]];
  };
  // Remembers the line at the top of the screen, to come back to.
  let ready = false; const save = (i) => ready && store.set("place", { ...store.get("place", {}), [id]: i }), placed = new IntersectionObserver((seen) => { const x = seen.find((y) => y.isIntersecting); if (x) { save(+x.target.dataset.line); bar.style.setProperty("--read", `${(100 * x.target.dataset.line) / Math.max(1, lines.length - 1)}%`); } }, { rootMargin: "-15% 0px -75% 0px" });
  const body = el("div.story", { lang: s.language }, s.lines.map(draw));

  // A translation is made part by part, only as far as someone reads.
  const nearby = new IntersectionObserver((seen) => seen.filter((x) => x.isIntersecting).forEach((x) => part(s.parts.findLast((p) => p <= +x.target.dataset.line))), { rootMargin: "600px 0px" }), done = new Set();
  async function part(p) { if (!inLang || done.has(p)) return; done.add(p); const to = inLang, end = s.parts.find((x) => x > p) ?? s.lines.length; for (let i = p; i < end; i++) lines[i].classList.add("busy"); try { const r = await api(`/api/stories/${id}/translation?to=${to}&part=${p}`, { method: "POST" }); if (alive && to === inLang) r.lines.forEach((x, k) => { texts[r.from + k].textContent = x; lines[r.from + k].lang = to; }); } catch (e) { if (alive && to === inLang) { done.delete(p); tell(e); } } finally { if (to === inLang) for (let i = p; i < end; i++) lines[i].classList.remove("busy"); } }
  const pick = el("select", { "aria-label": t("readin"), onchange: () => { inLang = pick.value; done.clear(); nearby.disconnect(); s.lines.forEach((x, i) => { texts[i].textContent = x; lines[i].lang = s.language; lines[i].classList.remove("busy"); }); if (inLang) lines.forEach((l) => nearby.observe(l)); } }, el("option", { value: "" }, t("original")), LANGUAGES.filter(([v]) => v !== s.language).map(([v, n]) => el("option", { value: v }, n)));
  const SIZES = [17, 20, 23, 27]; let size = store.get("size", 1); const grow = (d) => { size = Math.max(0, Math.min(SIZES.length - 1, size + d)); store.set("size", size); body.style.fontSize = `${SIZES[size]}px`; less.disabled = size === 0; plus.disabled = size === SIZES.length - 1; }, less = el("button.size.less", { type: "button", "aria-label": `${t("size")} −`, onclick: () => grow(-1) }, "A"), plus = el("button.size", { type: "button", "aria-label": `${t("size")} +`, onclick: () => grow(1) }, "A"); grow(0);

  // The bar: how far you are, and the next voice you haven't heard.
  const next = el("button.next", { type: "button", hidden: true, onclick: () => { const box = body.querySelector(".fresh"); if (box) box.scrollIntoView({ block: "center", behavior: "smooth" }); } }), bar = el("div.top", {}, el("span.name", {}, s.title), next);
  function count() { const n = s.notes.filter((x) => !keys[x.id] && !heard.has(x.id)).length; next.hidden = !n; next.textContent = n === 1 ? t("newv1") : t("newv", { x: n }); send.hidden = s.sample || !s.notes.length; }
  const url = `${location.origin}/s/${id}`, send = button(".go", t("send"), async () => { if (navigator.share && matchMedia("(pointer:coarse)").matches) return navigator.share({ title: s.title, text: t("sharetext", { x: s.title }), url }).catch(() => {}); await navigator.clipboard.writeText(`${t("sharetext", { x: s.title })}\n${url}`); say(t("copied")); }), tip = el("p.tip", {}, icon("mic"), t("tap")); tip.hidden = s.sample || s.notes.length > 0;
  s.notes.forEach(put); count();

  // The other parts come in by themselves: a short book at once, a long one as someone reads towards its end.
  const end = el("h2.end", {}, t("end")), rest = el("p.soft", { role: "status" }), SHORT = 15; let busy = false, near = false, misses = 0; const status = () => { end.hidden = s.left > 0; rest.hidden = !s.left; rest.textContent = `${t("more")} ${s.left > 1 ? t("left", { x: s.left }) : ""}`; }; status();
  async function bring() {
    if (busy) return; busy = true;
    while (alive && s.left && (s.left <= SHORT || near)) {
      let r; try { r = await api(`/api/stories/${id}/more`, { method: "POST" }); } catch (e) { if (!alive) return; if (++misses > 4) { tell(e); break; } await new Promise((ok) => setTimeout(ok, e.code === "too_fast" ? 15_000 : 4000)); continue; } if (!alive) return;
      if (r.again) { const f = await api(`/api/stories/${id}`).catch(() => null); if (!alive) return; const p = f?.pages.find((x) => x.start === s.lines.length); if (p) r = { ...p, parts: p.parts.map((n) => n + p.start), left: f.left }; else if (++misses > 4) break; }
      if (r.missed) body.append(el("p.soft", {}, t("missed"))); if (r.lines && r.start === s.lines.length) { heads.add(r.start); s.lines.push(...r.lines); s.parts.push(...r.parts); body.append(...r.lines.flatMap((x, k) => draw(x, r.start + k))); if (inLang) lines.slice(r.start).forEach((l) => nearby.observe(l)); s.notes.forEach(put); misses = 0; } s.left = r.left; status();
      if (s.left > SHORT) { ahead.unobserve(rest); near = false; ahead.observe(rest); await new Promise((ok) => setTimeout(ok, 600)); }
    } busy = false;
  }
  const ahead = new IntersectionObserver((seen) => { near = seen.at(-1).isIntersecting; if (near) bring(); }, { rootMargin: "0px 0px 2500px 0px" });
  // Answers arrive while the page is open.
  const check = async () => { if (!alive || document.hidden || s.sample) return; let r; try { r = await api(`/api/stories/${id}/notes`); } catch { return; } if (!alive) return; const ids = new Set(r.notes.map((n) => n.id)); s.notes.filter((n) => !ids.has(n.id)).forEach(gone); const fresh = r.notes.filter((n) => !s.notes.some((x) => x.id === n.id)); fresh.forEach((n) => { s.notes.push(n); put(n); }); if (fresh.length) { count(); tip.hidden = true; const n = fresh.at(-1); if (!sheet) { say(t("came", { n: n.name })); $("say").append(" ", el("button.quiet", { type: "button", onclick: () => { say(); boxes.get(n.id)?.scrollIntoView({ block: "center", behavior: "smooth" }); } }, t("see"))); } } }, every = setInterval(check, 15_000); document.addEventListener("visibilitychange", check);

  const big = el("h1", {}, s.title), titled = new IntersectionObserver((seen) => bar.classList.toggle("past", !seen.at(-1).isIntersecting), { rootMargin: "-52px 0px 0px 0px" }); titled.observe(big); // the small title takes over once the big one is gone
  show(bar, big, el("div.tools", {}, el("label", {}, t("readin"), pick), el("span.sizes", {}, less, plus)), tip, body, rest, end, el("div.foot", {}, s.sample ? link(".go", "/", t("yourown")) : send), s.url && el("p.soft", {}, el("a", { href: s.url, rel: "noopener noreferrer", target: "_blank" }, t("from", { x: new URL(s.url).hostname.replace(/^www\./, "") }))), mine && twice(t("delstory"), async () => { await api(`/api/stories/${id}`, { method: "DELETE", headers: { "x-key": mine.key } }); store.set("stories", store.get("stories", []).filter((x) => x.id !== id)); go("/"); say(t("deleted")); }));
  main.classList.add("book"); const place = store.get("place", {})[id]; if (place > 2 && lines[place]) lines[place].scrollIntoView({ block: "start" }); setTimeout(() => { ready = true; }, 400); ahead.observe(rest); setTimeout(bring);
  cleanup = () => { alive = false; closeSheet(); halt(); clearInterval(every); document.removeEventListener("visibilitychange", check); for (const o of [soon, watch, placed, nearby, ahead, titled]) o.disconnect(); main.classList.remove("book"); };
}

function route() {
  document.documentElement.lang = lang; $("lang").textContent = t("other"); visit++; const m = location.pathname.match(/^\/s\/([\w-]{4,40})\/?$/);
  Promise.resolve().then(m ? () => story(m[1]) : home).catch((x) => { if (x.code === "moved") return; show(el("h1", {}, WORDS[lang].e[x.code] ?? WORDS[lang].e.other), link(".alt", "/", t("yourown"))); if (!x.code) console.error(x); });
}
$("home").addEventListener("click", (e) => { e.preventDefault(); go("/"); }); $("lang").addEventListener("click", () => { lang = lang === "en" ? "ta" : "en"; store.set("lang", lang); route(); }); addEventListener("popstate", route); route();
