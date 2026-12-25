// Tamil first. The choice is remembered on this device and carries over to the results.
(() => {
  const root = document.documentElement;
  const set = (l) => { root.dataset.show = root.lang = l; };
  try { set(localStorage.getItem("lang") === "en" ? "en" : "ta"); } catch { set("ta"); }
  document.addEventListener("click", (e) => {
    const l = e.target.closest?.("button[data-lang]")?.dataset.lang;
    if (!l) return;
    set(l);
    try { localStorage.setItem("lang", l); } catch { /* private browsing */ }
  });
})();
