// Animasyonlu Tarih kontrol paneli API'si (Netlify Function).
// Ortam değişkenleri: GITHUB_TOKEN (repo + workflow yetkili), GITHUB_REPO (sahip/repo), PANEL_SIFRE, AYLIK_BUTCE_USD (isteğe bağlı)
// IG hızlı yenileme: IG token Netlify Blobs (ig/tok) içinde AES-256-GCM ile şifreli; anahtar PANEL_SIFRE’den türetilir (PANEL_SIFRE değişirse token yeniden kaydedilmeli). İsteğe bağlı IG_USER_ID.
import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";
import * as wpMod from "web-push";
const webpush = wpMod.default || wpMod;

const REPO = process.env.GITHUB_REPO || "lazziya5353/animasyonlu-tarih";
const GH = "https://api.github.com";
const WORKFLOWS = {
  sil: "sil.yml",
  arastirmaci: "weekly-report.yml",
  senarist: "write-script.yml",
  gorsel: "generate-assets.yml",
  kurgucu: "render.yml",
  kontrol: "kontrol.yml",
  yayinci: "yayinci.yml",
  analist: "analist.yml",
  instagram: "instagram_analiz.yml",
  yorumcu: "yorumcu.yml",
  yonetici: "yonetici.yml",
  quiz: "quiz.yml",
  kapak: "kapak.yml",
  "harf-bul": "harf_bul.yml",
  "quiz-studyo": "quiz_studyo.yml",
  "quiz-taslak": "quiz_taslak.yml",
  haftalik: "weekly_rapor.yml",
};
const ASAMALAR = ["senaryo", "ses", "gorsel", "kurgu", "hepsi"];
const b64 = (o) => Buffer.from(JSON.stringify(o, null, 1)).toString("base64");
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
// Oturum anahtarı: "v2.<bitiş-ms>.<HMAC>" — 30 gün sonra kendiliğinden geçersiz olur; PANEL_SIFRE değişince tüm oturumlar düşer
const TOK_SURE = 30 * 864e5;
const tokImza = (exp) => crypto.createHmac("sha256", (process.env.PANEL_SIFRE || "").trim()).update("animasyonlu-tarih-panel|v2|" + exp).digest("hex");
const token = () => { const exp = Date.now() + TOK_SURE; return `v2.${exp}.${tokImza(exp)}`; };
const tokGecerli = (t) => { const m = /^v2\.(\d{13})\.([a-f0-9]{64})$/.exec(String(t || "")); return !!(process.env.PANEL_SIFRE || "").trim() && !!m && Number(m[1]) > Date.now() && Number(m[1]) < Date.now() + TOK_SURE + 6e4 && same(m[2], tokImza(m[1])); };
const ipHash = (req, tur) => { const ip = req.headers.get("x-nf-client-connection-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "yok"; return crypto.createHmac("sha256", tur + "|" + (process.env.PANEL_SIFRE || "")).update(ip).digest("hex").slice(0, 24); };
async function sinirla(anahtar, limit, pencereMs, adet = 1) { // Blobs'ta kalıcı hız sınırı (fonksiyon örnekleri arasında ortak); true = izin var
  try { const st = getStore({ name: "sinir", consistency: "strong" }), now = Date.now();
    const L = ((await st.get(anahtar, { type: "json" }).catch(() => null)) || []).filter((t) => now - t < pencereMs);
    if (L.length + adet > limit) return false; for (let i = 0; i < adet; i++) L.push(now); await st.setJSON(anahtar, L.slice(-limit)); return true;
  } catch { return true; } }
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

async function gh(path, opts = {}) {
  const r = await fetch(GH + path, {
    ...opts,
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: opts.accept || "application/vnd.github+json", ...(opts.body ? { "content-type": "application/json" } : {}), "x-github-api-version": "2022-11-28", ...(opts.headers || {}) },
  });
  return r;
}
async function ghJson(path, opts) { const r = await gh(path, opts); if (!r.ok) throw new Error(`GitHub ${r.status}: ${(await r.text()).slice(0, 200)}`); return r.status === 204 ? {} : r.json(); }
async function readJson(path) {
  const r = await gh(`/repos/${REPO}/contents/${path}`, { accept: "application/vnd.github.raw" });
  return r.ok ? r.json() : null;
}
// Büyük JSON (soru bankası): raw (≤100 MB) → olmazsa git blob API (contents API 1 MB üstünde içerik vermez). Hata nedenini fırlatır.
async function readJsonBuyuk(path) {
  const r = await gh(`/repos/${REPO}/contents/${path}`, { accept: "application/vnd.github.raw" });
  if (r.ok) { const t = await r.text(); try { return JSON.parse(t); } catch { throw new Error(`${path} bozuk JSON (${t.length} bayt)`); } }
  if (r.status === 404) return null;
  const m = await gh(`/repos/${REPO}/contents/${path}`); if (!m.ok) throw new Error(`GitHub ${r.status}/${m.status}: ${path} okunamadı`);
  const sha = (await m.json()).sha, bl = await gh(`/repos/${REPO}/git/blobs/${sha}`, { accept: "application/vnd.github.raw" });
  if (!bl.ok) throw new Error(`GitHub blob ${bl.status}: ${path} okunamadı`);
  return JSON.parse(await bl.text());
}
async function writeFile(path, contentB64, message) {
  const cur = await gh(`/repos/${REPO}/contents/${path}`);
  const sha = cur.ok ? (await cur.json()).sha : undefined;
  return ghJson(`/repos/${REPO}/contents/${path}`, { method: "PUT", body: JSON.stringify({ message, content: contentB64, sha }) });
}
const dispatch = (wf, inputs = {}) => ghJson(`/repos/${REPO}/actions/workflows/${WORKFLOWS[wf]}/dispatches`, { method: "POST", body: JSON.stringify({ ref: "main", inputs }) });
const validSlug = (s) => /^[a-z0-9-]{1,60}$/.test(s || "");

// Quiz Stüdyo: format şemaları (panel, bu fonksiyon ve scripts/quiz_taslak.py aynı dosyayı kullanır)
import QSEMA from "../../quiz/semalar.json" with { type: "json" };
import * as BK from "../../banka.mjs";
import * as CG from "../../cengel.mjs";
import * as OC from "../../otocevap.mjs";
import * as OCO from "../../oc_ortam.mjs";
// Soru Bankası: data/soru_bankasi.json (repo); okuma/yazma bu fonksiyondan, video bitince kullanılanlar işaretlenir
const BANKA = "data/soru_bankasi.json", BANKA_YEDEK = "data/soru_bankasi_yedek.json"; // panel yalnız BANKA'yı okur (400 soru); yedek 400 panelde yüklenmez
const bankaMetin = (B) => JSON.stringify(B).replace(/\},\{/g, "},\n{");
async function digerIdler(yol = BANKA_YEDEK) { const D = await readJsonBuyuk(yol).catch(() => null); return (D?.sorular || []).map((q) => q.id); } // id çakışmasın (panel ↔ yedek)
async function bankaYaz(degistir, mesaj, yol = BANKA) { // okur → degistir(B) (false dönerse yazmaz) → yazar; çakışmada bir kez yeniden dener
  for (let d = 0; d < 2; d++) {
    const B = (await readJsonBuyuk(yol)) || { surum: 1, sorular: [] }; // okunamazsa YAZMA (bankayı boşla ezme)
    const r = degistir(B); if (r === false) return { B, yazildi: false };
    try { await writeFile(yol, Buffer.from(bankaMetin(B)).toString("base64"), mesaj); return { B, yazildi: true, r }; }
    catch (e) { if (d || !/409|sha/i.test(String(e.message))) throw e; }
  }
}
const OZEL_DIR = "dashboard/arkaplan/ozel";
const HESAP_VARS = { tarih: "@animasyon.tarih", spor: "@animasyon.spor", astro: "@astroloji" };
const hesapN = (h, tema = "astro") => { const x = String(h || "").trim().toLowerCase().replace(/^@+/, "").replace(/[^a-z0-9._]/g, "").slice(0, 29); return x ? "@" + x : HESAP_VARS[tema] || HESAP_VARS.tarih; };
const EDGE = { ahmet: "tr-TR-AhmetNeural", emel: "tr-TR-EmelNeural" };
function ozelJpg(x) { // base64 JPG doğrula (FFD8 başlığı, ≤ 600 KB) → temiz base64 ya da null
  const t = String(x || "").replace(/^data:image\/jpeg;base64,/, ""); if (!t || t.length > 820000) return null;
  const B = Buffer.from(t, "base64"); return B.length > 1000 && B[0] === 0xff && B[1] === 0xd8 ? B.toString("base64") : null;
}
const ozelAd = (tema, ad) => `${tema}-${(String(ad || "").toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "resim")}-${Date.now().toString(36).slice(-5)}.jpg`;
const bankaBitti = new Set(); // sıcak örnekte bir kez
const QFORMAT = Object.keys(QSEMA).filter((k) => !QSEMA[k].eski), QTUM = Object.keys(QSEMA);
const quizAyirIstem = (fmt, metin, yerel, tema) => `Kullanıcı Türkçe bir ${tema === "spor" ? "spor tarihi" : tema === "astro" ? "astroloji" : "tarih"} quizi için soruları serbest biçimde yapıştırdı. Bunları '${QSEMA[fmt].ad}' formatının şemasına dönüştür.
KURALLAR: Kullanıcının verdiği soru sayısını AYNEN koru (soru ekleme/çıkarma yok). Kullanıcının soru ve cevap metinlerini değiştirme; sadece bölüp alanlara yerleştir. Eksik alanları sen taslakla: 4 seçenekli formatlarda seçenek yoksa doğru cevaba yakın, makul 3 çeldirici yaz; alt_bilgi/düzeltme/söyleyen yoksa kısa ve kesin doğru bir bilgi yaz; koordinat gerekiyorsa gerçek koordinatı yaz. Zorluk verilmemişse 'orta'. Format kuralları: ${QSEMA[fmt].kurallar}
Her taslakladığın alan için notlar'a "soru N: <alan> Gemini taslağı — <kısa doğruluk notu / kaynak>" yaz; kullanıcının bilgisinde şüpheli bir hata görürsen değiştirme, notlarda belirt.
Sadece JSON döndür: {"sorular":[...],"notlar":[...]}. Tek soru şeması: ${JSON.stringify(QSEMA[fmt].ornek)}
Yerel ayrıştırıcının kısmi sonucu (yardımcı olabilir): ${JSON.stringify(yerel || []).slice(0, 6000)}
METİN:
${metin}`;
const TR_ABC = "ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ";
function quizIstem(fmt, konu, adet, kar, tema) {
  const s = QSEMA[fmt]; const alan = tema === "spor" ? "spor tarihi" : tema === "astro" ? "astroloji (burçlar, gezegenler, zodyak)" : "tarih (ağırlıklı Türk ve dünya tarihi)";
  return `Türkçe bir Instagram ${alan} quiz videosu için '${s.ad}' formatında ${adet} soru hazırla. Konu: ${konu}.\nZorluk dağılımı: ${kar.kolay} kolay, ${kar.orta} orta, ${kar.zor} zor; zorları başa/ortaya/sona dağıt.\nKurallar: ${s.kurallar} Her bilgi kesin doğru ve iki kaynakla doğrulanabilir olmalı; tartışmalı ya da rivayet bilgileri kullanma. Sorular kısa (en çok 14 kelime), alt_bilgi en çok 6 kelime. Türkçe karakterleri doğru yaz.\nSadece JSON döndür: {"sorular": [ ... ]}. Tek bir sorunun şeması (örnek): ${JSON.stringify(s.ornek)}`;
}
const quizKontrolIstem = (fmt, sorular) => "Aşağıdaki quiz sorularını tek tek doğruluk açısından denetle (Google araması kullan). Yanlış yıl, yanlış kişi, uydurma söz, birden fazla doğru cevabı olan soru, cevabı soruda ele veren ipucu ya da hatalı koordinat varsa DÜZELT; düzeltemiyorsan soruyu çıkar. Aynı şemayı koru. Sadece JSON döndür: {\"sorular\": [...], \"notlar\": [\"soru N: ne değişti ve neden (kaynak)\"]}.\n" + JSON.stringify({ format: fmt, sorular });
const METIN_MODELLER = OC.METIN_MODELLER;
// Gemini anahtarı: panelden kaydedilen (Blobs, şifreli) anahtar önceliklidir; yoksa Netlify ortam değişkeni
let gKeyOnb = null;
async function geminiKey() {
  if (gKeyOnb && Date.now() - gKeyOnb.t < 60e3) return gKeyOnb.v;
  let v = null; try { const enc = await getStore({ name: "ayar", consistency: "strong" }).get("gemini_anahtar"); if (enc) v = igCoz(enc); } catch {}
  v = v || process.env.GEMINI_API_KEY || null; gKeyOnb = { t: Date.now(), v }; return v;
}
async function gemini(text, { arama = false, ms = 9000, sema = null, sicaklik = null } = {}) {
  const key = await geminiKey(); if (!key) throw new Error("anahtar yok");
  const body = { contents: [{ parts: [{ text }] }], generationConfig: arama ? { temperature: 0.2 } : { temperature: 0.6, responseMimeType: "application/json" } };
  if (arama) body.tools = [{ google_search: {} }];
  if (sema && !arama) body.generationConfig.responseSchema = sema;
  if (sicaklik != null) body.generationConfig.temperature = sicaklik;
  const son = Date.now() + ms; let hata = "", ilkHata = "", kota = "";
  let modeller = METIN_MODELLER; try { modeller = await OC.modelListesi(key, { onb: OCO.modelOnb() }); } catch {}
  for (const m of modeller) {
    const kalan = son - Date.now(); if (kalan < 1500) break;
    const b = { ...body, generationConfig: { ...body.generationConfig } };
    if (!/2\.5/.test(m)) delete b.generationConfig.thinkingConfig; else if (!arama) b.generationConfig.thinkingConfig = { thinkingBudget: 0 };
    let r;
    try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", signal: AbortSignal.timeout(kalan), headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(b) }); }
    catch (e) { if (e.name === "TimeoutError") throw new Error(`${m}: zaman aşımı`); hata = `${m}: ${e.message}`; ilkHata ||= hata; continue; }
    if (!r.ok) { let d = ""; try { d = (await r.json()).error?.message || ""; } catch {} hata = `Gemini ${r.status} (${m})${d ? ": " + d.slice(0, 160) : ""}`; ilkHata ||= hata; if (r.status === 429) kota ||= hata; if ([400, 404, 403].includes(r.status) || r.status >= 500 || r.status === 429) continue; throw new Error(hata); }
    const j = await r.json();
    const t = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").replace(/^```(json)?|```$/gm, "");
    const a = t.indexOf("{"), z = t.lastIndexOf("}");
    if (a < 0 || z < a) { hata = `${m}: boş/JSON olmayan cevap${j.candidates?.[0]?.finishReason ? " (" + j.candidates[0].finishReason + ")" : ""}`; continue; }
    try { return JSON.parse(t.slice(a, z + 1)); } catch { hata = `${m}: JSON çözülemedi`; continue; }
  }
  // asıl nedeni göster: kota (429) > ilk modelin hatası (son yedek modelin "404 model yok" hatası asıl sorunu gizlemesin)
  throw new Error(kota || ilkHata || hata || "zaman aşımı");
}
async function quizSiradaki(fmt) { // projects/<format>-<n>: ilk boş n
  const r = await gh(`/repos/${REPO}/contents/projects`); const ad = r.ok ? (await r.json()).map((x) => x.name) : [];
  let n = 1; while (ad.includes(`${fmt}-${n}`)) n++; return `${fmt}-${n}`;
}

async function quizEskiScript(fmt, slug, tema, Q, baslik, n, girisOzel) {
  const t = (x) => String(x ?? "").trim(), up = (x) => t(x).toLocaleUpperCase("tr");
  const stil = "Bir quiz sunucususun. İlk cümleyi enerjik, gülümseyen ve meydan okuyan bir tonla söyle. Soruları net ve akıcı, cevapları kısa ve kendinden emin oku. Son cümleyi samimi bir çağrı gibi söyle. Uzun sessizlik bırakma, her cümleden sonra kısa bir durak ver:\n";
  if (fmt === "harf-bul") return { baslik: t(baslik) || `Harflerden Bul ${n}`, hook: "HARFLERDEN BUL", slug, format: "harf-bul", tema, ...(girisOzel ? { giris: girisOzel } : {}), konu: "Harflerden Bul quiz", tarih: "", durum: "onaylandi", kaynak: "panel", ses_stil: stil, sade: true,
    sorular: Q.map((q) => ({ zorluk: ["kolay", "orta", "zor"].includes(q.zorluk) ? q.zorluk : "orta", soru: t(q.soru), cevap: up(q.cevap), acik_harfler: t(q.acik_harfler), alt_bilgi: t(q.alt_bilgi), ...(q.cevap_okunus ? { cevap_okunus: t(q.cevap_okunus) } : {}) })) };
  const S = Q.map((q) => ({ ...q, harf: up(q.harf || t(q.cevap)[0]) })).sort((a, b) => TR_ABC.indexOf(a.harf) - TR_ABC.indexOf(b.harf));
  if (new Set(S.map((q) => q.harf)).size !== S.length) return { hata: "Her harf bir kez kullanılmalı" };
  const giris = girisOzel || BK.giris(tema);
  const stil34 = "Bir quiz sunucususun. İlk cümleyi neşeli ve enerjik söyle. Ardından soruları net, enerjik ve akıcı, normal konuşma hızında oku. Her soru ile cevabı arasında kısa bir duraklama bırak, cümle içinde uzun sessizlik bırakma. Metin:\n";
  const sahne = (l, z) => ({ lines: [l], big: "", sub: "", label: "QUIZ", fx: [], image: "images/bg.jpg", prompt: "quiz", ...(z ? { zorluk: z } : {}) });
  const sah = [sahne(giris)]; for (const q of S) { sah.push({ ...sahne(`${q.harf} harfi. ${t(q.soru)}`, q.zorluk), ...(q.soran ? { soran: q.soran } : {}) }); sah.push(sahne(`${t(q.cevap).replace(/[.]+$/, "")}.`)); }
  sah.push(sahne(BK.kapanis(tema)));
  // quiz 3/4 birebir: Gemini Charon tek istek (kota yoksa quiz.yml Edge'e düşer), 3-2-1 yok, düşünme 3 sn SABİT, cevap ~1,6 sn;
  // 177 sn'ye sığmazsa harf_quiz.py sesi hızlandırır (en çok x1.35), düşünmeyi kısaltmaz. quiz_hazirla.py sayıları yazıya çevirir + açıklama.
  const TAD = { spor: "Spor", astro: "Astroloji" }[tema] || "Tarih";
  return { baslik: t(baslik) || `Her Harfe Bir ${TAD} Sorusu ${n}`, hook: up(`HER HARFE BİR ${TAD} SORUSU`), slug, tema, map_region: "anadolu", sahneler: sah, otomatik: true,
    geri_sayim: false, dusunme: 3, bekleme: 0.5, zor_ek: 0, dusunme_sabit: true, finale: "", maps: [], cards: [],
    eras: [{ name: "QUIZ", from: 0, to: 45 }], outro: { title: "KAÇINI BİLDİN?", line: "Arkadaşına gönder" }, konu: "Harf quiz", tarih: "", durum: "onaylandi", kaynak: "panel", sade: true, ses_stil: stil34,
    seslendirme_metni: sah.map((x) => x.lines[0]).join("\n"), alt_bilgi: Object.fromEntries(S.map((q) => [q.harf, t(q.alt_bilgi)])), aciklama: "", hashtagler: [], kaynaklar: [], kontrol_notlari: [] };
}

// ───────── Hızlı Stüdyo (hizli-studyo.html): satır satır TTS, tekrar soru arşivi, kısaltma ─────────
const TTS_MODELLER = ["gemini-2.5-flash-preview-tts", "gemini-2.5-flash-tts", "gemini-3-flash-preview-tts", "gemini-2.5-pro-preview-tts"];
const SESLER = ["Charon", "Orus", "Puck", "Kore", "Fenrir", "Aoede", "Zephyr", "Iapetus", "Algenib", "Sadaltager"];
let ttsModelIyi = null;
async function ttsSatir(metin, ses) {
  const key = await geminiKey(); if (!key) throw new Error("Gemini anahtarı tanımlı değil (Hızlı Stüdyo > 🔑 Gemini anahtarı)");
  const voice = SESLER.includes(ses) ? ses : "Charon";
  const body = { contents: [{ parts: [{ text: `Türkçe, net ve enerjik bir quiz sunucusu gibi oku: ${metin}` }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } };
  const sira = ttsModelIyi ? [ttsModelIyi, ...TTS_MODELLER.filter((m) => m !== ttsModelIyi)] : TTS_MODELLER; let son = "";
  for (const m of sira) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", signal: AbortSignal.timeout(22000), headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body) }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: { message: String(e.message || e) } }) }));
    if (!r.ok) { let d = ""; try { d = (await r.json()).error?.message || ""; } catch {} son = `${m} ${r.status}: ${d.slice(0, 120)}`; if (r.status === 404 || r.status === 400 || r.status === 0) continue; if (r.status === 429 || r.status >= 500) continue; throw new Error(son); }
    const p = ((await r.json()).candidates?.[0]?.content?.parts || []).find((x) => x.inlineData?.data);
    if (!p) { son = `${m}: ses dönmedi`; continue; }
    ttsModelIyi = m; const mime = p.inlineData.mimeType || "audio/L16;rate=24000"; const sr = Number((mime.match(/rate=(\d+)/) || [])[1] || 24000);
    return { b64: p.inlineData.data, mime, sr, model: m, ses: voice };
  }
  throw new Error("TTS başarısız: " + son);
}
let sorulanOnbellek = null;
// ───────── Hızlı Stüdyo yeni formatlar: "Doğru mu Yanlış mı?" (dogru_yanlis) ve "Bu Söz Kimin?" (soz_kimin) → dy_quiz.py / soz_quiz.py ─────────
const KART_FMT = { dogru_yanlis: { on: "dogru-yanlis", giris: "Doğru mu yanlış mı? Bakalım kaçını bileceksin!", soru: "Doğru mu, yanlış mı?" }, soz_kimin: { on: "soz-kimin", giris: "Bu söz kimin? Bakalım kaçını bileceksin!", soru: "Sence bu söz kimin?" } };
const okunus = (x) => String(x || "").replace(/(\d+),(\d+)/g, "$1 virgül $2").replace(/(\d)\s*[-–]\s*(\d)/g, "$1 ile $2").replace(/(\d)\s*m'(\w+)/g, "$1 metre$2").replace(/\s*\(([^)]*)\)/g, ", $1").replace(/\s+/g, " ").trim();
const IPC = ["kapali", "bas", "bas_orta", "ilk_kelime", "rastgele"];
// 🎚 Ses hızı (panel %85–120, adım 1): Edge'de rate (ses_hizi), Gemini/kendi seste renderer atempo (ses_carpan, perde değişmez). %100 = script.json değişmez
function hizUygula(sc, v) {
  const h = Math.round(Number(v)); if (!Number.isFinite(h) || h === 100 || h < 85 || h > 120) return;
  if (sc.ses_motoru === "edge") { const b = parseInt(sc.ses_hizi || "+0%", 10) || 0, r = Math.round((1 + b / 100) * (h / 100) * 100 - 100); sc.ses_hizi = (r >= 0 ? "+" : "") + r + "%"; }
  else sc.ses_carpan = h / 100;
  sc.ses_hiz = h;
}
async function kartOlustur(b) {
  const fmt = b.format, F = KART_FMT[fmt], tema = BK.temaN(b.tema), ses = ["ahmet", "emel", "gemini", "kendi"].includes(b.ses) ? b.ses : "ahmet", t = (x, m) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, m);
  const Q = (Array.isArray(b.sorular) ? b.sorular : []).slice(0, 29).map((q) => fmt === "dogru_yanlis"
    ? { ifade: t(q.soru, 200), dogru: /^d/i.test(String(q.cevap || "").toLocaleLowerCase("tr")), aciklama: t(q.alt, 140), ...(BK.gonderenNorm(q.soran) && BK.gonderenNorm(q.soran) !== "anonim" ? { soran: BK.gonderenNorm(q.soran) } : {}) }
    : { soz: t(q.soru, 200), sahip: t(q.cevap, 70), yanlis: t(q.yanlis, 60), aciklama: t(q.alt, 140), ...(IPC.includes(q.ipucu) ? { ipucu: q.ipucu } : {}), ...(BK.gonderenNorm(q.soran) && BK.gonderenNorm(q.soran) !== "anonim" ? { soran: BK.gonderenNorm(q.soran) } : {}) });
  if (Q.length < 2) return { hata: "En az 2 soru gerekli" };
  if (Q.some((q) => !(q.ifade || q.soz) || (fmt === "soz_kimin" && !q.sahip))) return { hata: "Boş ifade/söz ya da sahip var" };
  const slug = await quizSiradaki(`${F.on}-${tema}`), n = slug.split("-").pop(), co = b.cevap_oku !== false;
  const sahne = (l) => ({ lines: [l], big: "", sub: "", label: "QUIZ", fx: [], image: "images/bg.jpg", prompt: "quiz" });
  const sah = [sahne(F.giris)];
  for (const q of Q) {
    sah.push(sahne(`${okunus(q.ifade || q.soz).replace(/[.!?…]*$/, ".")} ${F.soru}`));
    sah.push(sahne(fmt === "dogru_yanlis" ? `${q.dogru ? "Doğru" : "Yanlış"}! ${okunus(q.aciklama)}`.trim() : `${okunus(q.sahip).replace(/[.]+$/, "")}. ${okunus(q.aciklama)}`.trim()));
  }
  sah.push(sahne(BK.kapanis(tema)));
  const sc = { format: fmt, baslik: `${fmt === "dogru_yanlis" ? "Doğru mu Yanlış mı?" : "Bu Söz Kimin?"} ${{ spor: "Spor", astro: "Astroloji" }[tema] || "Tarih"} ${n}`, slug, tema, sahneler: sah, sorular: Q, otomatik: true,
    dusunme: 3, bekleme: 0.5, dusunme_sabit: true, durum: "onaylandi", kaynak: "hizli-studyo", sade: true, ses_secimi: ses, cevap_oku: co, seslendirme_metni: sah.map((x) => x.lines[0]).join("\n"), aciklama: "", hashtagler: "",
    ...(ses === "kendi" ? { ses_modu: "kendi", tempo: 1.0 } : { ses_modu: "satir", ...(EDGE[ses] ? { ses_motoru: "edge", ses: EDGE[ses], edge_voice: EDGE[ses], ses_hizi: "+15%", tempo: 1.1 } : { ses_motoru: "gemini" }) }) };
  { const h = hesapN(b.hesap, tema); if (tema === "astro" || h !== HESAP_VARS[tema]) sc.hesap = h; } // varsayılan tarih/spor: script.json değişmez
  if (fmt === "soz_kimin" && IPC.includes(b.ipucu)) sc.ipucu = b.ipucu;
  { const bIds = (Array.isArray(b.sorular) ? b.sorular : []).slice(0, 29).map((q) => String(q.banka_id || "")).filter((x) => /^[a-z]{1,3}\d{1,6}$/.test(x)); if (bIds.length) sc.banka_ids = bIds; } // video bitince bankada "kullanildi"
  { const oK = [...new Set((Array.isArray(b.sorular) ? b.sorular : []).slice(0, 29).map((q) => String(q.oneri || "").toUpperCase()).filter((x) => /^[A-Z0-9]{6}$/.test(x)))]; if (oK.length) sc.oneri_kodlar = oK; } // video bitince öneri "kullanıldı"
  const APL = { tarih: ["harita", "parsomen", "osmanli", "tas"], spor: ["varsayilan", "stadyum", "cim", "tribun", "gradyan"], astro: ["burc", "yildizli"] };
  if (APL[tema].indexOf(b.arka_plan) > 0) sc.arka_plan = b.arka_plan;
  const OZ = b.arka_plan === "ozel" || b.kapak?.arka_plan === "ozel" ? ozelJpg(b.ozel_arka?.jpg) : null;
  if (OZ) { await writeFile(`projects/${slug}/arka_plan.jpg`, OZ, `Hızlı Stüdyo: ${slug} kendi arka planı`); sc.karartma = Math.round(Math.min(0.9, Math.max(0, Number(b.ozel_arka.karartma ?? 0.45))) * 100) / 100; if (b.arka_plan === "ozel") sc.arka_plan = "ozel"; }
  const K = b.kapak && typeof b.kapak === "object" ? b.kapak : {};
  sc.kapak = { baslik: t(K.baslik, 60), kanca: t(K.kanca, 60), bolum: t(K.bolum, 20), renk: /^#[0-9a-f]{6}$/i.test(K.renk || "") ? K.renk : "", halka: false, ...(APL[tema].includes(K.arka_plan) || (K.arka_plan === "ozel" && OZ) ? { arka_plan: K.arka_plan } : {}) };
  sc.aciklama = BK.aciklamaYap({ format: fmt, tema, n: Q.length, bolum: sc.kapak.bolum, kanca: sc.kapak.kanca, soranlar: Q.map((q) => q.soran).filter(Boolean) });
  if (ses === "gemini" && b.gemini_anahtar === "2") sc.gemini_anahtar = "2"; // 🔑 İkinci anahtar (GEMINI_API_KEY_2); yoksa alan yazılmaz = Benim
  hizUygula(sc, b.ses_hiz);
  await writeFile(`projects/${slug}/script.json`, b64(sc), `Hızlı Stüdyo: ${slug} (${Q.length} soru, ${fmt})`);
  await baslikYaz(slug, sc.baslik).catch(() => {});
  if (ses === "kendi") return { ok: true, slug, ses_bekliyor: true, satir: co ? 2 * Q.length + 2 : Q.length + 2 }; // Kendi sesim: ses yüklenince quiz_ses_yukle başlatır
  await dispatch("quiz", { slug }); qListeOnbellek.v = null;
  return { ok: true, slug };
}
// 🧩 Çengel Bulmaca (format "cengel") → cengel_quiz.py. Yerleşim panelle AYNI tohumla sunucuda yeniden kurulur (önizleme == video).
async function cengelOlustur(b) {
  const tema = BK.temaN(b.tema), ses = ["ahmet", "emel", "gemini", "kendi"].includes(b.ses) ? b.ses : "ahmet", t = (x, m) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, m);
  const G = (Array.isArray(b.sorular) ? b.sorular : []).slice(0, 20).map((q) => ({ soru: t(q.soru, 160), cevap: t(q.cevap, 30), banka_id: String(q.banka_id || ""), soran: q.soran }));
  if (G.length < 2) return { hata: "En az 2 soru gerekli" };
  if (G.some((q) => !q.soru || !q.cevap)) return { hata: "Boş ipucu/cevap var" };
  const tohum = Number.isInteger(b.tohum) && b.tohum > 0 && b.tohum < 1e6 ? b.tohum : CG.TOHUM, { Y, sira } = CG.duzen(G, tohum);
  if (Y.yok.length) return { hata: `Yerleşmeyen cevap var: ${Y.yok.map((x) => G[x.id].cevap).join(", ")} — panelde çıkar` };
  const Q = sira.map((k) => ({ no: k.no, dir: k.dir, r: k.r, c: k.c, w: k.w, ipucu: k.ipucu, cevap: k.cevap, ...(BK.gonderenNorm(G[k.i].soran) && BK.gonderenNorm(G[k.i].soran) !== "anonim" ? { soran: BK.gonderenNorm(G[k.i].soran) } : {}) }));
  const slug = await quizSiradaki(`cengel-${tema}`), n = slug.split("-").pop(), co = b.cevap_oku !== false;
  const sahne = (l) => ({ lines: [l], big: "", sub: "", label: "QUIZ", fx: [], image: "images/bg.jpg", prompt: "quiz" });
  const sah = [sahne(CG.GIRIS)]; for (const q of Q) sah.push(sahne(okunus(CG.soruSatir(q))), sahne(okunus(CG.cevapSatir(q)))); sah.push(sahne(BK.kapanis(tema)));
  const sc = { format: "cengel", baslik: `Çengel Bulmaca ${{ spor: "Spor", astro: "Astroloji" }[tema] || "Tarih"} ${n}`, slug, tema, sahneler: sah, sorular: Q, cengel: { w: Y.w, h: Y.h, tohum, hucre: Y.hucre.map((r) => r.map((x) => x || "").join("|")) }, otomatik: true,
    dusunme: 3, bekleme: 0.5, dusunme_sabit: true, durum: "onaylandi", kaynak: "hizli-studyo", sade: true, ses_secimi: ses, cevap_oku: co, seslendirme_metni: sah.map((x) => x.lines[0]).join("\n"), aciklama: "", hashtagler: "",
    ...(ses === "kendi" ? { ses_modu: "kendi", tempo: 1.0 } : { ses_modu: "satir", ...(EDGE[ses] ? { ses_motoru: "edge", ses: EDGE[ses], edge_voice: EDGE[ses], ses_hizi: "+15%", tempo: 1.1 } : { ses_motoru: "gemini" }) }) };
  sc.hesap = hesapN(b.hesap, tema); // imza satırı: sayfanın filigranı
  { const bIds = G.map((q) => q.banka_id).filter((x) => /^[a-z]{1,3}\d{1,6}$/.test(x)); if (bIds.length) sc.banka_ids = bIds; }
  const APL = { tarih: ["harita", "parsomen", "osmanli", "tas"], spor: ["varsayilan", "stadyum", "cim", "tribun", "gradyan"], astro: ["burc", "yildizli"] };
  if (APL[tema].indexOf(b.arka_plan) > 0) sc.arka_plan = b.arka_plan;
  const OZ = b.arka_plan === "ozel" || b.kapak?.arka_plan === "ozel" ? ozelJpg(b.ozel_arka?.jpg) : null;
  if (OZ) { await writeFile(`projects/${slug}/arka_plan.jpg`, OZ, `Hızlı Stüdyo: ${slug} kendi arka planı`); sc.karartma = Math.round(Math.min(0.9, Math.max(0, Number(b.ozel_arka.karartma ?? 0.45))) * 100) / 100; if (b.arka_plan === "ozel") sc.arka_plan = "ozel"; }
  const K = b.kapak && typeof b.kapak === "object" ? b.kapak : {};
  sc.kapak = { baslik: t(K.baslik, 60), kanca: t(K.kanca, 60), bolum: t(K.bolum, 20), renk: /^#[0-9a-f]{6}$/i.test(K.renk || "") ? K.renk : "", halka: false, ...(APL[tema].includes(K.arka_plan) || (K.arka_plan === "ozel" && OZ) ? { arka_plan: K.arka_plan } : {}) };
  sc.aciklama = BK.aciklamaYap({ format: "cengel", tema, n: Q.length, bolum: sc.kapak.bolum, kanca: sc.kapak.kanca, soranlar: Q.map((q) => q.soran).filter(Boolean) });
  if (ses === "gemini" && b.gemini_anahtar === "2") sc.gemini_anahtar = "2";
  hizUygula(sc, b.ses_hiz);
  await writeFile(`projects/${slug}/script.json`, b64(sc), `Hızlı Stüdyo: ${slug} (${Q.length} kelime, cengel)`);
  await baslikYaz(slug, sc.baslik).catch(() => {});
  if (ses === "kendi") return { ok: true, slug, ses_bekliyor: true, satir: co ? 2 * Q.length + 2 : Q.length + 2 };
  await dispatch("quiz", { slug }); qListeOnbellek.v = null;
  return { ok: true, slug };
}
const STUDYO_SLUG = /^(her-harfe|dogru-yanlis|soz-kimin|cengel)-/;
// 📊 Gemini kullanım sayacı (tahmini; Google kalan kota vermez): Blobs "ayar"/gemini_kullanim → { gun: {YYYY-MM-DD(LA): {"1": {istek, video, kota}}}, ort: {"1": istek/video}, limit: {"1": n}, kayit: {slug|istek|gun: 1} }
const laGun = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
const GK_LIMIT = 100, GK_ORT = 30;
async function gkOku() { const v = await studyoStore().get("gemini_kullanim", { type: "json" }).catch(() => null); return v && typeof v === "object" ? v : {}; }
async function gkKaydet(slug, g) {
  if (!g || !["1", "2"].includes(g.anahtar) || !/^\d{4}-\d{2}-\d{2}$/.test(g.gun || "")) return;
  const U = await gkOku(), id = `${slug}|${g.gun}|${g.istek}|${g.edge ? 1 : 0}`; U.kayit = U.kayit || {}; if (U.kayit[id]) return;
  U.kayit[id] = 1; const ks = Object.keys(U.kayit); if (ks.length > 300) for (const k of ks.slice(0, ks.length - 300)) delete U.kayit[k];
  U.gun = U.gun || {}; for (const d of Object.keys(U.gun)) if (d < g.gun && Object.keys(U.gun).length > 7) delete U.gun[d];
  const G = (U.gun[g.gun] = U.gun[g.gun] || {}), K = (G[g.anahtar] = G[g.anahtar] || { istek: 0, video: 0, kota: false });
  const n = Math.max(0, Math.min(2000, Number(g.istek) || 0)); K.istek += n;
  if (g.kota || (g.edge && !g.anahtar_yok)) K.kota = true;
  if (n > 0 && !g.edge) { K.video += 1; U.ort = U.ort || {}; const o = U.ort[g.anahtar] || GK_ORT; U.ort[g.anahtar] = Math.round((o * 3 + n) / 4 * 10) / 10; } // tamamlanan Gemini videoları: hareketli ortalama
  await studyoStore().setJSON("gemini_kullanim", U);
}
function gkOzet(U) { const g = laGun(), G = U.gun?.[g] || {}, o = {};
  for (const k of ["1", "2"]) { const K = G[k] || { istek: 0, video: 0, kota: false }, lim = Number(U.limit?.[k]) || GK_LIMIT, ort = Number(U.ort?.[k]) || GK_ORT;
    o[k] = { istek: K.istek, video: K.video, doldu: !!K.kota, limit: lim, ort, kalan_video: K.kota ? 0 : Math.max(0, Math.floor((lim - K.istek) / ort)) }; }
  return { gun: g, anahtar: o }; }
function sorulanCikar(slug, d) {
  const out = []; const t = (x) => String(x ?? "").trim();
  if (Array.isArray(d?.sorular)) for (const q of d.sorular) {
    let a = q.cevap; if (a == null && Array.isArray(q.secenekler) && q.dogru != null) { a = q.secenekler[q.dogru]; if (a && typeof a === "object") a = a.ad; }
    const s = t(q.soru || (Array.isArray(q.ipuclari) ? q.ipuclari.join(" ") : "") || q.ifade || q.soz || q.cumle);
    if (s || a) out.push({ q: s, a: t(a ?? q.sahip), kaynak: slug, ...(d.format ? { fmt: d.format } : {}) });
  }
  else if (Array.isArray(d?.sahneler)) { const L = d.sahneler.map((x) => t(x.lines?.[0])); for (let i = 0; i < L.length - 1; i++) { const m = L[i].match(/^([A-ZÇĞİÖŞÜ]) harfi\.\s*(.+)$/); if (m) out.push({ q: m[2], a: L[i + 1].replace(/[.]+$/, ""), harf: m[1], kaynak: slug }); } }
  return out;
}
async function sorulanlar() {
  if (sorulanOnbellek && Date.now() - sorulanOnbellek.t < 10 * 60e3) return sorulanOnbellek.v;
  const r = await gh(`/repos/${REPO}/contents/projects`); const ad = r.ok ? (await r.json()).filter((x) => x.type === "dir" && !x.name.startsWith("_")).map((x) => x.name) : [];
  const v = []; let i = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (i < ad.length) { const s = ad[i++]; const d = await readJson(`projects/${s}/script.json`).catch(() => null); if (d) v.push(...sorulanCikar(s, d)); } }));
  sorulanOnbellek = { t: Date.now(), v }; return v;
}
// Bölüm no = o sayfanın (tarih/spor) video.mp4'lü video-her-harfe-<tema>-* sürüm sayısı + 1 (slug numarası değil: başarısız denemeler numara atlatır)
// "Instagram'a yüklendi" işaretli projeler (Blob ayar/yayinlanan: {slug: tarih}) varsa onlar tercih edilir (BK.bolumSay); yoksa sürüm sayısı
export function bolumHesapla(rels, tema, haric = "", yayinlanan = null) { return BK.bolumSay(rels, tema, haric, yayinlanan); }
const studyoStore = () => getStore({ name: "ayar", consistency: "strong" });
const yayinlananlar = () => studyoStore().get("yayinlanan", { type: "json" }).then((x) => x || {}).catch(() => ({}));
function projeBolumu(rels, slug) { const m = /^her-harfe-(tarih|spor|astro)-/.exec(slug || ""); if (!m) return null;
  const L = (rels || []).filter((r) => r?.tag_name?.startsWith(`video-her-harfe-${m[1]}-`) && !r.draft && (r.assets || []).some((a) => a.name === "video.mp4")).sort((a, c) => String(a.published_at).localeCompare(String(c.published_at)));
  const i = L.findIndex((r) => r.tag_name === `video-${slug}`); return i < 0 ? null : i + 1; }
async function bolumSirasi(tema, haric = "") { const [rels, Y] = await Promise.all([ghJson(`/repos/${REPO}/releases?per_page=100`), yayinlananlar()]); return bolumHesapla(rels, tema, haric, Y); }
async function scriptYaz(slug, sc, msg) { await writeFile(`projects/${slug}/script.json`, b64(sc), msg); }

let failed = []; // basit kaba kuvvet koruması (sıcak fonksiyon örneği başına)
const gecerliGh = new Map(); // doğrulanmış GitHub Actions anahtarları (10 dk)

// Canlı olaylar (Kurgu Stüdyosu): Netlify Blobs'ta proje başına son 800 olay
const AJANLAR = ["arastirmaci", "senarist", "ses", "gorsel", "kurgucu", "efekt", "kontrol", "yayinci", "sen"];
const TURLER = ["yazi", "gorsel", "efekt", "harita", "ses", "muzik", "kontrol", "bilgi", "ilerleme", "asama"];
// ───────── proje adları: klasör adı yerine metindeki başlık (önbellekli) ─────────
async function basliklar(sluglar) {
  const st = getStore({ name: "ayar", consistency: "strong" }); const B = (await st.get("basliklar", { type: "json" })) || {};
  const eksik = sluglar.filter((s) => !B[s]);
  if (eksik.length) {
    await Promise.all(eksik.map(async (s) => { const sc = await readJson(`projects/${s}/script.json`); if (sc?.baslik) B[s] = String(sc.baslik).slice(0, 90); }));
    await st.setJSON("basliklar", B);
  }
  return Object.fromEntries(sluglar.filter((s) => B[s]).map((s) => [s, B[s]]));
}
async function baslikYaz(slug, baslik) { const st = getStore({ name: "ayar", consistency: "strong" }); const B = (await st.get("basliklar", { type: "json" })) || {}; B[slug] = String(baslik).slice(0, 90); await st.setJSON("basliklar", B); }

// ───────── telefona bildirim (Web Push). Anahtarlar ilk kullanımda üretilip Netlify'da saklanır ─────────
async function vapid() {
  const st = getStore({ name: "ayar", consistency: "strong" }); let v = await st.get("vapid", { type: "json" });
  if (!v) { v = webpush.generateVAPIDKeys(); await st.setJSON("vapid", v); }
  webpush.setVapidDetails("https://animasyonlu-tarih.netlify.app", v.publicKey, v.privateKey); return v;
}
async function bildirimGonder(baslik, metin, url = "/") {
  await vapid(); const st = getStore({ name: "ayar", consistency: "strong" }); const A = (await st.get("abonelikler", { type: "json" })) || [];
  const kalan = []; let n = 0;
  await Promise.all(A.map(async (a) => {
    try { await webpush.sendNotification(a, JSON.stringify({ baslik: String(baslik).slice(0, 80), metin: String(metin).slice(0, 180), url }), { TTL: 86400 }); kalan.push(a); n++; }
    catch (e) { if (![404, 410].includes(e.statusCode)) kalan.push(a); } // süresi dolan abonelikleri sil
  }));
  if (kalan.length !== A.length) await st.setJSON("abonelikler", kalan);
  return n;
}

async function olayEkle(slug, liste) {
  const st = getStore("olaylar"); const key = validSlug(slug) ? slug : "_genel";
  const cur = (await st.get(key, { type: "json" })) || { n: 0, liste: [] };
  for (const o of liste.slice(0, 60)) {
    if (!AJANLAR.includes(o.ajan) || !TURLER.includes(o.tur)) continue;
    const temiz = { i: ++cur.n, ajan: o.ajan, tur: o.tur, mesaj: String(o.mesaj || "").slice(0, 200), z: Number(o.z) || Date.now() / 1000 };
    for (const k of ["t0", "t1", "yuzde", "sahne", "adim", "toplam"]) if (Number.isFinite(Number(o[k])) && o[k] !== null && o[k] !== undefined) temiz[k] = Number(o[k]);
    for (const k of ["seviye", "asama", "durum"]) if (typeof o[k] === "string") temiz[k] = o[k].slice(0, 20);
    if (typeof o.onizleme === "string" && o.onizleme.length < 300000 && temiz.sahne) { // canlı görsel önizlemesi (küçük jpeg)
      await getStore("onizleme").set(`${key}/${temiz.sahne}`, o.onizleme); temiz.onz = 1;
    }
    cur.liste.push(temiz);
  }
  cur.liste = cur.liste.slice(-800);
  await st.setJSON(key, cur);
  return cur.n;
}

// --- Instagram hızlı yenileme: token Blobs'ta AES-256-GCM ile şifreli durur (anahtar PANEL_SIFRE'den türetilir); asla loglanmaz/döndürülmez
const igKey = () => crypto.createHash("sha256").update("ig-token-v1|" + (process.env.PANEL_SIFRE || "").trim()).digest();
function igSifrele(t) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", igKey(), iv); const e = Buffer.concat([c.update(t, "utf8"), c.final()]); return [iv, c.getAuthTag(), e].map((x) => x.toString("base64")).join("."); }
function igCoz(s) { const [iv, tag, e] = s.split(".").map((x) => Buffer.from(x, "base64")); const d = crypto.createDecipheriv("aes-256-gcm", igKey(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(e), d.final()]).toString("utf8"); }
const igStore = () => getStore({ name: "ig", consistency: "strong" });
const IG_GUN = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
const IG_MEDYA = ["views", "reach", "saved", "shares", "total_interactions", "likes", "comments"], IG_REELS = ["ig_reels_avg_watch_time", "ig_reels_video_view_total_time"];
async function igRefresh(tok, eski) {
  const V = "v25.0"; let host = "graph.instagram.com";
  const get = async (yol, p = {}) => { const r = await fetch(`https://${host}/${V}/${yol}?${new URLSearchParams(p)}`, { headers: { Authorization: `Bearer ${tok}` } });
    const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(`Instagram ${r.status}: ${j.error?.message || ""}`.slice(0, 300)); e.kod = j.error?.code; throw e; } return j; };
  const deger = (x) => (x.total_value ? x.total_value.value : x.values?.[0]?.value);
  const F = "id,username,name,profile_picture_url,followers_count,follows_count,media_count";
  let h, uid = process.env.IG_USER_ID || "17841480918392807", son;
  for (const hh of ["graph.instagram.com", "graph.facebook.com"]) { host = hh;
    try { if (!uid && hh === "graph.instagram.com") uid = (await get("me", { fields: "user_id" })).user_id; if (!uid) throw new Error("IG_USER_ID yok"); h = await get(uid, { fields: F }); break; } catch (e) { son = e; } }
  const simdi = new Date(), out = { zaman: simdi.toISOString().slice(0, 19) + "Z", gecmis: eski?.gecmis || [], kaynak: "panel" };
  if (!h) { for (const k of ["hesap", "ozet30", "gunluk", "medya"]) if (eski?.[k]) out[k] = eski[k];
    out.hata = son?.kod === 190 ? "Instagram anahtarı geçersiz/süresi dolmuş" : `Instagram'a bağlanılamadı: ${son?.message || ""}`; return out; }
  out.host = host; out.hesap = { kullanici: h.username, ad: h.name, foto: h.profile_picture_url, takipci: h.followers_count || 0, takip: h.follows_count, gonderi: h.media_count || 0 };
  const until = Math.floor(simdi / 1000), since = until - 30 * 86400 + 60, yok = new Set(), ozet = {}, gunluk = {};
  await Promise.all([
    ...["reach", "views", "profile_views", "accounts_engaged", "total_interactions", "follows_and_unfollows"].map((m) => get(`${uid}/insights`, { metric: m, period: "day", metric_type: "total_value", since, until })
      .then((r) => (r.data || []).forEach((x) => (ozet[x.name] = deger(x)))).catch(() => yok.add(m))),
    ...["follower_count", "reach"].map((m) => get(`${uid}/insights`, { metric: m, period: "day", since, until })
      .then((r) => (r.data || []).forEach((x) => (gunluk[x.name] = (x.values || []).map((v) => ({ tarih: (v.end_time || "").slice(0, 10), deger: v.value })))))
      .catch(() => m === "follower_count" && yok.add("follower_count (günlük)"))),
  ]);
  out.ozet30 = ozet; out.gunluk = gunluk;
  // trafik kaynağı: Graph API hesap düzeyinde yalnız follow_type (takipçi / takipçi olmayan) ve media_product_type (Reels/gönderi/hikaye) kırılımlarını verir;
  // Keşfet / Reels sekmesi / profil gibi "yüzey" kırılımı API'de yok (denenip desteklenmeyenler kaynak30.yok'a yazılır)
  const kir = (r) => Object.fromEntries((r.data?.[0]?.total_value?.breakdowns?.[0]?.results || []).map((x) => [x.dimension_values.join("/"), x.value]));
  const k30 = { yok: [] };
  await Promise.all(["views", "reach"].flatMap((m) => ["follow_type", "media_product_type", "surface_type"].map((bd) =>
    get(`${uid}/insights`, { metric: m, period: "day", metric_type: "total_value", breakdown: bd, since, until })
      .then((r) => { const o = kir(r); if (Object.keys(o).length) (k30[m] ||= {})[bd] = o; else k30.yok.push(`${m}:${bd}`); })
      .catch(() => k30.yok.push(`${m}:${bd}`)))));
  out.kaynak30 = k30;
  const bugun = out.zaman.slice(0, 10);
  out.gecmis = [...out.gecmis.filter((g) => g.tarih !== bugun).slice(-365), { tarih: bugun, takipci: out.hesap.takipci }];
  const medya = ((await get(`${uid}/media`, { fields: "id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count", limit: 50 })).data || []).slice(0, 50);
  const ist = async (id, met) => { try { const r = await get(`${id}/insights`, { metric: met.join(",") }); return Object.fromEntries((r.data || []).map((x) => [x.name, deger(x)])); } catch {}
    const o = {}; await Promise.all(met.map((m) => get(`${id}/insights`, { metric: m }).then((r) => (r.data || []).forEach((x) => (o[x.name] = deger(x)))).catch(() => yok.add(m)))); return o; };
  const liste = await Promise.all(medya.map(async (p) => { const [st, ek] = await Promise.all([ist(p.id, p.media_product_type === "REELS" ? [...IG_MEDYA, ...IG_REELS] : IG_MEDYA),
      get(`${p.id}/insights`, { metric: "follows,profile_visits" }).then((r) => Object.fromEntries((r.data || []).map((x) => [x.name, deger(x)]))).catch(() => ({}))]), ort = st.ig_reels_avg_watch_time;
    let kaynak = null; if (!yok.has("medya:follow_type")) kaynak = await get(`${p.id}/insights`, { metric: "reach", breakdown: "follow_type", metric_type: "total_value" }).then((r) => { const o = kir(r); return Object.keys(o).length ? o : null; }).catch(() => (yok.add("medya:follow_type"), null));
    return { id: p.id, baslik: (p.caption || "").trim().split("\n")[0].slice(0, 90), zaman: p.timestamp, tur: p.media_product_type || p.media_type, medya_turu: p.media_type, url: p.permalink,
      kapak: p.thumbnail_url || (p.media_type === "IMAGE" ? p.media_url : null), begeni: p.like_count ?? st.likes, yorum: p.comments_count ?? st.comments,
      izlenme: st.views, erisim: st.reach, kaydetme: st.saved, paylasim: st.shares, etkilesim: st.total_interactions, ort_izleme_sn: typeof ort === "number" ? Math.round(ort / 100) / 10 : null, kaynak, takip: ek.follows ?? null, profil_ziyaret: ek.profile_visits ?? null }; }));
  if (!liste.some((v) => v.takip != null)) yok.add("follows (gönderi başına)");
  liste.sort((a, b) => (b.izlenme || 0) - (a.izlenme || 0)); out.medya = liste;
  const ort = (a) => a.reduce((s, x) => s + x, 0) / a.length, saat = {}, gun = {};
  for (const v of liste) { if (!v.zaman || !v.izlenme) continue; const t = new Date(Date.parse(v.zaman.slice(0, 19) + "Z") + 3 * 3600e3);
    (saat[t.getUTCHours()] ||= []).push(v.izlenme); (gun[(t.getUTCDay() + 6) % 7] ||= []).push(v.izlenme); }
  out.en_iyi_saatler = Object.entries(saat).sort((a, b) => ort(b[1]) - ort(a[1])).slice(0, 3).map(([s, v]) => ({ saat: +s, ort_izlenme: Math.round(ort(v)), adet: v.length }));
  const gs = Object.entries(gun).sort((a, b) => ort(b[1]) - ort(a[1])); if (gs.length) out.en_iyi_gun = IG_GUN[+gs[0][0]];
  out.desteklenmeyen = [...yok].sort(); return out;
}

// ───────── Instagram canlı işlemler (yorumlar, cevap, gizle) ─────────
const IG_UID = () => process.env.IG_USER_ID || "17841480918392807";
async function igTok() { const enc = await igStore().get("tok").catch(() => null); if (!enc) return null; try { return igCoz(enc); } catch { return null; } }
let IG_HOST = null;
async function igHost(tok) { // token türüne göre çalışan adres (Instagram ile Giriş / Facebook ile Giriş)
  if (IG_HOST) return IG_HOST;
  for (const h of ["graph.instagram.com", "graph.facebook.com"]) {
    const r = await fetch(`https://${h}/v25.0/${IG_UID()}?fields=id,username`, { headers: { Authorization: `Bearer ${tok}` } });
    if (r.ok) { IG_HOST = h; return h; }
  }
  throw new Error("Instagram anahtarı geçersiz/süresi dolmuş");
}
async function igCagir(tok, method, yol, p = {}) {
  const h = await igHost(tok), get = method === "GET";
  const r = await fetch(`https://${h}/v25.0/${yol}${get ? "?" + new URLSearchParams(p) : ""}`, { method, headers: { Authorization: `Bearer ${tok}`, ...(get ? {} : { "content-type": "application/x-www-form-urlencoded" }) }, body: get ? undefined : new URLSearchParams(p) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Instagram ${r.status}: ${j.error?.message || ""}`.slice(0, 280) + (j.error?.code != null ? ` [kod ${j.error.code}]` : ""));
  return j;
}
const FORMATLAR = ["Quiz", "Harflerden Bul", "Padişah serisi", "Harita/Gezi/Yer", "Diğer"];
// kural tabanlı, kısa ve doğal cevap önerisi (ücretsiz)
function kuralOneri(metin, id = "") {
  const t = String(metin || "").toLocaleLowerCase("tr").trim(), sec = (a) => a[[...String(id)].reduce((s, c) => s + c.charCodeAt(0), 0) % a.length];
  const skor = t.match(/(\d{1,2})\s*(?:\/|de|da|'de|'da|’de|’da)\s*(\d{1,2})\b/);
  if (skor && +skor[1] > 0 && +skor[2] > 0) { const o = Math.min(+skor[1], +skor[2]) / Math.max(+skor[1], +skor[2]);
    return o >= 0.8 ? sec(["helal olsun 👏", "efsane skor 🔥 helal", "bu ne bilgi böyle 👏"]) : o >= 0.5 ? sec(["fena değil 👏 bir dahakine full yaparsın", "güzel skor 💪"]) : sec(["bir dahaki sefere daha iyi olur 💪", "olsun, bir sonrakinde açarsın 💪"]); }
  if (/(\d+)\s*(doğru|dogru|bildim|puan|tane)/.test(t)) return sec(["helal olsun 👏", "güzel 👏 devamı geliyor", "iyi iş 💪"]);
  if (/(yanlış|yanlis|hata|öyle değil|degil)/.test(t)) return sec(["uyardığın için sağ ol 🙏 bakıyoruz", "haklı olabilirsin, kontrol edip düzelteceğiz 🙏"]);
  if (t.includes("?")) return sec(["güzel soru 🙏 bununla ilgili de bir video gelebilir", "not aldık, yakında 👀"]);
  if (/(harika|süper|mükemmel|muhteşem|eline sağlık|emeğine|güzel|bayıldım|efsane|helal)/.test(t)) return sec(["çok teşekkürler 🙏", "sağ ol 😊 daha nicesi gelecek", "teşekkürler, iyi ki varsın 🙌"]);
  if (/(yap|gelsin|bekliyoruz|anlat|konu)/.test(t)) return sec(["not aldık 👀 sıradakilere ekliyoruz", "güzel fikir, listeye ekledik 🙌"]);
  if (!/[a-zçğıöşü0-9]/i.test(t)) return sec(["❤️", "🙌", "🙏"]);
  return sec(["teşekkürler 🙌", "sağ ol 🙏", "yorumun için teşekkürler 😊"]);
}
async function geminiOneri(liste) { // isteğe bağlı: GEMINI_API_KEY varsa tek seferde toplu öneri
  const key = await geminiKey(); if (!key || !liste.length) return 0;
  const istem = "Bir Türk tarih Instagram sayfası (@animasyon.tarih) adına yorumlara cevap yaz. Çok kısa (en fazla 10 kelime), samimi, gündelik, yapay zekâ gibi durmayan, gerekirse 1 emoji. Örnek tarz: \"helal olsun 👏\", \"bir dahaki sefere daha iyi olur 💪\". JSON dizi döndür: [{\"id\":\"...\",\"cevap\":\"...\"}].\n" + JSON.stringify(liste.map((y) => ({ id: y.id, yorum: String(y.metin || "").slice(0, 300), video: y.medya?.baslik })));
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent", { method: "POST", signal: AbortSignal.timeout(7000),
    headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify({ contents: [{ parts: [{ text: istem }] }], generationConfig: { temperature: 0.7, responseMimeType: "application/json" } }) });
  if (!r.ok) return 0;
  const j = await r.json(); let a = []; try { a = JSON.parse((j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("")); } catch { return 0; }
  let n = 0; for (const x of Array.isArray(a) ? a : []) { const y = liste.find((z) => z.id === String(x.id)); if (y && x.cevap) { y.oneri = String(x.cevap).slice(0, 200); y.ai = true; n++; } }
  return n;
}

// Tüm quizler: projects/ altındaki quiz klasörleri + release + son koşu (20 sn önbellek)
const QUIZ_ON = ["her-harfe-", "harflerden-bul-", "cengel-", ...QFORMAT.map((k) => k + "-")];
const QWF = { quiz: "quiz.yml", "harf-bul": "harf_bul.yml", "quiz-studyo": "quiz_studyo.yml" };
const qWfKey = (fmt) => (fmt === "cengel" ? "quiz" : QSEMA[fmt]?.workflow || "quiz-studyo");
const qFmtSlug = (slug) => slug.startsWith("her-harfe-") ? "her-harfe" : slug.startsWith("cengel-") ? "cengel" : slug.startsWith("harflerden-bul-") ? "harf-bul" : QFORMAT.find((k) => slug.startsWith(k + "-")) || "";
let qListeOnbellek = { t: 0, v: null };
function qHataTr(l) {
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(l)) return "Gemini günlük ses hakkı doldu (11:00'de yenilenir)";
  return l.replace(/cevap sizmasi[^"]*/gi, "soru okunurken cevap duyuldu").replace(/ses yok/gi, "sessiz parça").trim().slice(0, 160);
}
function qHataOzet(log) {
  const sat = log.split("\n").map((x) => x.replace(/^\S+Z\s/, "").trim());
  if (sat.some((x) => /429|RESOURCE_EXHAUSTED/.test(x))) return ["Gemini günlük ses hakkı doldu (11:00'de yenilenir)"];
  const i = sat.findIndex((x) => /"hatalar"\s*:/.test(x));
  if (i >= 0) { const h = []; for (let k = i + 1; k < sat.length && h.length < 3; k++) { if (/^\]/.test(sat[k])) break; const m = sat[k].match(/^"(.+)",?$/); if (m) h.push(qHataTr(m[1])); } if (h.length) return h; }
  const e = sat.filter((x) => /HATA:|Error|error:/.test(x) && !/^##\[error\]Process completed/.test(x));
  return [...new Set(e.slice(-3).map(qHataTr))];
}
async function quizListe() {
  if (qListeOnbellek.v && Date.now() - qListeOnbellek.t < 20000) return qListeOnbellek.v;
  const [dir, rels, ...runl] = await Promise.all([ghJson(`/repos/${REPO}/contents/projects`), ghJson(`/repos/${REPO}/releases?per_page=100`).catch(() => []),
    ...Object.values(QWF).map((w) => ghJson(`/repos/${REPO}/actions/workflows/${w}/runs?per_page=60`).then((r) => r.workflow_runs || []).catch(() => []))]);
  const runs = runl.flat();
  const sluglar = dir.filter((d) => d.type === "dir" && QUIZ_ON.some((o) => d.name.startsWith(o))).map((d) => d.name);
  const liste = await Promise.all(sluglar.map(async (slug) => {
    const sc = (await readJson(`projects/${slug}/script.json`).catch(() => null)) || {};
    const format = QTUM.includes(sc.format) ? sc.format : qFmtSlug(slug);
    const soru = Array.isArray(sc.sorular) && sc.sorular.length ? sc.sorular.length : Math.max(0, (sc.alt_bilgi && typeof sc.alt_bilgi === "object" ? Object.keys(sc.alt_bilgi).length : 0) || (sc.sahneler || []).filter((x) => / harfi\. /.test((x.lines || [])[0] || "")).length);
    const R = rels.find((r) => r.tag_name === `video-${slug}`), a = (n) => R?.assets?.find((x) => x.name === n);
    const run = runs.filter((r) => (r.display_title || "").endsWith(`· ${slug}`) || r.display_title === slug).sort((x, y) => new Date(y.created_at) - new Date(x.created_at))[0];
    const o = { slug, format, format_ad: QSEMA[format]?.ad || (format === "cengel" ? "Çengel Bulmaca" : format), baslik: sc.baslik || slug, soru, tema: sc.tema === "spor" || /-spor(-|$)/.test(slug) ? "spor" : sc.tema === "astro" || /-astro(-|$)/.test(slug) ? "astro" : "tarih",
      workflow: qWfKey(format), release: !!R, mp4: a("video.mp4")?.browser_download_url || null, kapak: a("kapak.jpg")?.browser_download_url || null, zaman: R?.published_at || null, run: null,
      aciklama: sc.aciklama || "", hashtagler: sc.hashtagler || "", sabit_yorum: sc.sabit_yorum || "",
      bolum: sc.kapak?.bolum || (sc.bolum_no ? `${sc.bolum_no}. BÖLÜM` : ""), yayinlandi: !!sc.yayinlandi, olusturma: sc.olusturma || sc.tarih || null };
    if (run) {
      o.run = { id: run.id, status: run.status, conclusion: run.conclusion, started: run.run_started_at || run.created_at, updated: run.updated_at, url: run.html_url };
      const yeni = !R || new Date(run.created_at) > new Date(R.published_at);
      if (yeni && (run.status !== "completed" || run.conclusion === "failure")) {
        const jobs = (await ghJson(`/repos/${REPO}/actions/runs/${run.id}/jobs`).catch(() => ({}))).jobs || [], j = jobs[0];
        if (j) {
          const st = j.steps || [], cur = st.findIndex((x) => x.status === "in_progress");
          o.run.adim = cur >= 0 ? st[cur].name : null; o.run.adim_no = cur >= 0 ? cur + 1 : st.filter((x) => x.status === "completed").length; o.run.adim_top = st.length;
          if (run.conclusion === "failure") {
            o.run.hata_adim = st.find((x) => x.conclusion === "failure")?.name || null;
            const lg = await gh(`/repos/${REPO}/actions/jobs/${j.id}/logs`).catch(() => null);
            o.run.hata = lg?.ok ? qHataOzet((await lg.text()).slice(-200000)) : [];
          }
        }
      }
    }
    return o;
  }));
  const t = (x) => new Date(x.run?.updated || x.zaman || 0).getTime();
  liste.sort((x, y) => t(y) - t(x));
  qListeOnbellek = { t: Date.now(), v: liste }; return liste;
}
// ───────── İletişim (herkese açık /iletisim): soru önerisi, mesaj, reklam. Netlify Blobs "iletisim": k/<KOD> kayıt, rl/<ip özeti> hız sınırı ─────────
const ilStore = () => getStore({ name: "iletisim", consistency: "strong" });
const IL_ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // karışmayan harfler (0/O, 1/I/L yok)
const ilKod = () => Array.from(crypto.randomBytes(6), (x) => IL_ABC[x % IL_ABC.length]).join("");
const ilTemiz = (v, m) => String(v ?? "").replace(/<[^>]*>/g, "").replace(/[<>]/g, "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, m);
let ilOnb = null;
async function ilListe() {
  if (ilOnb && Date.now() - ilOnb.t < 15e3) return ilOnb.v;
  const st = ilStore(), { blobs } = await st.list({ prefix: "k/" });
  const v = (await Promise.all(blobs.map((x) => st.get(x.key, { type: "json" }).catch(() => null)))).filter(Boolean);
  ilOnb = { t: Date.now(), v }; return v;
}
const oneriBitti = new Set();
async function oneriKullanildi(slug, sc) { // videosu biten projedeki öneriler: kayıtta kullanim = { slug, zaman } (idempotent; elle "yeniye al" yapılanı tekrar işaretlemez)
  const kod = new Set(sc?.oneri_kodlar || []), bid = new Set(sc?.banka_ids || []); if (!kod.size && !bid.size) return;
  const st = ilStore(); let n = 0;
  for (const x of await ilListe()) { if (x.tur !== "soru" || x.kullanim || x.yeniye_alindi === slug || !(kod.has(x.kod) || (x.banka_id && bid.has(x.banka_id)))) continue;
    const y = await st.get("k/" + x.kod, { type: "json" }).catch(() => null); if (!y || y.kullanim) continue;
    y.kullanim = { slug, zaman: new Date().toISOString() }; await st.setJSON("k/" + x.kod, y); n++; }
  if (n) ilOnb = null;
}
let ilBankaOnb = null;
async function ilTekrarVeri() { // öneri tekrar kontrolü için banka + yedek + yayınlanmış quiz soruları (10 dk önbellek)
  if (ilBankaOnb && Date.now() - ilBankaOnb.t < 10 * 60e3) return ilBankaOnb.v;
  const [banka, yedek, proje, rels] = await Promise.all([readJsonBuyuk(BANKA).catch(() => null), readJsonBuyuk(BANKA_YEDEK).catch(() => null), sorulanlar().catch(() => []), ghJson(`/repos/${REPO}/releases?per_page=100`).catch(() => [])]);
  const yayinda = new Set(rels.map((r) => r.tag_name).filter((t) => t.startsWith("video-")).map((t) => t.slice(6)));
  const v = { banka, yedek, rels, eski: proje.filter((x) => yayinda.has(x.kaynak)) }; ilBankaOnb = { t: Date.now(), v }; return v;
}
function ilEslesme(x, V, H, rels) { // eşleşmelere bölüm numarası ekle
  const bolumOf = (slug) => { const m = /^her-harfe-(tarih|spor|astro)-/.exec(slug || ""); if (!m) return null;
    const L = (rels || []).filter((r) => r.tag_name?.startsWith(`video-her-harfe-${m[1]}-`) && !r.draft).sort((a, c) => String(a.published_at).localeCompare(String(c.published_at)));
    const i = L.findIndex((r) => r.tag_name === `video-${slug}`); return i < 0 ? null : i + 1; };
  return BK.oneriEslesmeler(x, { ...V, oneriler: (H || []).filter((y) => y.tur === "soru"), haricKod: x.kod, haricId: x.banka_id || "" }).map((e) => ({ ...e, bolum: e.quiz ? bolumOf(e.quiz) : null }));
}
async function iletisimGonder(req, b) {
  const tur = ["soru", "mesaj", "reklam"].includes(b.tur) ? b.tur : null; if (!tur) return json({ hata: "Konu seç" }, 400);
  if (b.web_sitesi) return json({ hata: "Gönderilemedi" }, 400); // bal küpü (botlar doldurur)
  const sure = Number(b.sure_ms || 0); if (!(sure >= 3000)) return json({ hata: "Çok hızlı gönderildi, birkaç saniye sonra tekrar dene" }, 400);
  const ip = req.headers.get("x-nf-client-connection-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "yok";
  const ipH = crypto.createHmac("sha256", "iletisim-rl|" + (process.env.PANEL_SIFRE || "")).update(ip).digest("hex").slice(0, 24);
  const st = ilStore(), simdi = Date.now();
  const rl = ((await st.get("rl/" + ipH, { type: "json" }).catch(() => null)) || []).filter((t) => simdi - t < 3600e3);
  if (rl.length >= 5) return json({ hata: "Bir saatte en çok 5 gönderim yapılabilir. Biraz sonra tekrar dene." }, 429);
  const T = ilTemiz, x = { tur, zaman: new Date().toISOString(), ip: ipH };
  if (tur === "soru") {
    x.soru = T(b.soru, 200); x.cevap = T(b.cevap, 60).replace(/[.]+$/, ""); x.alt = T(b.alt, 120); x.konu = "tarih";
    if (x.soru.length < 8 || !x.cevap) return json({ hata: "Soru ve doğru cevap gerekli" }, 400);
    try { const t = BK.soruToparla(x, { kisalt: false }).oneri; x.orijinal = { soru: x.soru, cevap: x.cevap, alt: x.alt }; x.soru = t.soru || x.soru; x.alt = t.alt ?? x.alt; } catch {} // gelirken otomatik bicim temizligi (tire, bosluk, ?), anlam degismez
    x.harf = BK.up(T(b.harf, 2)).slice(0, 1) || BK.ilkHarf(x.cevap); if (!BK.ABC.includes(x.harf)) x.harf = BK.ilkHarf(x.cevap);
    x.gonderen = b.anonim ? "anonim" : BK.gonderenNorm(b.gonderen) || "anonim";
    if (x.gonderen !== "anonim") { if (b.riza !== true) return json({ hata: "İsmin görünmesi için izin kutusunu işaretle (ya da anonim gönder)" }, 400); x.riza = { verildi: true, metin: BK.RIZA_METIN, zaman: x.zaman, ip_hash: ipH }; }
    let tk = null; try { const V = await ilTekrarVeri(); tk = BK.oneriTekrar(x, { ...V, oneriler: (await ilListe()).filter((y) => y.tur === "soru") }); } catch {}
    if (tk) { x.durum = "daha_once_sorulmus"; x.not = tk.tur === "quiz" ? "Bu soru daha önce bir quizde soruldu." : tk.tur === "oneri" ? "Bu soru daha önce önerildi." : "Bu soru zaten soru bankamızda var."; x.tekrar = tk.kaynak; if (tk.eslesen) x.tekrar_eslesen = tk.eslesen; }
    else x.durum = "inceleniyor";
  } else if (tur === "mesaj") {
    x.isim = b.anonim ? "" : T(b.isim, 40); x.mesaj = T(b.mesaj, 1500); if (x.mesaj.length < 2) return json({ hata: "Mesaj boş" }, 400); x.durum = "yeni";
  } else {
    x.firma = T(b.firma, 80); x.mesaj = T(b.mesaj, 1500); x.instagram = BK.gonderenNorm(b.instagram); x.telefon = T(b.telefon, 20).replace(/[^\d+ ()-]/g, "");
    if (!x.firma || x.mesaj.length < 2) return json({ hata: "Firma adı ve mesaj gerekli" }, 400); x.durum = "yeni";
  }
  let kod; for (let i = 0; i < 5; i++) { kod = ilKod(); if (!(await st.get("k/" + kod).catch(() => null))) break; }
  x.kod = kod; x.gecmis = [{ zaman: x.zaman, olay: "gonderildi", metin: x.durum === "daha_once_sorulmus" ? "Otomatik kontrol: " + (x.tekrar || "tekrar") : "" }]; rl.push(simdi);
  await Promise.all([st.setJSON("k/" + kod, x), st.setJSON("rl/" + ipH, rl)]); ilOnb = null;
  if (tur !== "soru" || x.durum === "inceleniyor") bildirimGonder(tur === "soru" ? "💡 Yeni soru önerisi" : tur === "reklam" ? "📢 Reklam / iş birliği" : "✉️ Yeni mesaj", tur === "soru" ? `${x.harf}: ${x.soru}`.slice(0, 100) : (x.firma ? x.firma + ": " : "") + x.mesaj.slice(0, 90), "/gelen.html").catch(() => {});
  return json({ ok: true, kod, durum: x.durum, not: x.not || "" });
}
function ilGenel(x) { // gönderene gösterilen alanlar (telefon ve ip ASLA)
  const o = { kod: x.kod, tur: x.tur, zaman: x.zaman, durum: x.durum, not: x.not || "", cevap_admin: x.cevap_admin || "", cevap_zaman: x.cevap_zaman || "" };
  if (x.tur === "soru") Object.assign(o, { harf: x.harf, soru: x.soru, cevap: x.cevap, alt: x.alt, gonderen: x.gonderen });
  else Object.assign(o, { mesaj: x.mesaj, isim: x.isim || "", firma: x.firma || "", instagram: x.instagram || "" });
  return o;
}
async function iletisimTakip(b) {
  const K = [...new Set((Array.isArray(b.kodlar) ? b.kodlar : [b.kod]).map((k) => String(k || "").toUpperCase().replace(/[^A-Z0-9]/g, "")).filter((k) => /^[A-Z0-9]{6}$/.test(k)))].slice(0, 20);
  if (!K.length) return json({ hata: "Takip kodu 6 karakter olmalı" }, 400);
  const st = ilStore(); const L = await Promise.all(K.map((k) => st.get("k/" + k, { type: "json" }).catch(() => null)));
  const liste = L.filter(Boolean).map((x) => ({ ...ilGenel(x), _bid: x.tur === "soru" ? x.banka_id || null : null }));
  if (liste.some((x) => x._bid)) { // soru önerisi: "videoda kullanıldı (N. bölüm)" — banka durumu + videolu sürüm sırası
    const [banka, rels] = await Promise.all([readJsonBuyuk(BANKA).catch(() => null), ghJson(`/repos/${REPO}/releases?per_page=100`).catch(() => [])]);
    const byId = new Map((banka?.sorular || []).map((q) => [q.id, q]));
    for (const x of liste) { const q = x._bid && byId.get(x._bid); if (q?.durum === "kullanildi" && q.kullanildigi_quiz) { x.video = { bolum: projeBolumu(rels, q.kullanildigi_quiz) }; } }
  }
  return json({ liste: liste.map(({ _bid, ...x }) => x), bulunamayan: K.filter((k, i) => !L[i]) });
}
// Kapak yazı boyutları (quiz_kapak.py YAZI): yalnız bilinen anahtarlar, %80–200 (0,05 adım), 1 olanlar yazılmaz; hiçbiri yoksa null
const YAZI_A = ["ust", "bolum", "kucuk", "kanca", "zor", "hesap"];
function yaziOlcek(y) { if (!y || typeof y !== "object") return null; const o = {}; for (const a of YAZI_A) { const v = Number(y[a]); if (Number.isFinite(v) && v !== 1) { const r = Math.min(2, Math.max(0.8, Math.round(v * 20) / 20)); if (r !== 1) o[a] = r; } } return Object.keys(o).length ? o : null; }

export default async (req) => {
  if (req.method !== "POST") return json({ hata: "POST gerekli" }, 405);
  let b = {}, ham = "";
  try { ham = await req.text(); } catch {}
  if (ham.length > 8e6) return json({ hata: "İstek çok büyük" }, 413);
  try { b = JSON.parse(ham) || {}; } catch {}
  if (typeof b !== "object" || Array.isArray(b)) b = {};
  if ((b.action === "iletisim_gonder" || b.action === "iletisim_takip" || b.action === "login") && ham.length > 20000) return json({ hata: "İstek çok büyük" }, 413);
  if (b.action === "login") {
    const now = Date.now(); failed = failed.filter((t) => now - t < 15 * 60e3);
    if (failed.length >= 10) return json({ hata: "Çok fazla yanlış deneme. 15 dakika sonra tekrar dene." }, 429);
    if (!process.env.PANEL_SIFRE) return json({ hata: "Panel şifresi sunucuda tanımlı değil" }, 500);
    const ipH = ipHash(req, "login");
    if (!(await sinirla("login/" + ipH, 10, 15 * 60e3, 0)) || !(await sinirla("login/_hepsi", 40, 15 * 60e3, 0))) return json({ hata: "Çok fazla yanlış deneme. 15 dakika sonra tekrar dene." }, 429);
    if (!same(String(b.sifre || "").trim(), process.env.PANEL_SIFRE.trim())) { failed.push(now); await sinirla("login/" + ipH, 10, 15 * 60e3); await sinirla("login/_hepsi", 40, 15 * 60e3); await new Promise((r) => setTimeout(r, 400)); return json({ hata: "Şifre yanlış" }, 401); }
    return json({ token: token() });
  }
  if ((b.action === "olay" || b.action === "bildirim") && req.headers.get("x-gh-token")) { // ajanlardan canlı olay: GitHub Actions anahtarı bu repoya erişebiliyor mu?
    const t = req.headers.get("x-gh-token"); const k = crypto.createHash("sha256").update(t).digest("hex");
    if (!(gecerliGh.get(k) > Date.now())) {
      const r = await fetch(`${GH}/repos/${REPO}`, { headers: { authorization: `Bearer ${t}`, accept: "application/vnd.github+json" } });
      if (!r.ok) return json({ hata: "Yetkisiz" }, 401);
      gecerliGh.set(k, Date.now() + 10 * 60e3);
    }
    if (b.bildirim) { // ajan: "video hazır" gibi telefona bildirim
      const sl = validSlug(b.slug) ? b.slug : null; const ad = sl ? (await basliklar([sl]))[sl] || sl : "";
      try { return json({ ok: true, n: await bildirimGonder(b.bildirim.baslik || "Animasyon Tarih", (b.bildirim.metin || "").replace("{ad}", ad), sl ? `/#p=${encodeURIComponent(sl)}` : "/") }); }
      catch (e) { return json({ hata: String(e.message || e) }, 500); }
    }
    if (!Array.isArray(b.olaylar)) return json({ hata: "Olay yok" }, 400);
    try { return json({ ok: true, n: await olayEkle(b.slug, b.olaylar) }); } catch (e) { return json({ hata: String(e.message || e) }, 500); }
  }
  if (b.action === "iletisim_gonder") { try { return await iletisimGonder(req, b); } catch { return json({ hata: "Şu an gönderilemedi, biraz sonra tekrar dene." }, 500); } }
  if (b.action === "iletisim_takip") {
    const n = Math.max(1, Math.min(20, Array.isArray(b.kodlar) ? b.kodlar.length : 1));
    if (!(await sinirla("takip/" + ipHash(req, "takip"), 120, 3600e3, n))) return json({ hata: "Çok fazla sorgu. Biraz sonra tekrar dene." }, 429);
    try { return await iletisimTakip(b); } catch { return json({ hata: "Şu an sorgulanamadı, biraz sonra tekrar dene." }, 500); }
  }
  if (!tokGecerli(req.headers.get("x-panel-token"))) return json({ hata: "Giriş gerekli" }, 401);
  if (b.slug != null && b.slug !== "" && !/^[a-z0-9_-]{1,60}$/.test(String(b.slug))) return json({ hata: "Geçersiz proje adı" }, 400); // repo yolu kaçışı (../) engeli
  if (!process.env.GITHUB_TOKEN) return json({ hata: "GITHUB_TOKEN tanımlı değil (Netlify > Site settings > Environment variables)" }, 500);

  try {
    switch (b.action) {
      case "tts_satir": {
        const m = String(b.metin || "").trim().slice(0, 600); if (!m) return json({ hata: "Metin boş" }, 400);
        return json(await ttsSatir(m, b.ses));
      }
      case "oto_cevap_ayar": { // Oto-cevap ayarı/oturumu (Blobs ayar/oto_cevap); oturum: {baslat: dk, kapsam} | {durdur: true}
        const D = await OCO.durumOku(); let yaz = false;
        if (b.ayar && typeof b.ayar === "object") { D.ayar = OC.ayarTemizle(b.ayar); yaz = true; }
        if (b.durdur) { OC.oturumDurdur(D); yaz = true; }
        if (b.baslat) { const o = OC.oturumBaslat(D, { dk: b.baslat, kapsam: b.kapsam, id: crypto.randomUUID() }); if (!o) return json({ hata: "Bugünlük hak doldu" }, 400); D.durdur_kadar = 0; await OCO.durumYaz(D); await OCO.bgTetikle(o.id, new URL(req.url).origin); yaz = false; }
        if (b.kontrol_sil) { D.kontrol = (D.kontrol || []).filter((k) => k.id !== b.kontrol_sil); yaz = true; }
        if (yaz) await OCO.durumYaz(D);
        return json({ ok: true, ayar: OC.ayarTemizle(D.ayar), oturum: OC.oturumAktif(D) ? D.oturum : null, gonderimler: D.gonderimler.filter((g) => !g.atlandi).slice(-20).reverse(), atlananlar: D.gonderimler.filter((g) => g.atlandi).slice(-30).reverse(), kuyruk: D.kuyruk.length, durdur_kadar: D.durdur_kadar || 0, son_hata: D.son_hata || "", kontrol: (D.kontrol || []).slice(0, 20), gunluk_kalan_dk: (() => { const k = OC.gunlukKalanDk(D); return k === Infinity ? null : Math.floor(k); })() });
      }
      case "oto_cevap_gemini_test": { // toplu-ekle gemini() ile aynı anahtar çözme/URL/header; ListModels YOK, toplam < 8 sn. Anahtar asla döndürülmez.
        const t0 = Date.now(), kalan = () => 7500 - (Date.now() - t0);
        const K = []; let pk = null; try { const enc = await getStore({ name: "ayar", consistency: "strong" }).get("gemini_anahtar"); if (enc) pk = igCoz(enc); } catch (e) { K.push(["panel anahtarı", null, "çözülemedi: " + OC.fetchHataOzet(e)]); }
        if (pk) K.push(["panel anahtarı", pk]);
        for (const ad of ["GEMINI_API_KEY", "GEMINI_API_KEY_2"]) if (process.env[ad]) K.push([ad, process.env[ad]]);
        if (!K.length) return json({ ok: true, satirlar: ["❌ Hiç Gemini anahtarı yok"] });
        const dogrula = OC.ayarTemizle((await OCO.durumOku()).ayar).google_dogrula;
        const sat = []; if (!dogrula) sat.push("ℹ️ Google doğrulama kapalı (ücretsiz hesapta kota yok) — itirazlar Kontrol et listesine düşer");
        const tipler = [["düz metin", {}], ...(dogrula ? [["Google Search grounding", { tools: [{ google_search: {} }] }]] : [])];
        for (const [ad, key, cozHata] of K) {
          if (!key) { sat.push(`❌ ${ad} ${cozHata}`); continue; }
          for (const [tip, ek] of tipler) {
            const ms = Math.min(3500, kalan()); if (ms < 800) { sat.push(`⏭️ süre bitti · ${ad} · ${tip}`); continue; }
            try {
              const { model, atlanan } = await OC.geminiIstek(key, { contents: [{ parts: [{ text: "Sadece 'tamam' yaz." }] }], generationConfig: { maxOutputTokens: 20 }, ...ek }, { modeller: ["gemini-flash-latest", "gemini-2.5-flash"], ms });
              sat.push(`✅ çalışıyor · ${ad} · ${model} · ${tip}${atlanan.length ? ` (yedeğe geçti: ${atlanan.map((x) => `${x.model} ${x.durum}`).join(", ")})` : ""}`);
            } catch (e) {
              const st = e.durum, msj = e.msj || String(e.message || "").replace(/AIza[\w-]{10,}/g, "***").slice(0, 160);
              const d = !st ? "❌ bağlanılamadı" : st === 429 ? "⚠️ kota doldu (429)" : (tip !== "düz metin" && st === 400 && /search|tool|ground/i.test(msj)) ? "❌ grounding desteklenmiyor" : [400, 401, 403].includes(st) && /key|api_key|permission|denied/i.test(msj) ? `❌ anahtar geçersiz (${st})` : `❌ hata ${st}`;
              sat.push(`${d} · ${ad} · ${e.model || "?"} · ${tip}${msj ? " — " + msj : ""}`);
            }
          }
        }
        return json({ ok: true, satirlar: sat, sure_ms: Date.now() - t0 });
      }
      case "oto_cevap_onizle": { // HİÇ gönderim yapmaz: son Reels'lerin son ~10 yorumu için tür + cevap + gönderilir/atlanır
        const I = await OCO.igHazirla(); if (I.hata) return json({ hata: I.hata }, 400);
        let yasakli = []; try { yasakli = OC.bankaCevaplari(await readJsonBuyuk(BANKA)); } catch {}
        const ai = (t, o = {}) => gemini(t, { ms: 20000, ...o });
        const ig = { get: I.ig.get, post: async () => { throw new Error("önizlemede gönderim yok"); } };
        return json({ ok: true, liste: await OC.onizle(ig, { uid: I.uid, ai, yasakli, dogrula: OC.ayarTemizle((await OCO.durumOku()).ayar).google_dogrula, adet: 10, kapsam: Number(b.kapsam) === 1 ? 1 : 3 }) });
      }
      case "gemini_anahtar": { // Netlify'daki anahtar geçersizse panelden bir kez yapıştırılır (Blobs'ta şifreli; asla geri döndürülmez)
        const st = getStore({ name: "ayar", consistency: "strong" });
        if (b.sil) { await st.delete("gemini_anahtar"); gKeyOnb = null; return json({ ok: true }); }
        const k = String(b.anahtar || "").trim().replace(/^["'`]+|["'`]+$/g, "").replace(/\s+/g, "");
        if (!k) { const v = await geminiKey(); return json({ var: !!v, kaynak: (await st.get("gemini_anahtar").catch(() => null)) ? "panel" : v ? "netlify" : null }); }
        if (!/^[\x21-\x7e]{20,300}$/.test(k)) return json({ hata: "Anahtar biçimi hatalı (boşluksuz, tek satır yapıştır)" }, 400);
        const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { headers: { "x-goog-api-key": k }, signal: AbortSignal.timeout(8000) }).catch(() => null);
        if (!r || !r.ok) return json({ hata: "Google bu anahtarı kabul etmedi (API key not valid)" }, 400);
        await st.set("gemini_anahtar", igSifrele(k)); gKeyOnb = null; return json({ ok: true });
      }
      case "iletisim_sayac": { // okunmamış: mesaj/reklam "yeni", öneri "inceleniyor" + yönetici henüz açmamış (goruldu yok)
        const L = await ilListe(), say = (f) => L.filter(f).length;
        const o = { mesaj_yeni: say((x) => x.tur === "mesaj" && x.durum === "yeni"), reklam_yeni: say((x) => x.tur === "reklam" && x.durum === "yeni"), oneri_yeni: say((x) => x.tur === "soru" && x.durum === "inceleniyor" && !x.goruldu), oneri_bekleyen: say((x) => x.tur === "soru" && x.durum === "inceleniyor") };
        return json({ ...o, toplam: o.mesaj_yeni + o.reklam_yeni + o.oneri_yeni });
      }
      case "iletisim_liste": { // admin: tüm kayıtlar (telefon dahil, yalnız panelde)
        const L = await ilListe(); const tur = b.tur === "soru" ? ["soru"] : ["mesaj", "reklam"];
        return json({ liste: L.filter((x) => tur.includes(x.tur)).sort((a, c) => (c.zaman || "").localeCompare(a.zaman || "")).map(({ ip, ...x }) => x) });
      }
      case "oneri_liste": { // Hızlı Stüdyo çekmecesi: bekleyen + bankaya eklenen öneriler (telefon/ip yok) + tüm tekrar eşleşmeleri
        const H = await ilListe(), L = H.filter((x) => x.tur === "soru" && ["inceleniyor", "bankaya_eklendi"].includes(x.durum));
        const V = await ilTekrarVeri().catch(() => ({})), rels = V.rels || [], BS = V.banka?.sorular || [], bKod = new Map(BS.filter((q) => q.oneri_kod).map((q) => [q.oneri_kod, q])), bId = new Map(BS.map((q) => [q.id, q]));
        const bolumOf = (slug) => { const m = /^her-harfe-(tarih|spor|astro)-/.exec(slug || ""); if (!m) return null;
          const R = rels.filter((r) => r.tag_name?.startsWith(`video-her-harfe-${m[1]}-`) && !r.draft).sort((a, c) => String(a.published_at).localeCompare(String(c.published_at)));
          const i = R.findIndex((r) => r.tag_name === `video-${slug}`); return i < 0 ? null : i + 1; };
        const kulOf = (x) => { if (x.kullanim) return { slug: x.kullanim.slug, zaman: x.kullanim.zaman, bolum: bolumOf(x.kullanim.slug) }; // geriye dönük: bankada "kullanildi" ise
          const q = bKod.get(x.kod) || (x.banka_id ? bId.get(x.banka_id) : null); if (q?.durum !== "kullanildi" || (x.yeniye_alindi && x.yeniye_alindi === (q.kullanildigi_quiz || "elle"))) return null;
          return { slug: q.kullanildigi_quiz || null, zaman: rels.find((r) => r.tag_name === `video-${q.kullanildigi_quiz}`)?.published_at || null, bolum: bolumOf(q.kullanildigi_quiz) }; };
        return json({ liste: L.map((x) => ({ kullanim: kulOf(x), tur: "soru", kod: x.kod, harf: x.harf, soru: x.soru, cevap: x.cevap, alt: (() => { try { return BK.soruToparla(x, { kisalt: false }).oneri.alt; } catch { return x.alt; } })(), gonderen: x.gonderen || "anonim", soran: BK.soranGoster(x), riza: x.riza || null, riza_override: !!x.riza_override, durum: x.durum, banka_id: x.banka_id || null, zaman: x.zaman, goruldu: x.goruldu || null, not: x.not || "", tekrar: x.tekrar || "", tekrar_eslesen: x.tekrar_eslesen || null, gecmis: x.gecmis || [],
          eslesmeler: x.durum === "inceleniyor" ? ilEslesme(x, V, H, rels) : [] })) });
      }
      case "oneri_yeniye_al": { // kullanılan öneriyi "Yeni"ye geri al (kayıttaki kullanim silinir; aynı video tekrar işaretlemez)
        const st = ilStore(), kod = String(b.kod || "").toUpperCase(); if (!/^[A-Z0-9]{6}$/.test(kod)) return json({ hata: "Geçersiz kod" }, 400);
        const x = await st.get("k/" + kod, { type: "json" }).catch(() => null); if (!x || x.tur !== "soru") return json({ hata: "Kayıt yok" }, 404);
        x.yeniye_alindi = String(b.slug || x.kullanim?.slug || "elle").slice(0, 80); delete x.kullanim; await st.setJSON("k/" + kod, x); ilOnb = null; return json({ ok: true });
      }
      case "iletisim_detay": { // detay penceresi: tam kayıt (ip yok) + tüm tekrar eşleşmeleri
        const x = (await ilListe()).find((y) => y.kod === String(b.kod || "").toUpperCase()); if (!x) return json({ hata: "Kayıt yok" }, 404);
        const { ip, ...o } = x; if (x.tur === "soru") { const V = await ilTekrarVeri().catch(() => ({})); o.eslesmeler = ilEslesme(x, V, await ilListe(), V.rels || []); }
        return json({ ok: true, kayit: o });
      }
      case "iletisim_sil": { // admin: kayıt sil (soru/mesaj/reklam) veya bankadaki takipçi sorusunu sil (videoda kullanıldıysa reddet)
        const st = ilStore(), kod = String(b.kod || "").toUpperCase(), x = /^[A-Z0-9]{6}$/.test(kod) ? await st.get("k/" + kod, { type: "json" }) : null;
        const bid = String(b.banka_id || x?.banka_id || "");
        if (bid && (b.bankadan || !x || x.durum === "bankaya_eklendi")) {
          let neden = "";
          await bankaYaz((B) => { let i = x ? B.sorular.findIndex((q) => q.oneri_kod === x.kod) : -1; if (i < 0) i = B.sorular.findIndex((q) => q.id === bid && (!x || !q.oneri_kod || q.oneri_kod === x.kod)); // oneri_kod önce (id değişmiş olabilir) if (i < 0) return false; const q = B.sorular[i];
            if (q.durum === "kullanildi") { neden = `Bu soru videoda kullanıldı (${q.kullanildigi_quiz || "önceki quiz"}) — silinemez, geçmiş bozulur.`; return false; }
            B.sorular.splice(i, 1); }, `Soru bankası: takipçi sorusu ${bid} silindi`);
          if (neden) return json({ hata: neden }, 409); ilBankaOnb = null;
        }
        if (x) { await st.delete("k/" + kod); ilOnb = null; } else if (!bid) return json({ hata: "Kayıt yok" }, 404);
        return json({ ok: true, silindi: kod || bid });
      }
      case "iletisim_guncelle": { // admin: okundu / cevap / öneri düzenle / reddet / daha önce sorulmuş / bankaya ekle
        const st = ilStore(), kod = String(b.kod || "").toUpperCase(); if (!/^[A-Z0-9]{6}$/.test(kod)) return json({ hata: "Geçersiz kod" }, 400);
        const x = await st.get("k/" + kod, { type: "json" }); if (!x) return json({ hata: "Kayıt yok" }, 404);
        const T = (v, m) => ilTemiz(v, m), is = String(b.is || ""), once = x.durum;
        if (is === "goruldu") { // detay penceresi açıldı → rozet düşer (durum değişmez)
          if (x.tur === "soru") { if (x.goruldu) { const { ip, ...o } = x; return json({ ok: true, kayit: o }); } x.goruldu = new Date().toISOString(); }
          else if (x.durum === "yeni") x.durum = "okundu"; else { const { ip, ...o } = x; return json({ ok: true, kayit: o }); }
        } else if (x.tur === "soru") {
          if (b.soru != null) x.soru = T(b.soru, 200) || x.soru; if (b.cevap != null) x.cevap = T(b.cevap, 60) || x.cevap;
          if (b.harf != null) x.harf = BK.up(T(b.harf, 2)).slice(0, 1) || BK.ilkHarf(x.cevap); if (b.alt != null) x.alt = T(b.alt, 120);
          if (typeof b.riza_override === "boolean") x.riza_override = b.riza_override;
          if (is === "reddet") { x.durum = "reddedildi"; x.not = T(b.not, 300); }
          else if (is === "tekrar") { x.durum = "daha_once_sorulmus"; x.not = T(b.not, 300) || "Bu soru daha önce sorulmuş."; }
          else if (is === "geri") { x.durum = "inceleniyor"; x.not = ""; }
          else if (is === "degistir") { // 🔁 Bununla değiştir: takipçinin sürümü eşleşen (kullanılmamış) banka/yedek sorusunun yerine geçer, soran kredisi korunur
            const hedef = String(b.hedef_id || ""), yedekMi = b.hedef_kaynak === "yedek"; let yeni = null, neden = "";
            const yaz = (q) => { Object.assign(q, { harf: x.harf, soru: x.soru, cevap: x.cevap, kisa: BK.kisaCevap(x.cevap), alt: x.alt || q.alt || "", gonderen: BK.soranGoster(x), oneri_kod: x.kod, degistirilen: { soru: q.soru, cevap: q.cevap, zaman: new Date().toISOString() } }); delete q.tekrar; };
            if (!yedekMi) await bankaYaz((B) => { const q = B.sorular.find((y) => y.id === hedef); if (!q) { neden = "Hedef soru bankada yok"; return false; } if (q.durum === "kullanildi") { neden = "Hedef soru videoda kullanılmış, değiştirilemez"; return false; } yaz(q); yeni = q; }, `Soru bankası: ${hedef} öneri ${x.kod} ile değiştirildi`);
            else { let eskiQ = null;
              await bankaYaz((B) => { const q = B.sorular.find((y) => y.id === hedef); if (!q) { neden = "Hedef soru yedek bankada yok"; return false; } if (q.durum === "kullanildi") { neden = "Hedef soru videoda kullanılmış"; return false; } eskiQ = { ...q }; q.durum = "degistirildi"; q.degistiren = x.kod; }, `Yedek banka: ${hedef} öneri ${x.kod} ile değiştirildi`, BANKA_YEDEK);
              const hr = await digerIdler(); if (!neden) await bankaYaz((B) => { const r = BK.bankayaEkle(B, [{ harf: x.harf, soru: x.soru, cevap: x.cevap, alt: x.alt, zorluk: eskiQ.zorluk || "Orta", donem: eskiQ.donem || "Öneri" }], "tarih", [], { birebirAtla: false, haric: hr });
                yeni = r.banka.sorular[r.banka.sorular.length - 1]; yeni.gonderen = BK.soranGoster(x); yeni.oneri_kod = x.kod; yeni.degistirilen = { yedek_id: hedef, soru: eskiQ.soru, cevap: eskiQ.cevap }; delete yeni.tekrar; Object.assign(B, r.banka); }, `Soru bankası: öneri ${x.kod} eklendi (yedek ${hedef} yerine)`); }
            if (neden) return json({ hata: neden }, 409);
            x.durum = "bankaya_eklendi"; x.banka_id = yeni.id; x.not = T(b.not, 300); ilBankaOnb = null;
          }
          else if (is === "bankaya_ekle") {
            if (b.toparla !== false) { const t = BK.soruToparla(x, { kisalt: false }).oneri; x.harf = t.harf || x.harf; x.soru = t.soru || x.soru; x.cevap = t.cevap || x.cevap; x.alt = t.alt; } // güvenlik: aynı kural sunucuda (kısaltmasız)
            let yeni = null; const hr = await digerIdler();
            await bankaYaz((B) => { const r = BK.bankayaEkle(B, [{ harf: x.harf, soru: x.soru, cevap: x.cevap, alt: x.alt, zorluk: "Orta", donem: "Öneri" }], "tarih", [], { birebirAtla: true, haric: hr });
              if (!r.ozet.eklenen) return false; yeni = r.banka.sorular[r.banka.sorular.length - 1]; yeni.gonderen = BK.soranGoster(x); yeni.oneri_kod = x.kod; Object.assign(B, r.banka); }, `Soru bankası: öneri ${x.kod} eklendi`);
            if (!yeni) return json({ hata: "Bankada birebir aynısı var, eklenmedi" }, 409);
            x.durum = "bankaya_eklendi"; x.banka_id = yeni.id; x.not = T(b.not, 300); ilBankaOnb = null;
          }
        } else {
          if (is === "okundu" && x.durum === "yeni") x.durum = "okundu";
          if (is === "cevap") { const c = T(b.cevap, 1500); if (!c) return json({ hata: "Cevap boş" }, 400); x.cevap_admin = c; x.cevap_zaman = new Date().toISOString(); x.durum = "cevaplandi"; }
        }
        x.guncelleme = new Date().toISOString();
        const OLAY = { okundu: "okundu", goruldu: x.tur === "soru" ? "goruldu" : "okundu", cevap: "cevap", reddet: "reddedildi", tekrar: "daha_once_sorulmus", geri: "beklemeye_alindi", bankaya_ekle: "bankaya_eklendi", degistir: "bankaya_eklendi" };
        if (OLAY[is] && !(is === "okundu" && once !== "yeni")) x.gecmis = [...(x.gecmis || []), { zaman: x.guncelleme, olay: OLAY[is], metin: is === "cevap" ? x.cevap_admin : (["reddet", "tekrar", "bankaya_ekle"].includes(is) ? x.not || "" : is === "degistir" ? `${b.hedef_kaynak === "yedek" ? "yedek banka" : "banka"} ${b.hedef_id} yerine` : "") }].slice(-50);
        else if (!is) x.gecmis = [...(x.gecmis || []), { zaman: x.guncelleme, olay: "duzenlendi", metin: "" }].slice(-50);
        if (x.tur === "soru" && is && is !== "goruldu" && !x.goruldu) x.goruldu = x.guncelleme;
        await st.setJSON("k/" + kod, x); ilOnb = null;
        const { ip, ...o } = x; return json({ ok: true, kayit: o });
      }
      case "takipci_sorulari": { // 👥 iletişim formundan gelen sorular: bekleyen öneriler + bankadaki (gonderen'li) sorular, videoda kullanıldıysa hangi bölüm
        const [il, banka, rels] = await Promise.all([ilListe(), readJsonBuyuk(BANKA).catch(() => null), ghJson(`/repos/${REPO}/releases?per_page=100`).catch(() => [])]);
        const BS = banka?.sorular || [], byId = new Map(BS.map((q) => [q.id, q]));
        const bolumOf = (slug) => { const m = /^her-harfe-(tarih|spor|astro)-/.exec(slug || ""); if (!m) return null;
          const L = (rels || []).filter((r) => r.tag_name?.startsWith(`video-her-harfe-${m[1]}-`) && !r.draft && (r.assets || []).some((a) => a.name === "video.mp4")).sort((a, c) => String(a.published_at).localeCompare(String(c.published_at)));
          const i = L.findIndex((r) => r.tag_name === `video-${slug}`); return i < 0 ? null : i + 1; };
        const satir = (q, x) => { const vid = q?.durum === "kullanildi";
          return { kod: x?.kod || null, banka_id: q?.id || x?.banka_id || null, sayfa: q?.sayfa || "tarih", harf: q?.harf || x?.harf, soru: q?.soru || x?.soru, cevap: q?.cevap || x?.cevap,
            soran: x ? BK.soranGoster(x) : q?.gonderen || "anonim", riza: x ? !!x.riza?.verildi : !!(q?.gonderen && q.gonderen !== "anonim"), zaman: x?.zaman || null,
            durum: !q ? "bekliyor" : vid ? "videoda" : "bankada", quiz: vid ? q.kullanildigi_quiz : null, bolum: vid ? bolumOf(q.kullanildigi_quiz) : null }; };
        const out = [], kullanilan = new Set();
        for (const x of il.filter((y) => y.tur === "soru" && ["inceleniyor", "bankaya_eklendi"].includes(y.durum))) {
          const q = BS.find((y) => y.oneri_kod === x.kod) || (x.banka_id ? byId.get(x.banka_id) : null); if (q) kullanilan.add(q.id);
          if (x.durum === "bankaya_eklendi" && !q) continue; const { ip, telefon, ...k } = x; out.push({ ...satir(q, x), kayit: k }); }
        for (const q of BS) if (q.gonderen && !kullanilan.has(q.id)) out.push(satir(q, null));
        out.sort((a, c) => String(c.zaman || "").localeCompare(String(a.zaman || "")));
        return json({ liste: out });
      }
      case "ig_ozet": { // Hızlı Stüdyo küçük Instagram kartı: data/instagram.json'dan hafif özet (token/Graph çağrısı yok)
        const g = await readJson("data/instagram.json").catch(() => null); if (!g?.hesap) return json({ ok: true, yok: true });
        const M = (g.medya || []).filter((m) => m && m.zaman).sort((a, c) => String(c.zaman).localeCompare(String(a.zaman)));
        const top = (k) => M.reduce((t, m) => t + (Number(m[k]) || 0), 0);
        const G = (g.gecmis || []).filter((x) => x && x.tarih && x.takipci != null).sort((a, c) => a.tarih.localeCompare(c.tarih));
        const sinir = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10), eski = [...G].reverse().find((x) => x.tarih <= sinir) || G[0];
        const gun = eski ? Math.round((Date.now() - new Date(eski.tarih + "T12:00:00Z")) / 864e5) : null;
        const son = M.find((m) => m.izlenme != null);
        return json({ ok: true, zaman: g.zaman || null, kullanici: g.hesap.kullanici || "", takipci: g.hesap.takipci ?? null, degisim: eski && g.hesap.takipci != null && eski.tarih < new Date().toISOString().slice(0, 10) ? g.hesap.takipci - eski.takipci : null, degisim_gun: gun ? Math.min(gun, 7) : null,
          izlenme: top("izlenme"), begeni: top("begeni"), gonderi: M.length, saat: BK.enIyiSaat(M), son: son ? { baslik: String(son.baslik || "").slice(0, 60), izlenme: son.izlenme, zaman: son.zaman, url: son.url || "" } : null });
      }
      case "bolum_sirasi": { // Kapak kartı varsayılanı: yayınlanmış (video.mp4'lü sürüm) quiz sayısı + 1
        const tema = BK.temaN(b.tema);
        return json({ ok: true, bolum: await bolumSirasi(tema) });
      }
      case "studyo_olustur": { // Hızlı Stüdyo TEK akış: sorular -> projects/her-harfe-<tema>-<n>/script.json -> quiz.yml (kendi seste ses yüklenince başlar)
        if (b.format === "cengel") return json(await cengelOlustur(b));
        if (KART_FMT[b.format]) return json(await kartOlustur(b));
        const tema = BK.temaN(b.tema), ses = ["ahmet", "emel", "gemini", "kendi"].includes(b.ses) ? b.ses : "ahmet";
        const Q = (Array.isArray(b.sorular) ? b.sorular : []).slice(0, 29).map((q) => ({ harf: String(q.harf || "").trim(), soru: String(q.soru || "").replace(/\s+/g, " ").trim().slice(0, 300), cevap: String(q.cevap || "").replace(/\s+/g, " ").trim().slice(0, 60), alt_bilgi: String(q.alt || "").replace(/\s+/g, " ").trim().slice(0, 90), ...(q.zor === true ? { zorluk: "zor" } : {}), ...(BK.gonderenNorm(q.soran) && BK.gonderenNorm(q.soran) !== "anonim" ? { soran: BK.gonderenNorm(q.soran) } : {}) }));
        if (Q.length < 4) return json({ hata: "En az 4 soru gerekli" }, 400);
        const up = (x) => x.toLocaleUpperCase("tr");
        const kotu = Q.find((q) => !q.soru || !q.cevap || up(q.cevap)[0] !== up(q.harf)); if (kotu) return json({ hata: `${kotu.harf || "?"}: cevap bu harfle başlamalı ve soru boş olmamalı` }, 400);
        const slug = await quizSiradaki(`her-harfe-${tema}`), n = slug.split("-").pop();
        const sc = await quizEskiScript("her-harfe", slug, tema, Q, "", n, ""); const bN = await bolumSirasi(tema, slug).catch(() => null) || n; if (sc.hata) return json({ hata: sc.hata }, 400);
        const bIds = (Array.isArray(b.sorular) ? b.sorular : []).map((q) => String(q.banka_id || "")).filter((x) => /^[a-z]{1,3}\d{1,6}$/.test(x)).slice(0, 40);
        if (bIds.length) sc.banka_ids = bIds;
        { const h = hesapN(b.hesap, tema); if (tema === "astro" || h !== HESAP_VARS[tema]) sc.hesap = h; } // varsayılan tarih/spor: script.json değişmez // 🔮 filigran/hesap adı (panel "Astroloji hesabı")
        sc.kaynak = "hizli-studyo"; sc.ses_secimi = ses; sc.cevap_oku = b.cevap_oku !== false; // Hayır: cevap sessiz (satir_ses/harici_ses/harf_quiz)
        const APL = { tarih: ["harita", "parsomen", "osmanli", "tas"], spor: ["varsayilan", "stadyum", "cim", "tribun", "gradyan"], astro: ["burc", "yildizli"] };
        if (APL[tema].includes(b.arka_plan) && APL[tema].indexOf(b.arka_plan) > 0) sc.arka_plan = b.arka_plan;
        const OZ = b.arka_plan === "ozel" || b.kapak?.arka_plan === "ozel" ? ozelJpg(b.ozel_arka?.jpg) : null; // kendi arka planım: 1080x1920 JPG (tarayıcıda kırpılmış, karartmasız)
        if ((b.arka_plan === "ozel" || b.kapak?.arka_plan === "ozel") && !OZ) return json({ hata: "Kendi arka plan resmi okunamadı (JPG, en çok ~600 KB)" }, 400);
        if (OZ) {
          await writeFile(`projects/${slug}/arka_plan.jpg`, OZ, `Hızlı Stüdyo: ${slug} kendi arka planı`);
          sc.karartma = Math.round(Math.min(0.9, Math.max(0, Number(b.ozel_arka.karartma ?? 0.45))) * 100) / 100;
          if (b.arka_plan === "ozel") sc.arka_plan = "ozel";
          if (b.ozel_arka.kaydet) { const ad = ozelAd(tema, b.ozel_arka.ad); await writeFile(`${OZEL_DIR}/${ad}`, OZ, `Arka plan kütüphanesi: ${ad}`).catch(() => {}); }
        }
        const ef = Object.fromEntries(["parilti", "harf_pop", "parcacik", "baslik_giris"].filter((k) => b.efektler && b.efektler[k] === true).map((k) => [k, true]));
        if (Object.keys(ef).length) sc.efektler = ef;
        sc.zor_ek = 0; // ZOR: etiket + flaş, süre eklenmez (kural 17)
        if (["daktilo", "kelime", "kayma"].includes(b.soru_anim)) sc.soru_anim = b.soru_anim;
        if (["buyume", "donme", "parlama"].includes(b.cevap_anim)) sc.cevap_anim = b.cevap_anim;
        if (OZ && b.ozel_arka?.cerceve) sc.cerceve = false; // arka planın kendi çerçevesi var: bizim çerçeve çizilmez
        if (b.kapak && typeof b.kapak === "object") { // Kapak kartı → quiz_kapak.py (panel önizlemesiyle aynı çizim)
          const K = b.kapak, t = (x, m) => String(x || "").replace(/\s+/g, " ").trim().slice(0, m);
          const bolum = t(K.bolum, 20); // kullanıcı ne yazdıysa o; BOŞ bırakılırsa kapakta ve açıklamada bölüm yazmaz
          sc.kapak = { baslik: t(K.baslik, 60), kanca: t(K.kanca, 60), bolum, renk: /^#[0-9a-f]{6}$/i.test(K.renk || "") ? K.renk : "", halka: K.halka !== false };
          const bo = Number(K.baslik_olcek); if (Number.isFinite(bo) && bo !== 1) sc.kapak.baslik_olcek = Math.min(2, Math.max(0.8, Math.round(bo * 20) / 20)); // başlık boyutu (%80–200), 1 = yazılmaz (eski çizim)
          { const yo = yaziOlcek(K.yazi_olcek); if (yo) sc.kapak.yazi_olcek = yo; } // diğer kapak yazıları (ust/bolum/kucuk/kanca/zor/hesap), yalnız ≠1 olanlar
          if (APL[tema].includes(K.arka_plan) || (K.arka_plan === "ozel" && OZ)) sc.kapak.arka_plan = K.arka_plan;
        }
        { // açıklama otomatik (kural 54): bölüm kapakla AYNI, kapak kancası, soru/ZOR sayısı, soru önerenler, iletişim linki
          const bolumM = sc.kapak ? sc.kapak.bolum : `${bN}. BÖLÜM`;
          if (!sc.kapak) sc.bolum_no = Number(bN) || null; // eski kapak: quiz_kapak.py bolum_no'yu yazar
          sc.aciklama = BK.aciklamaYap({ hesap: sc.hesap, tema, n: Q.length, nZor: Q.filter((q) => q.zorluk === "zor").length, bolum: bolumM, kanca: sc.kapak?.kanca || "", soranlar: Q.filter((q) => q.soran).map((q) => ({ harf: q.harf, soran: q.soran })) });
        }
        if (ses === "ahmet") Object.assign(sc, { ses_modu: "satir", ses_motoru: "edge", ses: "tr-TR-AhmetNeural", ses_hizi: "+15%", tempo: 1.1 });
        if (ses === "emel") Object.assign(sc, { ses_modu: "satir", ses_motoru: "edge", ses: EDGE.emel, edge_voice: EDGE.emel, ses_hizi: "+15%", tempo: 1.1 });
        if (ses === "kendi") Object.assign(sc, { ses_modu: "kendi", tempo: 1.0 });
        if (ses === "gemini" && !sc.cevap_oku) Object.assign(sc, { ses_modu: "satir", ses_motoru: "gemini" }); // cevapsız ses satır satır olmalı (tek istek cevapları da okur)
        if (ses === "gemini" && b.gemini_anahtar === "2") sc.gemini_anahtar = "2"; // 🔑 İkinci anahtar (GEMINI_API_KEY_2); yoksa alan yazılmaz = Benim
        hizUygula(sc, b.ses_hiz);
        await writeFile(`projects/${slug}/script.json`, b64(sc), `Hızlı Stüdyo: ${slug} (${Q.length} soru, ${ses})`);
        await baslikYaz(slug, sc.baslik).catch(() => {});
        if (ses === "kendi") return json({ ok: true, slug, ses_bekliyor: true, satir: sc.sahneler.length });
        await dispatch("quiz", { slug, ...(sc.kapak?.baslik_olcek ? { baslik_olcek: String(sc.kapak.baslik_olcek) } : {}), ...(sc.kapak?.yazi_olcek ? { yazi_olcek: JSON.stringify(sc.kapak.yazi_olcek) } : {}) }); qListeOnbellek.v = null;
        return json({ ok: true, slug });
      }
      case "studyo_kapak_kaydet": case "studyo_kapak_olustur": { // Durum: kapak ayarı (bölüm/kanca/başlık) → script.json kapak + aciklama; _olustur ayrıca kapak.yml (video yeniden çizilmez)
        if (!validSlug(b.slug) || !STUDYO_SLUG.test(b.slug)) return json({ hata: "Geçersiz proje" }, 400);
        const sc = await readJson(`projects/${b.slug}/script.json`); if (!sc) return json({ hata: "Proje yok" }, 404);
        const t = (x, m) => String(x || "").replace(/\s+/g, " ").trim().slice(0, m);
        if (b.kapak && typeof b.kapak === "object") {
          const K = { ...(sc.kapak && typeof sc.kapak === "object" ? sc.kapak : {}) };
          for (const [k, m] of [["baslik", 60], ["kanca", 60], ["bolum", 20]]) if (typeof b.kapak[k] === "string") K[k] = t(b.kapak[k], m);
          if (/^#[0-9a-f]{6}$/i.test(b.kapak.renk || "")) K.renk = b.kapak.renk;
          if (typeof b.kapak.halka === "boolean") K.halka = b.kapak.halka;
          if (b.kapak.yazi_olcek != null && typeof b.kapak.yazi_olcek === "object") { const yo = yaziOlcek(b.kapak.yazi_olcek); if (yo) K.yazi_olcek = yo; else delete K.yazi_olcek; }
          if (b.kapak.baslik_olcek != null) { const bo = Number(b.kapak.baslik_olcek); if (Number.isFinite(bo)) { if (bo === 1) delete K.baslik_olcek; else K.baslik_olcek = Math.min(2, Math.max(0.8, Math.round(bo * 20) / 20)); } }
          sc.kapak = K;
        }
        const yeni = BK.projeAciklama(sc), degisti = yeni !== sc.aciklama || b.kapak;
        if (degisti) { sc.aciklama = yeni; await scriptYaz(b.slug, sc, `Hızlı Stüdyo: ${b.slug} kapak/açıklama güncellendi`); }
        if (b.action === "studyo_kapak_olustur") await dispatch("kapak", { slug: b.slug, ...(sc.kapak?.baslik_olcek ? { baslik_olcek: String(sc.kapak.baslik_olcek) } : {}), ...(sc.kapak?.yazi_olcek ? { yazi_olcek: JSON.stringify(sc.kapak.yazi_olcek) } : {}) });
        return json({ ok: true, aciklama: sc.aciklama, kapak_ayar: sc.kapak || null, kuyrukta: b.action === "studyo_kapak_olustur" });
      }
      case "studyo_dosya": { // "⬇️ Hepsini indir": release dosyası tarayıcıya CORS'suz gelmediği için akışla aktarılır (yalnız video.mp4 / kapak.jpg / aciklama.txt)
        if (!validSlug(b.slug) || !["video.mp4", "kapak.jpg", "aciklama.txt"].includes(b.ad)) return json({ hata: "Geçersiz dosya" }, 400);
        const rel = await ghJson(`/repos/${REPO}/releases/tags/video-${b.slug}`).catch(() => null), as = rel?.assets?.find((x) => x.name === b.ad);
        if (!as) return json({ hata: "Dosya yok" }, 404);
        const indirAd = /^[A-Za-z0-9_.-]{1,80}$/.test(b.indir_ad || "") ? b.indir_ad : "";
        const r = await gh(`/repos/${REPO}/releases/assets/${as.id}`, { accept: "application/octet-stream" }); if (!r.ok) return json({ hata: `GitHub ${r.status}` }, 502);
        return new Response(r.body, { status: 200, headers: { "content-type": b.ad.endsWith(".mp4") ? "video/mp4" : b.ad.endsWith(".jpg") ? "image/jpeg" : "text/plain; charset=utf-8", "cache-control": "no-store", ...(indirAd ? { "content-disposition": `attachment; filename="${indirAd}"; filename*=UTF-8''${encodeURIComponent(indirAd)}` } : {}) } });
      }
      case "studyo_yayinlandi": { // ✅ "Instagram'a yüklendi": script.json yayinlandi + tarih, Blob ayar/yayinlanan (bölüm sayımı bunları tercih eder)
        if (!validSlug(b.slug) || !STUDYO_SLUG.test(b.slug)) return json({ hata: "Geçersiz proje" }, 400);
        const sc = await readJson(`projects/${b.slug}/script.json`); if (!sc) return json({ hata: "Proje yok" }, 404);
        const geri = b.geri === true, tarih = geri ? null : new Date().toISOString();
        if (geri) { delete sc.yayinlandi; delete sc.yayin_tarihi; } else { sc.yayinlandi = true; sc.yayin_tarihi = tarih; }
        await scriptYaz(b.slug, sc, `Hızlı Stüdyo: ${b.slug} ${geri ? "yayın işareti kaldırıldı" : "Instagram'a yüklendi"}`);
        const st = studyoStore(), Y = await yayinlananlar(); if (geri) delete Y[b.slug]; else Y[b.slug] = tarih; await st.setJSON("yayinlanan", Y);
        return json({ ok: true, yayin: { yayinlandi: !geri, tarih } });
      }
      case "gemini_kullanim": return json(gkOzet(await gkOku())); // 📊 panel ses bölümü: anahtar başına bugünkü tahmini kullanım
      case "gemini_limit": { // günlük istek sınırı (anahtar başına, kullanıcı girer)
        if (!["1", "2"].includes(b.anahtar)) return json({ hata: "Geçersiz anahtar" }, 400);
        const n = Math.round(Number(b.limit)); if (!(n >= 1 && n <= 100000)) return json({ hata: "Sınır 1–100000 olmalı" }, 400);
        const U = await gkOku(); U.limit = { ...(U.limit || {}), [b.anahtar]: n }; await studyoStore().setJSON("gemini_kullanim", U); return json(gkOzet(U));
      }
      case "studyo_durum": { // panel her ~20 sn sorar: sırada / ses / video / kontrol / bitti / hata
        if (!validSlug(b.slug) || !STUDYO_SLUG.test(b.slug)) return json({ hata: "Geçersiz proje" }, 400);
        const [runs, rel, sc, kon] = await Promise.all([
          ghJson(`/repos/${REPO}/actions/workflows/quiz.yml/runs?per_page=30`).then((r) => r.workflow_runs || []).catch(() => []),
          ghJson(`/repos/${REPO}/releases/tags/video-${b.slug}`).catch(() => null),
          readJson(`projects/${b.slug}/script.json`).catch(() => null), readJson(`projects/${b.slug}/kontrol.json`).catch(() => null)]);
        const run = runs.filter((r) => (r.display_title || "").endsWith(`· ${b.slug}`)).sort((x, y) => new Date(y.created_at) - new Date(x.created_at))[0];
        const a = (nm) => rel?.assets?.find((x) => x.name === nm)?.browser_download_url || null;
        const o = { slug: b.slug, asama: "sirada", run: run ? { status: run.status, conclusion: run.conclusion, url: run.html_url } : null, uyarilar: kon?.uyarilar || [], sure: kon?.sure ?? null, ses_motoru: kon?.ses || null };
        if (kon?.gemini) await gkKaydet(b.slug, kon.gemini).catch(() => {});
        if (!run) { o.asama = sc?.ses_modu === "kendi" && !sc?.ses_yuklendi ? "ses_bekliyor" : "sirada"; return json(o); }
        if (run.status !== "completed") {
          const j = ((await ghJson(`/repos/${REPO}/actions/runs/${run.id}/jobs`).catch(() => ({}))).jobs || [])[0], st = j?.steps || [];
          const cur = st.find((x) => x.status === "in_progress")?.name || "";
          o.asama = run.status === "queued" || !cur ? "sirada" : /^Ses/.test(cur) ? "ses" : /Video/.test(cur) ? "video" : /kontrol/i.test(cur) ? "kontrol" : /Release|Kontrol sonu/.test(cur) ? "yukleniyor" : "hazirlik";
          o.adim = cur; return json(o);
        }
        if (run.conclusion === "success" && a("video.mp4")) {
          if (!bankaBitti.has(b.slug) && (!(KART_FMT[sc?.format] || sc?.format === "cengel") || sc?.banka_ids?.length)) { // video bitti → bu quizde kullanılan banka soruları "kullanildi" (idempotent: zaten işaretliyse yazmaz)
            const tema = BK.temaN(sc?.tema), Qs = KART_FMT[sc?.format] || sc?.format === "cengel" ? [] : sorulanCikar(b.slug, sc || {}).map((x) => ({ harf: x.harf, a: x.a })); // kart formatı: yalnız banka_ids
            await bankaYaz((B) => { const d = BK.kullanildiIsaretle(B, b.slug, tema, sc?.banka_ids || [], Qs); return d.length ? d : false; }, `Soru bankası: ${b.slug} soruları kullanıldı`).then(() => bankaBitti.add(b.slug)).catch(() => {});
            if (sc?.banka_ids?.length) await bankaYaz((B) => { const d = BK.kullanildiIsaretle(B, b.slug, tema, sc.banka_ids, []); return d.length ? d : false; }, `Yedek banka: ${b.slug} soruları kullanıldı`, BANKA_YEDEK).catch(() => {});
          }
          if (!oneriBitti.has(b.slug)) await oneriKullanildi(b.slug, sc).then(() => oneriBitti.add(b.slug)).catch(() => {}); // takipçi önerileri → "kullanıldı" (slug + tarih)
          // açıklama HER ZAMAN güncel kapak ayarı (bölüm/kanca) + bu projenin soranlarından üretilir (kayıtlı eski metin değil)
          const tema = BK.temaN(sc?.tema);
          const bolumV = sc?.kapak || sc?.bolum_no ? "" : await ghJson(`/repos/${REPO}/releases?per_page=100`).then((R) => { const i = R.filter((r) => r.tag_name?.startsWith(`video-her-harfe-${tema}-`) && !r.draft && (r.assets || []).some((x) => x.name === "video.mp4")).sort((x, y) => String(x.published_at).localeCompare(String(y.published_at))).findIndex((r) => r.tag_name === `video-${b.slug}`); return i < 0 ? "" : `${i + 1}. BÖLÜM`; }).catch(() => "");
          const [zam, seg] = await Promise.all([readJson(`projects/${b.slug}/zamanlar.json`).catch(() => null), readJson(`projects/${b.slug}/segmentler.json`).catch(() => null)]);
          const soranlar = BK.projeSoranlar(sc), n = Math.max(0, Math.floor(((sc?.sahneler || []).length - 2) / 2));
          return json({ ...o, asama: "bitti", mp4: a("video.mp4"), kapak: a("kapak.jpg"), aciklama: sc ? BK.projeAciklama(sc, bolumV) : "", hashtagler: sc?.hashtagler || "",
            kapak_ayar: { baslik: sc?.kapak?.baslik || sc?.hook || "", kanca: sc?.kapak?.kanca || "", bolum: sc?.kapak ? (sc.kapak.bolum || "") : (sc?.bolum_no ? `${sc.bolum_no}. BÖLÜM` : bolumV) },
            soranlar, sabit_yorum: BK.sabitYorum(soranlar, n), n, zamanlar: BK.harfZamanlari(zam, seg, sc || {}), tema, format: sc?.format || "",
            yayin: { yayinlandi: !!sc?.yayinlandi, tarih: sc?.yayin_tarihi || null } });
        }
        const j = ((await ghJson(`/repos/${REPO}/actions/runs/${run.id}/jobs`).catch(() => ({}))).jobs || [])[0];
        let hata = [];
        if (j) { const lg = await gh(`/repos/${REPO}/actions/jobs/${j.id}/logs`).catch(() => null); if (lg?.ok) { const t = (await lg.text()).slice(-200000); hata = [...new Set(t.split("\n").map((x) => x.replace(/^\S+Z\s/, "")).filter((x) => /^(HATA|::error::)/.test(x)).map((x) => x.replace(/^::error::/, "")))].slice(-4); if (!hata.length) hata = qHataOzet(t); } }
        return json({ ...o, asama: "hata", hata_adim: j?.steps?.find((x) => x.conclusion === "failure")?.name || null, hata });
      }
      case "arkaplan_liste": { // kendi arka planlar kütüphanesi (dashboard/arkaplan/ozel/<tema>-<ad>.jpg)
        const tema = BK.temaN(b.tema);
        const L = await ghJson(`/repos/${REPO}/contents/${OZEL_DIR}`).catch(() => []);
        const META = (await readJson(`${OZEL_DIR}/meta.json`).catch(() => null)) || {}; // {ad: {baslik, cerceve, efektsiz, karartma, kucuk}}
        return json({ liste: (Array.isArray(L) ? L : []).filter((x) => x.type === "file" && x.name.startsWith(tema + "-") && x.name.endsWith(".jpg")).map((x) => ({ ad: x.name, boyut: x.size, ...(META[x.name] || {}) })) });
      }
      case "arkaplan_al": {
        if (!/^(tarih|spor|astro)-[a-z0-9-]{1,40}\.jpg$/.test(b.ad || "")) return json({ hata: "Geçersiz ad" }, 400);
        const r = await gh(`/repos/${REPO}/contents/${OZEL_DIR}/${b.ad}`, { accept: "application/vnd.github.raw" });
        if (!r.ok) return json({ hata: `Resim alınamadı (${r.status})` }, 404);
        return json({ jpg: Buffer.from(await r.arrayBuffer()).toString("base64") });
      }
      case "arkaplan_sil": {
        if (!/^(tarih|spor|astro)-[a-z0-9-]{1,40}\.jpg$/.test(b.ad || "")) return json({ hata: "Geçersiz ad" }, 400);
        const m = await ghJson(`/repos/${REPO}/contents/${OZEL_DIR}/${b.ad}`);
        await ghJson(`/repos/${REPO}/contents/${OZEL_DIR}/${b.ad}`, { method: "DELETE", body: JSON.stringify({ message: `Arka plan kütüphanesi: ${b.ad} silindi`, sha: m.sha }) });
        return json({ ok: true });
      }
      case "taslak_liste": { // 📝 Hazır taslaklar (data/taslaklar.json): panel tek tıkla yükler
        const T = await readJson("data/taslaklar.json").catch(() => null); return json({ taslaklar: (T && T.taslaklar) || [] });
      }
      case "banka_oku": {
        try { const B = (await readJsonBuyuk(BANKA)) || { surum: 1, sorular: [] }; return json({ banka: B }); }
        catch (e) { return json({ hata: e.message }, 502); }
      }
      case "banka_ekle": { // Excel/CSV satırları: [{harf, donem, soru, cevap, alt, zorluk}] → yeni sorular kullanilmamis; birebir tekrar eklenmez, yakın tekrar işaretlenir
        const sayfa = BK.temaN(b.sayfa), format = BK.fmtN(b.format); // format: harf (varsayılan) / dogru_yanlis / soz_kimin (📥 Toplu ekle)
        const R = (Array.isArray(b.satirlar) ? b.satirlar : []).slice(0, 3000).map((r) => ({ harf: String(r.harf || ""), donem: String(r.donem || ""), soru: String(r.soru || ""), cevap: String(r.cevap || ""), alt: String(r.alt || ""), zorluk: String(r.zorluk || ""), ...(r.yanlis ? { yanlis: String(r.yanlis) } : {}) }));
        if (!R.length) return json({ hata: "Satır yok" }, 400);
        const [proje, rels] = await Promise.all([sorulanlar(), ghJson(`/repos/${REPO}/releases?per_page=100`).catch(() => [])]);
        const yayinda = new Set(rels.map((r) => r.tag_name).filter((t) => t.startsWith("video-")).map((t) => t.slice(6)));
        const eski = proje.filter((x) => yayinda.has(x.kaynak)); let ozet;
        const hr = await digerIdler(); await bankaYaz((B) => { const r = BK.bankayaEkle(B, R, sayfa, format === "harf" ? eski : [], { haric: hr, format }); ozet = r.ozet; if (!ozet.eklenen) return false; Object.assign(B, r.banka); }, `Soru bankası: ${R.length} satır içe aktarıldı (${sayfa}${format === "harf" ? "" : ", " + format})`);
        return json({ ok: true, ozet });
      }
      case "banka_isaretle": { // elle: kullanildi / kullanilmamis / supheli aç-kapa
        const ids = new Set((Array.isArray(b.ids) ? b.ids : []).map(String).slice(0, 100)), d = String(b.durum || "");
        if (!ids.size || !["kullanildi", "kullanilmamis", "supheli", "supheli_degil"].includes(d)) return json({ hata: "Geçersiz istek" }, 400);
        const { r } = await bankaYaz((B) => { const L = B.sorular.filter((x) => ids.has(x.id)); if (!L.length) return false;
          for (const x of L) { if (d === "supheli") x.supheli = true; else if (d === "supheli_degil") x.supheli = false; else { x.durum = d; x.kullanildigi_quiz = d === "kullanildi" ? String(b.quiz || "elle").slice(0, 60) : null; } } return L.length; }, `Soru bankası: ${ids.size} soru → ${d}`);
        return json({ ok: true, n: r || 0 });
      }
      case "studyo_sorulanlar": {
        const [proje, kayit, rels] = await Promise.all([sorulanlar(), (async () => studyoStore().get("studyo_sorulanlar", { type: "json" }))().catch(() => null), ghJson(`/repos/${REPO}/releases?per_page=100`).catch(() => [])]);
        const yayinda = rels.map((r) => r.tag_name).filter((t) => t.startsWith("video-")).map((t) => t.slice(6)); // yalnızca videosu çıkmış projeler "sorulmuş" sayılır
        return json({ proje, studyo: kayit || [], yayinda });
      }
      case "studyo_kaydet": {
        const yeni = (Array.isArray(b.sorular) ? b.sorular : []).slice(0, 60).map((x) => ({ q: String(x.q || "").slice(0, 300), a: String(x.a || "").slice(0, 80), harf: String(x.harf || "").slice(0, 2), t: new Date().toISOString().slice(0, 10) })).filter((x) => x.a);
        const st = studyoStore(); const A = (await st.get("studyo_sorulanlar", { type: "json" })) || [];
        A.push(...yeni); await st.setJSON("studyo_sorulanlar", A.slice(-3000)); return json({ ok: true, n: A.length });
      }
      case "soru_incele": { // 🧠 Ajan kontrolü: istemci 12'lik parçalar halinde sırayla çağırır (tek Gemini isteği, ~9 sn)
        const Q = (Array.isArray(b.sorular) ? b.sorular : []).slice(0, 15).map((x, k) => ({ i: Number.isInteger(x?.i) ? x.i : k, harf: String(x?.harf || "").slice(0, 2), soru: String(x?.soru || "").slice(0, 400), cevap: String(x?.cevap || "").slice(0, 120), alt: String(x?.alt || "").slice(0, 300), sayfa: String(x?.sayfa || "tarih").slice(0, 10), format: String(x?.format || "harf").slice(0, 20) }));
        if (!Q.length) return json({ hata: "Soru yok" }, 400);
        const istem = `Sen titiz bir Türkçe quiz editörüsün. Aşağıdaki quiz sorularını incele (format: harf = "Her harfe bir soru", cevap o harfle başlamalı; dogru_yanlis = ifade + DOĞRU/YANLIŞ; soz_kimin = söz + gerçek sahibi). Her öğe için şu sorunları ara:
(a) birden fazla geçerli cevap var / soru belirsiz
(b) soru cevabı ele veriyor (cevabı içeriyor ya da ilk harfini söylüyor)
(c) bir soru listedeki başka bir sorunun cevabını ele veriyor
(d) cevap belirtilen harfle başlamıyor (yalnız harf formatı)
(e) satır karışık/bozuk (alanlar yer değiştirmiş, iki soru birleşmiş vb.)
(f) muhtemel bilgi hatası — TEMKİNLİ ol; yalnız gerçekten şüpheliyse "kontrol et: <neden>" yaz
(g) soru seslendirme için çok uzun (yaklaşık 85 karakterden fazla)
Sorunları kısa Türkçe cümlelerle, başında harf koduyla yaz (ör. "(b) Soru cevabı içeriyor"). Sorunlu her öğe için düzeltilmiş bir öneri ver (soru/cevap/alt); harfi ve bilgileri koru, ASLA bilgi uydurma. Emin değilsen öneri null olsun, yalnız işaretle. Sorunsuz öğeleri listeye KOYMA. "i" alanını aynen geri yaz. guven 0-1 arası.
${JSON.stringify(Q)}`;
        const sema = { type: "OBJECT", properties: { sonuclar: { type: "ARRAY", items: { type: "OBJECT", properties: { i: { type: "INTEGER" }, sorunlar: { type: "ARRAY", items: { type: "STRING" } }, oneri: { type: "OBJECT", nullable: true, properties: { soru: { type: "STRING" }, cevap: { type: "STRING" }, alt: { type: "STRING" } } }, guven: { type: "NUMBER" } }, required: ["i", "sorunlar"] } } }, required: ["sonuclar"] };
        try { const r = await gemini(istem, { ms: 9000, sema, sicaklik: 0.2 }); return json({ ok: true, sonuclar: Array.isArray(r.sonuclar) ? r.sonuclar : [] }); }
        catch (e) {
          const m = e.message || "";
          if (m === "anahtar yok") return json({ hata: "Gemini anahtarı tanımlı değil (🔑 Gemini anahtarı)" }, 502);
          if (/429|RESOURCE_EXHAUSTED|quota/i.test(m)) return json({ hata: "Gemini kotası doldu, biraz sonra (ya da yarın) tekrar dene", kota: true }, 429);
          if (/zaman aşımı|timeout/i.test(m)) return json({ hata: "Gemini zamanında yanıt vermedi", zaman: true }, 504);
          return json({ hata: `Gemini yanıt vermedi (${m.slice(0, 200)})` }, 502);
        }
      }
      case "toplu_kisalt": { // 📥 Toplu ekle ✂️ Uzunları kısalt: istemci 12'lik parçalar halinde sırayla çağırır
        const fmt = BK.fmtN(b.format), lim = BK.UZUN_SINIR[fmt];
        const Q = (Array.isArray(b.sorular) ? b.sorular : []).slice(0, 15).map((x, k) => ({ i: Number.isInteger(x?.i) ? x.i : k, harf: String(x?.harf || "").slice(0, 2), soru: String(x?.soru || "").slice(0, 400), cevap: String(x?.cevap || "").slice(0, 120) }));
        if (!Q.length) return json({ hata: "Soru yok" }, 400);
        const tur = fmt === "harf" ? `"Her harfe bir soru" quizi: cevap verilen harfle başlar; soru cevabı ya da cevabın ilk harfini ELE VERMEMELİ` : fmt === "dogru_yanlis" ? "Doğru mu yanlış mı quizi: ifadenin DOĞRU/YANLIŞ değeri AYNEN korunmalı" : fmt === "soz_kimin" ? "Bu söz kimin quizi: alan bir alıntıdır; kelimeleri değiştirme, yalnız baştan/sondan ya da araya '…' koyarak kısalt" : "Çengel bulmaca ipucu";
        const istem = `Sen titiz bir Türkçe quiz editörüsün. ${tur}. Aşağıdaki her öğenin "soru" alanını en çok ${lim} karakter${fmt === "harf" ? " ve en çok 10 kelime" : ""} olacak şekilde KISALT. Anlamı, cevabı ve bilgileri DEĞİŞTİRME, yeni bilgi EKLEME; tek doğru cevabı olsun, doğal ve akıcı Türkçe olsun. Kısaltamıyorsan soruyu aynen geri yaz. "i" alanını aynen geri yaz.
${JSON.stringify(Q)}`;
        const sema = { type: "OBJECT", properties: { sonuclar: { type: "ARRAY", items: { type: "OBJECT", properties: { i: { type: "INTEGER" }, soru: { type: "STRING" } }, required: ["i", "soru"] } } }, required: ["sonuclar"] };
        try {
          const r = await gemini(istem, { ms: 9000, sema, sicaklik: 0.2 }), gor = new Set();
          const out = (Array.isArray(r.sonuclar) ? r.sonuclar : []).map((x) => ({ i: Number(x?.i), soru: String(x?.soru || "").replace(/\s+/g, " ").trim().slice(0, 300) }))
            .filter((x) => Q.some((q) => q.i === x.i) && x.soru && !gor.has(x.i) && gor.add(x.i));
          return json({ ok: true, sonuclar: out });
        } catch (e) {
          const m = e.message || "";
          if (m === "anahtar yok") return json({ hata: "Gemini anahtarı tanımlı değil (🔑 Gemini anahtarı)" }, 502);
          if (/429|RESOURCE_EXHAUSTED|quota/i.test(m)) return json({ hata: "Gemini kotası doldu, biraz sonra (ya da yarın) tekrar dene", kota: true }, 429);
          if (/zaman aşımı|timeout/i.test(m)) return json({ hata: "Gemini zamanında yanıt vermedi", zaman: true }, 504);
          return json({ hata: `Gemini yanıt vermedi (${m.slice(0, 200)})` }, 502);
        }
      }
      case "studyo_kisalt": {
        const Q = (Array.isArray(b.sorular) ? b.sorular : []).slice(0, 40).map((x) => ({ harf: String(x.harf || ""), soru: String(x.soru || "").slice(0, 400), cevap: String(x.cevap || "").slice(0, 80) }));
        if (!Q.length) return json({ hata: "Soru yok" }, 400);
        try {
          const r = await gemini(`Aşağıdaki Türkçe quiz sorularının her birini en çok 12 kelimelik, net, akıcı ve tek doğru cevabı olan bir soruya dönüştür. CEVAP AYNI KALMALI ve soru cevabı ele vermemeli. Harf ve sayı aynı kalsın; her öğede "i" alanını aynen geri yaz. Sadece JSON döndür: {"sorular":[{"i":0,"harf":"A","soru":"..."}]}\n${JSON.stringify(Q.map((q, i) => ({ i, ...q })))}`, { ms: 9000 });
          const L = Array.isArray(r.sorular) ? r.sorular : Array.isArray(r) ? r : [];
          const out = Q.map((q, i) => { const x = L.find((y) => Number(y?.i) === i) || L.filter((y) => y?.harf && y.harf === q.harf).length === 1 && L.find((y) => y.harf === q.harf) || (L.length === Q.length ? L[i] : null); return { harf: q.harf, cevap: q.cevap, soru: String(x?.soru || "").trim() || q.soru, degisti: !!String(x?.soru || "").trim() }; });
          if (!out.some((x) => x.degisti)) return json({ hata: "Gemini kısaltılmış soru döndürmedi" }, 502);
          return json({ sorular: out });
        } catch (e) { return json({ hata: e.message === "anahtar yok" ? "Gemini anahtarı tanımlı değil" : `Gemini yanıt vermedi (${e.message})` }, 502); }
      }
      case "overview": {
        const [status, usage, report, list, analiz, yorumlar, instagram] = await Promise.all([
          readJson("data/status.json"), readJson("data/usage.json"), readJson("reports/latest.json"),
          gh(`/repos/${REPO}/contents/projects`).then((r) => (r.ok ? r.json() : [])),
          readJson("data/analiz.json"), readJson("data/yorumlar.json"), readJson("data/instagram.json"),
        ]);
        const igMeta = await igStore().get("meta", { type: "json" }).catch(() => null);
        const [igFormat, formatKurallari, haftalik, kuyruk, igGecmis] = await Promise.all([igStore().get("format", { type: "json" }).catch(() => null),
          readJson("data/format_kurallari.json"), readJson("data/haftalik_rapor.json"), readJson("data/yayin_kuyrugu.json"), readJson("data/ig_media_gecmis.json")]);
        const runs = {};
        await Promise.all(Object.entries(WORKFLOWS).map(async ([k, f]) => {
          const r = await gh(`/repos/${REPO}/actions/workflows/${f}/runs?per_page=1`);
          const run = r.ok ? (await r.json()).workflow_runs?.[0] : null;
          runs[k] = run ? { durum: run.status, sonuc: run.conclusion, zaman: run.updated_at, url: run.html_url } : null;
        }));
        const ay = new Date().toISOString().slice(0, 7);
        const kayit = usage?.kayitlar || [];
        const aylik = kayit.filter((x) => x.zaman.startsWith(ay)).reduce((s, x) => s + x.usd, 0);
        const servis = {};
        kayit.filter((x) => x.zaman.startsWith(ay)).forEach((x) => (servis[x.servis] = (servis[x.servis] || 0) + x.usd));
        const projeler = (list || []).filter((x) => x.type === "dir").map((x) => x.name);
        return json({ status: status || {}, runs, report, projeler, basliklar: await basliklar(projeler).catch(() => ({})), instagram, igToken: igMeta ? { kayitli: true, zaman: igMeta.zaman, son4: igMeta.son4 } : null, igFormat: igFormat || {}, igGecmis, formatKurallari, haftalik,
          kuyruk: (kuyruk?.isler || []).slice(-60), arsiv: ((await getStore({ name: "ayar", consistency: "strong" }).get("arsiv", { type: "json" })) || []).filter((x) => projeler.includes(x)), analiz,
          yorumlar: { bekleyen: (yorumlar?.yorumlar || []).filter((y) => y.durum === "yeni").slice(0, 40), fikirler: (yorumlar?.fikirler || []).slice(-8).reverse() },
          harcama: { aylik, servis, butce: Number(process.env.AYLIK_BUTCE_USD || 15), son: kayit.slice(-8).reverse() } });
      }
      case "project": {
        if (!validSlug(b.slug)) return json({ hata: "Geçersiz proje" }, 400);
        const [script, project, imgs, files, rel, yayinlar, kuyruk, timed, ...kontrol] = await Promise.all([
          readJson(`projects/${b.slug}/script.json`), readJson(`projects/${b.slug}/project.json`),
          gh(`/repos/${REPO}/contents/projects/${b.slug}/images`).then((r) => (r.ok ? r.json() : [])),
          gh(`/repos/${REPO}/contents/projects/${b.slug}`).then((r) => (r.ok ? r.json() : [])),
          gh(`/repos/${REPO}/releases/tags/video-${b.slug}`).then((r) => (r.ok ? r.json() : null)),
          readJson("data/yayinlar.json"), readJson("data/yayin_kuyrugu.json"),
          b.studyo ? readJson(`projects/${b.slug}/project.timed.json`) : null,
          ...["senaryo", "ses", "gorsel", "kurgu"].map((k) => readJson(`projects/${b.slug}/kontrol/${k}.json`)),
        ]);
        const asset = rel?.assets?.find((a) => a.name.endsWith(".mp4"));
        return json({ script, project, gorseller: (imgs || []).map((x) => x.name), dosyalar: (files || []).map((x) => x.name),
          video: asset ? { id: asset.id, boyut: asset.size, zaman: asset.updated_at } : null,
          kontrol: Object.fromEntries(["senaryo", "ses", "gorsel", "kurgu"].map((k, i) => [k, kontrol[i]])),
          timed, yayin: yayinlar?.[b.slug] || {}, plan: (kuyruk?.isler || []).filter((x) => x.slug === b.slug).slice(-5) });
      }
      case "file": { // görsel / ses önizleme (en fazla ~4 MB)
        if (!/^projects\/[a-z0-9-]+\/[\w./-]+\.(jpg|jpeg|png|wav|mp3)$/.test(b.path || "") || b.path.includes("..")) return json({ hata: "Geçersiz dosya" }, 400);
        const r = await gh(`/repos/${REPO}/contents/${b.path}`, { accept: "application/vnd.github.raw" });
        if (!r.ok) return json({ hata: "Dosya yok" }, 404);
        const ext = b.path.split(".").pop();
        const type = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", wav: "audio/wav", mp3: "audio/mpeg" }[ext];
        return new Response(await r.arrayBuffer(), { headers: { "content-type": type, "cache-control": "private, max-age=300" } });
      }
      case "video_url": { // GitHub'ın kısa süreli imzalı indirme adresini döndürür
        const r = await gh(`/repos/${REPO}/releases/assets/${Number(b.id)}`, { accept: "application/octet-stream", redirect: "manual" });
        const loc = r.headers.get("location");
        return loc ? json({ url: loc }) : json({ hata: "Video adresi alınamadı" }, 500);
      }
      case "ig_token": { // Instagram token'ını GitHub Actions secret'ı (IG_TOKEN) olarak kaydet; token asla loglanmaz/geri döndürülmez
        const tok = String(b.token || "").trim();
        if (tok.length < 20 || tok.length > 1000 || /\s/.test(tok)) return json({ hata: "Geçersiz token" }, 400);
        const izinYok = () => json({ hata: "GitHub anahtarına 'Secrets: Read and write' izni eklenmeli", izin: true }, 403);
        const kr = await gh(`/repos/${REPO}/actions/secrets/public-key`);
        if (kr.status === 403 || kr.status === 404) return izinYok();
        if (!kr.ok) return json({ hata: `GitHub ${kr.status}` }, 502);
        const { key, key_id } = await kr.json();
        const sodium = (await import("tweetsodium")).default;
        const enc = Buffer.from(sodium.seal(Buffer.from(tok), Buffer.from(key, "base64"))).toString("base64");
        const pr = await gh(`/repos/${REPO}/actions/secrets/IG_TOKEN`, { method: "PUT", body: JSON.stringify({ encrypted_value: enc, key_id }) });
        if (pr.status === 403 || pr.status === 404) return izinYok();
        if (!pr.ok) return json({ hata: `GitHub ${pr.status}` }, 502);
        await igStore().set("tok", igSifrele(tok)); await igStore().setJSON("meta", { zaman: new Date().toISOString(), son4: tok.slice(-4) });
        await dispatch("instagram");
        return json({ ok: true, igToken: { kayitli: true, zaman: new Date().toISOString(), son4: tok.slice(-4) } });
      }
      case "ig_refresh": { // hızlı yenileme: Blobs'taki token ile doğrudan Graph API; token yoksa GitHub workflow'u tetiklenir
        const enc = await igStore().get("tok").catch(() => null); let tok = null;
        if (enc) try { tok = igCoz(enc); } catch { tok = null; }
        if (!tok) { await dispatch("instagram"); return json({ ok: true, yedek: true }); }
        return json({ ok: true, instagram: await igRefresh(tok, await readJson("data/instagram.json")) });
      }
      case "ig_live": { // canlı panel: her tikte 2 çağrı (takipçi + son 5 medya); detay=1 iken (istemci en fazla 60 sn'de bir) son 5'in izlenmesi + son ~10 yorum
        { // Meta otomasyon uyarısı: sunucu tarafı önbellek — kaç sekme açık olursa olsun Instagram'a en fazla 15 dk'da bir gidilir
          const on = await igStore().get("canli_onbellek", { type: "json" }).catch(() => null);
          if (on && Date.now() - on.t < 15 * 60e3) return json({ ...on.v, onbellek: true });
        }
        const tok = await igTok(); if (!tok) return json({ hata: "Kayıtlı Instagram token'ı yok; önce token'ı kaydet" }, 400);
        try {
          const [hes, md] = await Promise.all([igCagir(tok, "GET", IG_UID(), { fields: "followers_count,username" }),
            igCagir(tok, "GET", `${IG_UID()}/media`, { fields: "id,caption,timestamp,thumbnail_url,media_url,like_count,comments_count", limit: 5 })]);
          const medya = (md.data || []).slice(0, 5); let yorumlar = null;
          if (b.detay) { yorumlar = [];
            await Promise.all(medya.map(async (m) => {
              try { const r = await igCagir(tok, "GET", `${m.id}/insights`, { metric: "views" }); m.views = r.data?.[0]?.values?.[0]?.value ?? r.data?.[0]?.total_value?.value ?? null; } catch {}
              if (m.comments_count > 0) try { const c = await igCagir(tok, "GET", `${m.id}/comments`, { fields: "id,text,username,timestamp", limit: 10 });
                for (const y of c.data || []) if (y.username !== hes.username) yorumlar.push({ id: y.id, kullanici: y.username, metin: y.text, zaman: y.timestamp, medya_id: m.id }); } catch {}
            }));
            yorumlar.sort((x, y) => String(y.zaman).localeCompare(String(x.zaman))); yorumlar = yorumlar.slice(0, 10); }
          const v = { ok: true, zaman: new Date().toISOString(), followers_count: hes.followers_count,
            medya: medya.map((m) => ({ id: m.id, baslik: (m.caption || "").trim().split("\n")[0].slice(0, 60), zaman: m.timestamp, kapak: m.thumbnail_url || m.media_url || null, like_count: m.like_count ?? null, comments_count: m.comments_count ?? null, views: m.views ?? null })),
            yorumlar };
          await igStore().setJSON("canli_onbellek", { t: Date.now(), v }).catch(() => {}); return json(v);
        } catch (e) { const kod = +(String(e.message).match(/\[kod (\d+)\]/)?.[1] || 0); return json({ hata: String(e.message || e), kod, sinir: [4, 17, 32, 613].includes(kod) }, [4, 17, 32, 613].includes(kod) ? 429 : 502); }
      }
      case "run": { // ajanı çalıştır
        if (!WORKFLOWS[b.agent]) return json({ hata: "Bilinmeyen ajan" }, 400);
        const inputs = {};
        for (const [k, v] of Object.entries(b.inputs || {})) inputs[k] = String(v).slice(0, 300);
        if (inputs.slug && !validSlug(inputs.slug)) return json({ hata: "Geçersiz proje" }, 400);
        if (b.agent === "kontrol" && (!inputs.slug || !ASAMALAR.includes(inputs.asama || "hepsi"))) return json({ hata: "Geçersiz kontrol isteği" }, 400);
        if (b.agent === "yorumcu" && inputs.mod && !["topla", "gonder"].includes(inputs.mod)) return json({ hata: "Geçersiz mod" }, 400);
        await dispatch(b.agent, inputs);
        return json({ ok: true });
      }
      case "komut": { // "Ajana yaz": serbest mesaj → yönetici ajan
        const mesaj = String(b.mesaj || "").trim().slice(0, 1500);
        if (mesaj.length < 2) return json({ hata: "Mesaj boş" }, 400);
        if (b.slug && !validSlug(b.slug)) return json({ hata: "Geçersiz proje" }, 400);
        await dispatch("yonetici", { mesaj, slug: b.slug || "" });
        return json({ ok: true });
      }
      case "duzelt": { // kontrolcünün / ajanın bulduğu hatayı yönetici ajana düzelttir
        if (!validSlug(b.slug)) return json({ hata: "Geçersiz proje" }, 400);
        const M = (Array.isArray(b.maddeler) ? b.maddeler : []).slice(0, 12)
          .map((m) => `- [${String(m.asama || "genel").slice(0, 12)}]${Number(m.sahne) ? ` sahne ${Number(m.sahne)}:` : ""} ${String(m.mesaj || "").slice(0, 300)}`);
        if (!M.length) return json({ hata: "Düzeltilecek madde yok" }, 400);
        await dispatch("yonetici", { mesaj: `[DÜZELT] Kontrolcülerin bulduğu şu sorunları düzelt, sonra gerekiyorsa yeniden üret ve kontrol ettir:\n${M.join("\n")}`.slice(0, 1500), slug: b.slug });
        return json({ ok: true });
      }
      case "ajan_detay": { // ajanın son çalışmaları + açık/devre dışı durumu
        const wf = WORKFLOWS[b.k]; if (!wf || b.k === "sil") return json({ hata: "Bilinmeyen ajan" }, 400);
        const [w, r] = await Promise.all([ghJson(`/repos/${REPO}/actions/workflows/${wf}`), ghJson(`/repos/${REPO}/actions/workflows/${wf}/runs?per_page=15`)]);
        return json({ aktif: w.state === "active", calismalar: (r.workflow_runs || []).map((x) => ({ id: x.id, durum: x.status, sonuc: x.conclusion, zaman: x.created_at, sure: Math.max(0, Math.round((new Date(x.updated_at) - new Date(x.run_started_at || x.created_at)) / 1000)), url: x.html_url })) });
      }
      case "ajan_durdur": { // çalışan ya da sırada bekleyen işlerini iptal et
        const wf = WORKFLOWS[b.k]; if (!wf) return json({ hata: "Bilinmeyen ajan" }, 400);
        const r = await ghJson(`/repos/${REPO}/actions/workflows/${wf}/runs?per_page=20`);
        const canli = (r.workflow_runs || []).filter((x) => x.status !== "completed");
        await Promise.all(canli.map((x) => gh(`/repos/${REPO}/actions/runs/${x.id}/cancel`, { method: "POST" })));
        return json({ ok: true, n: canli.length });
      }
      case "ajan_mod": { // devre dışı bırak / yeniden aç (zamanlanmış çalışmalar da durur)
        const wf = WORKFLOWS[b.k]; if (!wf || b.k === "sil") return json({ hata: "Bilinmeyen ajan" }, 400);
        const r = await gh(`/repos/${REPO}/actions/workflows/${wf}/${b.aktif ? "enable" : "disable"}`, { method: "PUT" });
        if (!r.ok) return json({ hata: `GitHub ${r.status}: anahtarın 'Actions: write' yetkisi olmalı` }, 400);
        return json({ ok: true, aktif: !!b.aktif });
      }
      case "ajan_kayit_sil": { // çalışma kaydını sil: id varsa tek kayıt, yoksa bitmiş kayıtların hepsi (proje dosyalarına dokunmaz)
        const wf = WORKFLOWS[b.k]; if (!wf) return json({ hata: "Bilinmeyen ajan" }, 400);
        const r = await ghJson(`/repos/${REPO}/actions/workflows/${wf}/runs?per_page=30`);
        const hedef = (r.workflow_runs || []).filter((x) => x.status === "completed" && (!b.id || String(x.id) === String(b.id)));
        const s = await Promise.all(hedef.map((x) => gh(`/repos/${REPO}/actions/runs/${x.id}`, { method: "DELETE" })));
        return json({ ok: true, n: s.filter((x) => x.ok).length });
      }
      case "ayar": { // proje ayarı: film filtresi (sade = filtre kapalı)
        if (!validSlug(b.slug)) return json({ hata: "Geçersiz proje" }, 400);
        for (const f of ["script.json", "project.json"]) {
          const j = await readJson(`projects/${b.slug}/${f}`); if (!j) continue;
          if (b.sade) j.sade = true; else delete j.sade;
          await writeFile(`projects/${b.slug}/${f}`, b64(j), `Film filtresi ${b.sade ? "kapatıldı" : "açıldı"}: ${b.slug}`);
        }
        return json({ ok: true, sade: !!b.sade });
      }
      case "sil": { // panelden silme: video = sadece hazır video, hepsi = projeyi tamamen
        if (!validSlug(b.slug)) return json({ hata: "Geçersiz proje" }, 400);
        if (!["video", "hepsi"].includes(b.tur)) return json({ hata: "Geçersiz silme türü" }, 400);
        if (b.onay !== b.slug) return json({ hata: "Onay tutmadı" }, 400);
        if (b.tur === "hepsi" && !b.yayinli_onay && (await readJson(`projects/${b.slug}/script.json`).catch(() => null))?.yayinlandi) return json({ hata: "Bu video yayınlandı; silmek için ayrıca onay gerekli" }, 400);
        await dispatch("sil", { slug: b.slug, tur: b.tur }); qListeOnbellek.v = null;
        return json({ ok: true });
      }
      case "arsiv": { // bitmiş videoyu arşive at / arşivden çıkar (hiçbir dosya silinmez)
        if (!validSlug(b.slug)) return json({ hata: "Geçersiz proje" }, 400);
        const st = getStore({ name: "ayar", consistency: "strong" }); let A = (await st.get("arsiv", { type: "json" })) || [];
        if (Array.isArray(b.liste)) A = [...new Set([...b.liste.filter(validSlug), ...A])]; // panelin bildiği tam liste (hızlı art arda basınca kaybolmasın)
        A = A.filter((x) => x !== b.slug); if (!b.cikar) A.unshift(b.slug);
        await st.setJSON("arsiv", A); return json({ ok: true, arsiv: A });
      }
      case "push_anahtar": return json({ anahtar: (await vapid()).publicKey });
      case "push_abone": { // bu cihazı bildirim listesine ekle / çıkar
        const a = b.abonelik; if (!a?.endpoint || !/^https:\/\//.test(a.endpoint) || !a.keys?.p256dh || !a.keys?.auth) return json({ hata: "Geçersiz abonelik" }, 400);
        const st = getStore({ name: "ayar", consistency: "strong" }); let A = (await st.get("abonelikler", { type: "json" })) || [];
        A = A.filter((x) => x.endpoint !== a.endpoint); if (!b.cik) A.push({ endpoint: a.endpoint, keys: { p256dh: a.keys.p256dh, auth: a.keys.auth } });
        await st.setJSON("abonelikler", A.slice(-10));
        if (!b.cik) await bildirimGonder("🔔 Bildirimler açık", "Video bitince, hata çıkınca buraya haber gelecek.");
        return json({ ok: true });
      }
      case "komut_gecmis": {
        const g = (await readJson("data/yonetici.json")) || { mesajlar: [] };
        return json({ mesajlar: (g.mesajlar || []).slice(-20), durum: (await readJson("data/status.json"))?.yonetici || null });
      }
      case "save_text": { // onaydan önce paneldeki metin düzenlemelerini kaydet
        if (!validSlug(b.slug) || !Array.isArray(b.sahneler)) return json({ hata: "Geçersiz istek" }, 400);
        const sc = await readJson(`projects/${b.slug}/script.json`);
        if (!sc || sc.durum === "onaylandi") return json({ hata: "Onaylanmış metin düzenlenemez" }, 400);
        if (b.sahneler.length !== sc.sahneler.length) return json({ hata: "Sahne sayısı değişemez" }, 400);
        const clean = b.sahneler.map((l) => (Array.isArray(l) ? l : []).map((x) => String(x).trim().slice(0, 400)).filter(Boolean).slice(0, 6));
        if (clean.some((l) => !l.length)) return json({ hata: "Her sahnede en az bir cümle olmalı" }, 400);
        clean.forEach((l, i) => (sc.sahneler[i].lines = l));
        sc.seslendirme_metni = clean.flat().join("\n");
        const pj = await readJson(`projects/${b.slug}/project.json`);
        if (pj?.scenes) clean.forEach((l, i) => { if (pj.scenes[i]) { pj.scenes[i].lines = l; pj.scenes[i].start = null; pj.scenes[i].end = null; } });
        await writeFile(`projects/${b.slug}/script.json`, Buffer.from(JSON.stringify(sc, null, 1)).toString("base64"), `Metin düzenlendi: ${b.slug}`);
        if (sc.baslik) await baslikYaz(b.slug, sc.baslik).catch(() => {});
        if (pj) await writeFile(`projects/${b.slug}/project.json`, Buffer.from(JSON.stringify(pj, null, 1)).toString("base64"), `Sahne metinleri: ${b.slug}`);
        await dispatch("kontrol", { slug: b.slug, asama: "senaryo" }).catch(() => {});
        return json({ ok: true });
      }
      case "approve": { // metni onayla → görsel/ses üretimini başlat
        if (!validSlug(b.slug)) return json({ hata: "Geçersiz proje" }, 400);
        const sc = await readJson(`projects/${b.slug}/script.json`);
        sc.durum = "onaylandi";
        await writeFile(`projects/${b.slug}/script.json`, Buffer.from(JSON.stringify(sc, null, 1)).toString("base64"), `Metin onaylandı: ${b.slug}`);
        if (b.uret !== false) await dispatch("gorsel", { slug: b.slug });
        return json({ ok: true });
      }
      case "upload": { // Gemini bağlı değilken görsel/ses elle yükleme
        if (!validSlug(b.slug) || !/^(images\/s\d{2}\.jpg|ses\.wav)$/.test(b.name || "")) return json({ hata: "Geçersiz dosya adı" }, 400);
        await writeFile(`projects/${b.slug}/${b.name}`, b.base64, `Yükleme: ${b.slug}/${b.name}`);
        return json({ ok: true });
      }
      case "decide": { // haftalık rapordaki konuya Yap / Geç
        const rep = await readJson("reports/latest.json");
        let hedef = null;
        for (const g of rep.gunler || []) for (const o of g.olaylar || []) if (o.baslik === b.baslik) { o.durum = b.karar; hedef = { ...o, tarih: g.tarih }; }
        if (rep.savas_onerisi?.baslik === b.baslik) { rep.savas_onerisi.durum = b.karar; hedef = rep.savas_onerisi; }
        await writeFile("reports/latest.json", Buffer.from(JSON.stringify(rep, null, 1)).toString("base64"), `Karar: ${b.karar} · ${b.baslik}`);
        if (b.karar === "yap" && hedef && b.api) await dispatch("senarist", { konu: `${hedef.baslik} (${hedef.yil || ""})`, tarih: hedef.tarih || "", notlar: hedef.ozet || "" });
        return json({ ok: true });
      }
      case "quiz_taslak": { // Quiz Stüdyo 'Ajan hazırlasın': Netlify'da anahtar varsa doğrudan Gemini, yoksa quiz_taslak.yml
        if (!QTUM.includes(b.format)) return json({ hata: "Format seçilmedi" }, 400);
        const konu = String(b.konu || "").trim().slice(0, 200); if (konu.length < 3) return json({ hata: "Konu yaz" }, 400);
        const adet = Math.max(6, Math.min(b.format === "her-harfe" ? 29 : 15, Number(b.adet) || 10)); const k = b.karisim || {};
        let kar = { kolay: Number(k.kolay) || 0, orta: Number(k.orta) || 0, zor: Number(k.zor) || 0 };
        if (kar.kolay + kar.orta + kar.zor !== adet) kar = { kolay: Math.round(adet * 0.4), zor: Math.round(adet * 0.2) }, kar.orta = adet - kar.kolay - kar.zor;
        const tema = BK.temaN(b.tema);
        if ((await geminiKey()) && !b.yedek) {
          try { const j = await gemini(quizIstem(b.format, konu, adet, kar, tema)); return json({ ok: true, durum: "hazir", sorular: j.sorular || [], dogrulama_gerekli: true }); }
          catch (e) { /* zaman aşımı ya da kota: GitHub yedeğine düş */ }
        }
        const id = `${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
        await dispatch("quiz-taslak", { id, format: b.format, konu, adet: String(adet), kolay: String(kar.kolay), orta: String(kar.orta), zor: String(kar.zor), tema });
        return json({ ok: true, durum: "bekliyor", id });
      }
      case "quiz_dogrula": { // taslağın ikinci geçişi: Google aramalı doğruluk kontrolü (Netlify'dan)
        if (!QTUM.includes(b.format) || !Array.isArray(b.sorular)) return json({ hata: "Geçersiz taslak" }, 400);
        try { const j = await gemini(quizKontrolIstem(b.format, b.sorular.slice(0, 29)), { arama: true, ms: 9500 }); return json({ ok: true, sorular: j.sorular || b.sorular, notlar: j.notlar || [] }); }
        catch (e) { return json({ ok: false, sorular: b.sorular, notlar: [`Doğruluk kontrolü yapılamadı (${e.message}); soruları elle kontrol et`] }); }
      }
      case "quiz_ayir": { // "Toplu soru ekle": yerel ayrıştırıcı emin olamazsa metni Gemini formatın şemasına çevirir, eksik alanları taslaklar
        if (!QTUM.includes(b.format)) return json({ hata: "Format seçilmedi" }, 400);
        const metin = String(b.metin || "").trim().slice(0, 12000); if (metin.length < 5) return json({ hata: "Metin boş" }, 400);
        try { const j = await gemini(quizAyirIstem(b.format, metin, b.yerel, b.tema), { ms: 9500 }); return json({ ok: true, sorular: j.sorular || [], notlar: j.notlar || [] }); }
        catch (e) { return json({ ok: false, hata: /key not valid|anahtar yok|API_KEY/i.test(e.message) ? "Gemini anahtarı geçersiz/eksik, Gemini atlandı" : `Gemini ile ayrılamadı (${e.message})` }); }
      }
      case "quiz_taslak_durum": {
        if (!/^[a-z0-9-]{4,40}$/.test(b.id || "")) return json({ hata: "Geçersiz id" }, 400);
        const j = await readJson(`projects/_taslak/${b.id}.json`); return json(j || { durum: "bekliyor" });
      }
      case "quiz_uret": { // onaylanan sorular -> projects/<format>-<n>/script.json (+ görseller) -> quiz_studyo.yml
        const fmt = b.format; if (!QTUM.includes(fmt)) return json({ hata: "Format seçilmedi" }, 400);
        const Q = Array.isArray(b.sorular) ? b.sorular : [], ust = fmt === "her-harfe" ? 29 : 15, alt = fmt === "her-harfe" && b.hizli ? 4 : 6; if (Q.length < alt || Q.length > ust) return json({ hata: `${alt}-${ust} soru olmalı` }, 400);
        const tema = BK.temaN(b.tema);
        const giris = String(b.giris ?? "").replace(/\s+/g, " ").trim(); if (b.giris !== undefined && (!giris || giris.length > 180)) return json({ hata: "Giriş cümlesi boş olamaz / en fazla 180 karakter" }, 400);
        if (QSEMA[fmt].eski) { // Her Harfe -> quiz.yml, Harflerden Bul -> harf_bul.yml (mevcut script.json şemaları)
          const slug = await quizSiradaki(fmt === "her-harfe" ? `her-harfe-${tema}` : tema === "spor" ? "harflerden-bul-spor" : "harflerden-bul");
          const n = slug.split("-").pop(), sc = await quizEskiScript(fmt, slug, tema, Q, b.baslik, n, giris);
          if (sc.hata) return json({ hata: sc.hata }, 400);
          if (b.hizli) { sc.kaynak = "hizli-studyo"; if (fmt !== "her-harfe") for (const k of ["dusunme", "bekleme"]) if (+b[k] > 0) sc[k] = Math.min(6, Math.max(1, +b[k])); }
          if (fmt === "her-harfe" && b.ses_harici) { // dış ses: sayfada onaylanan segment sınırları (sn) -> segmentler.json; sessizlik tespiti yapılmaz
            const G = Array.isArray(b.segmentler) ? b.segmentler : [], L = sc.sahneler.length;
            if (G.length !== L || G.some((x) => !(+x.bas >= 0 && +x.bit >= +x.bas))) return json({ hata: `Segment sayısı ${G.length}, ${L} olmalı` }, 400);
            sc.ses_modu = "segment"; sc.tempo = 1;
            await writeFile(`projects/${slug}/segmentler.json`, b64({ kaynak: "dis-ses", segmentler: G.map((x, i) => ({ satir: sc.sahneler[i].lines[0], bas: +(+x.bas).toFixed(3), bit: +(+x.bit).toFixed(3) })) }), `Dış ses segmentleri: ${slug}`);
          }
          await writeFile(`projects/${slug}/script.json`, b64(sc), `Quiz Stüdyo: ${slug} (panelden onaylandı)`);
          await baslikYaz(slug, sc.baslik).catch(() => {});
          if (b.ses_harici) return json({ ok: true, slug, ses_bekliyor: true }); // dis ses: workflow, ses yüklenince quiz_ses_yukle'den başlar
          await dispatch(QSEMA[fmt].workflow, { slug }); // "quiz" -> quiz.yml, "harf-bul" -> harf_bul.yml
          return json({ ok: true, slug });
        }
        const slug = await quizSiradaki(fmt);
        const hex = (x) => (/^#[0-9a-fA-F]{6}$/.test(x || "") ? x : undefined);
        const sc = { slug, format: fmt, tema, baslik: String(b.baslik || QSEMA[fmt].ad).slice(0, 80), sorular: Q, durum: "uretiliyor", kaynak: "panel", ...(giris ? { giris } : {}) };
        if (tema === "spor" && (hex(b.takim?.ana) || hex(b.takim?.ikinci))) sc.takim = { ana: hex(b.takim?.ana), ikinci: hex(b.takim?.ikinci) };
        const resim = async (ad, b64) => { if (!b64 || b64.length > 4.5e6) return null; await writeFile(`projects/${slug}/images/${ad}`, b64, `Quiz Stüdyo görsel: ${slug}/${ad}`); return `images/${ad}`; };
        if (b.logo) sc.logo = await resim("logo.png", b.logo);
        if (b.arkaplan_mod === "yukle" && b.arka) sc.arkaplan = await resim("arka.jpg", b.arka);
        if (b.arkaplan_mod === "gemini") sc.arkaplan_uret = String(b.arkaplan_prompt || `${QSEMA[fmt].ad} quiz background, ${tema === "spor" ? "stadium at night" : "historical scene"}`).slice(0, 300);
        for (const [i, g] of Object.entries(b.gorseller || {})) { // soru görselleri: bu-kim portre, hangisi-once kart resmi
          const q = Q[+i]; if (!q) continue;
          if (fmt === "bu-kim") q.gorsel = await resim(`s${+i + 1}.jpg`, g);
          if (fmt === "hangisi-once") for (const L of ["a", "b"]) if (g[L]) q[L].gorsel = await resim(`s${+i + 1}${L}.jpg`, g[L]);
        }
        await writeFile(`projects/${slug}/script.json`, b64(sc), `Quiz Stüdyo: ${slug} (panelden onaylandı)`);
        await baslikYaz(slug, sc.baslik).catch(() => {});
        if (b.ses_harici) return json({ ok: true, slug, ses_bekliyor: true });
        await dispatch("quiz-studyo", { slug });
        return json({ ok: true, slug });
      }
      case "quiz_ses_yukle": { // dis ses (ElevenLabs vb.): <=4 MB parçalar halinde projects/<slug>/ses_harici.<ext>[.partNN]; son parçada workflow başlar
        const ext = String(b.ext || "").toLowerCase(), i = Number(b.i), n = Number(b.n);
        if (!validSlug(b.slug) || !["mp3", "wav", "m4a", "aac", "mp4", "mov", "webm"].includes(ext) || !(n >= 1 && n <= 20) || !(i >= 0 && i < n) || !b.base64 || b.base64.length > 4.5e6) return json({ hata: "Geçersiz ses parçası" }, 400);
        const ad = n === 1 ? `ses_harici.${ext}` : `ses_harici.${ext}.part${String(i).padStart(2, "0")}`;
        await writeFile(`projects/${b.slug}/${ad}`, b.base64, `Dış ses: ${b.slug}/${ad} (${i + 1}/${n})`);
        if (i < n - 1) return json({ ok: true, devam: true });
        const wf = /^(her-harfe|dogru-yanlis|soz-kimin|cengel)-/.test(b.slug) ? "quiz" : /^harflerden-bul/.test(b.slug) ? "harf-bul" : "quiz-studyo";
        await dispatch(wf, { slug: b.slug });
        return json({ ok: true, slug: b.slug });
      }
      case "quiz_liste": return json({ quizler: await quizListe() });
      case "quiz_tekrar": { // hatalı quizi yeniden başlat (ses=1 yok: mevcut ses kullanılır)
        if (!validSlug(b.slug) || !QUIZ_ON.some((o) => b.slug.startsWith(o))) return json({ hata: "Geçersiz proje" }, 400);
        const sc = (await readJson(`projects/${b.slug}/script.json`)) || {}, fmt = QTUM.includes(sc.format) ? sc.format : qFmtSlug(b.slug);
        await dispatch(qWfKey(fmt), { slug: b.slug }); qListeOnbellek.v = null; return json({ ok: true });
      }
      case "quiz_aciklama_kaydet": { // video detay: Instagram açıklama / hashtag / sabit yorum
        if (!validSlug(b.slug) || !QUIZ_ON.some((o) => b.slug.startsWith(o))) return json({ hata: "Geçersiz proje" }, 400);
        const sc = (await readJson(`projects/${b.slug}/script.json`)) || {};
        for (const k of ["aciklama", "hashtagler", "sabit_yorum"]) if (typeof b[k] === "string") sc[k] = b[k].slice(0, 2200);
        await writeFile(`projects/${b.slug}/script.json`, Buffer.from(JSON.stringify(sc, null, 1)).toString("base64"), `Açıklama düzenlendi: ${b.slug}`);
        qListeOnbellek.v = null; return json({ ok: true });
      }
      case "quiz_aciklama_gemini": {
        const n = Math.max(1, Math.min(99, +b.soru || 10)), spor = b.tema === "spor";
        try { const j = await gemini(`Türkçe bir Instagram ${spor ? "spor" : "tarih"} quiz Reels'i (${String(b.format_ad || "quiz").slice(0, 60)}, ${n} soru) için açıklama yaz. Ton: samimi, esprili, takipçiyle konuşur gibi; yapay zeka gibi durmasın; videonun içeriğini/sorularını ÖZETLEME. Kısa paragraflar, birkaç emoji, sonunda puanı yorumlara yazmaya çağır. Örnek stil: "Geçen quiz çok kolay dediniz, bu sefer zorlaştırdık 😏\n\n22 harf, 22 tarih sorusu. Bakalım bu sefer kaç tane bileceksin? 🤔\nVideoyu durdurmak yok, puanını yorumlara yaz 👇\n\n22'de 22 yapan gerçek tarih kurdu 🏆". Hashtag'leri açıklamaya koyma. Sadece JSON: {"aciklama":"...","hashtagler":"#.. #..","sabit_yorum":"..."}`);
          return json({ ok: true, aciklama: String(j.aciklama || ""), hashtagler: String(j.hashtagler || ""), sabit_yorum: String(j.sabit_yorum || "") }); }
        catch (e) { return json({ hata: String(e.message || e) }, 500); }
      }
      case "quiz_durum": { // release varsa video + kapak, yoksa son quiz_studyo koşusu
        if (!validSlug(b.slug)) return json({ hata: "Geçersiz proje" }, 400);
        const rel = await gh(`/repos/${REPO}/releases/tags/video-${b.slug}`);
        if (rel.ok) { const R = await rel.json(); const a = (n) => R.assets.find((x) => x.name === n); if (a("video.mp4")) return json({ durum: "hazir", video_id: a("video.mp4").id, kapak: a("kapak.jpg")?.browser_download_url }); }
        const runs = await ghJson(`/repos/${REPO}/actions/workflows/quiz_studyo.yml/runs?per_page=10`);
        const r = (runs.workflow_runs || []).find((x) => (x.display_title || "").includes(b.slug)) || (runs.workflow_runs || [])[0];
        return json({ durum: r ? (r.status === "completed" ? (r.conclusion === "success" ? "bitti" : "hata") : "calisiyor") : "bekliyor", url: r?.html_url });
      }
      case "olay": { // panelden (senin) olayların: ör. toplu görsel yükleme
        if (b.bildirim) { // ajan: "video hazır" gibi telefona bildirim
      const sl = validSlug(b.slug) ? b.slug : null; const ad = sl ? (await basliklar([sl]))[sl] || sl : "";
      try { return json({ ok: true, n: await bildirimGonder(b.bildirim.baslik || "Animasyon Tarih", (b.bildirim.metin || "").replace("{ad}", ad), sl ? `/#p=${encodeURIComponent(sl)}` : "/") }); }
      catch (e) { return json({ hata: String(e.message || e) }, 500); }
    }
    if (!Array.isArray(b.olaylar)) return json({ hata: "Olay yok" }, 400);
        return json({ ok: true, n: await olayEkle(b.slug, b.olaylar.map((o) => ({ ...o, ajan: "sen" }))) });
      }
      case "onizleme": { // canlı stüdyo: ajanın az önce çizdiği görselin küçük hali
        if (!validSlug(b.slug)) return json({ hata: "Geçersiz proje" }, 400);
        const d = await getStore("onizleme").get(`${b.slug}/${Number(b.sahne)}`);
        if (!d) return json({ hata: "Önizleme yok" }, 404);
        return new Response(Buffer.from(d, "base64"), { headers: { "content-type": "image/jpeg", "cache-control": "no-store" } });
      }
      case "olaylar": { // Kurgu Stüdyosu: belli bir sıradan sonraki olaylar
        if (!validSlug(b.slug)) return json({ hata: "Geçersiz proje" }, 400);
        const cur = (await getStore("olaylar").get(b.slug, { type: "json" })) || { n: 0, liste: [] };
        const den = Number(b.den) || 0;
        return json({ n: cur.n, olaylar: cur.liste.filter((o) => o.i > den) });
      }
      case "save_caption": { // paylaşım açıklamasını düzenle
        if (!validSlug(b.slug) || typeof b.metin !== "string") return json({ hata: "Geçersiz istek" }, 400);
        const sc = await readJson(`projects/${b.slug}/script.json`);
        if (!sc) return json({ hata: "Metin yok" }, 404);
        sc.paylasim = b.metin.slice(0, 2200);
        await writeFile(`projects/${b.slug}/script.json`, b64(sc), `Paylaşım metni: ${b.slug}`);
        return json({ ok: true });
      }
      case "planla": { // Instagram paylaşımını ileri bir saate planla / düzenle (zamanlayıcı fonksiyon 10 dk'da bir bakar; yalnız buradan planlananlar paylaşılır)
        const url = String(b.url || "").trim(), kapakUrl = String(b.kapak_url || "").trim();
        if (!validSlug(b.slug) && !url) return json({ hata: "Video seç ya da adres gir" }, 400);
        if (url && !/^https:\/\/\S{8,800}$/.test(url)) return json({ hata: "Geçersiz video adresi (https ile başlamalı)" }, 400);
        if (kapakUrl && !/^https:\/\/\S{8,800}$/.test(kapakUrl)) return json({ hata: "Geçersiz kapak adresi" }, 400);
        const t = new Date(b.zaman); const now = Date.now();
        if (isNaN(t) || t < now - 60e3 || t > now + 60 * 864e5) return json({ hata: "Geçersiz zaman (en fazla 60 gün sonrası)" }, 400);
        const q = (await readJson("data/yayin_kuyrugu.json")) || { isler: [] };
        const ayni24 = q.isler.filter((x) => x.id !== b.id && ["bekliyor", "gonderildi", "tamam"].includes(x.durum) && Math.abs(new Date(x.zaman) - t) < 864e5).length;
        if (ayni24 >= 25) return json({ hata: "Instagram 24 saatte en fazla 25 paylaşıma izin veriyor; başka bir saat seç" }, 400);
        const alan = { zaman: t.toISOString(), slug: validSlug(b.slug) ? b.slug : undefined, url: url || undefined, kapak_url: kapakUrl || undefined,
          kapak_ms: Number.isFinite(Number(b.kapak_ms)) && b.kapak_ms !== "" && b.kapak_ms !== null ? Math.max(0, Math.min(90000, Math.round(Number(b.kapak_ms)))) : undefined,
          caption: typeof b.caption === "string" ? b.caption.slice(0, 2200) : undefined, hashtag: typeof b.hashtag === "string" ? b.hashtag.slice(0, 600) : undefined,
          akis: b.akis === undefined ? undefined : b.akis !== false, ad: typeof b.ad === "string" ? b.ad.slice(0, 90) : undefined };
        if (b.id) { // düzenle: yalnız bekleyen iş
          const it = q.isler.find((x) => x.id === b.id && x.durum === "bekliyor"); if (!it) return json({ hata: "Plan bulunamadı ya da artık düzenlenemez" }, 404);
          for (const [k, v] of Object.entries(alan)) if (v === undefined) delete it[k]; else it[k] = v;
          it.mesaj = "Düzenlendi"; it.guncelleme = new Date().toISOString();
          await writeFile("data/yayin_kuyrugu.json", b64(q), `Plan düzenlendi → ${t.toISOString()}`); return json({ ok: true, id: b.id });
        }
        if (!url && q.isler.some((x) => x.slug === b.slug && !x.url && x.durum === "bekliyor")) return json({ hata: "Bu video için zaten bekleyen bir plan var" }, 400);
        const id = `${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
        q.isler.push(JSON.parse(JSON.stringify({ id, platform: "instagram", ...alan, durum: "bekliyor", kaynak: "panel", olusturma: new Date().toISOString() })));
        q.isler = q.isler.slice(-100);
        await writeFile("data/yayin_kuyrugu.json", b64(q), `Plan: ${alan.slug || "video"} → ${t.toISOString()}`);
        return json({ ok: true, id });
      }
      case "ig_videolar": { // yayınlanabilir videolar: GitHub sürümleri video-*
        const r = await ghJson(`/repos/${REPO}/releases?per_page=100`);
        const v = (r || []).filter((x) => x.tag_name?.startsWith("video-")).map((x) => { const a = (x.assets || []).find((y) => y.name.endsWith(".mp4"));
          return a ? { slug: x.tag_name.slice(6), url: a.browser_download_url, boyut: a.size, zaman: a.updated_at } : null; }).filter(Boolean);
        const ad = await basliklar(v.map((x) => x.slug).filter(validSlug)).catch(() => ({}));
        v.forEach((x) => (x.ad = ad[x.slug] || x.slug)); return json({ videolar: v });
      }
      case "ig_format": { // video formatını elle değiştir ("" = otomatik)
        if (!/^\d{5,30}$/.test(String(b.id || ""))) return json({ hata: "Geçersiz video" }, 400);
        if (b.format && !FORMATLAR.includes(b.format)) return json({ hata: "Geçersiz format" }, 400);
        const F = (await igStore().get("format", { type: "json" }).catch(() => null)) || {};
        if (b.format) F[b.id] = b.format; else delete F[b.id];
        await igStore().setJSON("format", F); return json({ ok: true, igFormat: F });
      }
      case "ig_yorumlar": { // son ~20 gönderinin yorumları (canlı), cevaplanmamışları işaretle + cevap önerisi
        const tok = await igTok(); if (!tok) return json({ hata: "Kayıtlı Instagram token'ı yok; önce token'ı kaydet" }, 400);
        const ben = (await igCagir(tok, "GET", IG_UID(), { fields: "username" })).username;
        const medya = (await igCagir(tok, "GET", `${IG_UID()}/media`, { fields: "id,caption,thumbnail_url,media_url,media_type,permalink,comments_count", limit: 20 })).data || [];
        const liste = []; let hatali = 0;
        await Promise.all(medya.filter((m) => m.comments_count > 0).map(async (m) => {
          try { const c = await igCagir(tok, "GET", `${m.id}/comments`, { fields: "id,text,username,timestamp,like_count,hidden,replies{id,username,text,timestamp}", limit: 50 });
            for (const y of c.data || []) { if (y.username === ben) continue; const cev = (y.replies?.data || []).filter((r) => r.username === ben);
              liste.push({ id: y.id, metin: y.text, kullanici: y.username, zaman: y.timestamp, begeni: y.like_count, gizli: !!y.hidden, cevaplandi: cev.length > 0, cevap: cev[0]?.text || "",
                medya: { id: m.id, baslik: (m.caption || "").trim().split("\n")[0].slice(0, 80), kapak: m.thumbnail_url || (m.media_type === "IMAGE" ? m.media_url : null), url: m.permalink } }); }
          } catch { hatali++; } }));
        liste.sort((a, b2) => String(b2.zaman).localeCompare(String(a.zaman)));
        for (const y of liste) y.oneri = kuralOneri(y.metin, y.id);
        const ai = await geminiOneri(liste.filter((y) => !y.cevaplandi && !y.gizli).slice(0, 25)).catch(() => 0);
        return json({ ok: true, ben, yorumlar: liste.slice(0, 200), ai, hatali });
      }
      case "ig_medya_yorum": { // video detayı: tek videonun yorumları (beğeni sayısı + cevaplanmış mı); en fazla ~200
        if (!/^\d{5,30}$/.test(String(b.id || ""))) return json({ hata: "Geçersiz video" }, 400);
        const tok = await igTok(); if (!tok) return json({ hata: "Kayıtlı Instagram token'ı yok" }, 400);
        const ben = (await igCagir(tok, "GET", IG_UID(), { fields: "username" })).username, L = [];
        let yol = `${b.id}/comments`, p = { fields: "id,text,username,timestamp,like_count,replies{username}", limit: 50 };
        for (let i = 0; i < 4 && yol; i++) { const c = await igCagir(tok, "GET", yol, p);
          for (const y of c.data || []) if (y.username !== ben) L.push({ id: y.id, metin: String(y.text || "").slice(0, 300), kullanici: y.username, begeni: y.like_count ?? null, cevaplandi: (y.replies?.data || []).some((r) => r.username === ben) });
          const s = c.paging?.cursors?.after; if (!c.paging?.next || !s) break; p = { ...p, after: s }; }
        return json({ ok: true, yorumlar: L });
      }
      case "ig_degerlendir": { // "Gemini ile yorumla": metrik özetinden kısa değerlendirme; medya başına 1 gün Blobs önbelleği
        if (!/^\d{5,30}$/.test(String(b.id || ""))) return json({ hata: "Geçersiz video" }, 400);
        const st = igStore(), k = `deg-${b.id}`, c = await st.get(k, { type: "json" }).catch(() => null);
        if (c && Date.now() - c.t < 864e5 && !b.yenile) return json({ ok: true, metin: c.metin, zaman: c.t, onbellek: true });
        const istem = "Bir Türk tarih Instagram sayfasının (@animasyon.tarih) tek bir Reels videosunun verileri aşağıda. Sade, samimi, gündelik Türkçeyle (yapay zekâ gibi durmayan) 2-3 cümlelik değerlendirme ve 1-2 somut öneri yaz. Abartma, rakamlara dayan. Sadece JSON: {\"metin\": \"...\"}\n" + JSON.stringify(b.ozet || {}).slice(0, 3000);
        try { const j = await gemini(istem); const metin = String(j.metin || "").slice(0, 1200); if (!metin) throw new Error("boş cevap");
          await st.setJSON(k, { t: Date.now(), metin }); return json({ ok: true, metin, zaman: Date.now() }); }
        catch (e) { return json({ hata: e.message === "anahtar yok" ? "Gemini anahtarı tanımlı değil" : `Gemini yanıt vermedi (${e.message})` }, 502); }
      }
      case "ig_yanitla": case "ig_gizle": {
        if (!/^\d{5,30}$/.test(String(b.id || ""))) return json({ hata: "Geçersiz yorum" }, 400);
        const tok = await igTok(); if (!tok) return json({ hata: "Kayıtlı Instagram token'ı yok" }, 400);
        if (b.action === "ig_gizle") { await igCagir(tok, "POST", String(b.id), { hide: b.goster ? "false" : "true" }); return json({ ok: true }); }
        const m = String(b.mesaj || "").trim(); if (!m || m.length > 1000) return json({ hata: "Cevap boş ya da çok uzun" }, 400);
        const r = await igCagir(tok, "POST", `${b.id}/replies`, { message: m }); return json({ ok: true, id: r.id });
      }
      case "plan_iptal": {
        const q = (await readJson("data/yayin_kuyrugu.json")) || { isler: [] };
        const it = q.isler.find((x) => x.id === b.id && x.durum === "bekliyor");
        if (!it) return json({ hata: "Plan bulunamadı" }, 404);
        it.durum = "iptal"; it.guncelleme = new Date().toISOString();
        await writeFile("data/yayin_kuyrugu.json", b64(q), `Plan iptal: ${it.slug || "video"}`);
        return json({ ok: true });
      }
      case "yorum_karar": { // [{id, durum: onaylandi|gizle|gecildi, taslak}]
        if (!Array.isArray(b.kararlar) || !b.kararlar.length) return json({ hata: "Karar yok" }, 400);
        const db = (await readJson("data/yorumlar.json")) || { yorumlar: [] };
        let gonderilecek = 0;
        for (const k of b.kararlar.slice(0, 60)) {
          const y = db.yorumlar.find((x) => x.id === String(k.id));
          if (!y || !["onaylandi", "gizle", "gecildi"].includes(k.durum)) continue;
          y.durum = k.durum; if (typeof k.taslak === "string") y.taslak = k.taslak.slice(0, 1000);
          if (k.durum !== "gecildi") gonderilecek++;
        }
        await writeFile("data/yorumlar.json", b64(db), "Yorum kararları");
        if (gonderilecek) await dispatch("yorumcu", { mod: "gonder" });
        return json({ ok: true, gonderilecek });
      }
      default:
        return json({ hata: "Bilinmeyen işlem" }, 400);
    }
  } catch (e) {
    return json({ hata: String(e.message || e) }, 500);
  }
};

export const config = { path: "/api" };
