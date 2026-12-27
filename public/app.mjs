import { LANGUAGES, WORDS } from "/words.mjs"; import qrcode from "/qrcode.mjs";
const SAMPLE = "alice-sample", LIMIT = 30, main = document.getElementById("main"), say = (t = "") => (document.getElementById("say").textContent = t);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window: the page still works */ } } };
let lang = store.get("lang", navigator.language?.startsWith("ta") ? "ta" : "en"), cleanup = () => {}, visit = 0;
const t = (k, v = {}) => WORDS[lang][k].replace(/\{(\w)\}/g, (_, x) => v[x] ?? ""), oops = (e) => WORDS[lang].e[e.code] ?? WORDS[lang].e.other, fail = (code) => Object.assign(new Error(code), { code });

const tell = (e) => e.code !== "moved" && say(oops(e));
/** Builds an element. Text always goes in as text, so a name can never become code. */
function el(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split("."), n = document.createElement(name); if (cls.length) n.className = cls.join(" ");
  for (const [k, v] of Object.entries(props)) if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else if (k in n && k !== "list") n[k] = v; else n.setAttribute(k, v);
  n.append(...kids.filter((k) => k != null && k !== false)); return n;
}
const show = (...kids) => { visit++; cleanup(); cleanup = () => {}; say(); main.className = ""; main.replaceChildren(...kids.filter((k) => k != null && k !== false)); scrollTo(0, 0); main.focus({ preventScroll: true }); };
async function api(path, options = {}) { let r; try { r = await fetch(path, options); } catch { throw fail("offline"); } const d = await r.json().catch(() => ({})); if (!r.ok) throw fail(d.error ?? "other"); return d; }
/** Runs one action at a time from a button, and says what went wrong. */
const act = (run) => async (e) => { const b = e.currentTarget; if (b.classList.contains("busy")) return; b.classList.add("busy"); try { await run(b); } catch (x) { if (!x.code) console.error(x); tell(x); } finally { b.classList.remove("busy"); } };
const go = (path) => { history.pushState(null, "", path); route(); };
const link = (cls, path, text) => el(`a${cls}`, { href: path, onclick: (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go(path); } }, text);
const languages = (value) => LANGUAGES.map(([v, n]) => el("option", { value: v, selected: v === value }, n));
const twice = (label, run) => { let armed = false; return el("button.quiet", { type: "button", onclick: act(async () => { if (!armed) { armed = true; say(t("sure")); return; } await run(); }) }, label); };

function home() {
  const mine = store.get("books", []);
  show(el("div.corners.cover", {}, el("h1", {}, t("h1")), el("p", {}, t("sub"))), link(".go", "/new", t("start")), link(".alt", "/try", t("tryit")),
    mine.length > 0 && el("section.stack", {}, el("h2", {}, t("yours")), el("ul.list", {}, ...mine.map((b) => el("li", {}, link("", `/b/${b.id}`, b.title))))), el("ol.steps", {}, ...["how1", "how2", "how3"].map((k) => el("li", {}, t(k)))));
}

function start() {
  const title = el("input", { required: true, maxLength: 120, autocomplete: "off" }), name = el("input", { required: true, maxLength: 40, autocomplete: "given-name", value: store.get("name", "") }), language = el("select", {}, ...languages(lang === "ta" ? "ta-IN" : "en-IN")), button = el("button.go", { type: "submit" }, t("make"));
  show(el("h1", {}, t("newh")), el("form", { onsubmit: async (e) => { e.preventDefault(); if (button.disabled) return; button.disabled = true;
    try { const b = await api("/api/books", { method: "POST", body: JSON.stringify({ title: title.value, name: name.value, language: language.value }) }); store.set("name", name.value.trim()); store.set("books", [{ id: b.id, key: b.key, title: title.value.trim() }, ...store.get("books", [])]); go(`/b/${b.id}`); } catch (x) { tell(x); button.disabled = false; } } },
    el("label.field", {}, t("title"), title), el("label.field", {}, t("name"), name), el("label.field", {}, t("blang"), language), button));
}

/** The closed book with a ribbon at each voice. Labels that would touch are left out. */
function edge(numbers) {
  const all = [...new Set(numbers)], top = Math.max(60, all.at(-1) * 1.08), at = (n) => 2 + (n / top) * 95; let last = -20;
  return el("div.edge", { role: "img", "aria-label": all.join(", ") }, el("div.pages"), ...all.flatMap((n) => { const i = el("i"); i.style.left = `${at(n)}%`; if (at(n) - last < 9) return [i]; last = at(n); const b = el("b", {}, String(n)); b.style.left = `${at(n)}%`; return [i, b]; }));
}

async function shrink(file) {
  let b; try { b = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw fail("photo"); }
  const z = Math.min(1, 2000 / Math.max(b.width, b.height)), c = el("canvas", { width: Math.round(b.width * z), height: Math.round(b.height * z) }); c.getContext("2d").drawImage(b, 0, 0, c.width, c.height); b.close?.();
  return new Promise((ok, no) => c.toBlob((x) => (x ? ok(x) : no(fail("photo"))), "image/jpeg", 0.86));
}
const look = async (id, blob) => api(`/api/books/${id}/photo`, { method: "POST", headers: { "content-type": "image/jpeg" }, body: blob });
function camera(id, book, cls = "go", words = "shoot") {
  const text = document.createTextNode(t(words)), input = el("input", { type: "file", accept: "image/*", capture: "environment", onchange: async () => { const f = input.files[0]; if (!f) return; text.data = t("reading"); label.classList.add("busy"); say(); try { result(id, book, await during(shrink(f).then((x) => look(id, x)))); } catch (x) { tell(x); } finally { text.data = t(words); label.classList.remove("busy"); input.value = ""; } } }), label = el(`label.${cls}`, {}, text, input);
  return label;
}

/** Waits for the server, unless the person has already moved to another screen: a late answer must not replace it. */
async function during(work) { const now = visit, d = await work; if (now !== visit) throw fail("moved"); return d; }
async function open(id) {
  const b = await during(api(`/api/books/${id}`)), n = b.numbers.length, mine = store.get("books", []).find((x) => x.id === id);
  show(el("div.stack", {}, el("h1", {}, b.title), el("p.soft", {}, t("from", { x: b.starter }))), n > 0 && edge(b.numbers), el("div", {}, el("h2", {}, n === 0 ? t("none") : n === 1 ? t("one") : t("many", { x: n })), el("p", {}, t(n ? "findhelp" : "nonehelp"))), camera(id, b), el("p.soft", {}, t("photonote")),
    n > 0 && !b.sample && link(".alt", `/b/${id}/card`, t("give")), mine && twice(t("delbook"), async () => { await api(`/api/books/${id}`, { method: "DELETE", headers: { "x-key": mine.key } }); store.set("books", store.get("books", []).filter((x) => x.id !== id)); go("/"); say(t("deleted")); }));
}

function voice(v, first) {
  const audio = el("audio", { controls: true, preload: "auto", src: `/api/voices/${v.open}/sound` }), to = el("select.field", { "aria-label": t("inlang") }, ...languages(store.get("to", lang === "ta" ? "ta-IN" : "en-IN"))), out = el("div.stack", { "aria-live": "polite" }), own = store.get("voices", {})[v.open];
  if (first) audio.play().catch(() => {}); // some phones wait for a tap; the player is right there
  const box = el("div.voice", {}, el("h2", {}, t("left", { n: v.name, x: v.number })), audio, to, el("button.alt", { type: "button", onclick: act(async (b) => { store.set("to", to.value); const l = to.value; b.textContent = t("understanding"); try { const r = await api(`/api/voices/${v.open}/translation?to=${l}`, { method: "POST" });
      out.replaceChildren(...(r.same ? [el("p.soft", {}, t("same")), el("p.words", {}, r.text)] : [el("p.words", { lang: l }, r.text), el("audio", { controls: true, src: `/api/voices/${v.open}/translation-sound?to=${l}` }), el("p.soft", {}, t("notvoice", { n: v.name })), el("details", {}, el("summary", {}, t("said")), el("p.words", {}, r.heard))])); } finally { b.textContent = t("what"); } }) }, t("what")), out,
    own && twice(t("delvoice"), async () => { await api(`/api/voices/${v.open}`, { method: "DELETE", headers: { "x-key": own } }); box.remove(); say(t("deleted")); }));
  return box;
}

function result(id, book, r) {
  const next = r.number && [...book.numbers].sort((a, b) => a - b).find((n) => n > r.number), far = next && next - r.number, where = !book.numbers.length ? null : next ? t(far > 1 ? "nextis" : "nextone", { x: next, n: far }) : r.number ? t("last") : null;
  const back = link(".alt", book.sample ? "/try" : `/b/${id}`, t("back"));
  if (r.voices.length) show(el("div.corners.found", {}, ...r.voices.map((v, i) => voice(v, i === 0))), where && !book.sample && el("p", {}, where), book.sample ? el("p.soft", {}, t("samplenote")) : el("button.go", { type: "button", onclick: () => leave(id, book, r) }, t("add")), book.sample && link(".go", "/new", t("trymore")), back);
  else if (book.sample) show(el("h1", {}, t("nothing")), el("p", {}, t("sampleno")), back);
  else show(el("h1", {}, t("nothing")), where && el("p", {}, where), el("button.go", { type: "button", onclick: () => leave(id, book, r) }, t("here")), camera(id, book, "alt", "another"), back);
}

function leave(id, book, r) {
  const number = el("input", { inputMode: "numeric", pattern: "[0-9]*", maxLength: 4, value: r.number ?? "" }), name = el("input", { maxLength: 40, value: store.get("name", ""), autocomplete: "given-name" }), left = el("p.left", { hidden: true }), audio = el("audio", { controls: true, hidden: true }), keep = el("button.go", { type: "button", hidden: true }, t("keep"));
  let recorder, stream, timer, blob, url, gone = false;
  const quiet = () => { clearInterval(timer); stream?.getTracks().forEach((x) => x.stop()); stream = null; };
  const rec = el("button.go.rec", { type: "button", onclick: act(async () => {
    if (recorder?.state === "recording") return recorder.stop();
    say(); try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { throw fail("mic"); }
    if (gone) return quiet();
    const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((x) => MediaRecorder.isTypeSupported(x)), parts = [], began = Date.now(); recorder = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 48_000 });
    recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
    recorder.onstop = () => { quiet(); left.hidden = true; rec.classList.remove("on"); rec.textContent = t("again"); if (gone) return; if (Date.now() - began < 1000) { rec.textContent = t("record"); return say(oops(fail("short"))); } blob = new Blob(parts, { type: recorder.mimeType.split(";")[0] }); URL.revokeObjectURL(url); audio.src = url = URL.createObjectURL(blob); audio.hidden = keep.hidden = false; };
    recorder.start(); audio.pause(); audio.hidden = keep.hidden = true; left.hidden = false; left.textContent = LIMIT; rec.classList.add("on"); rec.textContent = t("stop");
    timer = setInterval(() => { const s = LIMIT - Math.floor((Date.now() - began) / 1000); left.textContent = Math.max(0, s); if (s <= 0 && recorder.state === "recording") recorder.stop(); }, 200);
  }) }, t("record"));
  keep.addEventListener("click", act(async () => {
    const n = Number(number.value.trim()); if (!Number.isInteger(n) || n < 1) { number.focus(); throw fail("number"); } if (!name.value.trim()) { name.focus(); return; }
    keep.textContent = t("saving"); try { const v = await api(`/api/books/${id}/voices?${new URLSearchParams({ page: r.page, number: n, name: name.value.trim() })}`, { method: "POST", headers: { "content-type": blob.type }, body: blob }); store.set("name", name.value.trim()); store.set("voices", { ...store.get("voices", {}), [v.open]: v.key }); await open(id); say(t("kept", { x: n })); } finally { keep.textContent = t("keep"); } }));
  show(el("h1", {}, t("here")), el("label.field.short", {}, t("number"), number), el("label.field", {}, t("nameh"), name), left, rec, audio, keep, el("p.note", {}, t("who")), el("button.quiet", { type: "button", onclick: () => open(id).catch((x) => tell(x)) }, t("back")));
  cleanup = () => { gone = true; if (recorder?.state === "recording") recorder.stop(); quiet(); };
}

const qr = (text) => { const q = qrcode(0, "M"); q.addData(text); q.make(); return el("img.qr", { src: q.createDataURL(8, 0), alt: "QR code" }); };
async function card(id) {
  const b = await during(api(`/api/books/${id}`)), url = `${location.origin}/b/${id}`;
  show(el("div.corners.card", {}, el("h2", {}, t("cardh")), qr(url), el("p", {}, t("card1")), el("p", {}, t("card2", { x: b.starter }))), el("p.noprint", {}, t("cardhelp")), el("button.go.noprint", { type: "button", onclick: act(async () => { if (navigator.share) return navigator.share({ title: b.title, url }).catch(() => {}); await navigator.clipboard.writeText(url); say(t("copied")); }) }, t("share")), el("button.alt.noprint", { type: "button", onclick: () => print() }, t("print")), el("div.noprint", {}, link(".alt", `/b/${id}`, t("back"))));
}

async function sample() {
  const book = await during(api(`/api/books/${SAMPLE}`)), use = (file) => act(async (b) => { const was = b.textContent; b.textContent = t("reading"); try { result(SAMPLE, book, await during(fetch(file).then((x) => x.blob()).then((x) => look(SAMPLE, x)))); } finally { b.textContent = was; } });
  show(el("div.try", {}, el("img.sheet", { src: "/sample/page-7.jpg", width: 1000, height: 1400, alt: "A page of Alice's Adventures in Wonderland" }), el("div.stack", {}, el("h1", {}, t("tryh")), el("div.stack.desk", {}, el("p", {}, t("trydesk")), qr(`${location.origin}/b/${SAMPLE}`)), el("p", {}, t("tryone")), el("button.go", { type: "button", onclick: use("/sample/page-7.jpg") }, t("tryright")), el("button.alt", { type: "button", onclick: use("/sample/page-19.jpg") }, t("trywrong")), el("p.soft", {}, t("photonote")))));
  main.className = "wide";
}

function route() {
  document.documentElement.lang = lang; document.getElementById("lang").textContent = t("other"); const p = location.pathname, m = p.match(/^\/b\/([\w-]{4,40})(\/card)?\/?$/);
  const page = p === "/new" ? start : p === "/try" ? sample : m ? () => (m[2] ? card(m[1]) : open(m[1])) : home;
  visit++; Promise.resolve().then(page).catch((x) => { if (x.code === "moved") return; if (!x.code) console.error(x); show(el("h1", {}, oops(x)), link(".alt", "/", t("start"))); });
}
document.getElementById("home").addEventListener("click", (e) => { e.preventDefault(); go("/"); });
document.getElementById("lang").addEventListener("click", () => { lang = lang === "en" ? "ta" : "en"; store.set("lang", lang); route(); });
addEventListener("popstate", route); route();
