// Panel temaları: <head>'de erken yüklenir (yanıp solmame olmasın). localStorage "panel_tema"; bütün panel sayfalarında (index, gelen, hızlı stüdyo, stüdyo) geçerli.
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

// ───────── Sayfa dekoru + 🎉 kutlama efekti ─────────
// Dekor: body'nin başına sabit, tıklanamaz bir katman (tema.css "Sayfa dekoru"). Sayfa türünü CSS seçer (body.spor / body.astro, yoksa tarih).
// Sekme gizlenince animasyonlar durur (html.sekme-gizli); prefers-reduced-motion CSS'te kapatılır.
(() => {
  const KAPALI = ["parsomen", "harita"];
  const isaretle = () => document.documentElement.classList.toggle("dekor-acik", !KAPALI.includes(document.documentElement.dataset.tema));
  function dekorKur() {
    if (!document.body || document.querySelector(".sayfa-dekor")) return;
    const d = document.createElement("div"); d.className = "sayfa-dekor"; d.setAttribute("aria-hidden", "true");
    d.innerHTML = '<i class="d-parsomen"></i><i class="d-harita"></i><i class="d-gul"></i><i class="d-cini"></i>' +
      '<i class="d-saha"></i><i class="d-isik i1"></i><i class="d-isik i2"></i><i class="d-isik i3"></i><i class="d-isik i4"></i>' +
      '<i class="d-samanyolu"></i><i class="d-yildiz y1"></i><i class="d-yildiz y2"></i><i class="d-yildiz y3"></i><i class="d-meteor m1"></i><i class="d-meteor m2"></i>';
    document.body.prepend(d); isaretle();
  }
  new MutationObserver(isaretle).observe(document.documentElement, { attributes: true, attributeFilter: ["data-tema"] });
  const gor = () => document.documentElement.classList.toggle("sekme-gizli", document.hidden);
  document.addEventListener("visibilitychange", gor); gor();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", dekorKur); else dekorKur();

  // 🎉 kutlama: video bitince bir kez (tarih: altın pırıltı, spor: yeşil konfeti, astro: yıldız patlaması). Küçük canvas, ~2.6 sn, sonra kaldırılır.
  const ANAHTAR = "panel_kutlama";
  const acikMi = () => { try { return localStorage.getItem(ANAHTAR) !== "0"; } catch { return true; } };
  const ayarla = (v) => { try { localStorage.setItem(ANAHTAR, v ? "1" : "0"); } catch {} };
  function oynat(tur) {
    if (!acikMi() || document.hidden) return false;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    const c = document.createElement("canvas"); c.className = "kutlama"; c.setAttribute("aria-hidden", "true");
    const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight; c.width = W * dpr; c.height = H * dpr;
    const x = c.getContext("2d"); if (!x) return false; x.scale(dpr, dpr); document.body.appendChild(c);
    const R = Math.random, P = [], N = W < 500 ? 70 : 120, T = 2600;
    const renk = tur === "spor" ? ["#5ee0b5", "#2fbf71", "#e8fff4", "#b6f5d6", "#1d8a5a"] : tur === "astro" ? ["#fff", "#ecc878", "#c9b6ff", "#9fc4ff", "#f6d6ff"] : ["#f1d488", "#d4a64a", "#fff2c4", "#2a9d8f", "#b8352b"];
    for (let i = 0; i < N; i++) {
      const r = renk[(R() * renk.length) | 0];
      if (tur === "spor") P.push({ x: R() * W, y: -20 - R() * H * .4, vx: (R() - .5) * 1.6, vy: 2 + R() * 3, a: R() * 6, va: (R() - .5) * .3, w: 6 + R() * 6, h: 3 + R() * 4, r });
      else if (tur === "astro") { const an = R() * Math.PI * 2, s = 2 + R() * 7; P.push({ x: W / 2, y: H * .42, vx: Math.cos(an) * s, vy: Math.sin(an) * s, b: 1 + R() * 2.4, r }); }
      else P.push({ x: R() * W, y: R() * H * .7, vx: (R() - .5) * .6, vy: .4 + R() * 1.2, b: 2 + R() * 4, f: R() * 6, r });
    }
    const yildiz = (px, py, b) => { x.beginPath(); for (let k = 0; k < 8; k++) { const rr = k % 2 ? b * .35 : b * 1.6, an = k * Math.PI / 4; x.lineTo(px + Math.cos(an) * rr, py + Math.sin(an) * rr); } x.closePath(); x.fill(); };
    const t0 = performance.now();
    const kare = (t) => {
      const g = t - t0, solma = Math.max(0, 1 - Math.max(0, g - T * .6) / (T * .4));
      x.clearRect(0, 0, W, H);
      for (const p of P) {
        p.x += p.vx; p.y += p.vy; x.fillStyle = p.r;
        if (tur === "spor") { p.vy += .03; p.a += p.va; x.globalAlpha = solma; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.a * 2))); x.restore(); }
        else if (tur === "astro") { p.vx *= .975; p.vy *= .975; x.globalAlpha = solma; yildiz(p.x, p.y, p.b); }
        else { p.f += .2; x.globalAlpha = solma * (.45 + .55 * Math.abs(Math.sin(p.f))); yildiz(p.x, p.y, p.b); }
      }
      if (g < T && !document.hidden) requestAnimationFrame(kare); else c.remove();
    };
    requestAnimationFrame(kare); return true;
  }
  window.PanelKutlama = { acikMi, ayarla, oynat };
})();
