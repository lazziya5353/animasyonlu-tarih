// Oto-cevap: YALNIZ kendi Instagram medyamızdaki yorumlara, sıkı limitlerle kısa cevap (zamanlayıcı her çalıştığında en fazla 1).
// Başka hesapların gönderilerine asla yorum yapmaz: medya listesi yalnız `${IG_UID}/media`'dan gelir ve gönderim yalnız `${yorum_id}/replies`.
// Durum/ayar Netlify Blobs: store "ayar", anahtar "oto_cevap". Varsayılan KAPALI.
import crypto from "node:crypto";

// Sürekli "Açık" modu kaldırıldı: yalnız panelden başlatılan SÜRELİ oturum (5/15/30/60 dk) boyunca çalışır. Varsayılan hiçbir şey çalışmaz.
export const VARSAYILAN = { acik: false, oran: 25, saatlik: 15, gunluk: 120, bekleme_min: 1, bekleme_max: 4, gunluk_dk: 15, google_dogrula: false };
export const GUNLUK_DK = [15, 30, 60, 0]; // 0 = sınırsız
export const SURELER = [5, 15, 30, 60];
export const oturumAktif = (D, now = Date.now()) => !!(D.oturum && now < D.oturum.bitis);
// Günlük toplam oturum süresi (İstanbul gününe göre; gece yarısı sıfırlanır)
export const istGun = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date(now));
export function gunlukKalanDk(D, now = Date.now()) {
  const tavan = ayarTemizle(D.ayar).gunluk_dk; if (!tavan) return Infinity;
  const k = D.oturum_gun?.gun === istGun(now) ? D.oturum_gun.ms : 0; return Math.max(0, tavan - k / 6e4);
}
export function oturumBaslat(D, { dk, kapsam = 1, now = Date.now(), id } = {}) {
  dk = SURELER.includes(Number(dk)) ? Number(dk) : 15; kapsam = Number(kapsam) === 3 ? 3 : 1;
  if (oturumAktif(D, now)) oturumDurdur(D, now);
  const kalan = gunlukKalanDk(D, now); if (kalan < 1) return null; // Bugünlük hak doldu
  dk = Math.min(dk, Math.floor(kalan));
  const gun = istGun(now); if (D.oturum_gun?.gun !== gun) D.oturum_gun = { gun, ms: 0 }; D.oturum_gun.ms += dk * 6e4;
  D.oturum = { id: id || String(now), bas: now, bitis: now + dk * 6e4, dk, kapsam }; D.kuyruk = []; return D.oturum;
}
export function oturumDurdur(D, now = Date.now()) { // erken durdurulursa kullanılmayan süre güne iade edilir
  if (D.oturum && now < D.oturum.bitis && D.oturum_gun?.gun === istGun(now)) D.oturum_gun.ms = Math.max(0, D.oturum_gun.ms - (D.oturum.bitis - now));
  D.oturum = null; D.kuyruk = []; }
// Eski sabit kalıplar KALDIRILDI (rastgele "teşekkürler" "bilemedim" yorumuna gidiyordu). Cevap yalnız Gemini sınıflandırmasıyla üretilir;
// Gemini hata/boş cevap → gönderim YOK (kalıba düşülmez).
export const TURLER = ["bilemedim", "tahmin", "ovgu", "soru", "itiraz", "elestiri", "anlamsiz", "diger"];
const CEVAPLANIR = new Set(["bilemedim", "tahmin", "ovgu", "soru"]);
export const SEMA = { type: "OBJECT", properties: { tur: { type: "STRING", enum: TURLER }, cevap: { type: "STRING" }, guven: { type: "NUMBER" }, hassas: { type: "BOOLEAN" } }, required: ["tur", "cevap", "guven"] };
const kucuk = (x) => String(x || "").toLocaleLowerCase("tr").normalize("NFC");
const kelimeler = (x) => kucuk(x).split(/[^0-9a-zçğıöşüâîû]+/i).filter(Boolean);
// Siyasi/dini/hakaret içeren yorumlar Gemini'ye bile gitmeden atlanır (kaba ön filtre; Gemini de "hassas" işaretler)
const HASSAS = new Set("akp chp mhp hdp erdoğan erdogan kılıçdaroğlu imamoğlu imamoglu seçim secim siyaset siyasi cumhurbaşkanı allah peygamber kuran kuranı din dinsiz kafir gavur ateist şeriat seriat amk aq orospu piç siktir sikerim yarrak göt salak aptal gerizekalı ibne şerefsiz serefsiz haysiyetsiz".split(" "));
export const hassasMi = (t) => { const w = kelimeler(t); return w.some((x) => HASSAS.has(x)) || /geri zekal|oy ver|dem parti|iyi parti/.test(kucuk(t)); };
// Cevap metninde sonuç ima eden ifadeler: gönderilmez
const SONUC_IMA = (t) => { const w = kelimeler(t), m = " " + w.join(" ") + " "; return w.some((x) => /^(doğru|dogru|yanlış|yanlis|tebrik|tebrikler|bildin|bilmişsin|bilmissin|maalesef|aynen)/.test(x)) || / tam isabet | cevap şu | cevap bu /.test(m); };
// Post açıklamasından cevap kelimeleri: "Cevap(lar): X, Y" satırları
export function aciklamaCevaplari(caption = "") {
  const o = []; for (const sat of String(caption).split(/\n/)) { const m = sat.match(/cevap(?:lar)?\s*[:\-–]\s*(.+)/i); if (m) o.push(...m[1].split(/[,;\/|]/)); }
  return o.map((x) => x.trim()).filter(Boolean);
}
// Yasaklı cevap ifadeleri (soru bankası + açıklama) cevap metninde geçiyor mu? (≥3 harf; çok kelimeli ifadeler bütün olarak)
const katla = (x) => kelimeler(x).map((k) => k.replace(/[ıi̇]/g, "i").replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/[âîû]/g, (c) => ({ â: "a", î: "i", û: "u" })[c]));
export function sizdiriyorMu(cevap, yasakli = []) {
  const w = katla(cevap), metin = " " + w.join(" ") + " ";
  for (const y of yasakli) { const k = katla(y); if (!k.length || k.join("").length < 3) continue; if (metin.includes(" " + k.join(" ") + " ")) return y; }
  return null;
}
export function istem(y) {
  return `Bir Türkçe Instagram tarih/quiz sayfasının yöneticisisin. Takipçi yorumunu sınıflandır ve kısa bir cevap yaz.
Post açıklamasının ilk satırı: ${JSON.stringify(String(y.aciklama || "").split("\n")[0].slice(0, 200))}
Quiz türü: ${JSON.stringify(y.quiz || "bilinmiyor")}
Yorum (@${y.kullanici || "?"}): ${JSON.stringify(String(y.metin || "").slice(0, 500))}

Türler: itiraz (videodaki/sorudaki bir bilginin yanlış olduğunu iddia ediyor: "öyle değil", "yanlış", "hatalı" vb.), bilemedim (bir soruyu/harfi bilemediğini, zorlandığını söylüyor), tahmin (bir cevap/tahmin yazıyor), ovgu (beğeni, teşekkür, emoji kalp vb.), soru (sayfaya/videoya dair soru soruyor), elestiri (şikayet, olumsuz), anlamsiz (spam, rastgele harf, alakasız), diger.
Cevap kuralları:
- Samimi, sıcak Türkçe; TEK cümle; en fazla 1 emoji.
- Quiz/soru cevabını ASLA yazma, ipucu verme, ima etme. Tahmin edene "doğru", "yanlış", "bildin", "tebrikler", "maalesef" DEME; merak uyandır (ör. cevabın videonun sonunda olduğunu, izleyenin bileceğini söyle) ama her seferinde farklı ifade kullan.
- Tarihi bilgi iddiası yapma (yıl, kişi, olay anlatma).
- bilemedim diyene moral ver (bir dahakine, zor soruydu vb.).
- ovgu'ye içten teşekkür et.
- soru'ya kısa yönlendirme yap (ör. videoya/profile bakmasını söyle), bilgi verme.
- elestiri/anlamsiz/diger için cevap boş olabilir.
- Yorum siyasi, dini veya hakaret içeriyorsa hassas=true.
guven: sınıflandırmadan ne kadar eminsin (0-1).
Sadece JSON döndür: {"tur": "...", "cevap": "...", "guven": 0.0, "hassas": false}`;
}
// Tek yorumu değerlendir. ai(prompt, {sema}) → JSON. Dönüş: { tur, cevap, guven, gonder, neden }
// dogrula=false (varsayılan): itiraz Gemini aramasına GİTMEZ, cevap verilmez, doğrudan "Kontrol et"e düşer (ücretsiz katmanda grounding kotası 0).
export async function degerlendir(y, { ai, yasakli = [], dogrula = false } = {}) {
  const metin = String(y.metin || "").trim();
  if (metin.length < 2) return { tur: "anlamsiz", cevap: "", guven: 1, gonder: false, neden: "çok kısa" };
  if (hassasMi(metin)) return { tur: "diger", cevap: "", guven: 1, gonder: false, neden: "hassas içerik" };
  if (!ai) return { tur: "?", cevap: "", guven: 0, gonder: false, neden: "gemini yok" };
  let j; try { j = await ai(istem(y), { sema: SEMA }); } catch (e) { return { tur: "?", cevap: "", guven: 0, gonder: false, neden: "gemini hata: " + String(e.message || e).slice(0, 120) }; }
  let tur = TURLER.includes(j?.tur) ? j.tur : "diger"; const guven = Math.max(0, Math.min(1, Number(j?.guven) || 0));
  let cevap = String(j?.cevap || "").replace(/\s+/g, " ").trim().slice(0, 220), ek = {};
  const r = (neden) => ({ tur, cevap, guven, gonder: !neden, neden: neden || "", ...ek });
  if (j?.hassas === true) return r("hassas içerik");
  if (tur === "itiraz" || (itirazMi(metin) && !["ovgu", "anlamsiz"].includes(tur))) {
    tur = "itiraz"; let k; cevap = "";
    const kontrolEt = (neden) => { ek = { kim_hakli: "belirsiz", iddia: metin.slice(0, 200), dogru_bilgi: "", kaynak: "", kaynak_url: "", kontrol: true }; return r(neden); };
    if (!dogrula) return kontrolEt("⚠️ itiraz — kontrol et (Google doğrulama kapalı)");
    try { k = await ai(itirazIstem(y), { arama: true }); } catch (e) { return kontrolEt((e.durum === 429 ? "⚠️ Google doğrulama kotası yok (429)" : "⚠️ doğrulanamadı: " + String(e.message || e).slice(0, 100)) + " — kontrol et"); }
    const hakli = ["biz", "yorumcu", "belirsiz"].includes(k?.kim_hakli) ? k.kim_hakli : "belirsiz";
    ek = { kim_hakli: hakli, iddia: String(k?.iddia || "").slice(0, 200), dogru_bilgi: String(k?.dogru_bilgi || "").slice(0, 300), kaynak: String(k?.kaynak_adi || "").slice(0, 80), kaynak_url: String(k?.kaynak_url || "").slice(0, 300) };
    if (hakli !== "biz") { cevap = ""; ek.kontrol = true; return r(hakli === "yorumcu" ? "⚠️ yorumcu haklı olabilir — kontrol et" : "⚠️ belirsiz — kontrol et"); }
    cevap = String(k?.cevap || "").replace(/\s+/g, " ").trim().slice(0, 240).replace(/https?:\/\/\S+/g, "").trim();
    if (!cevap) return r("boş cevap");
    if ((cevap.match(/\p{Extended_Pictographic}/gu) || []).length > 1) return r("çok emoji");
    const s2 = sizdiriyorMu(cevap, [...yasakli, ...aciklamaCevaplari(y.aciklama)]); if (s2) return r("cevap sızdırıyor");
    return r("");
  }
  if (!CEVAPLANIR.has(tur)) return r("tür atlanır");
  if (guven < 0.7) return r("düşük güven");
  if (!cevap) return r("boş cevap");
  if ((cevap.match(/\p{Extended_Pictographic}/gu) || []).length > 1) return r("çok emoji");
  if ((cevap.match(/[.!?]+(\s|$)/g) || []).length > 1) return r("birden fazla cümle");
  if (SONUC_IMA(cevap)) return r("sonuç ima ediyor");
  const s = sizdiriyorMu(cevap, [...yasakli, ...aciklamaCevaplari(y.aciklama)]); if (s) return r("cevap sızdırıyor");
  return r("");
}
// İtiraz: kaba ön sezgi (Gemini "itiraz" demese de araştır)
export const itirazMi = (t) => /öyle değil|oyle degil|yanlış|yanlis|hatalı|hatali|değil o|yanlışsınız|doğru değil|dogru degil|yanılıyorsunuz/.test(kucuk(t));
export function itirazIstem(y) {
  return `Bir Türkçe Instagram tarih/quiz sayfasının bir videosuna gelen itiraz yorumunu Google araması ile doğrula.
Post açıklaması: ${JSON.stringify(String(y.aciklama || "").slice(0, 600))}
Yorum (@${y.kullanici || "?"}): ${JSON.stringify(String(y.metin || "").slice(0, 500))}
kim_hakli: "biz" (sayfadaki bilgi doğru, yorumcu yanılıyor), "yorumcu" (sayfadaki bilgi yanlış), "belirsiz" (emin değilsin / kaynaklar çelişiyor).
iddia: yorumcunun iddiası (kısa). dogru_bilgi: güvenilir kaynaklara göre doğru bilgi (kısa). kaynak_adi: kaynağın adı (ör. "TDK", "Britannica"), kaynak_url: link.
cevap: YALNIZ kim_hakli="biz" ise yorumcuya kibar, samimi, TEK cümlelik kısa düzeltme + kaynak ADI (link yok), en fazla 1 emoji. Quiz cevabını açıkça yazma; düzeltme yalnız itiraz edilen bilgiye değinsin. Diğer durumlarda cevap boş.
Sadece JSON döndür: {"kim_hakli": "...", "iddia": "...", "dogru_bilgi": "...", "kaynak_adi": "...", "kaynak_url": "...", "cevap": "..."}`;
}
export function quizTuru(caption = "") { const c = kucuk(caption); return /harflerden bul/.test(c) ? "harflerden bul" : /her harfe/.test(c) ? "her harfe bir soru" : /quiz/.test(c) ? "quiz" : "bilinmiyor"; }

const sinir = (v, a, b, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, Math.round(n))) : d; };
export function ayarTemizle(a = {}) {
  const o = { ...VARSAYILAN, ...a };
  const r = { acik: false, oran: sinir(o.oran, 20, 35, 25), saatlik: sinir(o.saatlik, 1, 15, 15), gunluk: sinir(o.gunluk, 1, 120, 120),
    bekleme_min: sinir(o.bekleme_min, 1, 10, 1), bekleme_max: sinir(o.bekleme_max, 1, 10, 4), gunluk_dk: GUNLUK_DK.includes(Number(o.gunluk_dk)) ? Number(o.gunluk_dk) : 15, google_dogrula: o.google_dogrula === true };
  if (r.bekleme_max < r.bekleme_min) r.bekleme_max = r.bekleme_min;
  return r;
}
export const bosDurum = () => ({ ayar: { ...VARSAYILAN }, gorulen: [], kuyruk: [], gonderimler: [], son_gonderim: 0, sonraki_izin: 0, durdur_kadar: 0, son_hata: "", oturum: null, kontrol: [], oturum_gun: null });
export function istSaat(now) { return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", hourCycle: "h23" }).format(new Date(now))); }
export const sessizMi = (now) => { const h = istSaat(now); return h >= 2 && h < 8; };

// ---- Gemini ortak yardımcı (api.mjs gemini(), oto-cevap ve test eylemi aynı listeyi kullanır; anahtar asla loglanmaz) ----
// Sıra: panelde çalışan gemini-flash-latest önce; 404 (model yok) gelirse sıradakine geçilir.
export const METIN_MODELLER = ["gemini-flash-latest", "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-flash-lite-latest"];
const GURL = "https://generativelanguage.googleapis.com/v1beta/models";
// ListModels cevabından generateContent destekleyen metin flash modellerini sırala (latest > yüksek sürüm > lite olmayan)
export function modelleriSec(liste = []) {
  const ad = (m) => String(m.name || "").replace(/^models\//, "");
  const uygun = liste.filter((m) => (m.supportedGenerationMethods || []).includes("generateContent") && /flash/.test(ad(m)) && !/tts|image|live|audio|embed|thinking|exp|8b/.test(ad(m))).map(ad);
  const ver = (n) => Number((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0);
  const puan = (n) => (n === "gemini-flash-latest" ? 1e6 : 0) + ver(n) * 100 - (/lite/.test(n) ? 50 : 0) - (/preview/.test(n) ? 20 : 0) - (/-\d{3}$/.test(n) ? 1 : 0);
  return [...new Set(uygun)].sort((x, y) => puan(y) - puan(x));
}
// Model listesi: ListModels (1 gün önbellek; onb = {oku, yaz}) + sabit yedekler. Hata olursa sabit liste.
export async function modelListesi(key, { fetchFn = fetch, onb = null, now = Date.now() } = {}) {
  const h = key ? crypto.createHash("sha256").update(key).digest("hex").slice(0, 12) : "";
  let kesif = null;
  try { const c = onb && await onb.oku(); if (c && c.h === h && now - c.t < 864e5 && Array.isArray(c.modeller)) kesif = c.modeller; } catch {}
  if (!kesif && key) {
    try { const r = await fetchFn(`${GURL}?pageSize=200`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(6000) });
      if (r.ok) { kesif = modelleriSec((await r.json()).models || []).slice(0, 4); if (onb) await onb.yaz({ t: now, h, modeller: kesif }).catch(() => {}); } } catch {}
  }
  return [...new Set([...(kesif || []), ...METIN_MODELLER])];
}
// fetch istisnası → kısa, anahtarsız özet: ad + mesaj + cause (kod/mesaj). Ör. "TimeoutError: ... · cause: ENOTFOUND"
export function fetchHataOzet(e) {
  const c = e?.cause; const cs = c ? [c.code, c.name !== "Error" ? c.name : "", c.message].filter(Boolean).join(" ") : "";
  return hataOzet(`${e?.name || "Error"}: ${e?.message || e}${cs ? " · cause: " + cs : ""}`);
}
const hataOzet = (m) => String(m || "").replace(/AIza[\w-]{10,}/g, "***").replace(/\s+/g, " ").slice(0, 140);
// Tek çağrı, model yedekli: 404 / "not found / not supported" → sıradaki model. Dönüş: { j, model, atlanan:[{model,durum,msj}] }
export async function geminiIstek(key, body, { modeller = METIN_MODELLER, fetchFn = fetch, ms = 20000 } = {}) {
  if (!key) throw new Error("anahtar yok");
  const son = Date.now() + ms, atlanan = [];
  for (const m of modeller) {
    const kalan = son - Date.now(); if (kalan < 1000) break;
    const b = { ...body, generationConfig: { ...(body.generationConfig || {}) } };
    if (!/2\.5/.test(m)) delete b.generationConfig.thinkingConfig;
    let r; try { r = await fetchFn(`${GURL}/${m}:generateContent`, { method: "POST", signal: AbortSignal.timeout(kalan), headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(b) }); }
    catch (e) { const d = fetchHataOzet(e); const er = new Error(`${m}: bağlanılamadı (${d})`); Object.assign(er, { durum: 0, model: m, msj: d, atlanan }); throw er; }
    if (r.ok) return { j: await r.json(), model: m, atlanan };
    let msj = ""; try { msj = hataOzet((await r.json()).error?.message); } catch {}
    if (r.status === 404 || (r.status === 400 && /not found|not supported|is not found/i.test(msj))) { atlanan.push({ model: m, durum: r.status, msj }); continue; }
    const er = new Error(`Gemini ${r.status} (${m})${msj ? ": " + msj : ""}`); Object.assign(er, { durum: r.status, model: m, msj, atlanan }); throw er;
  }
  const s = atlanan[atlanan.length - 1]; const er = new Error(`Gemini: uygun model bulunamadı (${atlanan.map((x) => x.model).join(", ")})`);
  Object.assign(er, { durum: s?.durum || 404, model: s?.model, msj: s?.msj || "", atlanan }); throw er;
}
// Oto-cevap JSON çağrısı. arama=true → Google Search grounding (v1beta tools:[{google_search:{}}]). modeller: dizi ya da async fonksiyon.
export function geminiAi(key, { ms = 20000, fetchFn = fetch, modeller = null } = {}) {
  let liste = null;
  return async (text, { sema = null, arama = false } = {}) => {
    if (!key) throw new Error("anahtar yok");
    liste ||= typeof modeller === "function" ? await modeller() : (modeller || METIN_MODELLER);
    const body = { contents: [{ parts: [{ text }] }], generationConfig: arama ? { temperature: 0.2 } : { temperature: 0.5, responseMimeType: "application/json", ...(sema ? { responseSchema: sema } : {}), thinkingConfig: { thinkingBudget: 0 } } };
    if (arama) body.tools = [{ google_search: {} }];
    const { j, model } = await geminiIstek(key, body, { modeller: liste, fetchFn, ms });
    liste = [model, ...liste.filter((x) => x !== model)]; // çalışan modeli öne al
    const t = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
    const a = t.indexOf("{"), z = t.lastIndexOf("}"); if (a < 0 || z < a) throw new Error("Gemini boş/JSON değil");
    return JSON.parse(t.slice(a, z + 1));
  };
}
// Soru bankasındaki tüm cevaplar (sızdırma filtresi için)
export const bankaCevaplari = (B) => (B?.sorular || []).flatMap((q) => [q.cevap, q.kisa]).filter(Boolean);

// Token çözme (api.mjs ile aynı şema; token asla loglanmaz/döndürülmez)
const igKey = () => crypto.createHash("sha256").update("ig-token-v1|" + (process.env.PANEL_SIFRE || "").trim()).digest();
export function igCoz(s) { const [iv, tag, e] = s.split(".").map((x) => Buffer.from(x, "base64")); const d = crypto.createDecipheriv("aes-256-gcm", igKey(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(e), d.final()]).toString("utf8"); }

// Son postların son yorumlarını (gönderim YOK) değerlendirir — panel "Önizle".
export async function onizle(ig, { uid, ai, yasakli = [], adet = 10, kapsam = 3, dogrula = false } = {}) {
  const ben = (await ig.get(uid, { fields: "id,username" })).username;
  const medya = ((await ig.get(`${uid}/media`, { fields: "id,comments_count,caption,media_product_type", limit: 10 })).data || [])
    .filter((m) => !m.media_product_type || m.media_product_type === "REELS").slice(0, kapsam).filter((m) => m.comments_count > 0);
  const ys = [];
  for (const m of medya) { const c = await ig.get(`${m.id}/comments`, { fields: "id,username,text,timestamp", limit: 50 });
    for (const y of c.data || []) if (y.username && y.username !== ben) ys.push({ id: y.id, kullanici: y.username, metin: y.text || "", t: y.timestamp || "", aciklama: m.caption || "", quiz: quizTuru(m.caption) }); }
  ys.sort((a, b) => String(b.t).localeCompare(String(a.t)));
  const o = []; for (const y of ys.slice(0, adet)) { const d = await degerlendir(y, { ai, yasakli, dogrula }); o.push({ kullanici: y.kullanici, yorum: y.metin.slice(0, 200), ...d }); } // gönderim YOK
  return o;
}

// Tek tur. ig = { get(yol, p), post(yol, p) }; ai = Gemini JSON çağrısı; kuru=true ise gönderim yapılmaz (yalnız günlüğe "kuru" yazılır).
export async function tur(D, ig, { now = Date.now(), rnd = Math.random, kuru = false, uid, ai = null, yasakli = [] } = {}) {
  D.ayar = ayarTemizle(D.ayar); const A = D.ayar;
  if (!oturumAktif(D, now)) { if (D.oturum) oturumDurdur(D, now); return { durum: "kapali" }; }
  if (now < (D.durdur_kadar || 0)) return { durum: "durduruldu" };
  if (sessizMi(now)) return { durum: "sessiz" };
  try {
    const ben = (await ig.get(uid, { fields: "id,username" })).username;
    const medya = ((await ig.get(`${uid}/media`, { fields: "id,comments_count,caption,media_product_type,permalink", limit: 10 })).data || [])
      .filter((m) => !m.media_product_type || m.media_product_type === "REELS").slice(0, D.oturum.kapsam || 1); // yalnız en son 1 (veya 3) Reels
    const gor = new Set(D.gorulen);
    for (const m of medya) {
      if (!(m.comments_count > 0)) continue;
      const c = await ig.get(`${m.id}/comments`, { fields: "id,username,text,timestamp,replies{username}", limit: 50 });
      for (const y of c.data || []) {
        if (!y.id || gor.has(y.id)) continue; gor.add(y.id); D.gorulen.push(y.id);
        if (!y.username || y.username === ben) continue;                       // kendi yorumumuz
        if ((y.replies?.data || []).some((r) => r.username === ben)) continue;  // zaten cevaplanmış
        if (rnd() * 100 < A.oran) D.kuyruk.push({ id: y.id, medya: m.id, kullanici: y.username, metin: String(y.text || "").slice(0, 500), aciklama: String(m.caption || "").slice(0, 600), quiz: quizTuru(m.caption), link: String(m.permalink || "") });
      }
    }
    D.gorulen = D.gorulen.slice(-3000); D.kuyruk = D.kuyruk.slice(-200);
    if (now < (D.sonraki_izin || 0) || !D.kuyruk.length) return { durum: "bekliyor", kuyruk: D.kuyruk.length };
    const son = D.gonderimler.filter((g) => !g.kuru && !g.atlandi).map((g) => g.t);
    if (son.filter((t) => now - t < 36e5).length >= A.saatlik) return { durum: "saatlik_tavan" };
    if (son.filter((t) => now - t < 864e5).length >= A.gunluk) return { durum: "gunluk_tavan" };
    const it = D.kuyruk.shift();
    if (D.gonderimler.some((g) => g.id === it.id && !g.kuru)) return { durum: "tekrar_atlandi" };
    const d = await degerlendir(it, { ai, yasakli, dogrula: A.google_dogrula });
    if (!d.gonder) { // atlandı: tekrar denenmez (gorulen'de), tavana sayılmaz
      D.gonderimler.push({ id: it.id, kullanici: it.kullanici, yorum: String(it.metin || "").slice(0, 120), tur: d.tur, mesaj: d.cevap, t: now, link: it.link || "", atlandi: true, neden: d.neden });
      if (d.kontrol) { D.kontrol = [{ id: it.id, kullanici: it.kullanici, yorum: String(it.metin || "").slice(0, 300), iddia: d.iddia, dogru_bilgi: d.dogru_bilgi, kaynak: d.kaynak, kaynak_url: d.kaynak_url, kim_hakli: d.kim_hakli, t: now }, ...(D.kontrol || [])].slice(0, 50); }
      D.gonderimler = D.gonderimler.slice(-300); return { durum: "atlandi", tur: d.tur, neden: d.neden };
    }
    const mesaj = d.cevap;
    if (!kuru) await ig.post(`${it.id}/replies`, { message: mesaj });
    D.son_gonderim = now;
    D.sonraki_izin = now + (A.bekleme_min + rnd() * (A.bekleme_max - A.bekleme_min)) * 6e4;
    D.gonderimler.push({ id: it.id, kullanici: it.kullanici, yorum: String(it.metin || "").slice(0, 120), tur: d.tur, mesaj, t: now, link: it.link || "", ...(kuru ? { kuru: true } : {}) });
    D.gonderimler = D.gonderimler.slice(-300); D.son_hata = "";
    return { durum: kuru ? "kuru_gonderim" : "gonderildi", mesaj, tur: d.tur };
  } catch (e) {
    D.durdur_kadar = now + 36e5; D.son_hata = String(e.message || e).slice(0, 200);
    return { durum: "hata_durduruldu", hata: D.son_hata };
  }
}
