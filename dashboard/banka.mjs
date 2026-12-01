// Soru Bankası ortak mantığı: panel (hizli-studyo.html), Netlify fonksiyonu (api.mjs) ve testler aynı dosyayı kullanır.
// Banka: data/soru_bankasi.json → { surum, guncelleme, sorular: [{ id, sayfa, harf, donem, soru, cevap, kisa, alt, zorluk, durum, kullanildigi_quiz, supheli, notlar, tekrar }] }
export const ABC = 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ';
export const up = (s) => String(s ?? '').toLocaleUpperCase('tr-TR');
export const norm = (s) => String(s || '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ğışçöü ]/g, ' ').replace(/\s+/g, ' ').trim();
const KOK = new Map(); // önbellek: büyük toplu eklemede aynı metin tekrar tekrar köklenmesin
const kok = (s) => { const k = String(s || ''); let v = KOK.get(k); if (!v) { v = norm(k).split(' ').filter((x) => x.length > 2).map((x) => x.slice(0, 5)); if (KOK.size > 20000) KOK.clear(); KOK.set(k, v); } return v; };
export function benzer(a, b) { const A = new Set(kok(a)), B = new Set(kok(b)); if (!A.size || !B.size) return 0; let k = 0; A.forEach((x) => B.has(x) && k++); return k / Math.min(A.size, B.size); }
const temiz = (s, n = 300) => String(s ?? '').replace(/[|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const ZOR = { kolay: 'Kolay', orta: 'Orta', zor: 'Zor' };
export const zorlukNorm = (z) => ZOR[norm(z).replace('ı', 'i').split(' ')[0]] || (/zor/i.test(z) ? 'Zor' : /kolay/i.test(z) ? 'Kolay' : 'Orta');
export const ilkHarf = (s) => up(String(s || '').replace(/^[^A-Za-zÇĞİÖŞÜçğıöşü]+/, ''))[0] || '';

// göbek cevabı: 16 karakterden uzun ve 3+ kelimeyse ilk + son kelime (kural 30); 2 kelimelik uzun cevabı renderer tek satıra sığdırır
export function kisaCevap(c) {
  c = temiz(c, 60).replace(/[.]+$/, ''); const w = c.split(/\s+/);
  return c.length > 16 && w.length >= 3 ? `${w[0]} ${w[w.length - 1]}` : c;
}

// ham satır → banka öğesi (id yok). Harf cevapla uyuşmazsa şüpheli.
export function ogeYap(r, sayfa) {
  const cevap = temiz(r.cevap, 60).replace(/[.]+$/, ''), soru = temiz(r.soru), h0 = up(temiz(r.harf, 2)).slice(0, 1);
  const harf = h0 || ilkHarf(cevap); const notlar = [];
  let kisa = temiz(r.kisa || '', 30) || kisaCevap(cevap);
  if (ilkHarf(kisa) !== harf) kisa = kisaCevap(cevap);
  if (ilkHarf(cevap) !== harf) notlar.push(`harf ${harf} ama cevap "${cevap}" ile başlıyor`);
  let alt = temiz(r.alt, 90);
  if (kisa !== cevap && !norm(alt).includes(norm(cevap))) alt = alt ? `${cevap} · ${alt}` : cevap;
  return { sayfa: temaN(sayfa), harf, donem: temiz(r.donem, 40), soru, cevap, kisa, alt, zorluk: zorlukNorm(r.zorluk || 'Orta'), durum: 'kullanilmamis', kullanildigi_quiz: null, supheli: notlar.length > 0, notlar: notlar.join('; ') };
}

// iki soru aynı mı? (aynı sayfa + aynı harf + aynı cevap ve benzer soru → birebir tekrar; yalnızca aynı cevap → yakın tekrar)
export const fmtN = (f) => (f === 'dogru_yanlis' || f === 'soz_kimin' || f === 'cengel' ? f : 'harf');
export function tekrarTuru(a, b) {
  if (a.sayfa !== b.sayfa) return null;
  const fa = fmtN(a.format); if (fa !== fmtN(b.format)) return null; // formatlar birbirini etkilemez
  if (fa !== 'harf') { // kart formatları: ifade/söz metni belirleyici
    const bz = benzer(a.soru, b.soru), ayni = norm(a.soru) === norm(b.soru);
    if (ayni || (bz >= 0.85 && kok(a.soru).length >= 4)) return fa === 'soz_kimin' && norm(a.cevap) !== norm(b.cevap) && !ayni ? 'soru' : 'birebir';
    if (bz >= 0.6 && kok(a.soru).length >= 3) return 'soru';
    return null;
  }
  const ca = norm(a.cevap), cb = norm(b.cevap), ayniCevap = ca && ca === cb, bz = benzer(a.soru, b.soru);
  if (ayniCevap && (bz >= 0.6 || norm(a.soru) === norm(b.soru))) return 'birebir';
  if (ayniCevap) return 'cevap';
  if (bz >= 0.8 && kok(a.soru).length >= 4 && ilkHarf(a.cevap) === ilkHarf(b.cevap)) return 'soru';
  return null;
}

// yayınlanmış quizlerde sorulmuş mu? eski: [{q, a, harf?, kaynak}]
export function sorulmusMu(o, eski) {
  const c = norm(o.cevap), k = norm(o.kisa);
  for (const x of eski || []) {
    const xa = norm(String(x.a || '').replace(/[.]+$/, ''));
    if (xa && xa.length >= 3 && (xa === c || xa === k) && (!x.harf || x.harf === o.harf)) return x;
    if (x.q && benzer(o.soru, x.q) >= 0.75 && kok(o.soru).length >= 3 && (!xa || xa.split(' ')[0] === c.split(' ')[0])) return x;
  }
  return null;
}

// kart formatı satırı → banka öğesi (harf yok). dogru_yanlis: cevap DOĞRU/YANLIŞ; soz_kimin: cevap = gerçek sahibi, yanlis = yaygın yanlış atıf
export function kartOgeYap(r, sayfa, format) {
  const soru = temiz(r.soru, 300).replace(/^["“”']+|["“”']+$/g, ''); let cevap = temiz(r.cevap, 70).replace(/[.]+$/, '');
  if (format === 'dogru_yanlis') { const d = up(cevap).replace(/[^A-ZÇĞİÖŞÜ]/g, ''); cevap = d.startsWith('D') ? 'DOĞRU' : d.startsWith('Y') ? 'YANLIŞ' : ''; }
  const o = { format, sayfa: temaN(sayfa), harf: '', donem: temiz(r.donem, 40), soru, cevap, kisa: cevap, alt: temiz(r.alt, 140), zorluk: zorlukNorm(r.zorluk || 'Orta'), durum: 'kullanilmamis', kullanildigi_quiz: null, supheli: false, notlar: '' };
  if (format === 'soz_kimin' && temiz(r.yanlis, 60)) o.yanlis = temiz(r.yanlis, 60);
  return o;
}
// yeni satırları bankaya ekle (yerinde değil, yeni banka döner). Birebir tekrarlar eklenmez, yakın tekrarlar "tekrar" ile işaretlenir.
// haric: diğer bankadaki (yedek) id'ler → yeni id iki bankada da tekil olur
export function bankayaEkle(banka, satirlar, sayfa, eski = [], { onEk, birebirAtla = true, haric = [], format = 'harf' } = {}) {
  const kart = fmtN(format) !== 'harf'; // ozet.sonuc[i]: her satırın sonucu (eklendi / var / bos) + benzer id
  const B = { surum: 1, sorular: [], ...(banka || {}) }; B.sorular = [...(B.sorular || [])];
  const on = onEk || (sayfa === 'spor' ? 's' : sayfa === 'astro' ? 'a' : 't');
  const H = new Set([...haric].map(String)); let no = [...B.sorular.map((x) => x.id), ...H].reduce((m, id) => Math.max(m, +(String(id).match(/(\d+)$/)?.[1] || 0)), 0);
  const ozet = { okunan: 0, eklenen: 0, atlanan: 0, tekrar: 0, supheli: 0, kullanildi: 0, bos: 0, sonuc: [] };
  for (const r of satirlar || []) {
    ozet.okunan++;
    const o = kart ? kartOgeYap(r, sayfa, fmtN(format)) : ogeYap(r, sayfa); if (!o.soru || !o.cevap || (!kart && !o.harf)) { ozet.bos++; ozet.sonuc.push({ d: 'bos' }); continue; }
    let birebir = null, yakin = null;
    for (const x of B.sorular) { const t = tekrarTuru(o, x); if (t === 'birebir') { birebir = x; break; } if (t && !yakin) yakin = x; }
    if (birebir && birebirAtla) { ozet.atlanan++; ozet.sonuc.push({ d: 'var', id: birebir.id }); continue; }
    if (birebir) yakin = birebir;
    do o.id = on + String(++no).padStart(4, '0'); while (H.has(o.id) || B.sorular.some((x) => x.id === o.id));
    if (yakin) { o.tekrar = yakin.id; o.notlar = [o.notlar, `aynı cevap/benzer soru: ${yakin.id}`].filter(Boolean).join('; '); ozet.tekrar++; }
    const s = kart ? null : sorulmusMu(o, eski); if (s) { o.durum = 'kullanildi'; o.kullanildigi_quiz = s.kaynak || 'önceki quiz'; ozet.kullanildi++; }
    if (o.supheli) ozet.supheli++;
    if (!kart) { const e = etiketUret(o); if (e.length) o.etiketler = e; }
    B.sorular.push(o); ozet.eklenen++; ozet.sonuc.push({ d: 'eklendi', id: o.id, ...(yakin ? { benzer: yakin.id } : {}) });
  }
  B.guncelleme = new Date().toISOString().slice(0, 10);
  return { banka: B, ozet };
}

// ───────── süre tahmini (kural 32: Ahmet 0,0627 sn/karakter @+15%, tempo 1,1) ─────────
export const SN_KAR = 0.0627 / 1.1, MAX = 177;
export const kar = (s) => String(s || '').replace(/\d+/g, (d) => 'x'.repeat(d.length * 3)).length;
// sayfalar: tarih (varsayılan), spor, astro (🔮 Astroloji: ayrı banka, slug, bölüm sayımı, kapak, açıklama)
export const temaN = (t) => (t === 'spor' || t === 'astro' ? t : 'tarih');
export const giris = (tema) => (tema === 'spor' ? 'Her harfe bir spor sorusu! Hazır mısın?' : tema === 'astro' ? 'Her harfe bir astroloji sorusu! Hazır mısın?' : 'Her harfe bir tarih sorusu! Hazır mısın?');
export const kapanis = (tema) => (tema === 'astro' ? 'Kaçını bildin? Arkadaşına gönder, sayfamızı takip et.' : `Kaçını bildin? Arkadaşına gönder, animasyon ${tema === 'spor' ? "spor'u" : "tarih'i"} takip et.`);
export const soruSure = (q, co = true) => (kar(`${q.harf} harfi. ${q.soru}`) + (co ? kar((q.cevap ?? q.kisa) + '.') : 0)) * SN_KAR;
export function toplamSure(L, { sikis = false, co = true, tema = 'tarih' } = {}) {
  const k = sikis ? 1.2 : 1, h = sikis ? 0.3 : 0.5;
  const kon = (kar(giris(tema)) + kar(kapanis(tema))) * SN_KAR + L.reduce((a, q) => a + soruSure(q, co), 0);
  return kon / k + 0.2 + L.length * (3 + (co ? h + 0.25 : 1.2)) + 1.0;
}

// ───────── "Bankadan doldur" ─────────
// adaylar: kullanılmamış, şüphesiz, sayfa + filtreler; haric(o) true dönerse (ör. yayınlanmış quizde sorulmuş) atlanır
export function adaylar(banka, { sayfa = 'tarih', donem = '', zorluk = '', haric, format = 'harf' } = {}) {
  const S = (banka?.sorular || []).filter((x) => (x.format || 'harf') === format); // ayrı format sayfaları: Her Harfe yalnız formatsız/harf öğeleri görür
  const kullanilmisCevap = new Set(S.filter((x) => x.durum === 'kullanildi' && x.sayfa === sayfa).map((x) => norm(x.cevap)));
  return S.filter((x) => x.sayfa === sayfa && x.durum !== 'kullanildi' && !x.supheli && !kullanilmisCevap.has(norm(x.cevap))
    && (!donem || (donem === TAKIPCI ? takipciMi(x) : x.donem === donem)) && (!zorluk || (zorluk === 'kolay-orta' ? x.zorluk !== 'Zor' : x.zorluk === zorluk)) && !(haric && haric(x)));
}
const sq = (o) => ({ harf: o.harf, soru: o.soru, cevap: o.kisa || o.cevap });
// rnd: 0..1 üreteci (testte sabit tohum). Zor en çok maxZor. Sonra süre sığmazsa uzun soruları aynı harfin kısalarıyla değiştirir.
export function doldur(banka, opt = {}) {
  const { maxZor = 4, rnd = Math.random, co = true, tema = opt.sayfa || 'tarih', harfler } = opt;
  const A = adaylar(banka, opt), byH = {};
  A.forEach((x) => (byH[x.harf] ||= []).push(x));
  const bankaH = new Set((banka?.sorular || []).filter((x) => x.sayfa === (opt.sayfa || 'tarih')).map((x) => x.harf));
  const secim = [], eksik = [], cevaplar = new Set(); let zor = 0;
  for (const h of (harfler || ABC.split(''))) {
    const L = (byH[h] || []).filter((x) => !cevaplar.has(norm(x.cevap)));
    if (!L.length) { if (harfler || bankaH.has(h)) eksik.push(h); continue; }
    let P = L.filter((x) => x.zorluk !== 'Zor' || zor < maxZor);
    if (!P.length) P = L;
    const w = P.map((x) => (x.zorluk === 'Zor' ? 1 : 3)), t = w.reduce((a, b) => a + b, 0); let r = rnd() * t, i = 0;
    while (i < P.length - 1 && (r -= w[i]) > 0) i++;
    const o = P[i]; secim.push(o); cevaplar.add(norm(o.cevap)); if (o.zorluk === 'Zor') zor++;
  }
  const s = sigdir(banka, secim, opt);
  return { secim: s.secim, eksik, degisen: s.degisen, sure: s.sure, fazla: s.fazla };
}
// n harf seç (alfabe sırası): önce kullanılmamışı olmayan/az olan harfler atlanır, sonra atlamalar eşit yayılır; A ve Z korunur
export function harfSec(banka, n, opt = {}) {
  const byH = {}; adaylar(banka, opt).forEach((x) => (byH[x.harf] = (byH[x.harf] || 0) + 1));
  let H = ABC.split('').filter((h) => byH[h]); n = Math.max(1, Math.round(n));
  if (H.length <= n) return H;
  let k = H.length - n; const kor = (h) => h === 'A' || h === 'Z';
  const az = H.filter((h) => !kor(h) && byH[h] < 3).sort((a, b) => byH[a] - byH[b]).slice(0, k);
  H = H.filter((h) => !az.includes(h)); k -= az.length;
  if (k > 0) { const orta = H.filter((h) => !kor(h)), at = new Set(); for (let i = 0; i < k && i < orta.length; i++) at.add(orta[Math.floor((i + 0.5) * orta.length / k)]); H = H.filter((h) => !at.has(h)); }
  return H.slice(0, n);
}
// sayi: 5–26 ya da 'oto' (sığan en fazla). Sığmazsa enFazla: sığan en büyük sayı
export function doldurSayi(banka, opt = {}) {
  const { sayi = 'oto', rnd = Math.random } = opt, tum = harfSec(banka, 99, opt).length;
  const dene = (n) => { const r = doldur(banka, { ...opt, rnd, harfler: harfSec(banka, n, opt) }); r.eksik = []; return r; };
  if (sayi !== 'oto') { const r = dene(+sayi); if (r.fazla) { let m = +sayi - 1; while (m >= 5 && dene(m).fazla) m--; r.enFazla = Math.max(m, 0); } return r; }
  let son = null; for (let n = tum; n >= 5; n--) { son = dene(n); if (!son.fazla) return son; } return son || dene(tum);
}
// süre MAX-1'i aşarsa: en çok kazanç sağlayan harfi aynı harfin daha kısa sorusuyla değiştir; harf atılmaz
export function sigdir(banka, secim, opt = {}) {
  const { co = true, tema = opt.sayfa || 'tarih', maxZor = 4 } = opt, lim = (opt.max || MAX) - 1;
  const A = adaylar(banka, opt); let L = [...secim], degisen = 0;
  const sure = (X) => toplamSure(X.map(sq), { sikis: true, co, tema });
  for (let tur = 0; tur < 40 && sure(L) > lim; tur++) {
    let en = null;
    const zorSay = L.filter((x) => x.zorluk === 'Zor').length;
    L.forEach((x, i) => {
      const kullanilan = new Set(L.filter((_, j) => j !== i).map((y) => norm(y.cevap)));
      for (const y of A) {
        if (y.harf !== x.harf || y.id === x.id || kullanilan.has(norm(y.cevap))) continue;
        if (y.zorluk === 'Zor' && x.zorluk !== 'Zor' && zorSay >= maxZor) continue;
        const kaz = soruSure(sq(x), co) - soruSure(sq(y), co);
        if (kaz > 0.15 && (!en || kaz > en.kaz)) en = { i, y, kaz };
      }
    });
    if (!en) break;
    L[en.i] = en.y; degisen++;
  }
  // hâlâ sığmıyorsa kaç soru fazla (kullanıcı çıkarır; kendiliğinden atılmaz)
  let fazla = 0; if (sure(L) > lim) { const B = [...L].sort((a, b) => soruSure(sq(b), co) - soruSure(sq(a), co)); let X = [...L]; while (X.length && sure(X) > lim) { X = X.filter((x) => x !== B[fazla]); fazla++; } }
  return { secim: L, degisen, sure: sure(L), fazla };
}
// 🔄 Değiştir: aynı harften başka kullanılmamış soru (listede olmayan cevap); kisa=true ise daha kısa olanı tercih eder
export function degistir(banka, mevcut, listedeCevaplar, opt = {}) {
  const { rnd = Math.random, kisa = false, co = true } = opt;
  const L = adaylar(banka, opt).filter((x) => x.harf === mevcut.harf && x.id !== mevcut.id && !listedeCevaplar.has(norm(x.cevap)));
  if (!L.length) return null;
  if (kisa) { const m = L.filter((x) => soruSure(sq(x), co) < soruSure(sq(mevcut), co) - 0.15).sort((a, b) => soruSure(sq(a), co) - soruSure(sq(b), co)); return m[0] || null; }
  return L[Math.floor(rnd() * L.length)];
}

// sayılar: sayfa başına ve harf başına kullanılmamış / kullanılmış / şüpheli
export function sayilar(banka, sayfa, format = 'harf') {
  const out = { kullanilmamis: 0, kullanildi: 0, supheli: 0, harf: {} };
  for (const x of banka?.sorular || []) {
    if (x.sayfa !== sayfa || fmtN(x.format) !== fmtN(format)) continue; const h = (out.harf[x.harf] ||= { kullanilmamis: 0, kullanildi: 0, supheli: 0 });
    if (x.durum === 'kullanildi') { out.kullanildi++; h.kullanildi++; } else if (x.supheli) { out.supheli++; h.supheli++; } else { out.kullanilmamis++; h.kullanilmamis++; }
  }
  return out;
}

// video bitti → kullanılan banka öğeleri "kullanildi" (idempotent). ids: script.json'daki banka_ids; sorular: [{harf, a}] (yapıştırılan sorular da eşleşir)
export function kullanildiIsaretle(banka, slug, tema, ids = [], sorular = []) {
  const I = new Set(ids), deg = [];
  const eslesen = (x) => I.has(x.id) || (fmtN(x.format) === 'harf' && sorular.some((q) => (!q.harf || q.harf === x.harf) && q.a && [norm(x.cevap), norm(x.kisa)].includes(norm(String(q.a).replace(/[.]+$/, '')))));
  for (const x of banka?.sorular || []) {
    if (x.sayfa !== tema || !eslesen(x)) continue;
    if (x.durum === 'kullanildi' && x.kullanildigi_quiz) continue;
    x.durum = 'kullanildi'; x.kullanildigi_quiz = slug; deg.push(x.id);
  }
  return deg;
}

// ───────── İletişim / soru önerileri (dashboard/iletisim.html, api.mjs iletisim_*) ─────────
// gönderen adı: "@Kullanici.Adi" / "instagram.com/x" → "@kullanici.adi"; boşluklu ise serbest isim (en çok 30 karakter)
export function gonderenNorm(s) {
  let t = String(s ?? '').replace(/<[^>]*>/g, '').replace(/[\u0000-\u001f<>]/g, '').trim();
  t = t.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/.*$/, '').trim();
  if (!t) return '';
  if (/^anon[iı]m$/i.test(t)) return 'anonim';
  const h = t.replace(/^@+/, '');
  if (/^[A-Za-z0-9._]{1,30}$/.test(h)) return '@' + h.toLowerCase();
  return t.replace(/\s+/g, ' ').slice(0, 30);
}
// öneri daha önce var mı? banka (400) + yedek + yayınlanmış quizler (eski: [{q,a,harf,kaynak}]) + önceki öneriler → {tur, kaynak} | null
export function oneriTekrar(o, { banka, yedek, eski = [], oneriler = [] } = {}) {
  const x = ogeYap({ harf: o.harf, soru: o.soru, cevap: o.cevap }, 'tarih');
  for (const [B, ad] of [[banka, 'soru bankası'], [yedek, 'yedek banka']]) for (const y of B?.sorular || []) {
    const t = tekrarTuru(x, y); if (t === 'birebir' || t === 'soru' || (t === 'cevap' && benzer(x.soru, y.soru) >= 0.4)) return { tur: 'banka', kaynak: `${ad} ${y.id}`, eslesen: { harf: y.harf, soru: y.soru, cevap: y.cevap } };
  }
  const s = sorulmusMu(x, eski); if (s) return { tur: 'quiz', kaynak: s.kaynak || 'önceki quiz', eslesen: { harf: s.harf || '', soru: s.q || '', cevap: s.a || '' } };
  for (const y of oneriler) { if (y.durum === 'reddedildi') continue; const t = tekrarTuru(x, { sayfa: 'tarih', soru: y.soru, cevap: y.cevap }); if (t === 'birebir' || t === 'soru') return { tur: 'oneri', kaynak: `öneri ${y.kod}`, eslesen: { harf: y.harf, soru: y.soru, cevap: y.cevap } }; }
  return null;
}
// öneri için TÜM eşleşmeler: [{kaynak:'banka'|'yedek'|'quiz'|'oneri', id, kullanildi, quiz, harf, soru, cevap, tur}] (en güçlü önce)
export function oneriEslesmeler(o, { banka, yedek, eski = [], oneriler = [], haricKod = '', haricId = '' } = {}) {
  const x = ogeYap({ harf: o.harf, soru: o.soru, cevap: o.cevap }, 'tarih'), out = [];
  for (const [B, ad] of [[banka, 'banka'], [yedek, 'yedek']]) for (const y of B?.sorular || []) {
    if (haricId && y.id === haricId) continue; if (y.durum === 'degistirildi') continue;
    const t = tekrarTuru(x, y); if (t === 'birebir' || t === 'soru' || (t === 'cevap' && benzer(x.soru, y.soru) >= 0.4))
      out.push({ kaynak: ad, id: y.id, tur: t, kullanildi: y.durum === 'kullanildi', quiz: y.kullanildigi_quiz || null, harf: y.harf, soru: y.soru, cevap: y.kisa || y.cevap, gonderen: y.gonderen || '' });
  }
  for (const s of eski || []) { if (sorulmusMu(x, [s])) out.push({ kaynak: 'quiz', quiz: s.kaynak || 'önceki quiz', harf: s.harf || '', soru: s.q || '', cevap: s.a || '', kullanildi: true }); }
  for (const y of oneriler) { if (y.kod === haricKod || y.durum === 'reddedildi') continue; const t = tekrarTuru(x, { sayfa: 'tarih', soru: y.soru, cevap: y.cevap });
    if (t === 'birebir' || t === 'soru') out.push({ kaynak: 'oneri', kod: y.kod, zaman: y.zaman, durum: y.durum, tur: t, harf: y.harf, soru: y.soru, cevap: y.cevap }); }
  const R = { birebir: 0, soru: 1, cevap: 2 }; return out.sort((a, c) => (R[a.tur] ?? 1) - (R[c.tur] ?? 1)).slice(0, 12);
}
// video açıklaması (caption): bölüm (kapakla aynı), kapak kancası, soru + ZOR sayısı, soru önerenlere teşekkür, iletişim linki
export const ILETISIM_URL = 'https://animasyonlu-tarih.netlify.app/iletisim';
export const RIZA_METIN = "Kullanıcı adımın/ismimin videoda ve açıklamada 'Soran' olarak gösterilmesine izin veriyorum.";
// Soran yalnız rıza (veya yönetici elle onayı) varsa gösterilir; rızasız eski kayıt = anonim
export function soranGoster(x) { const g = gonderenNorm(x?.gonderen); if (!g || g === 'anonim') return 'anonim'; return (x.riza?.verildi === true || x.riza_override === true) ? g : 'anonim'; }
export const FORMAT_ACIK = { dogru_yanlis: ['Doğru mu yanlış mı? ✅❌', 'Her ifadeyi oku, 3 saniyede karar ver!'], soz_kimin: ['Bu söz kimin? 💬', 'Ünlü sözlerin gerçek sahipleri; bazıları sandığın kişi değil!'], cengel: ['Çengel bulmaca! 🧩 Kaydet, sonra tekrar çöz 📌', 'İpucunu dinle, 3 saniyede cevabı bul; harfler kutulara dolsun ✍️'] };
export const HESAP_VARS = { tarih: '@animasyon.tarih', spor: '@animasyon.spor', astro: '@astroloji' };
const hesapSatir = (tema, hesap) => (hesap && hesap !== (HESAP_VARS[tema] || HESAP_VARS.tarih) ? [`📲 Takip et: ${hesap}`] : []);
export const ARKADAS = '👀 Kaçını bildin? Arkadaşına gönder, bakalım o kaç tane bilecek!';
export function aciklamaYap({ hesap = '', tema = 'tarih', n, nZor = 0, bolum = '', kanca = '', soranlar = [], link = ILETISIM_URL, format = '' } = {}) {
  if (FORMAT_ACIK[format]) { // yeni formatlar: kendi başlığı, harf yok
    const k = up(String(kanca || '{n} SORU · KAÇINI BİLECEKSİN?').replace('{n}', n)).trim(), G = (soranlar || []).map((o) => gonderenNorm(typeof o === 'string' ? o : o?.soran)).filter((g) => g && g !== 'anonim');
    return [[up(bolum).trim(), k].filter(Boolean).join(' · '), '', ARKADAS, '', FORMAT_ACIK[format][0], FORMAT_ACIK[format][1], `${n} soru. Bakalım kaçını bileceksin? 🤔`, 'Puanını yorumlara yaz 👇', '',
      ...(G.length ? ['🙌 Soru önerenler:', ...G.map((g) => `🙋 Soru: ${g}`), ''] : []), `💡 Soru öner / iletişim: ${link}`, ...hesapSatir(tema, hesap)].join('\n');
  }
  const spor = tema === 'spor', k = up(String(kanca || '{n} SORU · KAÇINI BİLECEKSİN?').replace('{n}', n)).trim();
  // soranlar: ["@a"] veya [{harf:"G", soran:"@a"}] — harf varsa "🙋 G harfi sorusu: @a" yazilir (soru başına bir satır; cevap asla yazılmaz)
  const S = [], H = [];
  for (const it of soranlar || []) { const o = typeof it === 'string' ? { soran: it } : (it || {}); const g = gonderenNorm(o.soran); if (!g || g === 'anonim') continue; if (o.harf) H.push(`🙋 ${up(o.harf)} harfi sorusu: ${g}`); else if (!S.includes(g)) S.push(g); }
  const L = [[up(bolum).trim(), k].filter(Boolean).join(' · '), '', ARKADAS, '',
    spor ? 'Her harfe bir spor sorusu! ⚽' : tema === 'astro' ? 'Her harfe bir astroloji sorusu! 🔮' : 'Her harfe bir tarih sorusu! 🏛️',
    `${n} soru${nZor ? `, ${nZor} ZOR soru 🔥` : ''}. Bakalım kaçını bileceksin? 🤔`,
    'Videoyu durdurmak yok, puanını yorumlara yaz 👇', ''];
  if (H.length) { L.push('🙌 Soru önerenler:', ...H, '(Sen de iletişim linkinden soru öner)'); }
  else if (S.length) L.push(`Soru önerenler: ${S.join(', ')} (Sen de iletisim linkinden soru öner)`);
  L.push(`💡 Soru öner / iletişim: ${link}`, ...hesapSatir(tema, hesap));
  return L.join('\n');
}

// ───────── Hızlı Stüdyo "Durum" yardımcıları (panel + fonksiyon + testler ortak) ─────────
// Bankada takipçi önerisi mi? (gelen kutusundan "bankaya ekle" → gonderen + oneri_kod; elle içe aktarmada kaynak: "öneri")
export const TAKIPCI = '__takipci__';
export const takipciMi = (x) => !!(x && (x.oneri_kod || /^öneri|^oneri/i.test(String(x.kaynak || '')) || (x.gonderen && x.gonderen !== 'anonim')));
// script.json → açıklama her zaman GÜNCEL kapak (bölüm/kanca) + o projenin soranlarından (kayıtlı eski metin değil)
export function projeSoranlar(sc) {
  const H = sc?.sahneler || [], out = [];
  for (let i = 1; i < H.length - 1; i += 2) { const s = H[i]; if (s?.soran) out.push({ harf: String((s.lines || [''])[0]).split(' harfi.')[0].trim(), soran: s.soran }); }
  return out;
}
export function projeAciklama(sc, bolumVars = '') {
  const H = sc?.sahneler || [], n = Math.max(0, Math.floor((H.length - 2) / 2)), nZor = H.filter((s, i) => i % 2 === 1 && s?.zorluk === 'zor').length;
  const K = sc?.kapak && typeof sc.kapak === 'object' ? sc.kapak : {};
  const bolum = K.bolum || (sc?.bolum_no ? `${sc.bolum_no}. BÖLÜM` : bolumVars);
  if (FORMAT_ACIK[sc?.format]) return aciklamaYap({ hesap: sc?.hesap, format: sc.format, tema: temaN(sc?.tema), n: (sc.sorular || []).length || n, bolum, kanca: K.kanca || '', soranlar: (sc.sorular || []).map((q) => q.soran).filter(Boolean) });
  return aciklamaYap({ hesap: sc?.hesap, tema: temaN(sc?.tema), n, nZor, bolum, kanca: K.kanca || '', soranlar: projeSoranlar(sc) });
}
// Yoruma sabitlenecek mesaj (cevap anahtarı DEĞİL): rızalı soranlar varsa teşekkür, yoksa genel etkileşim
export function sabitYorum(soranlar = [], n = 22) {
  const L = (soranlar || []).map((o) => ({ harf: up(o.harf || ''), g: gonderenNorm(o.soran) })).filter((o) => o.g && o.g !== 'anonim');
  if (L.length) return `Bu bölümde soru önerenler 🙌 ${L.map((o) => (o.harf ? `${o.harf} harfi: ${o.g}` : o.g)).join(' · ')} — Sen de bio'daki linkten soru öner!`;
  return `Kaç tane bildin? 👇 ${n}/${n} yapan var mı?`;
}
// Uyarı metninden harf ("Ç sesi cevaba benzemiyor" → "Ç")
export const uyariHarf = (s) => { const m = /^\s*([A-ZÇĞİÖŞÜ])(?=\s|:|$)/.exec(String(s || '')); return m ? m[1] : ''; };
// Harf → video saniyesi: zamanlar (harf_quiz.py times.json: [{harf, soru_t, cevap_t}]) yoksa segmentler.json'dan ("X harfi." satırı)
// segmentler.json ses zamanıdır: videoya kabaca çevrilir (tempo + her sorudan sonra düşünme/bekleme), "tahmini" işaretlenir
export function harfZamanlari(zamanlar, segmentler, sc = {}) {
  const o = {};
  if (Array.isArray(zamanlar)) for (const z of zamanlar) if (z?.harf && o[z.harf] == null) o[z.harf] = { soru: Number(z.soru_t) || 0, cevap: Number(z.cevap_t ?? z.soru_t) || 0 };
  if (Object.keys(o).length) return o;
  const S = segmentler?.segmentler || segmentler || [];
  const tp = Number(sc?.tempo) || 1.1, ek = (Number(sc?.dusunme) || 3) + (Number(sc?.bekleme) || 0.5) + 0.25; let k = 0;
  if (Array.isArray(S)) S.forEach((s, i) => { const m = /^(\S+) harfi\./.exec(s?.satir || ''); if (!m || o[m[1]] != null) return;
    const soru = (Number(s.bas) || 0) / tp + k * ek; o[m[1]] = { soru: Math.round(soru * 10) / 10, cevap: Math.round((soru + ((Number(s.bit) || 0) - (Number(s.bas) || 0)) / tp + (Number(sc?.dusunme) || 3)) * 10) / 10, tahmini: true }; k++; });
  return o;
}
// Paylaşım saati önerisi (Europe/Istanbul = UTC+3, yaz saati yok). medya: [{zaman, izlenme, erisim}]
const IST = 3 * 3600e3, GUN = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
export function enIyiSaat(medya, simdi = new Date()) {
  const M = (medya || []).map((m) => ({ t: Date.parse(String(m?.zaman || '').replace(/([+-]\d\d)(\d\d)$/, '$1:$2')), v: Number(m?.izlenme ?? m?.erisim) })).filter((m) => Number.isFinite(m.t) && m.v > 0);
  if (M.length < 5) return { yok: true, neden: `Yeterli veri yok (${M.length} gönderi; en az 5 gerekli)`, metin: 'Veri az: genelde 19:00–22:00 arası iyi çalışır.' };
  const ort = M.reduce((t, m) => t + m.v, 0) / M.length, S = {}, D = {};
  for (const m of M) { const d = new Date(m.t + IST), h = d.getUTCHours(), g = d.getUTCDay(); (S[h] ||= []).push(m.v / ort); (D[g] ||= []).push(m.v / ort); }
  const av = (a) => a.reduce((t, x) => t + x, 0) / a.length;
  const saatler = Object.entries(S).map(([h, a]) => ({ saat: +h, n: a.length, skor: av(a) })).filter((x) => x.n >= 2).sort((a, b) => b.skor - a.skor);
  if (!saatler.length) return { yok: true, neden: 'Aynı saatte en az 2 gönderi yok', metin: 'Veri az: genelde 19:00–22:00 arası iyi çalışır.' };
  const en = saatler[0], gunler = Object.entries(D).map(([g, a]) => ({ gun: +g, n: a.length, skor: av(a) })).filter((x) => x.n >= 2).sort((a, b) => b.skor - a.skor);
  const now = new Date(simdi.getTime() + IST), hNow = now.getUTCHours() + now.getUTCMinutes() / 60;
  const ne = hNow < en.saat + 0.5 ? 'bugün' : 'yarın', hh = String(en.saat).padStart(2, '0');
  const yuzde = Math.round((en.skor - 1) * 100);
  return { saat: en.saat, gun: gunler[0] ? GUN[gunler[0].gun] : null, n: M.length,
    metin: `En iyi saat: ${ne} ${hh}:30 civarı`,
    neden: `Son ${M.length} gönderide ${hh}:00–${String((en.saat + 1) % 24).padStart(2, '0')}:00 arası paylaşılanlar (${en.n} gönderi) ortalamadan %${Math.abs(yuzde)} ${yuzde >= 0 ? 'fazla' : 'az'} izlendi${gunler[0] ? ` · en iyi gün: ${GUN[gunler[0].gun]}` : ''}.` };
}
// Bölüm: "yayınlandı" işaretli projeler varsa onlara göre (son yayınlanan sürüme kadarki videolu sürümler), yoksa tüm videolu sürümler
export function bolumSay(rels, tema, haric = '', yayinlanan = null) {
  const on = `video-her-harfe-${tema}-`;
  const L = (rels || []).filter((r) => r && typeof r.tag_name === 'string' && r.tag_name.startsWith(on) && r.tag_name !== `video-${haric}` && !r.draft && (r.assets || []).some((a) => a.name === 'video.mp4'))
    .sort((a, b) => String(a.published_at || a.created_at).localeCompare(String(b.published_at || b.created_at)));
  const Y = yayinlanan ? Object.keys(yayinlanan).filter((s) => s.startsWith(`her-harfe-${tema}-`) && s !== haric) : [];
  const son = Y.length ? L.reduce((k, r, i) => (Y.includes(r.tag_name.slice(6)) ? i : k), -1) : -1; // yayınlanan sürüm bulunamazsa sürüm sayısına düşülür
  if (son >= 0) return son + 2;
  return L.length + 1;
}

// 🪄 Düzenle önerisi (kural tabanlı, LLM yok): takipçi sorusunu toparlar; olguları/sayıları/isimleri değiştirmez.
// → { oneri:{harf,soru,cevap,kisa,alt}, toparli:{soru,alt} (kısaltmasız), kisaltildi, sure:{once,sonra}, uyarilar:[] }
const ilkBuyuk = (s) => (s ? up(s[0]) + s.slice(1) : s);
const B0 = '(?<![A-Za-zÇĞİÖŞÜçğıöşü])';
const KISALT = [[new RegExp(B0 + 'tarihte\\s+', 'giu'), ''], [new RegExp(B0 + 'ünlü\\s+', 'giu'), ''], [/hangisidir\s*\?$/iu, 'hangisi?'], [/(^|\s)(?![^\s]*[ıiuü]n\s)([^\s]+\s)adı nedir\s*\?$/iu, '$1$2nedir?'], [/\skişi kimdir\s*\?$/iu, ' kimdir?'], [/\solan kimdir\s*\?$/iu, ' kimdir?']];
export function soruToparla(r, { kisalt = true, limSn = 5.5, limKar = 80 } = {}) {
  const uyarilar = [];
  let soru = String(r.soru ?? '').replace(/[|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/\s+([,.;:?!])/g, '$1').replace(/([,;:?!])(?=[^\s\d?!.,'’")])/gu, '$1 ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/([?!.])\1+/g, '$1');
  if (/^(ne|kim|hangi|kaç|nere|nasıl|niçin|neden)|\b(mi|mı|mu|mü|midir|mıdır|kimdir|nedir|hangisi(dir)?|kaçtır|nerededir|nereye|nereden|neresidir|kaç|ne|kim|hangi)\b[^\s]*\.?$/iu.test(soru) && !/[?]$/.test(soru)) soru = soru.replace(/[.!]$/, '') + '?';
  soru = ilkBuyuk(soru);
  const altTemiz = (a) => String(a ?? '').replace(/[|]+/g, ' - ').replace(/\s+/g, ' ').split(/\s+[-–—·|]\s+|\s*·\s*/).map((x) => x.replace(/^[\s\-–—|.,·]+|[\s\-–—|,·]+$/g, '').replace(/\.$/, '').trim()).filter(Boolean).join(' · ');
  let alt = altTemiz(r.alt);
  const cevap = up(String(r.cevap ?? '').replace(/\s+/g, ' ').trim().replace(/[.]+$/, ''));
  const kisa = kisaCevap(cevap), hc = ilkHarf(cevap); let harf = up(String(r.harf ?? '').trim()).slice(0, 1);
  if (hc && harf && harf !== hc) uyarilar.push(`Harf ${harf} → ${hc} düzeltildi (cevap "${cevap}" ile başlıyor)`);
  if (hc) harf = hc; if (!/^[A-Za-zÇĞİÖŞÜçğıöşü]/.test(cevap)) uyarilar.push('Cevap harfle başlamıyor gibi görünüyor');
  const toparli = { soru, alt };
  const sn = (s) => soruSure({ harf, soru: s, cevap: kisa });
  const once = sn(soru); let kisaltildi = false;
  if (kisalt && (once > limSn || soru.length > limKar)) {
    let s = soru; const ek = [];
    s = s.replace(/\s*\(([^)]+)\)\s*/g, (m, p) => { ek.push(p.trim()); return ' '; }).replace(/\s+([?.,])/g, '$1').replace(/\s+/g, ' ').trim();
    for (const [re, y] of KISALT) s = s.replace(re, y);
    s = ilkBuyuk(s.replace(/\s+/g, ' ').trim());
    if (s !== soru) { kisaltildi = true; soru = s; if (ek.length) alt = altTemiz([alt, ...ek].filter(Boolean).join(' · ')); }
  }
  const sonra = sn(soru);
  if (sonra > limSn) uyarilar.push(`Hâlâ uzun (~${sonra.toFixed(1)} sn) — elle kısaltmayı düşün`);
  const harfler = String(r.soru ?? '').replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, '');
  if (harfler.length >= 6 && harfler === up(harfler)) uyarilar.push('Soru TAMAMEN BÜYÜK harfle yazılmış');
  if (soru.length < 15) uyarilar.push('Soru çok kısa (<15 karakter)');
  return { oneri: { harf, soru, cevap, kisa, alt }, toparli, kisaltildi, sure: { once: +once.toFixed(1), sonra: +sonra.toFixed(1) }, uyarilar };
}

// ───────── yapıştırılan soru metnini çöz (Hızlı Stüdyo #metin) ─────────
// Desteklenen: "H | Soru | CEVAP | alt", tab, "H - Soru - CEVAP - alt", "H) / H. / H: / H — Soru", "1. A - ...",
// "Cevap:/Cevabı:/C:/→/=" aynı ya da sonraki satırda, "Alt bilgi:/Not:" satırı, madde işaretleri, WhatsApp "[18:48, 29.11.2026] Ad:" önekleri,
// "A Soru? Cevap" (cevap soru işaretinden sonra). "#" ile başlayan satırlar yok sayılır.
const PABC = 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ';
const HR = 'A-Za-zÇĞİÖŞÜçğıöşü';
const CEV_RE = /^(?:cevab[ıi]|cevap|cvp|yan[ıi]t|c)\s*[:=]\s*|^(?:→|=>|->|=)\s*/i;
const ALT_RE = /^(?:alt\s*bilgi(?:si)?|ek\s*bilgi|a[çc][ıi]klama|bilgi|not)\s*[:=]\s*/i;
export function satirTemizle(s) {
  return String(s ?? '').replace(/[\u200b\u200e\u200f\ufeff]/g, '').replace(/\u00a0/g, ' ')
    .replace(/^\s*\[\d{1,2}[:.]\d{2}(?::\d{2})?(?:\s*[AP]M)?(?:,\s*[\d./-]+)?\]\s*[^:\n]{1,60}?:\s*/i, '')
    .replace(/^\s*\d{1,2}[./]\d{1,2}[./]\d{2,4},?\s+\d{1,2}:\d{2}\s*-\s*[^:\n]{1,60}?:\s*/, '')
    .replace(/^\s*(?:[•●▪▫◦►▶➤✅✔☑*·]+\uFE0F?|[-–—](?=\s))\s*/u, '')
    .replace(/^\s*\d{1,3}\s*[.)\-–]\s*(?=\S)/, '').trim();
}
const cevapAlt = (c) => { // "Venüs - alt" / "Venüs (alt)" / "Venüs Alt bilgi: x"
  let cev = String(c || '').trim(), alt = '';
  const am = cev.match(/^(.*?)\s+(?:alt\s*bilgi(?:si)?|not)\s*:\s*(.+)$/i); if (am) { cev = am[1]; alt = am[2]; }
  const pm = cev.match(/^(.*?)\s+[-–—|]\s+(.+)$/); if (pm) { cev = pm[1]; alt = [pm[2], alt].filter(Boolean).join(' · '); }
  const pa = cev.match(/^(.+?)\s*\((.+)\)\s*$/); if (pa && !alt) { cev = pa[1]; alt = pa[2]; }
  return { cevap: cev.replace(/[.]+$/, '').trim(), alt: alt.trim() };
};
const soruTemiz = (s) => String(s || '').replace(/^Soru\s*:\s*/i, '').replace(/\s+/g, ' ').trim();
function tekSatir(x) {
  if (x.includes('|') || x.includes('\t')) {
    const p = x.split(/\s*[|\t]\s*/).map((y) => y.trim()); while (p.length && !p[p.length - 1]) p.pop();
    if (p.length >= 3 && new RegExp(`^[${HR}]$`, 'u').test(p[0])) return { harf: up(p[0]), soru: soruTemiz(p[1]), cevap: p[2].replace(/^Cevap\s*:\s*/i, '').replace(/[.]+$/, ''), alt: p.slice(3).filter(Boolean).join(' · ') };
    if (p.length >= 2 && !new RegExp(`^[${HR}]$`, 'u').test(p[0])) { const c = p[1].replace(/^Cevap\s*:\s*/i, '').replace(/[.]+$/, ''); return { harf: ilkHarf(c), soru: soruTemiz(p[0]), cevap: c, alt: p.slice(2).filter(Boolean).join(' · ') }; }
    if (p.length === 2) return { harf: up(p[0]), soru: soruTemiz(p[1]), cevap: '', alt: '' };
    return null;
  }
  let harf = '', body = x;
  const h = x.match(new RegExp(`^([${HR}])(?:\\s*[-–—.):]\\s*|\\s+)(\\S.*)$`, 'u'));
  if (h) { harf = up(h[1]); body = h[2]; }
  body = body.replace(/^Soru\s*:\s*/i, '');
  const cm = body.match(/^(.*?)\s*(?:\b(?:cevab[ıi]|cevap|cvp)\s*[:=]|\sC\s*:|→|=>|\s=\s)\s*(.*)$/i);
  let soru = '', rest = '';
  if (cm) { soru = cm[1]; rest = cm[2]; }
  else {
    const p = body.split(/\s+[-–—]\s+/);
    if (p.length >= 2) { soru = p[0]; rest = p.slice(1).join(' - '); }
    else if (/\?/.test(body)) { const k = body.lastIndexOf('?'); soru = body.slice(0, k + 1); rest = body.slice(k + 1).replace(/^[\s:\-–—=]+/, ''); }
    else if (harf) { soru = body; }
    else return null;
  }
  const ca = cevapAlt(rest);
  if (!harf && !ca.cevap) { if (!/\?\s*$/.test(soru)) return null; }
  return { harf: harf || ilkHarf(ca.cevap), soru: soruTemiz(soru), cevap: ca.cevap, alt: ca.alt };
}
export function metinAyir(metin) {
  const sat = String(metin ?? '').replace(/\r/g, '').split('\n');
  const sorular = [], anlasilmayan = [], ARA = new Map(); let bekl = null, son = null;
  const uzat = (q, n) => { const a = ARA.get(q); if (a) a[1] = n; };
  const bitir = () => { if (bekl) { if (bekl.q.cevap) { sorular.push(bekl.q); son = bekl.q; } else anlasilmayan.push({ no: bekl.no, satir: bekl.ham }); bekl = null; } };
  sat.forEach((ham, i) => {
    if (/^\s*#/.test(ham)) return;
    const x = satirTemizle(ham); if (!x) return;
    const al = x.match(ALT_RE);
    if (al) { const hedef = bekl?.q.cevap ? bekl.q : !bekl ? son : null; if (hedef) { hedef.alt = [hedef.alt, x.slice(al[0].length).trim()].filter(Boolean).join(' · '); uzat(hedef, i + 1); return; } }
    const cm = x.match(CEV_RE);
    if (bekl && !bekl.q.cevap && (cm || !/\?/.test(x))) { const ca = cevapAlt(cm ? x.slice(cm[0].length) : x); if (ca.cevap) { bekl.q.cevap = ca.cevap; bekl.q.alt = [bekl.q.alt, ca.alt].filter(Boolean).join(' · '); if (!bekl.q.harf) bekl.q.harf = ilkHarf(ca.cevap); uzat(bekl.q, i + 1); return; } }
    if (cm && !bekl && son && !son.cevap) { son.cevap = cevapAlt(x.slice(cm[0].length)).cevap; uzat(son, i + 1); return; }
    bitir();
    const r = tekSatir(x);
    if (!r || !r.soru) { anlasilmayan.push({ no: i + 1, satir: ham.trim() }); son = null; return; }
    bekl = { q: r, no: i + 1, ham: ham.trim() }; ARA.set(r, [i + 1, i + 1]);
    if (r.cevap) bitir();
  });
  bitir();
  return { sorular, anlasilmayan, satirlar: sorular.map((q) => ARA.get(q) || [0, 0]) }; // satirlar: her sorunun [ilk, son] satır no'su
}
export function kartAyir(metin, format) {
  const sorular = [], anlasilmayan = [];
  String(metin ?? '').replace(/\r/g, '').split('\n').forEach((sat, i) => {
    if (/^\s*#/.test(sat)) return; const x = satirTemizle(sat); if (!x) return;
    const p = (x.includes('|') ? x.split('|') : x.includes('\t') ? x.split('\t') : x.replace(/\s+[-–—](?=\s+[-–—]\s)/g, ' -\u0001').split(/\s+[-–—]\s+|\s*-\u0001|\s*(?:→|=>)\s*/)).map((y) => y.trim());
    if (p.length < 2) { anlasilmayan.push({ no: i + 1, satir: sat.trim() }); return; }
    if (format === 'dogru_yanlis') { const d = up(p[1]).replace(/[^A-ZÇĞİÖŞÜ]/g, ''); sorular.push({ harf: '', soru: p[0], cevap: d.startsWith('D') ? 'DOĞRU' : d.startsWith('Y') ? 'YANLIŞ' : p[1], alt: p.slice(2).filter(Boolean).join(' · ') }); }
    else sorular.push({ harf: '', soru: p[0].replace(/^["“”']+|["“”']+$/g, ''), cevap: p[1], yanlis: p.length > 3 ? p[2] : '', alt: p.length > 3 ? p.slice(3).filter(Boolean).join(' · ') : (p[2] || '') });
  });
  return { sorular, anlasilmayan };
}
// 📥 Toplu ekle: yapıştırılan düz metin / .txt → satır satır sonuç [{no, satir, q?, hata?}]. Boş satır, "BÖLÜM 1" gibi başlık ve sütun başlığı satırları atlanır.
const BASLIK_RE = /^\s*(?:#|(?:b[öo]l[üu]m|k[ıi]s[ıi]m|kategori|konu|ba[şs]l[ıi]k|sayfa)\b[^|\t]*$|(?:no\s*[|\t]\s*)?(?:harf|[iİ]fade|s[öoÖO]z|soru(?:\s*metni)?)\s*[|\t]\s*(?:soru|cevap|do[ğg]ru|sahib|kim)[^]*$)/iu;
export function topluAyir(metin, format = 'harf') {
  const f = fmtN(format), out = [];
  const sat = String(metin ?? '').replace(/^\ufeff/, '').replace(/\r/g, '').split('\n');
  const tut = (ham) => ham.replace(/\t+/g, '\t').replace(/^\s*\d{1,4}\s*\t/, '').replace(/\t\s*$/, ''); // Excel: "No" sütunu, boş hücreler
  if (f === 'harf') {
    const temizS = sat.map((x) => (BASLIK_RE.test(x) ? '' : tut(x)));
    const { sorular, anlasilmayan, satirlar } = metinAyir(temizS.join('\n'));
    sorular.forEach((q, k) => out.push({ no: satirlar[k][0], son: satirlar[k][1], satir: [q.harf, q.soru, q.cevap].join(' | '), q: { ...q, harf: up(q.harf) }, hata: !q.harf || ilkHarf(q.cevap) !== up(q.harf) ? 'harf cevapla uyuşmuyor' : '' }));
    for (const a of anlasilmayan) out.push({ no: a.no, satir: a.satir, hata: 'anlaşılamadı' });
    return out;
  }
  sat.forEach((ham, i) => {
    if (!ham.trim() || BASLIK_RE.test(ham)) return;
    const { sorular } = kartAyir(tut(ham), f), q = sorular[0];
    let hata = !q ? 'ayraç yok (| ya da tab)' : !q.soru ? 'ifade/söz boş' : f === 'dogru_yanlis' && !['DOĞRU', 'YANLIŞ'].includes(q.cevap) ? 'ikinci sütun DOĞRU/YANLIŞ olmalı' : !q.cevap ? 'söz sahibi boş' : '';
    out.push({ no: i + 1, satir: ham.trim(), ...(q ? { q } : {}), hata });
  });
  return out;
}
// 📥 Toplu ekle kopya denetimi: bankanın KULLANILMAMIŞ soruları (aynı sayfa+format), listenin kendi içi ve (bilgi) kullanılmış sorular.
// Aday arama: cevap + kök kelime indeksi (500 satır × binlerce banka sorusu hızlı kalsın). sonuc[i]: null | { tur: 'banka'|'liste'|'kullanilmis', id?, soru, cevap, ilk? }
const kopyaMi = (o, x) => { const t = tekrarTuru(o, x); return t === 'birebir' || t === 'soru' || (t === 'cevap' && benzer(o.soru, x.soru) >= 0.4); };
function kopyaIndeks() {
  const L = [], tok = new Map(), cev = new Map(), koy = (M, k, v) => { let a = M.get(k); if (!a) M.set(k, (a = [])); a.push(v); };
  return {
    ekle(x) { const k = L.push(x) - 1; for (const t of new Set(kok(x.soru))) koy(tok, t, k); const c = norm(x.cevap); if (c) koy(cev, c, k); },
    bul(o) {
      const s = new Set(cev.get(norm(o.cevap)) || []);
      for (const t of new Set(kok(o.soru))) { const a = tok.get(t) || []; if (a.length <= 400) a.forEach((k) => s.add(k)); } // çok yaygın kök tek başına aday üretmez
      for (const k of [...s].sort((a, b) => a - b)) if (kopyaMi(o, L[k])) return L[k];
      return null;
    },
  };
}
export function topluKopya(T, banka, sayfa = 'tarih', format = 'harf') {
  const f = fmtN(format), sy = temaN(sayfa), yeni = kopyaIndeks(), kul = kopyaIndeks(), liste = kopyaIndeks();
  const oge = (x, ek) => ({ sayfa: sy, format: f, soru: String(x.soru || ''), cevap: String(x.cevap || ''), ...ek });
  for (const x of banka?.sorular || []) { if (temaN(x.sayfa) !== sy || fmtN(x.format) !== f || !x.soru) continue; (x.durum === 'kullanildi' ? kul : yeni).ekle(oge(x, { id: x.id })); }
  const oz = { banka: 0, liste: 0, kullanilmis: 0 };
  const sonuc = (T || []).map((t, i) => {
    if (!t.q || t.hata || !t.q.soru) return null;
    const o = oge(t.q, { i }); let m;
    if ((m = yeni.bul(o))) { oz.banka++; return { tur: 'banka', id: m.id, soru: m.soru, cevap: m.cevap }; }
    if ((m = liste.bul(o))) { oz.liste++; return { tur: 'liste', ilk: m.i, soru: m.soru, cevap: m.cevap }; }
    liste.ekle(o);
    if ((m = kul.bul(o))) { oz.kullanilmis++; return { tur: 'kullanilmis', id: m.id, soru: m.soru, cevap: m.cevap }; }
    return null;
  });
  return { sonuc, oz, n: oz.banka + oz.liste };
}
// T öğesinin metindeki satır numaraları (1 tabanlı)
export const topluSatirlar = (t) => { const a = t?.no || 0, b = t?.son || a; const o = []; for (let k = a; k && k <= b; k++) o.push(k); return o; };
// verilen T öğelerini metinden sil (satır bazında)
export function topluSatirSil(metin, ogeler) {
  const sil = new Set(ogeler.flatMap(topluSatirlar));
  return String(metin ?? '').replace(/^﻿/, '').replace(/\r/g, '').split('\n').filter((_, k) => !sil.has(k + 1)).join('\n');
}
// ✂️ uzun soru sınırı (karakter): Her Harfe 70 (≤10 kelime); kart formatlarında ifade/söz biraz daha uzun olabilir
export const UZUN_SINIR = { harf: 70, cengel: 70, dogru_yanlis: 90, soz_kimin: 100 };
export const uzunMu = (q, format = 'harf') => String(q?.soru || '').length > UZUN_SINIR[fmtN(format)];
// kısaltılmış soruyu metne yaz: satırda eski soru aynen geçiyorsa yalnız onu değiştir, yoksa satır(lar)ı kanonik tek satırla değiştir
export function topluSoruDegistir(metin, t, yeni, format = 'harf') {
  const sat = String(metin ?? '').replace(/^﻿/, '').replace(/\r/g, '').split('\n'), R = topluSatirlar(t), q = t.q, temz = (x) => String(x ?? '').replace(/\|/g, '/').trim();
  if (!R.length || !q) return metin;
  const ilk = sat[R[0] - 1] ?? '';
  if (R.length === 1 && q.soru && ilk.includes(q.soru)) { sat[R[0] - 1] = ilk.replace(q.soru, () => yeni); return sat.join('\n'); }
  const f = fmtN(format), p = f === 'harf' ? [q.harf, yeni, q.cevap, q.alt] : f === 'soz_kimin' && q.yanlis ? [yeni, q.cevap, q.yanlis, q.alt] : [yeni, q.cevap, q.alt];
  const min = f === 'harf' ? 3 : 2; sat.splice(R[0] - 1, R.length, p.map(temz).filter((x, i) => i < min || x).join(' | '));
  return sat.join('\n');
}
// 🪄 Düzelt: metni kanonik "H | Soru | CEVAP | Alt" biçimine çevir, alfabe sırası, aynı harften ilkini tut
export function metinDuzelt(metin, format = 'harf') {
  const temiz = (s) => String(s ?? '').replace(/\|/g, '/').trim();
  if (format && format !== 'harf') {
    const { sorular, anlasilmayan } = kartAyir(metin, format);
    const sat = sorular.map((q) => (format === 'soz_kimin' && q.yanlis ? [q.soru, q.cevap, q.yanlis, q.alt] : [q.soru, q.cevap, q.alt]).map(temiz).filter((x, i) => i < 2 || x).join(' | '));
    const o = [...sat, ...anlasilmayan.map((a) => `# ? ${a.satir}`)]; for (const y of String(metin ?? '').split('\n').map((x) => x.trim()).filter((x) => x.startsWith('#'))) if (!o.includes(y)) o.push(y);
    return { metin: o.join('\n'), n: sorular.length, anlasilmayan, fazla: [] };
  }
  const { sorular, anlasilmayan } = metinAyir(metin);
  const L = sorular.map((q) => { try { const t = soruToparla(q, { kisalt: false }).oneri; return { harf: t.harf || up(q.harf), soru: t.soru || q.soru, cevap: t.cevap || up(q.cevap), alt: t.alt ?? q.alt }; } catch { return { ...q, harf: up(q.harf), cevap: up(q.cevap) }; } });
  const sira = (h) => { const k = PABC.indexOf(h); return k < 0 ? 99 : k; };
  L.sort((a, b) => sira(a.harf) - sira(b.harf)); // stable → aynı harfte ilk yazılan önde
  const gor = new Set(), tut = [], fazla = [];
  for (const q of L) { if (gor.has(q.harf)) fazla.push(q); else { gor.add(q.harf); tut.push(q); } }
  const satir = (q) => [q.harf, q.soru, q.cevap, q.alt].map(temiz).filter((x, i) => i < 3 || x).join(' | ');
  const out = [...tut.map(satir), ...fazla.map((q) => `# fazla ${satir(q)}`), ...anlasilmayan.map((a) => `# ? ${a.satir}`)];
  for (const y of String(metin ?? '').split('\n').map((x) => x.trim()).filter((x) => x.startsWith('#'))) if (!out.includes(y)) out.push(y); // eski notlar kalsın
  return { metin: out.join('\n'), n: tut.length, anlasilmayan, fazla };
}

// ───────── 🧠 Ajan kontrolü (soru_incele) yardımcıları ─────────
export const INCELE_PARCA = 12;
export const inceleGirdi = (Q, { tema = 'tarih', format = 'harf' } = {}) => Q.map((q, i) => ({ i, harf: String(q.harf || ''), soru: String(q.soru || '').slice(0, 400), cevap: String(q.cevap || '').slice(0, 120), alt: String(q.alt || '').slice(0, 300), sayfa: temaN(tema), format }));
export function inceleParcala(L, n = INCELE_PARCA) { const o = []; for (let k = 0; k < L.length; k += n) o.push(L.slice(k, k + n)); return o; }
// Gemini cevabını doğrula: yalnız geçerli i, sorun listesi; öneri harfi korumalı ve gerçekten farklı olmalı
export function inceleBirlestir(Q, ham) {
  const L = Array.isArray(ham?.sonuclar) ? ham.sonuclar : Array.isArray(ham) ? ham : [], gor = new Map();
  for (const x of L) {
    const i = Number(x?.i); if (!Number.isInteger(i) || i < 0 || i >= Q.length || gor.has(i)) continue;
    const sorunlar = (Array.isArray(x.sorunlar) ? x.sorunlar : []).map((s) => String(s || '').trim()).filter(Boolean).slice(0, 6);
    if (!sorunlar.length) continue;
    const q = Q[i]; let oneri = null;
    if (x.oneri && typeof x.oneri === 'object') {
      const o = { soru: String(x.oneri.soru || '').trim() || q.soru, cevap: String(x.oneri.cevap || '').trim() || q.cevap, alt: String(x.oneri.alt ?? '').trim() || q.alt || '' };
      if (o.soru !== q.soru || o.cevap !== q.cevap || o.alt !== (q.alt || '')) oneri = o;
    }
    const g = Number(x.guven); gor.set(i, { i, harf: q.harf, sorunlar, oneri, guven: Number.isFinite(g) ? Math.max(0, Math.min(1, g > 1 ? g / 100 : g)) : null });
  }
  return [...gor.values()].sort((a, b) => a.i - b.i);
}
export const inceleUygula = (q, oneri) => (oneri ? { ...q, soru: oneri.soru, cevap: oneri.cevap, alt: oneri.alt, tamam: false } : q);
// kelime farkı: [{t, d}] d: 0 aynı, -1 silinen, 1 eklenen (LCS)
export function kelimeFark(a, b) {
  const A = String(a || '').split(/(\s+)/), B = String(b || '').split(/(\s+)/), m = A.length, n = B.length;
  const T = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) T[i][j] = A[i] === B[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  const o = []; let i = 0, j = 0;
  while (i < m && j < n) { if (A[i] === B[j]) { o.push({ t: A[i], d: 0 }); i++; j++; } else if (T[i + 1][j] >= T[i][j + 1]) o.push({ t: A[i++], d: -1 }); else o.push({ t: B[j++], d: 1 }); }
  while (i < m) o.push({ t: A[i++], d: -1 }); while (j < n) o.push({ t: B[j++], d: 1 });
  return o;
}

// ───────── 🔎 arama + 🏷 etiketler ─────────
// Türkçe duyarsız: tr-TR küçük harf, ı/i ş/s ğ/g ü/u ö/o ç/c ve â/î/û aynı sayılır
export const araNorm = (s) => String(s ?? '').toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export const araMetin = (x) => araNorm([x?.soru, x?.cevap, x?.kisa, x?.alt, x?.donem, ...(Array.isArray(x?.etiketler) ? x.etiketler : [])].join(' '));
// çok kelime = VE; her kelime metinde (kelime içinde de) geçmeli
export function araEslesir(x, q) { const K = araNorm(q).split(' ').filter(Boolean); if (!K.length) return true; const m = ' ' + araMetin(x) + ' '; return K.every((k) => m.includes(k)); }
const ETK = [
  ['atatürk', /ataturk|mustafa kemal|kurtulus savasi|canakkale|tbmm|buyuk millet meclisi|cumhuriyet i?n? ?ilan|cumhuriyetin ilan|turkiye cumhuriyeti nin kurul|ataturk inkilap|inkilap|lozan|sakarya|\binonu\b|dumlupinar|samsun|erzurum kongre|sivas kongre|balikesir kongre|alasehir kongre|amasya genelge|misak i milli|mudanya|nutuk|anitkabir|buyuk taarruz|amasya genelgesi|havza|kuva yi milliye|sevr|heyet i temsiliye|harf devrimi|harf inkilab|latin alfabe|tevhid i tedrisat|medeni kanun|sapka kanunu|olculer kanunu|kabotaj|soyadi|saltanatin kaldir|hilafetin kaldir|halifeligin kaldir|baskomutanlik kanunu|baskomutan meydan/],
  ['kurtuluş savaşı', /kurtulus savasi|kuva yi milliye|\binonu\b|sakarya|dumlupinar|buyuk taarruz|mudanya|\bsevr\b|bati cephesi|dogu cephesi|guney cephesi|tekalif/],
  ['savaş', /savas|muharebe|kusatma|zafer|cephe|harbi|harekat|baskin|taarruz|fethet|fetih|fethi|bozgun|meydan/],
  ['antlaşma', /antlasma|anlasma|ateskes|sozlesme|baris/],
  ['inkılap', /inkilap|devrim|kanunu|reform|millet mektep|tevhid i tedrisat|medeni kanun|takvim|olculer/],
  ['eser', /cami|saray|kopru|kulliye|medrese|hamam|turbe|kervansaray|hisar|cesme|kemer|carsi|bedesten|kumbet|kulesi|demiryolu|gari/],
  ['mimari', /cami|kubbe|minare|mimar|kopru|kulliye|saray|medrese|kemer/],
  ['mimar sinan', /mimar sinan|\bsinan\b/],
  ['osmanlı', /osmanli|padisah|sadrazam|yeniceri|divan i humayun|kanuni|fatih|yavuz|yildirim|abdulhamid|abdulmecid|abdulaziz|lale devri|tanzimat|mesrutiyet/],
  ['selçuklu', /selcuklu|alparslan|tugrul|malazgirt|kilic arslan|alaeddin|kosedag|miryokefalon/],
  ['fatih', /fatih|ii mehmed|istanbul un fethi/], ['kanuni', /kanuni|i suleyman|sultan suleyman/], ['yavuz', /yavuz|i selim\b/],
  ['osman bey', /osman bey|osman gazi/], ['orhan bey', /orhan bey|orhan gazi/], ['yıldırım bayezid', /yildirim|i bayezid/], ['abdülhamid', /abdulhamid/], ['abdülmecid', /abdulmecid/], ['abdülaziz', /abdulaziz/],
  ['islam', /islam|hz |peygamber|halife|emevi|abbasi|hicret|kuran|sahabe|mekke|medine/],
  ['uzay', /uzay|astronot|nasa|ay a |roket|uydu/], ['bilim', /nobel|bilim|icat|kesif/],
];
const DONEM_ETK = { 'Eski Türk': 'eski türk', 'İslam Tarihi': 'islam', 'Yakın Tarih': 'yakın tarih', "2000'ler": "2000'ler", 'Atatürk Dönemi': 'atatürk', 'Atatürk – Eserler ve Yenilikler': 'atatürk', 'Osmanlı Savaşları': 'osmanlı', 'Osmanlı Eserleri': 'osmanlı' };
export function etiketUret(x, ek = []) {
  const m = ' ' + araNorm([x?.soru, x?.cevap, x?.alt].join(' ')) + ' ', E = new Set();
  for (const [t, re] of ETK) if (re.test(m)) E.add(t);
  if (DONEM_ETK[x?.donem]) E.add(DONEM_ETK[x.donem]);
  for (const t of [...(x?.etiketler || []), ...ek]) if (t) E.add(String(t).toLocaleLowerCase('tr-TR').trim());
  return [...E];
}
