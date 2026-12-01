// node tests/cengel.test.mjs — 🧩 Çengel Bulmaca yerleşimi: bağlılık, çakışma yok, Türkçe harfler, tohumla belirlilik, satırlar
import assert from "node:assert/strict";
import * as C from "../dashboard/cengel.mjs";

const BURC = ["KOÇ", "BOĞA", "İKİZLER", "YENGEÇ", "ASLAN", "BAŞAK", "TERAZİ", "AKREP", "YAY", "OĞLAK", "KOVA", "BALIK"];
const Q = BURC.map((c, i) => ({ soru: `${i + 1}. burç ipucu`, cevap: c }));

function kontrol(Y) {
  const G = new Map();
  for (const k of Y.kelimeler) [...k.w].forEach((ch, i) => {
    const r = k.dir === "v" ? k.r + i : k.r, c = k.dir === "v" ? k.c : k.c + i, key = r + "," + c;
    assert.ok(!G.has(key) || G.get(key) === ch, `çakışma ${key}: ${G.get(key)} / ${ch}`); G.set(key, ch);
    assert.equal(Y.hucre[r][c], ch);
  });
  // kelime başı/sonu boş, hücre sayısı tutarlı
  let n = 0; for (const row of Y.hucre) for (const x of row) if (x) n++; assert.equal(n, G.size);
  for (const k of Y.kelimeler) { const L = [...k.w].length, dr = k.dir === "v" ? 1 : 0, dc = 1 - dr;
    assert.ok(!Y.hucre[k.r - dr]?.[k.c - dc], "önce boş olmalı"); assert.ok(!Y.hucre[k.r + dr * L]?.[k.c + dc * L], "sonra boş olmalı"); }
  assert.ok(C.bagliMi(Y), "bağlı değil");
  assert.ok(Y.w <= C.SINIR.w && Y.h <= C.SINIR.h);
}

const Y = C.yerlestir(Q.map((q, i) => ({ id: i, cevap: q.cevap })), { tohum: C.TOHUM });
console.log(`12 burç: ${Y.kelimeler.length} yerleşti, ${Y.yok.length} yok, ${Y.w}x${Y.h}, kesişme ${Y.kes}`);
Y.hucre.forEach((r) => console.log(r.map((x) => x || "·").join(" ")));
kontrol(Y);
assert.ok(Y.kelimeler.length >= 11, "en az 11 burç yerleşmeli");
for (const y of Y.yok) assert.ok(y.neden);
// Türkçe harfler ayrı: I ≠ İ, S ≠ Ş, O ≠ Ö
const T = C.yerlestir([{ id: 0, cevap: "SIR" }, { id: 1, cevap: "ŞİŞE" }], { tohum: 1 });
assert.equal(T.yok.length, 2); assert.match(T.yok[0].neden, /ortak harfi yok/);
assert.equal(C.izgaraKelime("ılgaz dağı"), "ILGAZDAĞI"); assert.equal(C.izgaraKelime("istanbul"), "İSTANBUL");
// belirlilik
assert.deepEqual(C.yerlestir(Q.map((q, i) => ({ id: i, cevap: q.cevap })), { tohum: C.TOHUM }), Y);
// yineleme / kısa cevap
const D = C.yerlestir([{ id: 0, cevap: "KOVA" }, { id: 1, cevap: "kova" }, { id: 2, cevap: "A" }, { id: 3, cevap: "AKREP" }]);
assert.deepEqual(D.yok.map((x) => x.id).sort(), [1, 2]);
// numaralama: satır sırası, aynı hücreden başlayan aynı numara
for (let i = 1; i < Y.kelimeler.length; i++) assert.ok(Y.kelimeler[i].no >= Y.kelimeler[i - 1].no);
// düzen + satırlar
const { sira } = C.duzen(Q); assert.equal(sira.length, Y.kelimeler.length);
assert.equal(C.soruSatir({ no: 1, dir: "h", ipucu: "Ateş grubunun ilk burcu" }), "Bir, soldan sağa: Ateş grubunun ilk burcu.");
assert.equal(C.soruSatir({ no: 12, dir: "v", ipucu: "Hangi burç?" }), "On iki, aşağı: Hangi burç?");
assert.equal(C.sayiYazi(20), "yirmi");
// rastgele listeler: kurallar hep tutar
for (let s = 1; s <= 15; s++) kontrol(C.yerlestir(["TARİH", "OSMANLI", "FATİH", "İSTANBUL", "KANUNİ", "LALE", "SULTAN", "ORHAN", "MURAT", "SELİM", "TOPKAPI", "ÇANAKKALE"].map((c, i) => ({ id: i, cevap: c })), { tohum: s }));
console.log("cengel testleri tamam");
