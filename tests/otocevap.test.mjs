// node tests/otocevap.test.mjs — Oto-cevap (Gemini mock, kuru; gerçek gönderim YOK): süreli oturum, sınıflandırma, atlama, sızdırma, itiraz, hata→gönderim yok
import assert from "node:assert/strict";
import * as OC from "../dashboard/otocevap.mjs";
assert.equal(OC.KALIPLAR, undefined, "eski sabit kalıplar kaldırıldı");
assert.deepEqual(OC.ayarTemizle({ oran: 90, saatlik: 50, gunluk: 999, bekleme_min: 0, bekleme_max: 99, acik: true }), { acik: false, oran: 35, saatlik: 15, gunluk: 120, bekleme_min: 1, bekleme_max: 10, gunluk_dk: 15, google_dogrula: false });
const T = (h, m = 0) => Date.parse(`2026-12-11T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+03:00`);
assert.ok(OC.sessizMi(T(2)) && OC.sessizMi(T(7)) && !OC.sessizMi(T(8)) && !OC.sessizMi(T(1)));
const BANKA = ["ALPER GEZERAVCI", "ARTEMIS", "Fatih Sultan Mehmet"];
// Gemini mock: yoruma göre karar
let aiCagri = 0;
const mock = (over = {}) => async (p, o = {}) => { aiCagri++;
  const y = (p.match(/Yorum \(@[^)]*\): (".*")/) || [])[1]; const m = y ? JSON.parse(y) : "";
  if (o.arama) { if (/kuşatma/.test(m)) return { kim_hakli: "biz", iddia: "1454", dogru_bilgi: "1453", kaynak_adi: "Britannica", kaynak_url: "https://x", cevap: "Kaynaklar 1453 diyor, Britannica'ya göz atabilirsin 📚 https://x" };
    if (/yıl yanlış/.test(m)) return { kim_hakli: "yorumcu", iddia: "yıl", dogru_bilgi: "başka yıl", kaynak_adi: "TDK", kaynak_url: "https://t" }; return { kim_hakli: "belirsiz" }; }
  if (over[m]) return over[m];
  if (/öyle değil|yanlış|hatalı/.test(m)) return { tur: "itiraz", cevap: "", guven: 0.9 };
  if (/bilemedim/.test(m)) return { tur: "bilemedim", cevap: "Takma kafana, bir dahakine sen kapacaksın 💪", guven: 0.95 };
  if (/harika/.test(m)) return { tur: "ovgu", cevap: "Çok teşekkürler, iyi ki varsın 🙏", guven: 0.9 };
  if (/artemis mi/i.test(m)) return { tur: "tahmin", cevap: "Artemis mi dersin, videonun sonunda belli 😉", guven: 0.9 };
  if (/gezer/i.test(m)) return { tur: "tahmin", cevap: "Doğru bildin, helal 👏", guven: 0.9 };
  if (/belki/.test(m)) return { tur: "tahmin", cevap: "Merak ettiysen sona kadar izle 😉", guven: 0.5 };
  if (/kötü/.test(m)) return { tur: "elestiri", cevap: "üzgünüz", guven: 0.9 };
  return { tur: "anlamsiz", cevap: "", guven: 0.9 }; };
const D0 = async (metin, ai = mock(), aciklama = "Harflerden Bul #3", dogrula = true) => OC.degerlendir({ metin, aciklama, kullanici: "u" }, { ai, yasakli: BANKA, dogrula });
// 1) bilemedim → moral (eski hata: "teşekkürler")
let d = await D0("A harfini bilemedim ya"); assert.equal(d.tur, "bilemedim"); assert.ok(d.gonder && /dahakine/.test(d.cevap) && !/teşekkür/i.test(d.cevap));
assert.ok((await D0("çok harika video")).gonder);
// 2) sızdırma: bankadaki cevap ya da doğru/yanlış imâsı → atla
d = await D0("artemis mi?"); assert.ok(!d.gonder && d.neden === "cevap sızdırıyor");
d = await D0("gezeravcı"); assert.ok(!d.gonder && d.neden === "sonuç ima ediyor");
d = await D0("x", mock({ x: 0 })); assert.equal(d.neden, "çok kısa");
d = await D0("ok bu", mock({ "ok bu": { tur: "tahmin", cevap: "Sona kadar izle, Kayı boyu sürprizi var 😉", guven: 0.9 } }), "Quiz\nCevaplar: Kayı, Söğüt"); assert.equal(d.neden, "cevap sızdırıyor", "açıklamadaki cevap");
// 3) atlama kuralları
assert.equal((await D0("bunu belki bilirim")).neden, "düşük güven");
assert.equal((await D0("çok kötü video")).neden, "tür atlanır");
assert.equal((await D0("asdasd qwe")).neden, "tür atlanır");
const once = aiCagri; assert.equal((await D0("amk bu ne")).neden, "hassas içerik"); assert.equal((await D0("Allah razı olsun")).neden, "hassas içerik"); assert.equal(aiCagri, once, "hassas → Gemini'ye bile gitmez");
assert.ok(!OC.hassasMi("götürdü beni bu video"));
assert.equal((await D0("ee", mock({ ee: { tur: "ovgu", cevap: "Sağ ol! Çok sevindik.", guven: 0.9 } }))).neden, "birden fazla cümle");
assert.equal((await D0("ee", mock({ ee: { tur: "ovgu", cevap: "Sağ ol 🙏🔥", guven: 0.9 } }))).neden, "çok emoji");
assert.equal((await D0("ee", mock({ ee: { tur: "ovgu", cevap: "", guven: 0.9 } }))).neden, "boş cevap");
// 4) Gemini hatası → gönderim yok
d = await D0("A harfini bilemedim", async () => { throw new Error("Gemini 429"); }); assert.ok(!d.gonder && /gemini hata/.test(d.neden));
assert.ok(!(await OC.degerlendir({ metin: "bilemedim" }, {})).gonder, "ai yoksa gönderim yok");
// 5) itiraz: biz haklı → kibar düzeltme (link yok); yorumcu/belirsiz → yazma + kontrol
d = await D0("kuşatma 1454'te oldu öyle değil"); assert.equal(d.tur, "itiraz"); assert.ok(d.gonder && !/https?:/.test(d.cevap) && /Britannica/.test(d.cevap));
d = await D0("yıl yanlış yazmışsınız"); assert.ok(!d.gonder && d.kontrol && d.kim_hakli === "yorumcu");
d = await D0("hatalı bence bu"); assert.ok(!d.gonder && d.kontrol && d.kim_hakli === "belirsiz");
d = await D0("kuşatma yanlış", async (p, o) => o.arama ? { kim_hakli: "biz", cevap: "Kaynaklara göre Fatih Sultan Mehmet idi (Britannica) 📚" } : { tur: "itiraz", cevap: "", guven: 0.9 }); assert.equal(d.neden, "cevap sızdırıyor", "itirazda da sızdırma yok");

// 5b) Google doğrulama KAPALI (varsayılan): aramaya gitmez, cevap yok, Kontrol et'e düşer
{ let arandi = 0; const ai = async (p, o = {}) => { if (o.arama) arandi++; return mock()(p, o); };
  d = await OC.degerlendir({ metin: "kuşatma 1454'te oldu öyle değil", kullanici: "u" }, { ai, yasakli: BANKA });
  assert.ok(d.tur === "itiraz" && !d.gonder && d.kontrol && !d.cevap && /1454/.test(d.iddia)); assert.equal(arandi, 0, "doğrulama kapalıyken arama yok");
  // açıkken 429 → yine Kontrol et
  const e429 = Object.assign(new Error("Gemini 429"), { durum: 429 });
  d = await D0("kuşatma yanlış", async (p, o) => { if (o.arama) throw e429; return { tur: "itiraz", cevap: "", guven: 0.9 }; });
  assert.ok(!d.gonder && d.kontrol && /429/.test(d.neden)); }

// ── Tur: süreli oturum, yalnız en son Reels, kuru mod ──
let gonderilen = [], cagri = 0, istenen = [];
const yorumlar = (mid) => Array.from({ length: 30 }, (_, i) => ({ id: mid + "c" + i, username: i === 0 ? "ben" : "u" + i, text: ["A harfini bilemedim", "çok harika", "artemis mi", "çok kötü", "yıl yanlış yazmışsınız", "amk"][i % 6], replies: i === 1 ? { data: [{ username: "ben" }] } : undefined }));
const ig = { get: async (y, p) => { cagri++; if (y === "UID") return { username: "ben" };
    if (y === "UID/media") return { data: [{ id: "p0", comments_count: 5, media_product_type: "FEED" }, { id: "m1", comments_count: 30, media_product_type: "REELS", caption: "Harflerden Bul" }, { id: "m2", comments_count: 30, media_product_type: "REELS" }] };
    istenen.push(y); return { data: yorumlar(y.split("/")[0]) }; },
  post: async (y, p) => { gonderilen.push([y, p.message]); return { id: "r" }; } };
const D = OC.bosDurum(); D.ayar.oran = 35; D.ayar.google_dogrula = true;
assert.equal((await OC.tur(D, ig, { uid: "UID", now: T(12), ai: mock() })).durum, "kapali"); assert.equal(cagri, 0, "oturum yokken IG'ye dokunma");
OC.oturumBaslat(D, { dk: 15, kapsam: 1, now: T(12) }); assert.equal(D.oturum.bitis, T(12, 15));
let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
let t = T(12);
for (let i = 0; i < 14; i++) { await OC.tur(D, ig, { uid: "UID", now: t, rnd, kuru: true, ai: mock(), yasakli: BANKA }); t += 60e3; }
assert.ok(istenen.every((y) => y === "m1/comments"), "yalnız en son Reels");
assert.equal(gonderilen.length, 0, "kuru modda gerçek gönderim yok");
const gon = D.gonderimler.filter((g) => !g.atlandi), atl = D.gonderimler.filter((g) => g.atlandi);
assert.ok(gon.length >= 1 && atl.length >= 1, `gönderim ${gon.length} atlama ${atl.length}`);
assert.ok(D.gonderimler.every((g) => g.tur), "günlükte tür var");
assert.ok(gon.every((g) => ["bilemedim", "ovgu"].includes(g.tur)), "yalnız uygun türler gönderildi");
assert.ok(!gon.some((g) => /artemis|doğru/i.test(g.mesaj)));
for (let i = 1; i < gon.length; i++) assert.ok(gon[i].t - gon[i - 1].t >= 60e3, "1–4 dk bekleme");
assert.equal(new Set(D.gonderimler.map((x) => x.id)).size, D.gonderimler.length, "aynı yoruma tekrar yok (atlanan da tekrar denenmez)");
if (atl.some((g) => g.tur === "itiraz")) assert.ok(D.kontrol.length >= 1, "itiraz → Kontrol et listesi");
// süre dolunca kapanır
const c0 = cagri; assert.equal((await OC.tur(D, ig, { uid: "UID", now: T(12, 16), ai: mock() })).durum, "kapali"); assert.equal(D.oturum, null); assert.equal(cagri, c0);
// son 3 Reels kapsamı
istenen = []; const Dk = OC.bosDurum(); Dk.ayar.oran = 35; OC.oturumBaslat(Dk, { dk: 5, kapsam: 3, now: T(12) });
await OC.tur(Dk, ig, { uid: "UID", now: T(12), rnd, kuru: true, ai: mock() }); assert.deepEqual(istenen, ["m1/comments", "m2/comments"], "FEED değil, Reels'ler");
// Gemini hata → tur gönderim yapmaz (gerçek mod, eski kalıba düşmez)
gonderilen = []; const Dh = OC.bosDurum(); Dh.ayar.oran = 35; Dh.ayar.gunluk_dk = 0; OC.oturumBaslat(Dh, { dk: 60, now: T(12) }); t = T(12);
for (let i = 0; i < 10; i++) { await OC.tur(Dh, ig, { uid: "UID", now: t, rnd, ai: async () => { throw new Error("Gemini 500"); } }); t += 5 * 6e4; }
assert.equal(gonderilen.length, 0, "Gemini hatasında gönderim yok"); assert.ok(Dh.gonderimler.every((g) => g.atlandi));
// saatlik tavan (gerçek mod, mock ig — internet yok)
const D2 = OC.bosDurum(); D2.ayar = { ...OC.VARSAYILAN, oran: 35, saatlik: 2, gunluk_dk: 0 }; OC.oturumBaslat(D2, { dk: 60, now: T(12) }); t = T(12); seed = 7;
for (let i = 0; i < 50; i++) { await OC.tur(D2, ig, { uid: "UID", now: t, rnd, ai: mock(), yasakli: BANKA }); t += 60e3; }
assert.ok(gonderilen.every(([y]) => /^m1c\d+\/replies$/.test(y)), "yalnız yorum cevabı");
const ts = D2.gonderimler.filter((g) => !g.atlandi).map((x) => x.t); for (const x of ts) assert.ok(ts.filter((y) => y > x - 36e5 && y <= x).length <= 2, "saatlik tavan");
// hata (429) → 1 saat dur; gece modu
const D3 = OC.bosDurum(); D3.ayar.gunluk_dk = 0; OC.oturumBaslat(D3, { dk: 60, now: T(12) });
assert.equal((await OC.tur(D3, { get: async () => { throw new Error("Instagram 429"); } }, { uid: "UID", now: T(12) })).durum, "hata_durduruldu"); assert.equal(D3.durdur_kadar, T(12) + 36e5);
assert.equal((await OC.tur(D3, ig, { uid: "UID", now: T(12, 30) })).durum, "durduruldu");
const D4 = OC.bosDurum(); D4.ayar.gunluk_dk = 0; OC.oturumBaslat(D4, { dk: 60, now: T(3) }); assert.equal((await OC.tur(D4, ig, { uid: "UID", now: T(3, 1) })).durum, "sessiz");
// önizleme: hiç gönderim yok
gonderilen = []; const on = await OC.onizle({ ...ig, post: async () => { throw new Error("YASAK"); } }, { uid: "UID", ai: mock(), yasakli: BANKA, kapsam: 1, dogrula: true });
assert.ok(on.length === 10 && on.every((x) => "tur" in x && "gonder" in x)); assert.equal(gonderilen.length, 0);
assert.ok(on.some((x) => x.kim_hakli), "önizleme itiraz kararını gösterir");
// günlük toplam oturum tavanı (İstanbul gece yarısı sıfırlanır)
const G = OC.bosDurum(); assert.equal(OC.oturumBaslat(G, { dk: 60, now: T(10) }).dk, 15, "varsayılan 15 dk tavan");
assert.equal(OC.oturumBaslat(G, { dk: 5, now: T(11) }), null, "Bugünlük hak doldu");
const G2 = OC.bosDurum(); OC.oturumBaslat(G2, { dk: 15, now: T(10) }); OC.oturumDurdur(G2, T(10, 5)); assert.equal(Math.round(OC.gunlukKalanDk(G2, T(10, 5))), 10, "erken durdurma iade");
assert.equal(OC.gunlukKalanDk(G, Date.parse("2026-12-12T00:01:00+03:00")), 15, "gece yarısı sıfır");
G.ayar.gunluk_dk = 0; assert.ok(OC.oturumBaslat(G, { dk: 60, now: T(11) }).dk === 60, "sınırsız");
console.log("otocevap testleri tamam", gon.length, "kuru gönderim,", atl.length, "atlandı");
