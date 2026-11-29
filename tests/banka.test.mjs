// node tests/banka.test.mjs — Soru Bankası içe aktarma + "Bankadan doldur" mantığı (gerçek 800 soru)
import fs from "node:fs";
import assert from "node:assert/strict";
import * as BK from "../dashboard/banka.mjs";
const B = JSON.parse(fs.readFileSync(new URL("../data/soru_bankasi.json", import.meta.url)));
const S = B.sorular, Y = JSON.parse(fs.readFileSync(new URL("../data/soru_bankasi_yedek.json", import.meta.url))).sorular;
assert.ok(S.length >= 400, "panel bankası ≥400 (büyür)"); assert.ok(Y.length >= 400, "yedek ≥400");
assert.equal(new Set([...S, ...Y].map((x) => x.id)).size, S.length + Y.length, "id tekil (panel + yedek)");
for (const x of S) { // yapı: kullanılmış sorular olabilir (yayınlanan quizler), ama alanlar tutarlı olmalı
  assert.ok(["kullanilmamis", "kullanildi"].includes(x.durum), `${x.id} durum`); assert.equal(typeof x.supheli, "boolean", `${x.id} supheli`);
  if (x.durum === "kullanildi") assert.ok(x.kullanildigi_quiz, `${x.id} kullanıldığı quiz`); else assert.equal(x.kullanildigi_quiz, null, `${x.id} kullanılmamış ama quiz var`);
  if (x.gonderen != null) assert.equal(typeof x.gonderen, "string");
}
for (const x of [...S, ...Y]) { assert.ok(x.soru.length <= 80, `${x.id} soru uzun`); if (x.orijinal_soru) assert.notEqual(x.orijinal_soru, x.soru); }
const ein = Y.concat(S).find((x) => x.id === "t0191"); assert.equal(ein.kisa, "EINSTEIN"); assert.equal(BK.ilkHarf(ein.kisa), "E");
for (const x of [...S, ...Y]) {
  assert.ok(BK.ABC.includes(x.harf), x.id);
  assert.equal(BK.ilkHarf(x.kisa), x.harf, `${x.id} kisa harfle başlamalı`);
  assert.ok(x.kisa.length <= 16 || x.kisa.split(" ").length <= 2, `${x.id} kisa`);
  assert.ok(["Kolay", "Orta", "Zor"].includes(x.zorluk));
}
// Türkçe harf kontrolü
assert.equal(BK.ilkHarf("ıslak"), "I"); assert.equal(BK.ilkHarf("istanbul"), "İ"); assert.equal(BK.ilkHarf("çaldıran"), "Ç");
assert.equal(BK.ogeYap({ harf: "I", soru: "x", cevap: "İNEBAHTI" }, "tarih").supheli, true, "I ≠ İ");
assert.equal(BK.ogeYap({ harf: "i", soru: "x", cevap: "İNEBAHTI" }, "tarih").supheli, false, "i → İ");
// yeniden içe aktarma: birebir tekrarlar eklenmez
const tekrar = BK.bankayaEkle(B, S.slice(0, 50).map((x) => ({ ...x, alt: x.alt })), "tarih");
assert.equal(tekrar.ozet.eklenen, 0); assert.equal(tekrar.ozet.atlanan, 50);
const yeni = BK.bankayaEkle(B, [{ harf: S[0].harf, soru: "Yepyeni bir soru metni burada mı?", cevap: S[0].cevap, alt: "", zorluk: "kolay" }], "tarih");
assert.equal(yeni.ozet.tekrar, 1, "aynı cevap → yakın tekrar"); assert.match(yeni.banka.sorular.at(-1).id, /^t\d{4}$/);
assert.equal(BK.bankayaEkle(B, [{ harf: S[0].harf, soru: "s", cevap: S[0].cevap }], "spor").ozet.tekrar, 0, "spor ayrı sayfa");
// doldur: her harfe bir, kullanılmış/şüpheli yok, en çok 4 Zor, tohumlu
let tohum = 7; const rnd = () => ((tohum = (tohum * 16807) % 2147483647) / 2147483647);
for (let k = 0; k < 30; k++) {
  const r = BK.doldur(B, { sayfa: "tarih", rnd });
  const H = r.secim.map((x) => x.harf);
  assert.equal(new Set(H).size, H.length, "harf tekrar yok");
  assert.ok(r.secim.every((x) => x.durum === "kullanilmamis" && !x.supheli));
  assert.ok(r.secim.filter((x) => x.zorluk === "Zor").length <= 4);
  assert.equal(new Set(r.secim.map((x) => BK.norm(x.cevap))).size, r.secim.length);
  if (k === 0) console.log("doldur karışık:", r.secim.length, "soru, eksik:", r.eksik.join(",") || "-", "değişen:", r.degisen, "süre:", r.sure.toFixed(0), "fazla:", r.fazla);
}
for (const d of [...new Set(S.map((x) => x.donem))]) {
  const r = BK.doldur(B, { sayfa: "tarih", donem: d, rnd });
  assert.ok(r.secim.every((x) => x.donem === d));
  console.log(`doldur ${d}:`, r.secim.length, "soru, eksik:", r.eksik.join(",") || "-", "fazla:", r.fazla, "süre:", r.sure.toFixed(0));
}
const ko = BK.doldur(B, { sayfa: "tarih", zorluk: "kolay-orta", rnd }); assert.ok(ko.secim.every((x) => x.zorluk !== "Zor"));
// sığdır: uzun sorular aynı harfin kısa sorusuyla değişir, harf düşmez
const uzun = BK.adaylar(B, { sayfa: "tarih" }); const byH = {}; uzun.forEach((x) => (!byH[x.harf] || BK.soruSure(x) > BK.soruSure(byH[x.harf])) && (byH[x.harf] = x));
const U = Object.values(byH), s0 = BK.toplamSure(U.map((x) => ({ harf: x.harf, soru: x.soru, cevap: x.kisa })), { sikis: true });
const sg = BK.sigdir(B, U, { sayfa: "tarih" });
assert.equal(sg.secim.length, U.length); assert.deepEqual(sg.secim.map((x) => x.harf), U.map((x) => x.harf)); assert.ok(sg.sure < s0 - 20);
console.log(`sığdır: ${U.length} harf, en uzunlarla ${s0.toFixed(0)} sn → ${sg.sure.toFixed(0)} sn (${sg.degisen} değişim), fazla ${sg.fazla}`);
const co = BK.doldur(B, { sayfa: "tarih", co: false, rnd }); console.log("cevap okunmazsa:", co.secim.length, "soru, süre", co.sure.toFixed(0), "fazla", co.fazla);
// 19 harf seçilirse sığmalı
const h19 = BK.ABC.split("").filter((h) => byH[h]).slice(0, 19), r19 = BK.doldur(B, { sayfa: "tarih", harfler: h19, rnd });
console.log("19 harf:", r19.secim.length, "süre", r19.sure.toFixed(0), "fazla", r19.fazla);
// değiştir
const ilk = BK.doldur(B, { sayfa: "tarih", rnd }).secim; const L = new Set(ilk.map((x) => BK.norm(x.cevap)));
const d = BK.degistir(B, ilk[0], L, { sayfa: "tarih", rnd }); assert.equal(d.harf, ilk[0].harf); assert.notEqual(d.id, ilk[0].id); assert.ok(!L.has(BK.norm(d.cevap)));
// bitti → kullanildi (idempotent)
const K = JSON.parse(JSON.stringify(B)); const ids = ilk.slice(0, 5).map((x) => x.id);
const d1 = BK.kullanildiIsaretle(K, "her-harfe-tarih-9", "tarih", ids, [{ harf: ilk[6].harf, a: ilk[6].kisa + "." }]);
assert.equal(d1.length, 6); assert.equal(BK.kullanildiIsaretle(K, "her-harfe-tarih-9", "tarih", ids, []).length, 0, "idempotent");
assert.equal(K.sorular.find((x) => x.id === ids[0]).kullanildigi_quiz, "her-harfe-tarih-9");
assert.equal(BK.kullanildiIsaretle(K, "her-harfe-spor-9", "spor", ids).length, 0, "sayfa ayrı");
// sayılar
const say = BK.sayilar(B, "tarih"); assert.equal(say.kullanilmamis + say.kullanildi + say.supheli, S.filter((x) => x.sayfa === "tarih").length);
const az = Object.entries(say.harf).sort((a, b) => a[1].kullanilmamis - b[1].kullanilmamis).slice(0, 6).map(([h, v]) => `${h}:${v.kullanilmamis}`);
console.log("sayılar:", say.kullanilmamis, "kullanılmamış,", say.kullanildi, "kullanılmış,", say.supheli, "şüpheli; en az:", az.join(" "));
console.log("TAMAM");
// soru sayısı: harfSec / doldurSayi
const h10 = BK.harfSec(B, 10, { sayfa: "tarih" });
assert.equal(h10.length, 10); assert.equal(h10[0], "A"); assert.equal(h10.at(-1), "Z");
assert.deepEqual(h10, [...h10].sort((a, b) => BK.ABC.indexOf(a) - BK.ABC.indexOf(b)), "alfabe sırası");
for (const n of [5, 12, 18]) { const r = BK.doldurSayi(B, { sayfa: "tarih", sayi: n, rnd }); assert.equal(r.secim.length, n); assert.ok(!r.fazla); }
const oto = BK.doldurSayi(B, { sayfa: "tarih", sayi: "oto", rnd }); assert.ok(!oto.fazla);
const r26 = BK.doldurSayi(B, { sayfa: "tarih", sayi: 26, rnd });
if (r26.fazla) assert.ok(r26.enFazla >= oto.secim.length - 1 && r26.enFazla < 26);
console.log("oto:", oto.secim.length, "soru, süre", oto.sure.toFixed(0), "· 26 →", r26.fazla ? `sığmaz, en fazla ${r26.enFazla}` : "sığar");
