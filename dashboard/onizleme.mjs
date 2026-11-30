// Hızlı Stüdyo canlı önizleme + kapak: scripts/harf_quiz.py (quiz 3/4 görünümü) ve scripts/quiz_kapak.py ile AYNI koordinatlar.
// Arka planlar harf_quiz.arka_plan_ciz formülleriyle kodla çizilir (gürültü deseni birebir değil, görünüm aynı).
export const W = 1080, H = 1920, CX = 540, CY = 1060, RAD = 440, RR = 36;
export const TEMALAR = {
  tarih: { vurgu: [232, 196, 120], baslik: 'TARİH SORUSU', hesap: '@animasyon.tarih', isik: [70, 45, 22], kapak_isik: [150, 110, 60], zemin: [14, 10, 7] },
  spor: { vurgu: [94, 224, 181], baslik: 'SPOR SORUSU', hesap: '@animasyon.spor', isik: [16, 64, 46], kapak_isik: [40, 130, 95], zemin: [6, 14, 11] },
  astro: { vurgu: [236, 200, 120], baslik: 'ASTROLOJİ SORUSU', hesap: '@astroloji', isik: [58, 30, 104], kapak_isik: [104, 66, 160], zemin: [12, 7, 28] },
};
const HESAP0 = { tarih: '@animasyon.tarih', spor: '@animasyon.spor', astro: '@astroloji' };
export function hesapAyarla(h, tema = 'astro') { if (TEMALAR[tema]) TEMALAR[tema].hesap = h || HESAP0[tema]; } // panel "Astroloji hesabı" (script.json "hesap")
const WHITE = [255, 255, 255], KREM = [225, 210, 190];
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const up = (t) => String(t || '').toLocaleUpperCase('tr-TR');
// PIL çapaları: "ms" = taban çizgisi; "mt" = büyük harf üstü (kap yüksekliği); "mm" = (ascender-descender)/2
const KAP = { M7: 0.70, M9: 0.70, C: 0.72 }, ORTA = { M7: 0.355, M9: 0.355, C: 0.30 };
const FONT = { M7: (s) => `700 ${s}px HQMont7`, M9: (s) => `900 ${s}px HQMont9`, C: (s) => `700 ${s}px HQCinzel` };

let fontHazir = null;
export function fontlariYukle(kok = '') {
  if (fontHazir) return fontHazir;
  const L = [['HQMont7', 'fonts/Montserrat-700.ttf', '700'], ['HQMont9', 'fonts/Montserrat-900.ttf', '900'], ['HQCinzel', 'fonts/Cinzel-700.ttf', '700']];
  fontHazir = Promise.all(L.map(([ad, u, w]) => new FontFace(ad, `url(${kok}${u})`, { weight: w }).load().then((f) => document.fonts.add(f)))).catch(() => {});
  return fontHazir;
}
function yaz(ctx, t, x, y, tip, s, renk, capa = 'ms') {
  ctx.font = FONT[tip](s); ctx.fillStyle = renk; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(t, x, capa === 'mt' ? y + KAP[tip] * s : capa === 'mm' ? y + ORTA[tip] * s : y);
}
const olc = (ctx, t, tip, s) => { ctx.font = FONT[tip](s); return ctx.measureText(t).width; };
function aralikli(ctx, t, y, tip, s, renk, sp) { // PIL ct(sp): harf harf, ortalı
  ctx.font = FONT[tip](s); const ws = [...t].map((ch) => ctx.measureText(ch).width); let x = CX - (ws.reduce((a, b) => a + b, 0) + sp * (t.length - 1)) / 2;
  ctx.fillStyle = renk; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; [...t].forEach((ch, i) => { ctx.fillText(ch, x, y); x += ws[i] + sp; });
}

// ───────── arka plan (önbellekli, 1080x1920) ─────────
function prng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function gurultu(seed, olcek, guc) {
  const gw = Math.floor(W / olcek) + 2, gh = Math.floor(H / olcek) + 2, r = prng(seed * 7919 + olcek), g = new Float32Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const sx = (gw - 1) / W, sy = (gh - 1) / H, sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => { const fx = x * sx, fy = y * sy, ix = fx | 0, iy = fy | 0, tx = sm(fx - ix), ty = sm(fy - iy), i = iy * gw + ix;
    const a = g[i] + (g[i + 1] - g[i]) * tx, b = g[i + gw] + (g[i + gw + 1] - g[i + gw]) * tx; return (a + (b - a) * ty - 0.5) * guc; };
}
const clip = (v, a, b) => Math.max(a, Math.min(b, v));
const Phi = (z) => { const t = 1 / (1 + 0.3275911 * Math.abs(z)), e = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z); return 0.5 * (1 + Math.sign(z) * e); };
function isikCiz(ctx, x, y, r0, sig, renk, guc) { // PIL: dolu daire (r0) + GaussianBlur(sig) maskesiyle karıştırma
  const R = r0 + 3 * sig, g = ctx.createRadialGradient(x, y, 0, x, y, R);
  for (let i = 0; i <= 12; i++) { const r = R * i / 12; g.addColorStop(i / 12, rgb(renk, guc * Phi((r0 - r) / sig))); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
const BG = new Map();
// "ozel": kullanıcının yüklediği 1080x1920 resim + karartma (harf_quiz.py ozel_arka_plan ile aynı: siyah katman, opaklık = karartma)
let OZEL = null;
export function ozelAyarla(kaynak, karartma = 0.45) {
  if (!kaynak) { OZEL = null; return; }
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.drawImage(kaynak, 0, 0, W, H); x.fillStyle = `rgba(0,0,0,${clip(+karartma || 0, 0, 0.9)})`; x.fillRect(0, 0, W, H); OZEL = c;
}
export function arkaPlan(tema, ad) {
  if (ad === 'ozel') { if (OZEL) return OZEL; ad = ''; }
  const k = tema + '|' + (ad || ''); if (BG.has(k)) return BG.get(k);
  const T = TEMALAR[tema], c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
  const varsay = !ad || ad === 'harita' || ad === 'varsayilan';
  if (varsay) { ctx.fillStyle = rgb(T.zemin); ctx.fillRect(0, 0, W, H); isikCiz(ctx, CX, CY, 620, 260, T.isik, 1); BG.set(k, c); return c; }
  const img = ctx.createImageData(W, H), D = img.data, G = T.vurgu;
  const n1 = { parsomen: [gurultu(3, 90, 0.5), gurultu(4, 12, 0.12)], osmanli: [gurultu(5, 120, 0.25)], tas: [gurultu(6, 60, 0.45), gurultu(7, 6, 0.18)], cim: [gurultu(8, 4, 0.08)] }[ad] || [];
  const renk = (c0, c1, t) => { t = clip(t, 0, 1); return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t]; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = Math.hypot((x - CX) / W, (y - CY) / H); let a;
    if (ad === 'parsomen') a = renk([12, 8, 5], [62, 44, 24], 0.55 - r * 1.1 + n1[0](x, y) + n1[1](x, y));
    else if (ad === 'osmanli') a = renk([10, 8, 6], [44, 30, 16], 0.7 - r * 1.3 + n1[0](x, y));
    else if (ad === 'tas') a = renk([9, 9, 9], [52, 48, 42], 0.45 - r * 0.9 + n1[0](x, y) + n1[1](x, y));
    else if (ad === 'stadyum') {
      a = renk([3, 10, 8], [10, 40, 30], 0.6 - r * 1.2);
      for (const lx of [140, 540, 940]) { const ang = Math.abs(Math.atan2(x - lx, y + 200)), b = clip(1 - ang / 0.22, 0, 1) ** 2 * clip(1 - y / H, 0, 1) * 0.55, gl = Math.exp(-((x - lx) ** 2 + (y + 30) ** 2) / 7200) * 120;
        a[0] += b * 70 + gl; a[1] += b * 90 + gl; a[2] += b * 80 + gl; }
    } else if (ad === 'cim') a = renk([5, 22, 13], [16, 56, 34], 0.75 - r * 1.3 + (Math.floor(y / 160) % 2) * 0.12 + n1[0](x, y));
    else if (ad === 'tribun') a = renk([4, 10, 8], [12, 36, 28], 0.6 - r * 1.1);
    else if (ad === 'gradyan') a = renk([2, 6, 5], [14, 52, 38], 1 - y / H * 0.6 - r * 0.9);
    else a = T.zemin.slice();
    const i = (y * W + x) * 4; D[i] = a[0]; D[i + 1] = a[1]; D[i + 2] = a[2]; D[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); ctx.globalCompositeOperation = 'lighter';
  if (ad === 'osmanli') { // sekiz köşeli yıldız deseni, soluk vurgu rengi
    ctx.strokeStyle = rgb(G, 0.14); ctx.lineWidth = 1.2; const s = 120;
    for (let gy = -1; gy < H / s + 2; gy++) for (let gx = -1; gx < W / s + 2; gx++) {
      const x = gx * s + (gy % 2 ? s / 2 : 0), y = gy * s;
      for (const rot of [0, 45]) { ctx.beginPath(); for (let k2 = 0; k2 < 4; k2++) { const an = (rot + 90 * k2) * Math.PI / 180; ctx[k2 ? 'lineTo' : 'moveTo'](x + 34 * Math.cos(an), y + 34 * Math.sin(an)); } ctx.closePath(); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.stroke();
    }
  } else if (ad === 'cim') {
    ctx.strokeStyle = 'rgb(28,28,28)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, CY); ctx.lineTo(W, CY); ctx.stroke(); ctx.beginPath(); ctx.arc(CX, CY, 300, 0, 7); ctx.stroke();
  } else if (ad === 'tribun') { // kalabalık noktaları: küçük tuvalde çizilip büyütülür (= bulanıklık)
    const k4 = document.createElement('canvas'); k4.width = W / 4; k4.height = H / 4; const q = k4.getContext('2d'), rg = prng(9);
    for (let row = 0; row < 26; row++) { const y = 470 + row * 55;
      for (let j = 0; j < 46; j++) { const x = rg() * W, rr = 6 + rg() * 5, v = (60 + rg() * 140) / 255, rf = clip(Math.hypot((x - CX) / W, (y - CY) / H) * 1.6, 0.25, 1);
        q.fillStyle = rgb([40, 70, 58], v * rf); q.beginPath(); q.arc(x / 4, y / 4, rr / 4, 0, 7); q.fill(); }
      q.fillStyle = rgb([40, 70, 58], 0.35 * 0.6); q.fillRect(0, (y + 17) / 4, W / 4, 0.75); }
    ctx.imageSmoothingEnabled = true; ctx.drawImage(k4, 0, 0, W, H);
  }
  ctx.globalCompositeOperation = 'source-over'; BG.set(k, c); return c;
}

// ───────── halka, göbek, efektler (harf_quiz.py ring/center/parilti/Parcacik) ─────────
export function pos(i, n) { const st = 360 / n, a = (90 + st / 2 + i * st) * Math.PI / 180; return [CX + RAD * Math.cos(a), CY + RAD * Math.sin(a)]; }
const halka = (ctx, x, y, r, fill, stroke, w) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke(); } };
const ZOR_RENK = [196, 48, 40];
function zorEtiket(ctx, G, x, y) { // harf_quiz.py zor_etiket: balonun altında küçük kırmızı "ZOR" hapı
  ctx.font = FONT.M9(17); const w = ctx.measureText('ZOR').width + 16; ctx.beginPath(); ctx.roundRect(x - w / 2, y + RR + 15, w, 22, 11);
  ctx.fillStyle = rgb(ZOR_RENK); ctx.fill(); ctx.strokeStyle = rgb(G); ctx.lineWidth = 1; ctx.stroke(); yaz(ctx, 'ZOR', x, y + RR + 26, 'M9', 17, 'rgb(250,235,210)', 'mm');
}
export function zorFlas(ctx, G, fa) { // "ZOR SORU" flaşı (harf_quiz.py ile aynı: yb 770, hap 60 px)
  ctx.font = FONT.M9(40); const w = ctx.measureText('ZOR SORU').width + 50, yb = 770; ctx.beginPath(); ctx.roundRect(CX - w / 2, yb - 30, w, 60, 30);
  ctx.fillStyle = rgb(ZOR_RENK, 235 / 255 * fa); ctx.fill(); ctx.strokeStyle = rgb(G, fa); ctx.lineWidth = 3; ctx.stroke(); yaz(ctx, 'ZOR SORU', CX, yb + 2, 'M9', 40, `rgba(255,240,215,${fa})`, 'mm');
}
export function ring(ctx, G, letters, done, cur, pulse = 0, pop = null, zor = null) {
  const n = letters.length;
  letters.forEach((L, i) => {
    const [x, y] = pos(i, n);
    if (zor && zor.has(i)) zorEtiket(ctx, G, x, y);
    if (pop && i === pop[0] && done.has(i)) {
      const p = pop[1], R2 = RR * (1 + 0.2 * Math.sin(Math.PI * p)), m = (a, b) => a.map((v, j) => Math.round(v + (b[j] - v) * p));
      halka(ctx, x, y, R2, rgb(m(G, [40, 120, 70])), rgb(m(WHITE, [80, 190, 120])), 4); yaz(ctx, L, x, y + 2, 'M9', Math.round(34 * R2 / RR), p > 0.35 ? '#fff' : 'rgb(20,14,8)', 'mm'); return;
    }
    if (done.has(i)) halka(ctx, x, y, RR, 'rgb(40,120,70)', 'rgb(80,190,120)', 4); else halka(ctx, x, y, RR, 'rgb(16,11,7)', rgb(G), 3);
    yaz(ctx, L, x, y + 2, 'M9', 34, '#fff', 'mm');
    if (i === cur) halka(ctx, x, y, RR + 11 + pulse, null, 'rgb(225,50,45)', 5);
  });
}
const SAFE_R = RAD - RR - 40, SAFE_W = Math.min(720, 2 * SAFE_R);
const safeW = (y0, y1) => { const dy = Math.max(Math.abs(y0 - CY), Math.abs(y1 - CY)); return dy < SAFE_R ? Math.floor(Math.min(SAFE_W, 2 * Math.sqrt(SAFE_R ** 2 - dy ** 2))) : 0; };
function wrap(ctx, t, tip, s, mw) { const out = []; let cur = ''; for (const w of t.split(/\s+/).filter(Boolean)) { const s2 = (cur + ' ' + w).trim(); if (olc(ctx, s2, tip, s) <= mw || !cur) cur = s2; else { out.push(cur); cur = w; } } return [...out, cur]; }
function fitlines(ctx, t, tip, size, mw, maxl, min) { for (;;) { const ls = wrap(ctx, t, tip, size, mw); if ((ls.length <= maxl && ls.every((l) => olc(ctx, l, tip, size) <= mw)) || size <= min) return [size, ls]; size -= 4; } }
// qAnim = [mod, p] (daktilo/kelime/kayma); rot: cevap dönüşü (derece, saat yönü +, pivot (CX, top+60)); glow 0..1 — harf_quiz.py center ile aynı
export function soruIlerleme(mod, t, qs, qe) { return mod === 'kayma' ? clip((t - qs) / 0.45, 0, 1) : clip((t - qs) / Math.max(0.3, 0.85 * (qe - qs)), 0, 1); }
export function cevapAnim(mod, dt) { // → [alfa, ölçek, dönüş, ışıltı]; hepsi 0,35 sn'de biter
  const p = clip(dt / 0.35, 0, 1), e = 1 - (1 - p) ** 3;
  if (mod === 'buyume') { const c1 = 1.70158, b = 1 + (c1 + 1) * (p - 1) ** 3 + c1 * (p - 1) ** 2; return [Math.min(1, p / 0.2), 0.25 + 0.75 * b, 0, 0]; }
  if (mod === 'donme') return [Math.min(1, p / 0.25), 0.6 + 0.4 * e, -180 * (1 - e), 0];
  const k = Math.min(1, dt / 0.3); return [k, 0.9 + 0.1 * k, 0, mod === 'parlama' ? Math.max(0, 1 - dt / 0.8) : 0];
}
export function center(ctx, G, k, n, q, ans, hint, aAlpha, aScale, qAnim = null, rot = 0, glow = 0) {
  if (k != null) yaz(ctx, `${k} / ${n}`, CX, 840, 'M9', 40, rgb(G));
  let y = 875;
  if (q) {
    let sz = 50, ls = [];
    for (let s0 = 50; s0 > 33; s0 -= 2) { [sz, ls] = fitlines(ctx, q, 'M7', s0, SAFE_W, 3, s0); const h = Math.floor(sz * 1.3); if (ls.length <= 3 && ls.every((l, i) => olc(ctx, l, 'M7', sz) <= safeW(y + i * h, y + i * h + sz))) break; }
    const [mod, qp0] = qAnim || ['yok', 1], qp = clip(qp0, 0, 1);
    let kalan = mod === 'daktilo' ? Math.round(ls.reduce((a, l) => a + [...l].length, 0) * qp) : mod === 'kelime' ? Math.ceil(ls.reduce((a, l) => a + l.split(' ').length, 0) * qp - 1e-9) : 0;
    const e = 1 - (1 - qp) ** 3, dy = mod === 'kayma' ? Math.round(60 * (1 - e)) : 0;
    for (const l of ls) {
      if (mod === 'daktilo' || mod === 'kelime') {
        let g; if (mod === 'daktilo') { g = [...l].slice(0, Math.max(0, kalan)).join(''); kalan -= [...l].length; } else { const w_ = l.split(' '); g = w_.slice(0, Math.max(0, kalan)).join(' '); kalan -= w_.length; }
        if (g) { ctx.font = FONT.M7(sz); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(g, CX - ctx.measureText(l).width / 2, y + KAP.M7 * sz); }
      } else if (mod === 'kayma') yaz(ctx, l, CX, y + dy, 'M7', sz, `rgba(255,255,255,${Math.min(1, qp / 0.6)})`, 'mt');
      else yaz(ctx, l, CX, y, 'M7', sz, '#fff', 'mt');
      y += Math.floor(sz * 1.3);
    }
    QSON = y;
  }
  if (ans && aAlpha > 0) {
    const top = q ? Math.max(y + 20, 1050) : 1000; let yy = 10, sz = 84;
    for (sz = 84; sz > 25; sz -= 2) if (olc(ctx, ans, 'C', sz) <= safeW(top + yy, top + yy + sz)) break;
    ctx.save(); ctx.globalAlpha *= aAlpha;
    if (rot) { ctx.translate(CX, top + 60); ctx.rotate(rot * Math.PI / 180); ctx.translate(-CX, -(top + 60)); }
    ctx.translate(CX - W * aScale / 2, top + (1 - aScale) * 60); ctx.scale(aScale, aScale);
    if (glow > 0) { ctx.save(); ctx.shadowColor = `rgba(255,240,200,${Math.min(1, 1.6 * glow)})`; ctx.shadowBlur = 28; yaz(ctx, ans, CX, yy, 'C', sz, rgb(G), 'mt'); ctx.restore(); }
    yaz(ctx, ans, CX, yy, 'C', sz, rgb(G), 'mt'); yy += Math.floor(sz * 1.18);
    if (hint) {
      const ht = `•  ${hint}  •`; yy += 18; let hs = 34, hl = [ht];
      for (hs = 34; hs > 21; hs -= 2) { hl = olc(ctx, ht, 'M9', hs) <= safeW(top + yy, top + yy + hs) ? [ht] : wrap(ctx, hint, 'M9', hs, safeW(top + yy, top + yy + Math.floor(hs * 2.4)));
        if (hl.length <= 2 && hl.every((l, i) => olc(ctx, l, 'M9', hs) <= safeW(top + yy + i * Math.floor(hs * 1.25), top + yy + (i + 1) * Math.floor(hs * 1.25)))) break; }
      for (const l of hl) { yaz(ctx, l, CX, yy, 'M9', hs, rgb(KREM), 'mt'); yy += Math.floor(hs * 1.25); }
    }
    ctx.restore();
  }
}
export function parilti(ctx, G, p) {
  const rg = prng(5), e = 1 - (1 - p) ** 2, a = (1 - p) ** 1.2;
  for (let k = 0; k < 34; k++) {
    const ang = rg() * 6.283, r0 = 120 + rg() * 80, r1 = r0 + 90 + rg() * 100, rr = r0 + (r1 - r0) * e, x = CX + rr * Math.cos(ang), y = CY + 40 + rr * Math.sin(ang) * 0.8, s = (3 + rg() * 4) * (1 - 0.5 * p);
    ctx.fillStyle = rgb(k % 3 ? G : WHITE, a); ctx.beginPath();
    if (k % 2) { ctx.moveTo(x, y - s * 2.2); ctx.lineTo(x + s * 0.6, y); ctx.lineTo(x, y + s * 2.2); ctx.lineTo(x - s * 0.6, y); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - s * 2.2, y); ctx.lineTo(x, y + s * 0.6); ctx.lineTo(x + s * 2.2, y); ctx.lineTo(x, y - s * 0.6); ctx.closePath(); }
    else ctx.arc(x, y, s, 0, 7);
    ctx.fill();
  }
}
const PAR = (() => { const r = prng(11); return Array.from({ length: 46 }, () => [r() * W, r() * H, 1.5 + r() * 3, 8 + r() * 14, r() * 6.28, 0.25 + r() * 0.35]); })();
export function parcacik(ctx, G, t) {
  for (const [x, y, r, v, ph, al] of PAR) {
    const yy = (((y - v * t) % H) + H) % H, xx = x + 18 * Math.sin(t * 0.3 + ph); if (yy < 440 || yy > 1770) continue;
    const a = al * (0.55 + 0.45 * Math.sin(t * 1.3 + ph)) * 0.5;
    halka(ctx, xx, yy, r * 2.4, rgb(G, a * 0.25)); halka(ctx, xx, yy, r, rgb(G, a));
  }
}
// 🔮 astro hareketli zemin (harf_quiz.py Astro yaklaşımı): nebula + yavaş dönen burç çarkı (2,4°/sn) + göz kırpan yıldızlar
const GLIF = '♈♉♊♋♌♍♎♏♐♑♒♓';
let ASTRO = null;
function astroHazirla() {
  if (ASTRO) return ASTRO; const neb = document.createElement('canvas'); neb.width = W; neb.height = H; const x = neb.getContext('2d');
  x.fillStyle = 'rgb(8,5,20)'; x.fillRect(0, 0, W, H); isikCiz(x, CX, CY, 500, 300, [40, 22, 78], 1);
  const r = prng(21); for (let i = 0; i < 7; i++) { const g = x.createRadialGradient(r() * W, r() * H, 0, r() * W, r() * H, 300 + r() * 300); g.addColorStop(0, i % 2 ? 'rgba(70,30,90,0.35)' : 'rgba(20,30,90,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  const S = 1300, c = document.createElement('canvas'); c.width = c.height = S; const k = c.getContext('2d'), m = S / 2, G = (a) => `rgba(236,200,120,${a / 255})`;
  k.lineWidth = 2; for (const [rr, al] of [[620, 70], [560, 55], [430, 45], [180, 35]]) { k.strokeStyle = G(al); k.beginPath(); k.arc(m, m, rr, 0, 7); k.stroke(); }
  k.font = '700 66px "DejaVu Sans Mono", "Segoe UI Symbol", serif'; k.textAlign = 'center'; k.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) { const a0 = i * Math.PI / 6, a1 = a0 + Math.PI / 12; k.strokeStyle = G(50); k.beginPath(); k.moveTo(m + 430 * Math.cos(a0), m + 430 * Math.sin(a0)); k.lineTo(m + 620 * Math.cos(a0), m + 620 * Math.sin(a0)); k.stroke();
    k.fillStyle = G(78); k.fillText(GLIF[i] + '\uFE0E', m + 495 * Math.cos(a1), m + 495 * Math.sin(a1));
    for (let j = 1; j <= 3; j++) { const b = a0 + j * Math.PI / 24; k.strokeStyle = G(40); k.beginPath(); k.moveTo(m + 560 * Math.cos(b), m + 560 * Math.sin(b)); k.lineTo(m + 585 * Math.cos(b), m + 585 * Math.sin(b)); k.stroke(); } }
  const rg = prng(7), yil = Array.from({ length: 170 }, () => [rg() * W, rg() * H, 0.8 + rg() * 1.8, 0.6 + rg() * 1.6, rg() * 6.28]);
  return (ASTRO = { neb, cark: c, yil });
}
function zeminCiz(ctx, tema, apl, t = 0) {
  const ad = tema === 'astro' && !(apl === 'ozel' && OZEL) ? (apl === 'yildizli' ? 'yildizli' : 'burc') : null;
  if (!ad) { ctx.drawImage(arkaPlan(tema, apl), 0, 0); return; }
  const A = astroHazirla(); ctx.drawImage(A.neb, 0, 0);
  if (ad === 'burc') { ctx.save(); ctx.translate(CX, CY); ctx.rotate(t * 2.4 * Math.PI / 180); ctx.drawImage(A.cark, -650, -650); ctx.restore(); }
  for (const [x, y, r, v, ph] of A.yil) { const a = 0.5 + 0.5 * Math.sin(t * v + ph), al = (60 + 180 * a * a) / 255; ctx.fillStyle = `rgba(255,246,225,${al})`; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    if (r > 2) { ctx.strokeStyle = `rgba(255,240,210,${al / 3})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - r * 3, y); ctx.lineTo(x + r * 3, y); ctx.moveTo(x, y - r * 3); ctx.lineTo(x, y + r * 3); ctx.stroke(); } }
}

function baslik(ctx, T, G, alpha = 1, dy = 0) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.beginPath(); ctx.rect(0, 0, W, 470); ctx.clip(); ctx.translate(0, -dy);
  aralikli(ctx, 'HER HARFE BİR', 235, 'M9', 44, '#fff', 9); yaz(ctx, T.baslik, CX, 340, 'C', sigdir(ctx, T.baslik, 'C', 92, 1000), rgb(G)); yaz(ctx, 'kaçını bileceksin?', CX, 408, 'M7', 38, rgb(KREM));
  ctx.restore();
}

// soruyu öneren (harf_quiz.py soran_ciz ile aynı: y 1752, Montserrat-700 30, krem)
export function soranCiz(ctx, sor) { const t = `Soran: ${sor}`; let s = 30; while (olc(ctx, t, 'M7', s) > 760 && s > 20) s -= 2; yaz(ctx, t, CX, 1752, 'M7', s, 'rgb(225,210,190)'); }
// 🙋 soran halkanın içinde, cevabın altında (harf_quiz.py cevap_alt + soran_halka ile aynı kurallar)
function cevapAlt(ctx, qY, ans, hint) {
  const top = Math.max(qY + 20, 1050); let yy = 10, sz = 84;
  for (sz = 84; sz > 25; sz -= 2) if (olc(ctx, ans, 'C', sz) <= safeW(top + yy, top + yy + sz)) break;
  yy += Math.floor(sz * 1.18);
  if (hint) { const ht = `•  ${hint}  •`; yy += 18; let hs = 34, hl = [ht];
    for (hs = 34; hs > 21; hs -= 2) { hl = olc(ctx, ht, 'M9', hs) <= safeW(top + yy, top + yy + hs) ? [ht] : wrap(ctx, hint, 'M9', hs, safeW(top + yy, top + yy + Math.floor(hs * 2.4)));
      if (hl.length <= 2 && hl.every((l, i) => olc(ctx, l, 'M9', hs) <= safeW(top + yy + i * Math.floor(hs * 1.25), top + yy + (i + 1) * Math.floor(hs * 1.25)))) break; }
    yy += hl.length * Math.floor(hs * 1.25); }
  return top + yy;
}
export function soranHalka(ctx, sor, alt, minY = 0) {
  let t = String(sor).trim(); if (!t.startsWith('@')) t = '@' + t;
  const y0 = Math.max(Math.round(alt) + 14, minY), dib = CY + SAFE_R - 26, R = 'rgb(225,210,190)', tek = 'Soran: ' + t;
  for (let s = 34; s > 25; s -= 2) { if (y0 + s * 1.15 > dib) continue; const mw = safeW(y0, y0 + Math.floor(s * 1.15)) - 16;
    if (s * 1.45 + olc(ctx, tek, 'M7', s) <= mw) { yaz(ctx, '🙋 ' + tek, CX, y0 + Math.floor(s * 1.15) / 2, 'M7', s, R, 'mm'); return; } }
  let s = 34, s1 = 26, y1 = 0, ok = false;
  for (s = 34; s > 19; s -= 2) { s1 = Math.max(20, Math.round(s * 0.75)); y1 = y0 + Math.floor(s1 * 1.15); if (y1 + s * 1.15 > dib) continue;
    if (olc(ctx, t, 'M7', s) <= safeW(y1, y1 + Math.floor(s * 1.15)) - 16) { ok = true; break; } }
  if (!ok) { s = 20; s1 = 20; y1 = y0 + Math.floor(s1 * 1.15); if (y1 + s * 1.15 > dib) return; const mw = safeW(y1, y1 + Math.floor(s * 1.15)) - 16;
    while (t.length > 2 && olc(ctx, t + '…', 'M7', s) > mw) t = t.slice(0, -1); t += '…'; }
  yaz(ctx, '🙋 Soran:', CX, y0 + Math.floor(s1 * 1.15) / 2, 'M7', s1, R, 'mm');
  yaz(ctx, t, CX, y1 + Math.floor(s * 1.15) / 2, 'M7', s, R, 'mm');
}
let QSON = 875;
// ───────── tek kare: o = {tema, apl, ef:{parilti,harf_pop,parcacik,baslik_giris}, Q:[{harf,soru,cevap,alt}], ev:[[qs,qe,as,ae,gone]], letters, outro, wm} ─────────
export function kare(ctx, o, t) {
  if (o.format) return kareKart(ctx, o, t);
  const T = TEMALAR[o.tema], G = T.vurgu, n = o.letters.length, ef = o.ef || {};
  zeminCiz(ctx, o.tema, o.apl, t);
  if (ef.baslik_giris && t < 0.9) { const e = 1 - (1 - Math.min(1, t / 0.9)) ** 3; baslik(ctx, T, G, e, 60 * (1 - e)); } else baslik(ctx, T, G);
  yaz(ctx, T.hesap, CX, 1820, 'M7', 34, '#fff');
  if (ef.parcacik) parcacik(ctx, G, t);
  const ev = o.ev;
  const Z = o.zor || new Set();
  if (t >= o.outro) { ring(ctx, G, o.letters, new Set(o.letters.keys()), null, 0, null, Z); center(ctx, G, null, n, '', Z.size ? 'ZORLARIN KAÇINI BİLDİN?' : 'KAÇINI BİLDİN?', Z.size ? `${Z.size} ZOR SORU · YORUMLARA YAZ` : 'YORUMLARA YAZ', Math.min(1, (t - o.outro) / 0.3), 1); }
  else if (!ev.length || t < ev[0][0]) { ring(ctx, G, o.letters, new Set(), null, 0, null, Z); center(ctx, G, null, n, '', `${n} HARF`, `${n} SORU`, Math.min(1, t / 0.4), 1); }
  else {
    let cur = 0; ev.forEach((e, i) => { if (t >= e[0]) cur = i; }); const [qs, qe, as_, , gone] = ev[cur], ansv = t >= as_, done = new Set([...Array(cur + (ansv ? 1 : 0)).keys()]);
    ring(ctx, G, o.letters, done, cur, ansv ? 0 : Math.round(3 * Math.sin(t * 8)), ef.harf_pop && ansv && t < as_ + 0.4 ? [cur, (t - as_) / 0.4] : null, Z);
    if (ef.parilti && ansv && t < as_ + 0.6) parilti(ctx, G, (t - as_) / 0.6);
    if (qe <= t && t < as_) { ctx.beginPath(); ctx.arc(CX, CY, 392 - 3, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.min(1, (t - qe) / (as_ - qe))); ctx.strokeStyle = 'rgb(200,60,50)'; ctx.lineWidth = 6; ctx.stroke(); }
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, (t - qs) / 0.25, (gone - t) / 0.25)); const q = o.Q[cur];
    const qan = o.soruAnim && o.soruAnim !== 'yok' ? [o.soruAnim, soruIlerleme(o.soruAnim, t, qs, qe)] : null;
    if (ansv) { const [k, sc, rot, gl] = cevapAnim(o.cevapAnim, t - as_); center(ctx, G, cur + 1, n, q.soru, up(q.cevap), up(q.alt), k, sc, qan, rot, gl); } else center(ctx, G, cur + 1, n, q.soru, '', '', 0, 1, qan);
    if (q.soran) soranHalka(ctx, q.soran, cevapAlt(ctx, QSON, up(q.cevap), up(q.alt)), o.geriSayim ? 1285 : 0);
    if (Z.has(cur) && qs <= t && t < qs + 1.2) zorFlas(ctx, G, Math.min(1, (t - qs) / 0.15, (qs + 1.2 - t) / 0.3));
    ctx.restore();
  }
  if (o.wm !== false) { // filigran: %17 beyaz, Montserrat-900 44, ortada süzülür (harf_quiz.py WM)
    ctx.font = FONT.M9(44); const w = ctx.measureText(T.hesap).width + 8, wx = CX - w / 2 + 230 * Math.sin(t * 0.21), wy = CY - 30 + 330 * Math.sin(t * 0.13 + 1.1);
    ctx.fillStyle = 'rgba(255,255,255,0.17)'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(T.hesap, wx + 4, wy + 4 + 0.7 * 44);
  }
}

// ───────── yeni formatlar: kart_quiz.py (dy_quiz.py / soz_quiz.py) ile aynı yerleşim (basit çizim) ─────────
const KBAS = { dogru_yanlis: ['DOĞRU MU', 'YANLIŞ MI?'], soz_kimin: ['BU SÖZ', 'KİMİN?'] }, KSOR = { dogru_yanlis: 'Doğru mu yanlış mı?', soz_kimin: 'Sence kimin?' };
function satirBol(ctx, t, tip, s0, mw, maxl, min = 30) {
  let s = s0, L = [];
  for (; s >= min; s -= 2) { ctx.font = FONT[tip](s); L = []; let c = ''; for (const w of String(t).split(/\s+/)) { const d = (c + ' ' + w).trim(); if (ctx.measureText(d).width <= mw || !c) c = d; else { L.push(c); c = w; } } L.push(c); if (L.length <= maxl && L.every((l) => ctx.measureText(l).width <= mw)) break; }
  return [Math.max(s, min), L];
}
// Bu Söz Kimin? ipucu (kart_quiz.py ipucu_metin ile AYNI): [[karakter, göster]]
const IPUCU = ['bas', 'bas_orta', 'ilk_kelime', 'rastgele'];
export function ipucuMetin(cev, preset, k) {
  if (!IPUCU.includes(preset)) return null;
  let c = String(cev || '').split(/\s+/).filter(Boolean).join(' '); const lo = c.toLocaleLowerCase('tr-TR');
  if (!c || [...c].length > 24 || ['belirsiz', 'bilinmiyor', 'anonim'].some((x) => lo.includes(x))) return null;
  c = up(c); let h = (k + 1) >>> 0; for (const ch of c) h = (Math.imul(h, 31) + ch.codePointAt(0)) >>> 0;
  const harf = (ch) => /\p{L}/u.test(ch), out = [];
  c.split(' ').forEach((w0, j) => {
    const w = [...w0], L = w.map((ch, i) => (harf(ch) ? i : -1)).filter((i) => i >= 0); let g = -1;
    if (L.length) { if (preset === 'bas' || ((preset === 'bas_orta' || preset === 'ilk_kelime') && j === 0)) g = L[0]; else if (preset === 'bas_orta') g = L[Math.floor(L.length / 2)]; else if (preset === 'rastgele') g = L[Number((BigInt(h) + BigInt(j * 7919)) & 0xFFFFFFFFn) % L.length]; }
    if (j) out.push([' ', true]); w.forEach((ch, i) => out.push([ch, !harf(ch) || i === g]));
  });
  return out;
}
function ipucuCiz(ctx, hs, y, G) {
  let s = 56; while (s > 26 && hs.length * s * 0.8 > 960) s -= 2; const cw = s * 0.8; let x = CX - hs.length * cw / 2;
  for (const [ch, g] of hs) { if (ch !== ' ') { if (g) yaz(ctx, ch, x + cw / 2, y, 'M9', s, rgb(G)); else { ctx.beginPath(); ctx.moveTo(x + cw * 0.14, y + 4); ctx.lineTo(x + cw * 0.86, y + 4); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(3, Math.floor(s / 12)); ctx.stroke(); } } x += cw; }
}
export function kareKart(ctx, o, t) {
  const T = TEMALAR[o.tema], G = T.vurgu, n = o.Q.length, f = o.format;
  zeminCiz(ctx, o.tema, o.apl, t); yaz(ctx, T.hesap, CX, 1820, 'M7', 34, '#fff');
  aralikli(ctx, KBAS[f][0], 235, 'M9', 44, '#fff', 9); yaz(ctx, KBAS[f][1], CX, 340, 'C', 92, rgb(G));
  if (t >= o.outro || t < o.ev[0][0]) {
    ctx.save(); ctx.globalAlpha = t >= o.outro ? Math.min(1, (t - o.outro) / 0.3) : Math.min(1, t / 0.4);
    if (t >= o.outro) { yaz(ctx, 'KAÇINI', CX, 1010, 'C', 104, rgb(G)); yaz(ctx, 'BİLDİN?', CX, 1130, 'C', 104, rgb(G)); yaz(ctx, 'YORUMLARA YAZ', CX, 1215, 'M9', 38, '#fff'); }
    else { yaz(ctx, `${n} SORU`, CX, 1010, 'C', 104, rgb(G)); yaz(ctx, 'KAÇINI BİLECEKSİN?', CX, 1100, 'M9', 40, '#fff'); }
    ctx.restore();
  } else {
    let cur = 0; o.ev.forEach((e, i) => { if (t >= e[0]) cur = i; }); const [qs, qe, as_, , gone] = o.ev[cur], q = o.Q[cur];
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, (t - qs) / 0.25, (gone - t) / 0.25));
    yaz(ctx, `${cur + 1} / ${n}`, CX, 532, 'M9', 44, rgb(G));
    ctx.beginPath(); ctx.roundRect(50, 565, 980, 650, 44); ctx.fillStyle = 'rgba(0,0,0,0.47)'; ctx.fill(); ctx.strokeStyle = rgb(G); ctx.lineWidth = 3; ctx.stroke();
    const soz = f === 'soz_kimin';
    if (soz) { ctx.font = FONT.C(210); ctx.fillStyle = rgb(G, 0.78); ctx.textAlign = 'left'; ctx.fillText('“', 88, 775); ctx.textAlign = 'right'; ctx.fillText('”', 992, 1290); }
    const [s, L] = satirBol(ctx, q.soru, soz ? 'C' : 'M7', soz ? 78 : 70, soz ? 840 : 880, soz ? 6 : 7, soz ? 36 : 34), h = Math.floor(s * 1.28); let y = 890 - h * L.length / 2;
    for (const l of L) { yaz(ctx, l, CX, y, soz ? 'C' : 'M7', s, '#fff', 'mt'); y += h; }
    if (t < as_) {
      yaz(ctx, KSOR[f], CX, 1290, 'M7', 52, '#fff');
      if (soz && t >= qe) { const hs = ipucuMetin(q.cevap, q.ipucu || o.ipucu, cur); if (hs) ipucuCiz(ctx, hs, 1385, G); }
      ctx.beginPath(); ctx.arc(CX, 1510, 69, 0, 7); ctx.strokeStyle = 'rgb(90,80,70)'; ctx.lineWidth = 10; ctx.stroke();
      if (t >= qe) { ctx.beginPath(); ctx.arc(CX, 1510, 69, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.min(1, (t - qe) / (as_ - qe))); ctx.strokeStyle = 'rgb(200,60,50)'; ctx.stroke(); }
    } else {
      const dt = t - as_, p = Math.min(1, dt / 0.25), sc = 1.6 - 0.6 * (1 - (1 - p) ** 3); let ay = 1480;
      ctx.save(); ctx.globalAlpha *= Math.min(1, dt / 0.15); ctx.translate(CX, 1340); ctx.scale(sc, sc);
      if (!soz) { const ok = /^D/.test(q.cevap), c = ok ? [70, 200, 120] : [226, 64, 52], tx = (ok ? '✓ ' : '✗ ') + (ok ? 'DOĞRU' : 'YANLIŞ'); ctx.rotate(-6 * Math.PI / 180); ctx.font = FONT.M9(96); const w = ctx.measureText(tx).width + 90;
        ctx.beginPath(); ctx.roundRect(-w / 2, -90, w, 180, 28); ctx.fillStyle = rgb(c, 0.16); ctx.fill(); ctx.strokeStyle = rgb(c); ctx.lineWidth = 12; ctx.stroke(); yaz(ctx, tx, 0, 0, 'M9', 96, rgb(c), 'mm'); }
      else { const [s2, L2] = satirBol(ctx, up(q.cevap), 'C', 84, 900, 2, 36); let yy = -Math.floor(s2 * 1.18) * L2.length / 2; for (const l of L2) { yaz(ctx, l, 0, yy, 'C', s2, rgb(G), 'mt'); yy += Math.floor(s2 * 1.18); } }
      ctx.restore();
      if (soz && q.yanlis) { const tx = `Sanılan: ${q.yanlis}`, yb = 1520, R = 'rgb(255,92,80)'; let fs = 58; while (fs > 30 && olc(ctx, tx, 'M9', fs) > 840) fs -= 2; const w = olc(ctx, tx, 'M9', fs), pre = olc(ctx, 'Sanılan: ', 'M9', fs), x1 = CX - 30 + w / 2;
        ctx.beginPath(); ctx.roundRect(CX - 30 - w / 2 - 30, yb - fs * 0.95, w + 120, fs * 1.25, 22); ctx.fillStyle = 'rgba(0,0,0,0.59)'; ctx.fill(); ctx.strokeStyle = 'rgb(226,64,52)'; ctx.lineWidth = 3; ctx.stroke();
        yaz(ctx, tx, CX - 30, yb, 'M9', fs, R); ctx.strokeStyle = R; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(CX - 30 - w / 2 + pre, yb - fs * 0.33); ctx.lineTo(x1, yb - fs * 0.33); ctx.stroke();
        const cx = x1 + 38, cy = yb - fs * 0.35; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(cx - 17, cy - 17); ctx.lineTo(cx + 17, cy + 17); ctx.moveTo(cx - 17, cy + 17); ctx.lineTo(cx + 17, cy - 17); ctx.stroke(); ay = 1572; }
      if (dt > 0.15 && q.alt) { const [s3, L3] = satirBol(ctx, q.alt, 'M7', 40, 920, 3, 26); L3.forEach((l, i) => yaz(ctx, l, CX, ay + i * Math.floor(s3 * 1.3), 'M7', s3, rgb(KREM), 'mt')); }
    }
    if (q.soran) soranCiz(ctx, q.soran);
    ctx.restore();
  }
  ctx.font = FONT.M9(44); const w = ctx.measureText(T.hesap).width + 8, wx = CX - w / 2 + 230 * Math.sin(t * 0.21), wy = 418 - 30 + 12 * Math.sin(t * 0.13 + 1.1);
  ctx.fillStyle = 'rgba(255,255,255,0.17)'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(T.hesap, wx + 4, wy + 4 + 0.7 * 44);
}

// ───────── kapak (quiz_kapak.py kapak() "kapak" dalı ile aynı) ─────────
export function bol2(t) { const w = t.split(/\s+/).filter(Boolean); if (w.length < 2 || t.length <= 9) return [t]; let bk = 1, bm = 1e9;
  for (let i = 1; i < w.length; i++) { const m = Math.max(w.slice(0, i).join(' ').length, w.slice(i).join(' ').length); if (m < bm) { bm = m; bk = i; } } return [w.slice(0, bk).join(' '), w.slice(bk).join(' ')]; }
const sigdir = (ctx, t, tip, s, mw, min = 36) => { while (s > min && olc(ctx, t, tip, s) > mw) s -= 2; return s; };
export const hex2rgb = (h, v) => /^#?[0-9a-f]{6}$/i.test(h || '') ? [0, 2, 4].map((i) => parseInt(h.replace('#', '').slice(i, i + 2), 16)) : v;
// kapak başlık boyutu çarpanı (quiz_kapak.py olcek_al / baslik_ciz ile AYNI): %80–200; 1 = eski çizim birebir
export const olcekAl = (v, vars = 1) => { const x = Number(v); return v === '' || v == null || !Number.isFinite(x) ? vars : Math.min(2, Math.max(0.8, x)); };
function baslikCiz(ctx, l1, l2, k, renk, sp = 9, ku = 1) {
  const gen1 = (s) => { ctx.font = FONT.M9(s); return [...l1].reduce((a, ch) => a + ctx.measureText(ch).width, 0) + sp * (l1.length - 1); };
  let s1 = Math.round(44 * k * ku / 2) * 2; if (l1) while (s1 > 16 && gen1(s1) > 900) s1 -= 2;
  let s2 = Math.round(92 * k / 2) * 2;
  const L = l2.split(/\s+/).filter(Boolean).length >= 2 && olc(ctx, l2, 'C', s2) > 960 ? bol2(l2) : [l2];
  const yer = (s2) => { const y1 = l1 ? 191 + s1 : 235, y = y1 + 105 + 0.75 * (s2 - 92) + (l1 && ku !== 1 ? 0.75 * (s1 - 44) : 0); return [y1, L.map((_, i) => y + i * 1.05 * s2)]; };
  while (s2 > 20 && (Math.max(...L.map((t) => olc(ctx, t, 'C', s2))) > 960 || yer(s2)[1][L.length - 1] > 560)) s2 -= 2;
  while (l1 && s1 > 16 && yer(s2)[1][L.length - 1] > 560) s1 -= 2;
  const [y1, ys] = yer(s2);
  if (l1) aralikli(ctx, l1, y1, 'M9', s1, '#fff', sp);
  L.forEach((t, i) => yaz(ctx, t, CX, Math.round(ys[i]), 'C', s2, renk));
}
// Kapaktaki her yazının çarpanı (quiz_kapak.py YAZI / olcekler / orta_ciz ile AYNI); hepsi 1 → eski çizim birebir
export const YAZI = ['ust', 'baslik', 'bolum', 'kucuk', 'kanca', 'zor', 'hesap'];
export function olcekler(k) { const y = k.yazi_olcek && typeof k.yazi_olcek === 'object' ? k.yazi_olcek : {}, o = {}; for (const a of YAZI) o[a] = olcekAl(y[a]); if (y.baslik == null) o.baslik = olcekAl(k.baslik_olcek); return o; }
const CAPO = { M9: 0.72, C: 0.70 };
function ortaCiz(ctx, bl, kucuk, buyuk, nz, G, o, halka) {
  const E = [], w0 = buyuk.split(/\s+/).filter(Boolean);
  if (bl) E.push(['bolum', 'M9', 28 * o.bolum, bl]);
  if (kucuk) E.push(['kucuk', 'M9', 40 * o.kucuk, kucuk]);
  let L = bol2(buyuk); if (L.length === 1 && w0.length >= 2 && olc(ctx, buyuk, 'C', Math.trunc(104 * o.kanca)) > 660) L = [w0[0], w0.slice(1).join(' ')];
  L.forEach((t, i) => E.push(['kanca', 'C', (i === 0 ? 104 : 88) * o.kanca, t]));
  if (nz) E.push(['zor', 'M9', 32 * o.zor, `${nz} ZOR SORU`]);
  for (const e of E) e[2] = Math.max(16, Math.round(e[2] / 2) * 2);
  const gen = (e) => olc(ctx, e[3], e[1], e[2]) + (e[0] === 'zor' ? 44 * e[2] / 32 : 0), yuk = (e) => e[0] === 'zor' ? 52 * e[2] / 32 : CAPO[e[1]] * e[2];
  const yer = () => { const hs = E.map(yuk), gs = E.slice(1).map((e, i) => 12 + 0.4 * Math.max(E[i][2], e[2])); let y = 1063 - (hs.reduce((a, b) => a + b, 0) + gs.reduce((a, b) => a + b, 0)) / 2; return hs.map((h, i) => { const r = [y, y + h]; y += h + (gs[i] || 0); return r; }); };
  const mw = (a, b) => { if (!halka) return 960; const dy = Math.max(Math.abs(a - 1060), Math.abs(b - 1060)); return Math.max(0, 2 * Math.sqrt(Math.max(0, 364 ** 2 - dy ** 2)) - 40); };
  for (let n = 0; n < 400; n++) {
    const Y = yer(); let kotu = E.map((e, i) => gen(e) > mw(...Y[i]) && e[2] > 16 ? i : -1).filter((i) => i >= 0);
    if (Y.length && (Y[0][0] < (halka ? 700 : 600) || Y[Y.length - 1][1] > (halka ? 1420 : 1500))) kotu = E.map((e, i) => e[2] > 16 ? i : -1).filter((i) => i >= 0);
    if (!kotu.length) break; for (const i of kotu) E[i][2] -= 2;
  }
  yer().forEach(([a, b], i) => { const e = E[i];
    if (e[0] === 'zor') { const w = gen(e); ctx.beginPath(); ctx.roundRect(CX - w / 2, a, w, b - a, (b - a) / 2); ctx.fillStyle = 'rgb(196,48,40)'; ctx.fill(); ctx.strokeStyle = G; ctx.lineWidth = 2; ctx.stroke(); yaz(ctx, e[3], CX, (a + b) / 2, 'M9', e[2], 'rgb(250,235,210)', 'mm'); }
    else yaz(ctx, e[3], CX, Math.round(b), e[1], e[2], e[0] === 'bolum' ? rgb(KREM) : e[0] === 'kucuk' ? '#fff' : G); });
}
// k = {tema, arka_plan, baslik, kanca, bolum, renk, halka, letters, nz, baslik_olcek, yazi_olcek}
export function kapakCiz(ctx, k) {
  const T = TEMALAR[k.tema], G = hex2rgb(k.renk, T.vurgu), n = k.letters.length;
  const O = olcekler(k); zeminCiz(ctx, k.tema, k.arka_plan, 0);
  if (O.hesap === 1) yaz(ctx, T.hesap, CX, 1820, 'M7', 34, '#fff'); else { let s = Math.max(16, Math.round(34 * O.hesap / 2) * 2); while (s > 16 && olc(ctx, T.hesap, 'M7', s) > 960) s -= 2; yaz(ctx, T.hesap, CX, 1820, 'M7', s, '#fff'); }
  if (k.halka !== false) ring(ctx, G, k.letters, new Set(k.letters.keys()), null);
  isikCiz(ctx, CX, 1060, 330, 120, T.kapak_isik, 110 / 255);
  const bas = up(k.baslik || `HER HARFE BİR ${T.baslik}`).split(/\s+/).filter(Boolean), l1 = bas.length >= 3 ? bas.slice(0, -2).join(' ') : '', l2 = bas.length >= 3 ? bas.slice(-2).join(' ') : bas.join(' ');
  const bk = O.baslik;
  if (bk !== 1 || O.ust !== 1) baslikCiz(ctx, l1, l2, bk, rgb(G), 9, O.ust);
  else { if (l1) aralikli(ctx, l1, 235, 'M9', sigdir(ctx, l1, 'M9', 44, 900), '#fff', 9); yaz(ctx, l2, CX, 340, 'C', sigdir(ctx, l2, 'C', 92, 1000), rgb(G)); }
  const bl = up(k.bolum || '').trim();
  const kan = up((k.kanca || '{n} SORU · KAÇINI BİLECEKSİN?').replace('{n}', n)), p = kan.split(' · '), kucuk = p.length > 1 ? p[0] : '', buyuk = p.length > 1 ? p.slice(1).join(' · ') : kan;
  if (['bolum', 'kucuk', 'kanca', 'zor'].some((x) => O[x] !== 1)) return ortaCiz(ctx, bl, kucuk, buyuk, k.nz, rgb(G), O, k.halka !== false);
  if (bl) yaz(ctx, bl, CX, 880, 'M9', 28, rgb(KREM));
  if (kucuk) yaz(ctx, kucuk, CX, 945, 'M9', sigdir(ctx, kucuk, 'M9', 40, 640), '#fff');
  const L = bol2(buyuk);
  if (L.length === 1) yaz(ctx, L[0], CX, 1120, 'C', sigdir(ctx, L[0], 'C', 104, 660), rgb(G));
  else { yaz(ctx, L[0], CX, 1075, 'C', sigdir(ctx, L[0], 'C', 104, 660), rgb(G)); yaz(ctx, L[1], CX, 1180, 'C', sigdir(ctx, L[1], 'C', 88, 640), rgb(G)); }
  if (k.nz) { ctx.font = FONT.M9(32); const zt = `${k.nz} ZOR SORU`, w = ctx.measureText(zt).width + 44; ctx.beginPath(); ctx.roundRect(CX - w / 2, 1215, w, 52, 26); ctx.fillStyle = 'rgb(196,48,40)'; ctx.fill(); ctx.strokeStyle = rgb(G); ctx.lineWidth = 2; ctx.stroke(); yaz(ctx, zt, CX, 1242, 'M9', 32, 'rgb(250,235,210)', 'mm'); }
}
