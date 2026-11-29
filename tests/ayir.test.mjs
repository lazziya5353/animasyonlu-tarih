// node tests/ayir.test.mjs — Hızlı Stüdyo metin çözücü (metinAyir / metinDuzelt)
import assert from "node:assert/strict";
import { metinAyir, metinDuzelt, kartAyir } from "../dashboard/banka.mjs";
const ornek = `V — Aşk ve güzellikle ilişkilendirilen gezegen hangisidir?
Cevap: Venüs

Y - Doğum anındaki gökyüzü haritasına ne denir?
Cevabı: Yıldız haritası
Alt bilgi: Doğum haritası

Z) Zodyak kuşağında kaç burç vardır?
→ On iki

2. N: Balık burcunun modern yöneticisi hangisidir? = Neptün
[18:48, 29.11.2026] Esra Abla Astrolog: H İkizler, Terazi ve Kova hangi element grubundadır? Hava
Tamam abla görüşürüz
A. Koç burcunun elementi nedir? C: Ateş`;
const { sorular: S, anlasilmayan: U } = metinAyir(ornek);
const by = Object.fromEntries(S.map((q) => [q.harf, q]));
assert.equal(by.V.cevap, "Venüs"); assert.ok(by.V.soru.startsWith("Aşk"));
assert.equal(by.Y.cevap, "Yıldız haritası"); assert.equal(by.Y.alt, "Doğum haritası"); assert.equal(by.A.cevap, "Ateş");
assert.equal(by.Z.cevap, "On iki"); // harf Z kalır; Düzelt O yapar
assert.equal(by.N.cevap, "Neptün");
assert.equal(by.H.cevap, "Hava"); assert.equal(by.H.soru, "İkizler, Terazi ve Kova hangi element grubundadır?");
assert.equal(U.length, 1, JSON.stringify(U)); assert.equal(U[0].no, 13);
// eski formatlar
const e = metinAyir(`A - Ankara'nın başkent olduğu yıl? - ANKARA - 13 Ekim 1923
B | Soru metni | BURSA | alt bilgi
C - Soru: Kupayı kaldıran kaleci kim?Cevap: Claudio Taffarel
D\tDoğu Roma başkenti?\tKONSTANTİNOPOLİS`).sorular;
assert.deepEqual(e.map((q) => [q.harf, q.cevap]), [["A", "ANKARA"], ["B", "BURSA"], ["C", "Claudio Taffarel"], ["D", "KONSTANTİNOPOLİS"]]);
assert.equal(e[0].alt, "13 Ekim 1923"); assert.equal(e[2].soru, "Kupayı kaldıran kaleci kim?");
// Düzelt: sıra, tekrar, anlaşılmayan
const d = metinDuzelt(ornek + "\nV | Venüs'ün diğer adı? | VENÜS");
const sat = d.metin.split("\n");
assert.equal(d.n, 6); assert.equal(d.fazla.length, 1); assert.equal(d.anlasilmayan.length, 1);
assert.equal(sat[0].split(" | ")[0], "A"); assert.ok(sat[1].startsWith("H | İkizler"));
assert.ok(sat.indexOf("V | Aşk ve güzellikle ilişkilendirilen gezegen hangisidir? | VENÜS") > 0, d.metin);
assert.ok(sat.some((s) => s.startsWith("# fazla V")) && sat.at(-1).startsWith("# ?"));
assert.deepEqual(metinDuzelt(d.metin).metin, d.metin); // kararlı
assert.equal(metinAyir(d.metin).anlasilmayan.length, 0);
// kart formatları
assert.equal(metinDuzelt("• Su 100 derecede kaynar - doğru - deniz seviyesinde", "dogru_yanlis").metin, "Su 100 derecede kaynar | DOĞRU | deniz seviyesinde");
assert.equal(kartAyir('"Hayat kısa" | Hipokrat | Seneca | not', "soz_kimin").sorular[0].yanlis, "Seneca");
console.log("ayir.test OK");
