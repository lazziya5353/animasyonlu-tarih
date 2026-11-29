// node tests/toparla.test.mjs — 🪄 soruToparla (kural tabanlı düzenle önerisi)
import assert from "node:assert/strict";
import { soruToparla } from "../dashboard/banka.mjs";
const r = soruToparla({ harf: "A", soru: "1960 Askerî Darbesi'nde radyodan darbe bildirgesini okuyan kişi kimdir?", cevap: "Alparslan Türkeş", alt: "27 Mayıs 1960 - Albay - " });
assert.equal(r.oneri.alt, "27 Mayıs 1960 · Albay"); assert.equal(r.oneri.cevap, "ALPARSLAN TÜRKEŞ"); assert.equal(r.oneri.harf, "A");
assert.equal(r.oneri.kisa, "ALPARSLAN TÜRKEŞ"); assert.ok(r.oneri.soru.includes("1960") && r.oneri.soru.endsWith("?"));
assert.equal(r.toparli.soru, "1960 Askerî Darbesi'nde radyodan darbe bildirgesini okuyan kişi kimdir?");
assert.ok(r.kisaltildi && r.oneri.soru === "1960 Askerî Darbesi'nde radyodan darbe bildirgesini okuyan kimdir?" && r.sure.sonra < r.sure.once, JSON.stringify(r));
// boşluk / noktalama / büyük harf / soru işareti
const b = soruToparla({ harf: "i", soru: "  istanbul'u   fetheden padişah kimdir  ", cevap: " II. Mehmet ", alt: "| 1453 ,, " });
assert.equal(b.oneri.soru, "İstanbul'u fetheden padişah kimdir?"); assert.equal(b.oneri.alt, "1453");
assert.equal(b.oneri.cevap, "II. MEHMET"); assert.ok(soruToparla({ harf: "M", soru: "Fatih hangi sultandır?", cevap: "2. Mehmet" }).uyarilar.some((u) => u.includes("harfle başlamıyor")));
const c = soruToparla({ harf: "B", soru: "Osmanlı'nın ilk başkenti hangisidir ?", cevap: "Söğüt" });
assert.equal(c.oneri.harf, "S"); assert.ok(c.uyarilar[0].includes("B → S")); assert.equal(c.oneri.soru, "Osmanlı'nın ilk başkenti hangisidir?");
const d = soruToparla({ harf: "K", soru: "TARİHTE ÜNLÜ KANUNİ'NİN EŞİ (HÜRREM) KİMDİR ADI NEDİR?", cevap: "x" }); assert.ok(d.uyarilar.some((u) => u.includes("BÜYÜK")));
const e = soruToparla({ harf: "K", soru: "Tarihte ünlü Mohaç Meydan Muharebesi'ni (1526, Macaristan seferi) kazanan Osmanlı padişahının adı nedir?", cevap: "Kanuni" });
assert.ok(e.kisaltildi && !e.oneri.soru.includes("(") && e.oneri.alt.includes("1526") && e.oneri.soru.endsWith("padişahının adı nedir?") && !/tarihte|ünlü/i.test(e.oneri.soru), JSON.stringify(e));
assert.equal(soruToparla({ harf: "a", soru: "Kim?", cevap: "Atatürk" }).uyarilar.includes("Soru çok kısa (<15 karakter)"), true);
assert.equal(soruToparla({ harf: "T", soru: "Osmanlı Devleti'nin kurulduğu yerin tarihte bilinen ünlü bir kalesinin adı nedir uzun uzun?", cevap: "x" }).oneri.soru.includes("ünlü"), false);
assert.equal(soruToparla({ harf: "S", soru: "Türklerin İslamiyet'i kabulünden sonra kurduğu ilk büyük devletin başkenti hangisidir?", cevap: "Semerkant" }).oneri.soru.endsWith("başkenti hangisi?"), true);
console.log("toparla testleri ✓");
// id çakışması: yedekteki id'ler yeni id olarak verilmez
import { bankayaEkle } from "../dashboard/banka.mjs";
const ek = bankayaEkle({ sorular: [{ id: "t0005", sayfa: "tarih", harf: "A", soru: "a", cevap: "A" }] }, [{ harf: "B", soru: "Bambaşka bir soru metni?", cevap: "Bursa" }], "tarih", [], { haric: ["t0006", "t0007"] });
assert.equal(ek.banka.sorular.at(-1).id, "t0008");
