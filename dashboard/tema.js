// Panel temaları: <head>'de erken yüklenir (yanıp sönme olmasın). localStorage "panel_tema"; bütün panel sayfalarında (index, gelen, hızlı stüdyo, stüdyo) geçerli.
// 🎨 düğmesi: sayfada #tema-yer varsa oraya, yoksa sağ üstte yüzen düğme. Başka sekmede değişince (storage olayı) burada da değişir.
(() => {
  const TEMALAR = [["altin", "Altın (mevcut)", "#e8c478"], ["mavi", "Mavi gece", "#8fb8ff"], ["osmanli", "Osmanlı motifi", "#7a1e2c"], ["parsomen", "Parşömen (açık)", "#efe3c8"], ["harita", "Dünya haritası", "#4a4f55"], ["zumrut", "Zümrüt (spor yeşili)", "#5ee0b5"]];
  const RENK = { altin: "#0d0f14", mavi: "#070b16", osmanli: "#12060a", parsomen: "#efe3c8", harita: "#0a0b0c", zumrut: "#05100c" };
  const al = () => { const t = localStorage.getItem("panel_tema"); return TEMALAR.some((x) => x[0] === t) ? t : "altin"; };
  function uygula(t) {
    document.documentElement.dataset.tema = t;
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = RENK[t];
    document.querySelectorAll(".tema-menu button").forEach((b) => b.classList.toggle("on", b.dataset.tema === t));
  }
  uygula(al());
  window.PanelTema = { TEMALAR, al, sec(t) { localStorage.setItem("panel_tema", t); uygula(t); } };
  addEventListener("storage", (e) => { if (e.key === "panel_tema") uygula(al()); });
  function kur() {
    if (document.querySelector(".tema-sec")) return;
    const yer = document.getElementById("tema-yer"), k = document.createElement("span");
    k.className = "tema-sec" + (yer ? "" : " yuzen");
    k.innerHTML = `<button type="button" class="ghost" title="Panel teması" aria-haspopup="true">🎨</button><div class="tema-menu" hidden>${TEMALAR.map(([id, ad, r]) => `<button type="button" data-tema="${id}"><i style="background:${r}"></i>${ad}</button>`).join("")}</div>`;
    (yer || document.body).appendChild(k);
    const menu = k.querySelector(".tema-menu");
    k.firstChild.onclick = (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; };
    menu.onclick = (e) => { const b = e.target.closest("[data-tema]"); if (b) { PanelTema.sec(b.dataset.tema); menu.hidden = true; } };
    document.addEventListener("click", (e) => { if (!k.contains(e.target)) menu.hidden = true; });
    uygula(al());
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", kur); else kur();
})();
