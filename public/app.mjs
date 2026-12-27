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
const icon = (playing) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path"); s.setAttribute("viewBox", "0 0 16 16"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", playing ? "M2 1h4v14H2zM10 1h4v14h-4z" : "M3 1l11 7-11 7z"); s.append(p); return s; };

function home() {
  const mine = store.get("stories", []), url = el("input", { type: "text", inputMode: "url", placeholder: t("link"), autocomplete: "off", autocapitalize: "off", spellcheck: false, "aria-label": t("link") }), extra = el("div.stack"), open = el("button.go", { type: "submit" }, t("go"));
  const form = el("form", { onsubmit: async (e) => { e.preventDefault(); if (open.disabled) return; const area = extra.querySelector("textarea"), body = area?.value.trim() ? { text: area.value } : { url: url.value }; open.disabled = true; open.textContent = t("opening"); say();
    try { const s = await during(api("/api/stories", { method: "POST", body: JSON.stringify(body) })); store.set("stories", [{ id: s.id, key: s.key, title: s.title }, ...store.get("stories", [])]); go(`/s/${s.id}`); }
    catch (x) { open.disabled = false; open.textContent = t("go"); if (x.code !== "no_story") return tell(x); if (!area) { const a = el("textarea", { "aria-label": t("text") }); extra.replaceChildren(el("p", {}, t("paste")), a); a.focus(); } else tell(x); } } }, url, extra, open);
  url.addEventListener("paste", () => setTimeout(() => { if (/^https?:\/\/\S+\.\S+$/.test(url.value.trim())) form.requestSubmit(); })); // pasting the link is enough
  show(el("div.corners.stack", {}, el("h1", {}, t("h1")), el("p", {}, t("sub"))), form, link(".alt", `/s/${SAMPLE}`, t("tryit")), mine.length > 0 && el("section.stack", {}, el("h2", {}, t("yours")), el("ul.list", {}, mine.map((s) => el("li", {}, link("", `/s/${s.id}`, s.title))))));
}

async function story(id) {
  const s = await during(api(`/api/stories/${id}`)); s.lines = s.pages.flatMap((p) => p.lines); s.parts = s.pages.flatMap((p) => p.parts.map((n) => n + p.start)); const mine = store.get("stories", []).find((x) => x.id === id), names = [...new Set(s.notes.map((n) => n.name))].join(", ");
  if (mine || !s.notes.length) return reading(id, s, mine);
  show(el("div.corners.stack", {}, el("h1", {}, s.title), el("p", {}, t(s.notes.length === 1 ? "waiting1" : "waiting", { x: s.notes.length, n: names })), el("p", {}, t("hear"))), button(".go", t("start"), async () => reading(id, s, mine, true)), s.sample && el("p.soft", {}, t("samplenote")));
}

function reading(id, s, mine, aloud = false) {
  const player = new Audio(), heard = new Set(), keys = store.get("notes", {}), slots = [], lines = []; let now = null, sheet = null, inLang = "", closeSheet = () => {};
  const face = (b, on, name) => { b.classList.toggle("now", on); b.replaceChildren(icon(on), name); };
  const halt = () => { player.pause(); if (now) face(now.b, false, now.name); now = null; };
  const play = async (src, b, name) => { if (now?.b === b) return halt(); halt(); now = { b, name }; face(b, true, name); player.src = src; try { await player.play(); } catch { if (now?.b === b) halt(); } };
  player.onended = halt;
  if (aloud) { player.src = "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA=="; player.play().catch(() => {}); } // this tap lets later voices start by themselves

  function note(n) {
    const src = `/api/notes/${n.id}/sound`, b = el("button.play", { type: "button", "aria-label": n.name, onclick: () => { heard.add(n.id); play(src, b, n.name); } }), out = el("div.stack", { "aria-live": "polite" }), own = keys[n.id] ?? mine?.key; face(b, false, n.name);
    const box = el("div.note", {}, el("div.top", {}, b, button(".quiet", t("what"), async (x) => { x.textContent = t("understanding"); const to = inLang || (lang === "ta" ? "ta-IN" : "en-IN"); try { const r = await api(`/api/notes/${n.id}/translation?to=${to}`, { method: "POST" }), v = el("button.play", { type: "button", onclick: () => play(`/api/notes/${n.id}/translation-sound?to=${to}`, v, "Sarvam") }); face(v, false, "Sarvam"); out.replaceChildren(...real([el("p.words", { lang: to }, r.text), !r.same && v, !r.same && el("p.soft.small", {}, t("notvoice", { n: n.name }))])); } finally { x.textContent = t("what"); } }),
      !s.sample && button(".quiet", t("reply"), async () => record(n.line)), own && !s.sample && twice(t("del"), async () => { await api(`/api/notes/${n.id}`, { method: "DELETE", headers: { "x-key": own } }); if (now?.b === b) halt(); box.remove(); s.notes = s.notes.filter((x) => x !== n); say(t("deleted")); })), out);
    box.reach = () => { if (heard.has(n.id) || now || sheet) return; heard.add(n.id); play(src, b, n.name); }; if (aloud) watch.observe(box); return box;
  }
  // A voice starts when its line reaches the middle of the screen.
  const watch = new IntersectionObserver((seen) => seen.filter((x) => x.isIntersecting).forEach((x) => x.target.reach?.()), { rootMargin: "-35% 0px -35% 0px" });

  function record(i) {
    if (s.sample) return; closeSheet(); halt(); let recorder, stream, timer, blob, url, gone = false; const left = el("p.left", { hidden: true }), audio = el("audio", { controls: true, hidden: true }), saved = store.get("name", ""), name = el("input", { maxLength: 40, value: saved, autocomplete: "given-name" }), who = el("label.field", { hidden: true }, t("name"), name);
    const quiet = () => { clearInterval(timer); stream?.getTracks().forEach((x) => x.stop()); stream = null; };
    const rec = button(".go.rec", t("record"), async () => {
      if (recorder?.state === "recording") return recorder.stop();
      say(); try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { throw fail("mic"); } if (gone) return quiet();
      const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((x) => MediaRecorder.isTypeSupported(x)), parts = [], began = Date.now(); recorder = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 48_000 }); recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
      recorder.onstop = () => { quiet(); left.hidden = true; rec.classList.remove("on"); if (gone) return; if (Date.now() - began < 1000) { rec.textContent = t("record"); return tell(fail("short")); } rec.textContent = t("again"); blob = new Blob(parts, { type: recorder.mimeType.split(";")[0] }); URL.revokeObjectURL(url); audio.src = url = URL.createObjectURL(blob); audio.hidden = keep.hidden = false; who.hidden = !!saved; };
      recorder.start(); audio.pause(); audio.hidden = keep.hidden = who.hidden = true; left.hidden = false; left.textContent = LIMIT; rec.classList.add("on"); rec.textContent = t("stop");
      timer = setInterval(() => { const x = LIMIT - Math.floor((Date.now() - began) / 1000); left.textContent = Math.max(0, x); if (x <= 0 && recorder.state === "recording") recorder.stop(); }, 200);
    }), keep = button(".go", t("keep"), async () => { const by = name.value.trim(); if (!by) return name.focus(); keep.textContent = t("saving"); try { const n = await during(api(`/api/stories/${id}/notes?${new URLSearchParams({ line: i, name: by })}`, { method: "POST", headers: { "content-type": blob.type }, body: blob })); store.set("name", by); keys[n.id] = n.key; store.set("notes", { ...store.get("notes", {}), [n.id]: n.key }); s.notes.push(n); heard.add(n.id); slots[i].append(note(n)); closeSheet(); send.hidden = false; tip.hidden = true; say(t("kept")); setTimeout(() => $("say").textContent === t("kept") && say(), 3000); } finally { keep.textContent = t("keep"); } }); keep.hidden = true;
    sheet = el("div.sheet", { role: "dialog", "aria-label": t("record") }, el("div", {}, el("p.quote", {}, lines[i].textContent), left, rec, audio, who, keep, el("p.soft.small", {}, t("who")), button(".quiet", t("close"), async () => closeSheet()))); lines[i].classList.add("on"); main.append(sheet); rec.focus({ preventScroll: true });
    closeSheet = () => { gone = true; if (recorder?.state === "recording") recorder.stop(); quiet(); audio.pause(); sheet?.remove(); sheet = null; lines[i].classList.remove("on"); closeSheet = () => {}; };
  }

  const draw = (text, i) => { lines[i] = el("p.line", s.sample ? {} : { tabIndex: 0, role: "button", onclick: () => { if (!String(getSelection())) record(i); }, onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); record(i); } } }, text); slots[i] = el("div"); return [lines[i], slots[i]]; }, body = el("div.story", { lang: s.language }, s.lines.map(draw));
  s.notes.forEach((n) => slots[n.line].append(note(n)));
  // A translation is made part by part, only as far as someone reads.
  const nearby = new IntersectionObserver((seen) => seen.filter((x) => x.isIntersecting).forEach((x) => part(+x.target.dataset.part)), { rootMargin: "600px 0px" }), done = new Set();
  async function part(p) { if (!inLang || done.has(p)) return; done.add(p); const to = inLang, end = s.parts.find((x) => x > p) ?? s.lines.length; for (let i = p; i < end; i++) lines[i].classList.add("busy"); try { const r = await during(api(`/api/stories/${id}/translation?to=${to}&part=${p}`, { method: "POST" })); if (to === inLang) r.lines.forEach((x, k) => { lines[r.from + k].textContent = x; lines[r.from + k].lang = to; }); } catch (e) { if (to === inLang) { done.delete(p); tell(e); } } finally { if (to === inLang) for (let i = p; i < end; i++) lines[i].classList.remove("busy"); } }
  s.parts.forEach((at) => { lines[at].dataset.part = at; });
  const pick = el("select", { "aria-label": t("readin"), onchange: () => { inLang = pick.value; done.clear(); nearby.disconnect(); s.lines.forEach((x, i) => { lines[i].textContent = x; lines[i].lang = s.language; lines[i].classList.remove("busy"); }); if (inLang) s.parts.forEach((at) => nearby.observe(lines[at])); } }, el("option", { value: "" }, t("original")), LANGUAGES.filter(([v]) => v !== s.language).map(([v, n]) => el("option", { value: v }, n)));
  const url = `${location.origin}/s/${id}`, send = button(".go.send", t("send"), async () => { if (navigator.share && matchMedia("(pointer:coarse)").matches) return navigator.share({ title: s.title, url }).catch(() => {}); await navigator.clipboard.writeText(url); say(t("copied")); }), tip = el("p.tip", {}, t("tap")); send.hidden = s.sample || !s.notes.length; tip.hidden = s.sample || s.notes.length > 0;
  // The other parts come in by themselves: a short book at once, a long one as someone reads towards its end.
  const end = el("h2", {}, t("end")), rest = el("p.soft", { role: "status" }), SHORT = 15; let busy = false, near = false, alive = true, misses = 0; const status = () => { end.hidden = s.left > 0; rest.hidden = !s.left; rest.textContent = `${t("more")} ${s.left > 1 ? t("left", { x: s.left }) : ""}`; }; status();
  async function bring() {
    if (busy) return; busy = true;
    while (alive && s.left && (s.left <= SHORT || near)) {
      let r; try { r = await api(`/api/stories/${id}/more`, { method: "POST" }); } catch (e) { if (!alive) return; if (++misses > 4) { tell(e); break; } await new Promise((ok) => setTimeout(ok, e.code === "too_fast" ? 15_000 : 4000)); continue; } if (!alive) return;
      if (r.again) { const f = await api(`/api/stories/${id}`).catch(() => null); if (!alive) return; const p = f?.pages.find((x) => x.start === s.lines.length); if (p) r = { ...p, parts: p.parts.map((n) => n + p.start), left: f.left }; else if (++misses > 4) break; }
      if (r.missed) body.append(el("p.soft", {}, t("missed"))); if (r.lines && r.start === s.lines.length) { s.lines.push(...r.lines); s.parts.push(...r.parts); body.append(...r.lines.flatMap((x, k) => draw(x, r.start + k))); r.parts.forEach((at) => { lines[at].dataset.part = at; if (inLang) nearby.observe(lines[at]); }); misses = 0; } s.left = r.left; status();
      if (s.left > SHORT) { ahead.unobserve(rest); near = false; ahead.observe(rest); await new Promise((ok) => setTimeout(ok, 600)); }
    } busy = false;
  }
  const ahead = new IntersectionObserver((seen) => { near = seen.at(-1).isIntersecting; if (near) bring(); }, { rootMargin: "0px 0px 2500px 0px" }); ahead.observe(rest); setTimeout(bring);
  show(el("h1", {}, s.title), el("div.bar", {}, el("label.bar", {}, t("readin"), pick)), tip, body, rest, end, s.url && el("p.soft", {}, el("a", { href: s.url, rel: "noopener noreferrer", target: "_blank" }, t("from", { x: new URL(s.url).hostname.replace(/^www\./, "") }))), s.sample ? link(".go", "/", t("yourown")) : send, mine && twice(t("delstory"), async () => { await api(`/api/stories/${id}`, { method: "DELETE", headers: { "x-key": mine.key } }); store.set("stories", store.get("stories", []).filter((x) => x.id !== id)); go("/"); say(t("deleted")); }));
  cleanup = () => { closeSheet(); halt(); watch.disconnect(); nearby.disconnect(); ahead.disconnect(); alive = false; };
}

function route() {
  document.documentElement.lang = lang; $("lang").textContent = t("other"); visit++; const m = location.pathname.match(/^\/s\/([\w-]{4,40})\/?$/);
  Promise.resolve().then(m ? () => story(m[1]) : home).catch((x) => { if (x.code === "moved") return; show(el("h1", {}, WORDS[lang].e[x.code] ?? WORDS[lang].e.other), link(".alt", "/", t("yourown"))); if (!x.code) console.error(x); });
}
$("home").addEventListener("click", (e) => { e.preventDefault(); go("/"); }); $("lang").addEventListener("click", () => { lang = lang === "en" ? "ta" : "en"; store.set("lang", lang); route(); }); addEventListener("popstate", route); route();
