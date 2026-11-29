// node tests/iletisim.test.mjs — soru önerisi tekrar kontrolü, gönderen adı, otomatik açıklama (gerçek banka)
import fs from "node:fs";
import assert from "node:assert/strict";
import * as BK from "../dashboard/banka.mjs";
const B = JSON.parse(fs.readFileSync(new URL("../data/soru_bankasi.json", import.meta.url)));
const Y = JSON.parse(fs.readFileSync(new URL("../data/soru_bankasi_yedek.json", import.meta.url)));
// gönderen
assert.equal(BK.gonderenNorm("@Kaan.Tarih"), "@kaan.tarih");
assert.equal(BK.gonderenNorm("kaan_34"), "@kaan_34");
assert.equal(BK.gonderenNorm("https://www.instagram.com/Mert.Y/"), "@mert.y");
assert.equal(BK.gonderenNorm("Ahmet Yılmaz"), "Ahmet Yılmaz");
assert.equal(BK.gonderenNorm("<b>x</b>"), "@x");
assert.equal(BK.gonderenNorm("   "), "");
// tekrar: bankadaki bir soru birebir → banka; yedekteki → yedek; yayınlanmış quiz → quiz; önceki öneri → oneri; yeni → null
const b0 = B.sorular[5], y0 = Y.sorular[7];
const V = { banka: B, yedek: Y, eski: [{ q: "Malazgirt Savaşı hangi yıl yapıldı?", a: "1071", harf: "", kaynak: "her-harfe-tarih-3" }, { q: "Kanuni'nin babası kimdir?", a: "YAVUZ SULTAN SELİM", harf: "Y", kaynak: "her-harfe-tarih-4" }] };
assert.equal(BK.oneriTekrar({ harf: b0.harf, soru: b0.soru, cevap: b0.cevap }, V)?.tur, "banka");
assert.match(BK.oneriTekrar({ harf: y0.harf, soru: y0.soru, cevap: y0.cevap }, V)?.kaynak || "", /banka/);
assert.equal(BK.oneriTekrar({ harf: "Y", soru: "Kanuni Sultan Süleyman'ın babası kimdir?", cevap: "Yavuz Sultan Selim" }, { ...V, banka: null, yedek: null })?.tur, "quiz");
const yeni = { harf: "Q", soru: "Uydurma bir soru: Kuzgunların Zümrüt Kalesi'ni kim kurdu acaba?", cevap: "Qwertyuiop Han" };
assert.equal(BK.oneriTekrar(yeni, V), null, "yeni öneri temiz");
assert.equal(BK.oneriTekrar(yeni, { ...V, oneriler: [{ kod: "ABC234", ...yeni, durum: "inceleniyor" }] })?.tur, "oneri");
assert.equal(BK.oneriTekrar(yeni, { ...V, oneriler: [{ kod: "ABC234", ...yeni, durum: "reddedildi" }] }), null, "reddedilen sayılmaz");
// açıklama
// rıza: eski kayıt (rızasız) anonim; rıza veya yönetici onayı varsa gösterilir
assert.equal(BK.soranGoster({ gonderen: "@eski" }), "anonim"); assert.equal(BK.soranGoster({ gonderen: "@x", riza: { verildi: true } }), "@x");
assert.equal(BK.soranGoster({ gonderen: "@y", riza_override: true }), "@y"); assert.equal(BK.soranGoster({ gonderen: "anonim", riza: { verildi: true } }), "anonim");
const a = BK.aciklamaYap({ tema: "tarih", n: 22, nZor: 3, bolum: "9. BÖLÜM", kanca: "{n} SORU · KAÇINI BİLECEKSİN?", soranlar: ["@a", "anonim", "@B", "@a"] });
console.log(a);
assert.ok(a.startsWith("9. BÖLÜM · 22 SORU · KAÇINI BİLECEKSİN?"));
assert.match(a, /22 soru, 3 ZOR soru/);
assert.match(a, /Soru önerenler: @a, @b \(Sen de iletisim linkinden soru öner\)/);
assert.match(a, /animasyonlu-tarih\.netlify\.app\/iletisim/);
assert.ok(!/anonim/.test(a));
const a2 = BK.aciklamaYap({ tema: "spor", n: 10, bolum: "2. BÖLÜM" });
assert.ok(!/Soru önerenler/.test(a2) && !/ZOR/.test(a2) && /spor/.test(a2) && /10 SORU · KAÇINI/.test(a2));
console.log("iletisim.test: tamam");
