// 🧩 Çengel Bulmaca (format "cengel", video): otomatik yerleşim + okunacak satırlar + panel önizleme karesi.
// Panel (hizli-studyo.html), api.mjs (aynı tohumla aynı yerleşim) ve testler ortak; çizim scripts/cengel_quiz.py ile aynı düzen.
export const up = (s) => String(s ?? '').normalize('NFC').toLocaleUpperCase('tr-TR');
// ızgara için: yalnız harfler (boşluk, tire, nokta vs. atılır); Türkçe harfler ayrı harf sayılır (I ≠ İ, S ≠ Ş …)
export const izgaraKelime = (s) => [...up(s)].filter((c) => /\p{L}/u.test(c)).join('');
export const SINIR = { w: 15, h: 13 }; // video: 920 px genişlikte hücre ≥ ~60 px
export const TOHUM = 7;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const K = (r, c) => r + ',' + c;

// tek deneme: sırayla yerleştir, sığmayanları sona at, ilerleme kalmayınca dur
function dene(L, sinir, R) {
  const G = new Map(); // "r,c" → { ch, h: bool, v: bool }
  const yer = []; let r0 = 0, r1 = -1, c0 = 0, c1 = -1, kes = 0;
  const koy = (it, r, c, d) => {
    const ch = [...it.w];
    ch.forEach((x, k) => { const rr = d ? r + k : r, cc = d ? c : c + k, o = G.get(K(rr, cc)); if (o) { o[d ? 'v' : 'h'] = true; kes++; } else G.set(K(rr, cc), { ch: x, h: !d, v: !!d }); });
    yer.push({ ...it, r, c, dir: d ? 'v' : 'h' });
    const er = d ? r + ch.length - 1 : r, ec = d ? c : c + ch.length - 1;
    if (r1 < r0) { r0 = r; r1 = er; c0 = c; c1 = ec; } else { r0 = Math.min(r0, r); r1 = Math.max(r1, er); c0 = Math.min(c0, c); c1 = Math.max(c1, ec); }
  };
  const uygun = (ch, r, c, d) => { // standart çengel kuralları → kesişme sayısı ya da -1
    const n = ch.length, dr = d ? 1 : 0, dc = d ? 0 : 1;
    if (G.has(K(r - dr, c - dc)) || G.has(K(r + dr * n, c + dc * n))) return -1;
    let x = 0;
    for (let k = 0; k < n; k++) {
      const rr = r + dr * k, cc = c + dc * k, o = G.get(K(rr, cc));
      if (o) { if (o.ch !== ch[k] || o[d ? 'v' : 'h']) return -1; x++; }
      else if (G.has(K(rr + dc, cc + dr)) || G.has(K(rr - dc, cc - dr))) return -1; // yan komşu boş olmalı
    }
    return x;
  };
  let bekleyen = [...L];
  if (bekleyen.length) { const f = bekleyen.shift(), d = R() < 0.5 ? 0 : 0; if ([...f.w].length > sinir.w) return null; koy(f, 0, 0, d); }
  let ilerle = true;
  while (bekleyen.length && ilerle) {
    ilerle = false; const kalan = [];
    for (const it of bekleyen) {
      const ch = [...it.w]; let en = null;
      for (const [key, o] of G) {
        const [gr, gc] = key.split(',').map(Number);
        ch.forEach((x, k) => {
          if (x !== o.ch) return;
          for (const d of [0, 1]) {
            if (d ? o.v : o.h) continue;
            const r = d ? gr - k : gr, c = d ? gc : gc - k, s = uygun(ch, r, c, d); if (s < 1) continue;
            const nr0 = Math.min(r0, r), nr1 = Math.max(r1, d ? r + ch.length - 1 : r), nc0 = Math.min(c0, c), nc1 = Math.max(c1, d ? c : c + ch.length - 1);
            const w = nc1 - nc0 + 1, h = nr1 - nr0 + 1; if (w > sinir.w || h > sinir.h) continue;
            const p = s * 12 - (w * h - (c1 - c0 + 1) * (r1 - r0 + 1)) * 0.35 - Math.abs(w / h - 1.35) * 2 + R() * 1.5;
            if (!en || p > en.p) en = { p, r, c, d };
          }
        });
      }
      if (en) { koy(it, en.r, en.c, en.d); ilerle = true; } else kalan.push(it);
    }
    bekleyen = kalan;
  }
  return { G, yer, kes, kalan: bekleyen, bb: { r0, r1, c0, c1 } };
}

// sorular: [{ id, cevap }] → { ok, w, h, hucre: [[ch|null]], kelimeler: [{id,w,r,c,dir,no}], yok: [{id,neden}], kes }
export function yerlestir(sorular, { tohum = 1, deneme = 80, sinir = SINIR } = {}) {
  const yok = [], gor = new Map(), L = [];
  for (const q of sorular) {
    const w = izgaraKelime(q.cevap);
    if (w.length < 2) { yok.push({ id: q.id, neden: 'Cevap en az 2 harf olmalı' }); continue; }
    if (gor.has(w)) { yok.push({ id: q.id, neden: 'Aynı cevap iki kez var' }); continue; }
    if (w.length > Math.max(sinir.w, sinir.h)) { yok.push({ id: q.id, neden: `Cevap çok uzun (en çok ${Math.max(sinir.w, sinir.h)} harf)` }); continue; }
    gor.set(w, q.id); L.push({ id: q.id, w });
  }
  for (const it of L) if (L.length > 1 && !L.some((y) => y !== it && [...it.w].some((c) => y.w.includes(c)))) it.yalniz = true;
  const R = rng(tohum); let en = null;
  for (let t = 0; t < deneme; t++) {
    let S;
    if (t === 0) S = [...L].sort((a, b) => b.w.length - a.w.length || (a.id > b.id ? 1 : -1));
    else { S = L.map((x) => ({ x, k: [...x.w].length + R() * 6 })).sort((a, b) => b.k - a.k).map((y) => y.x); if (t % 3 === 0) { const i = Math.floor(R() * S.length); S.unshift(...S.splice(i, 1)); } }
    S = S.filter((x) => !x.yalniz);
    const d = dene(S, sinir, R); if (!d) continue;
    const w = d.bb.c1 - d.bb.c0 + 1, h = d.bb.r1 - d.bb.r0 + 1;
    const p = d.yer.length * 1000 + d.kes * 25 - w * h * 0.6 - Math.max(w, h) * 3;
    if (!en || p > en.p) en = { ...d, p, w, h };
  }
  for (const it of L) if (it.yalniz) yok.push({ id: it.id, neden: 'Başka hiçbir cevapla ortak harfi yok' });
  if (!en) { for (const it of L) if (!it.yalniz) yok.push({ id: it.id, neden: 'Izgaraya sığmadı' }); return { ok: false, w: 0, h: 0, hucre: [], kelimeler: [], yok, kes: 0 }; }
  for (const it of en.kalan) yok.push({ id: it.id, neden: 'Kesişecek yer bulunamadı (ızgara büyür ya da harf çakışır)' });
  const { r0, c0 } = en.bb, hucre = Array.from({ length: en.h }, () => Array(en.w).fill(null));
  for (const [key, o] of en.G) { const [r, c] = key.split(',').map(Number); hucre[r - r0][c - c0] = o.ch; }
  const kelimeler = en.yer.map((y) => ({ id: y.id, w: y.w, r: y.r - r0, c: y.c - c0, dir: y.dir }));
  // standart numaralama: soldan sağa, yukarıdan aşağı; aynı hücreden başlayan iki kelime aynı numara
  const bas = new Map(); kelimeler.forEach((k) => { const key = K(k.r, k.c); (bas.get(key) || bas.set(key, []).get(key)).push(k); });
  let no = 0; for (let r = 0; r < en.h; r++) for (let c = 0; c < en.w; c++) { const b = bas.get(K(r, c)); if (b) { no++; b.forEach((k) => { k.no = no; }); } }
  kelimeler.sort((a, b) => a.no - b.no || (a.dir === 'h' ? -1 : 1));
  return { ok: true, w: en.w, h: en.h, hucre, kelimeler, yok, kes: en.kes };
}
// bağlı mı? (testler için) — kelimeler kesişim grafiğinde tek parça
export function bagliMi(Y) {
  const hc = (k) => [...k.w].map((_, i) => K(k.dir === 'v' ? k.r + i : k.r, k.dir === 'v' ? k.c : k.c + i));
  const S = Y.kelimeler.map((k) => new Set(hc(k))); if (S.length < 2) return true;
  const gor = new Set([0]), q = [0];
  while (q.length) { const i = q.pop(); S.forEach((s, j) => { if (!gor.has(j) && [...S[i]].some((x) => s.has(x))) { gor.add(j); q.push(j); } }); }
  return gor.size === S.length;
}

// ───────── okunacak satırlar (panel süre tahmini, api.mjs sahneleri, cengel_quiz.py aynı sırayı kullanır) ─────────
const BIR = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'], ON = ['', 'on', 'yirmi', 'otuz'];
export const sayiYazi = (n) => (n > 0 && n < 40 ? (ON[Math.floor(n / 10)] + (n % 10 ? (n >= 10 ? ' ' : '') + BIR[n % 10] : '')).trim() : String(n));
const bas = (s) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);
export const GIRIS = 'Çengel bulmaca! Bakalım kaçını çözebileceksin?';
export const soruSatir = (k) => `${bas(sayiYazi(k.no))}, ${k.dir === 'v' ? 'aşağı' : 'soldan sağa'}: ${String(k.ipucu || '').trim().replace(/[.…:]*$/, '')}${/[?!]$/.test(String(k.ipucu || '').trim()) ? '' : '.'}`;
export const cevapSatir = (k) => { const c = String(k.cevap || '').trim().replace(/[.]+$/, ''); return `${c === c.toLocaleUpperCase('tr-TR') ? c.toLocaleLowerCase('tr-TR').replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toLocaleUpperCase('tr-TR')) : c}.`; };
// aktif sorular ([{soru, cevap}]) → { Y, sira: [{i, no, dir, r, c, w, ipucu, cevap}] } (numara sırası, video sırası)
export function duzen(sorular, tohum = TOHUM) {
  const Y = yerlestir(sorular.map((q, i) => ({ id: i, cevap: q.cevap })), { tohum });
  const sira = Y.kelimeler.map((k) => ({ i: k.id, no: k.no, dir: k.dir, r: k.r, c: k.c, w: k.w, ipucu: String(sorular[k.id].soru || '').trim(), cevap: String(sorular[k.id].cevap || '').trim() }));
  return { Y, sira };
}

// ───────── panel önizleme karesi (1080x1920; cengel_quiz.py ile aynı ölçüler) ─────────
export const VW = 1080, VH = 1920;
const RENK = { tarih: ['#e8c478', '#14100b', '#3a2c14'], spor: ['#5ee0b5', '#07110d', '#0f3428'], astro: ['#ecc878', '#0c0718', '#2c1a4e'] };
export const KART = { x0: 70, y0: 300, x1: 1010, y1: 1240 };
export function hucreOlcu(Y) {
  const s = Math.floor(Math.min(110, (KART.x1 - KART.x0 - 60) / Y.w, (KART.y1 - KART.y0 - 60) / Y.h));
  return { s, ox: Math.round((VW - Y.w * s) / 2), oy: Math.round(KART.y0 + (KART.y1 - KART.y0 - Y.h * s) / 2) };
}
// x: 2d context (1080x1920), o: { tema, Y, sira, cur (-1 giriş, n kapanış), dolu: Set("r,c"), vurgu, hesap, sure (0..1 geri sayım | null) }
export function kareCiz(x, o) {
  const [V, Z, I] = RENK[o.tema] || RENK.tarih, F1 = 'HQCinzel, Cinzel, serif', F2 = 'HQMont7, Mont, Montserrat, Arial, sans-serif', F9 = 'HQMont9, Mont, Montserrat, Arial, sans-serif';
  const g = x.createRadialGradient(VW / 2, 760, 60, VW / 2, 900, 1200); g.addColorStop(0, I); g.addColorStop(1, Z); x.fillStyle = g; x.fillRect(0, 0, VW, VH);
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  x.fillStyle = '#fff'; x.font = `900 40px ${F9}`; x.fillText(o.ust || ({ spor: 'SPOR', astro: 'BURÇLAR' }[o.tema] || 'TARİH'), VW / 2, 150);
  x.fillStyle = V; x.font = `700 84px ${F1}`; x.fillText('ÇENGEL BULMACA', VW / 2, 245);
  const { x0, y0, x1, y1 } = KART; x.fillStyle = '#f7f0e3'; x.beginPath(); x.roundRect(x0, y0, x1 - x0, y1 - y0, 30); x.fill();
  x.strokeStyle = V; x.lineWidth = 4; x.stroke(); x.lineWidth = 1.5; x.beginPath(); x.roundRect(x0 + 12, y0 + 12, x1 - x0 - 24, y1 - y0 - 24, 22); x.stroke();
  const Y = o.Y; if (!Y || !Y.ok) return;
  const { s, ox, oy } = hucreOlcu(Y), cur = o.sira[o.cur], akt = new Set();
  if (cur && o.vurgu !== false) for (let k = 0; k < cur.w.length; k++) akt.add(cur.dir === 'v' ? `${cur.r + k},${cur.c}` : `${cur.r},${cur.c + k}`);
  const nos = new Map(o.sira.map((k) => [k.r + ',' + k.c, k.no]));
  for (let r = 0; r < Y.h; r++) for (let c = 0; c < Y.w; c++) {
    const ch = Y.hucre[r][c]; if (!ch) continue; const a = ox + c * s, b = oy + r * s, key = r + ',' + c;
    x.fillStyle = akt.has(key) ? V : '#fffdf8'; x.fillRect(a, b, s, s); x.strokeStyle = '#3b2a4a'; x.lineWidth = Math.max(2, s * 0.04); x.strokeRect(a, b, s, s);
    if (nos.has(key)) { x.fillStyle = '#5b3a8c'; x.font = `700 ${Math.round(s * 0.26)}px ${F2}`; x.textAlign = 'left'; x.textBaseline = 'top'; x.fillText(String(nos.get(key)), a + s * 0.07, b + s * 0.05); }
    if (o.dolu?.has(key)) { x.fillStyle = '#2a1a3e'; x.font = `700 ${Math.round(s * 0.56)}px ${F2}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, a + s / 2, b + s * 0.56); }
  }
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  if (cur) {
    x.fillStyle = V; x.font = `900 46px ${F9}`; x.fillText(`${cur.no} · ${cur.dir === 'v' ? 'AŞAĞI' : 'SOLDAN SAĞA'}`, VW / 2, 1335);
    x.fillStyle = '#fff'; let b = 64; x.font = `700 ${b}px ${F2}`; const sat = (t) => { const w = t.split(/\s+/), L = []; let l = ''; for (const k of w) { const d = l ? l + ' ' + k : k; if (x.measureText(d).width > 940 && l) { L.push(l); l = k; } else l = d; } if (l) L.push(l); return L; };
    let L = sat(cur.ipucu); while (L.length > 3 && b > 36) { b -= 4; x.font = `700 ${b}px ${F2}`; L = sat(cur.ipucu); }
    L.forEach((l, i) => x.fillText(l, VW / 2, 1420 + i * b * 1.2));
    if (o.sure != null) { x.strokeStyle = '#5a5046'; x.lineWidth = 10; x.beginPath(); x.arc(VW / 2, 1665, 64, 0, 7); x.stroke(); x.strokeStyle = '#c83c32'; x.beginPath(); x.arc(VW / 2, 1665, 64, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * o.sure); x.stroke(); }
    if (o.kal != null && o.kal > 0) { const c = Math.ceil(o.kal), fz = 1 - (c - o.kal); x.fillStyle = V; x.font = `700 ${Math.floor(84 + 18 * Math.max(0, fz - 0.8) / 0.2)}px ${F1}`; x.textBaseline = 'middle'; x.fillText(String(Math.max(1, c)), VW / 2, 1669); x.textBaseline = 'alphabetic'; } // 3-2-1 geri sayım (cengel_quiz.py sayac ile aynı)
  } else if (o.cur < 0) { x.fillStyle = V; x.font = `700 96px ${F1}`; x.fillText(`${o.sira.length} SORU`, VW / 2, 1440); x.fillStyle = '#fff'; x.font = `900 42px ${F9}`; x.fillText('KAÇINI ÇÖZEBİLECEKSİN?', VW / 2, 1520); }
  else { x.fillStyle = V; x.font = `700 100px ${F1}`; x.fillText('KAÇINI', VW / 2, 1430); x.fillText('BİLDİN?', VW / 2, 1545); x.fillStyle = '#fff'; x.font = `900 40px ${F9}`; x.fillText('ARKADAŞINA GÖNDER', VW / 2, 1625); }
  x.fillStyle = '#fff'; x.font = `700 34px ${F2}`; x.fillText(o.hesap || '', VW / 2, 1820);
}
// zaman t'deki durum (panel önizleme; cengel_quiz.py kare() ile aynı mantık). ev: [[qs, qe, as, ae, gone]]
export const DOLUM = 0.6;
export const hucreler = (k) => [...k.w].map((_, i) => (k.dir === 'v' ? `${k.r + i},${k.c}` : `${k.r},${k.c + i}`));
export function durum(sira, ev, outro, t) {
  const n = sira.length; if (!n || t < ev[0][0]) return { cur: -1, dolu: new Set(), sure: null };
  if (t >= outro) return { cur: n, dolu: new Set(sira.flatMap(hucreler)), sure: null };
  let cur = 0; ev.forEach((e, i) => { if (t >= e[0]) cur = i; }); const [, qe, as_, , gone] = ev[cur], hc = hucreler(sira[cur]);
  const m = t < as_ ? 0 : Math.min(hc.length, 1 + Math.floor((t - as_) / DOLUM * hc.length));
  return { cur, dolu: new Set([...sira.slice(0, cur).flatMap(hucreler), ...hc.slice(0, m)]), vurgu: t < gone - 0.25, sure: t < as_ ? (t < qe ? 0 : (t - qe) / (as_ - qe)) : null, kal: t >= qe && t < as_ ? as_ - t : null };
}
