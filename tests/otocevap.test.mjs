// node tests/otocevap.test.mjs — Oto-cevap: kapalıyken hiçbir şey, örnekleme, bekleme, tavanlar, sessiz saat, tekrar yok, hata→1 saat dur (kuru, gerçek gönderim yok)
import assert from "node:assert/strict";
import * as OC from "../dashboard/otocevap.mjs";
assert.ok(OC.KALIPLAR.length >= 10 && new Set(OC.KALIPLAR).size === OC.KALIPLAR.length);
assert.deepEqual(OC.ayarTemizle({ oran: 90, saatlik: 50, gunluk: 999, bekleme_min: 0, bekleme_max: 99, acik: "evet" }), { acik: false, oran: 35, saatlik: 15, gunluk: 120, bekleme_min: 2, bekleme_max: 10 });
for (let i = 0; i < 200; i++) assert.notEqual(OC.kalipSec(3, () => 3.5 / OC.KALIPLAR.length), 3);
const T = (h) => Date.parse(`2026-12-11T${String(h).padStart(2, "0")}:00:00+03:00`);
assert.ok(OC.sessizMi(T(2)) && OC.sessizMi(T(7)) && !OC.sessizMi(T(8)) && !OC.sessizMi(T(1)));
let gonderilen = [], cagri = 0;
const yorumlar = Array.from({ length: 40 }, (_, i) => ({ id: "c" + i, username: i === 0 ? "ben" : "u" + i, replies: i === 1 ? { data: [{ username: "ben" }] } : undefined }));
const ig = { get: async (y) => { cagri++; if (y === "UID") return { username: "ben" }; if (y === "UID/media") return { data: [{ id: "m1", comments_count: 40 }] }; return { data: yorumlar }; },
  post: async (y, p) => { gonderilen.push([y, p.message]); return { id: "r" }; } };
const D = OC.bosDurum();
assert.equal((await OC.tur(D, ig, { uid: "UID", now: T(12) })).durum, "kapali"); assert.equal(cagri, 0, "kapalıyken IG'ye dokunma");
D.ayar.acik = true;
assert.equal((await OC.tur(D, ig, { uid: "UID", now: T(3) })).durum, "sessiz"); assert.equal(cagri, 0);
let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
let t = T(12), sonuclar = [];
for (let i = 0; i < 30; i++) { sonuclar.push((await OC.tur(D, ig, { uid: "UID", now: t, rnd, kuru: true })).durum); t += 10 * 6e4; }
assert.equal(gonderilen.length, 0, "kuru modda gerçek gönderim yok");
const g = D.gonderimler; assert.ok(g.length >= 4 && g.length <= 16, "~%25 örnekleme: " + g.length);
assert.ok(!g.some((x) => x.id === "c0" || x.id === "c1"), "kendi/cevaplanmış yorum yok"); assert.equal(new Set(g.map((x) => x.id)).size, g.length, "aynı yoruma tekrar yok");
for (let i = 1; i < g.length; i++) { assert.notEqual(g[i].mesaj, g[i - 1].mesaj); assert.ok(g[i].t - g[i - 1].t >= 2 * 6e4); }
// gerçek mod + tavan
const D2 = { ...OC.bosDurum(), ayar: { ...OC.VARSAYILAN, acik: true, oran: 35, saatlik: 2 } }; t = T(12); seed = 7;
for (let i = 0; i < 12; i++) { await OC.tur(D2, ig, { uid: "UID", now: t, rnd }); t += 60e3 * 11; }
assert.ok(gonderilen.every(([y]) => /^c\d+\/replies$/.test(y)), "yalnız yorum cevabı");
const ts = D2.gonderimler.map((x) => x.t); for (const x of ts) assert.ok(ts.filter((y) => y > x - 36e5 && y <= x).length <= 2, "saatlik tavan");
// hata → 1 saat dur
const D3 = { ...OC.bosDurum(), ayar: { ...OC.VARSAYILAN, acik: true } };
const r3 = await OC.tur(D3, { get: async () => { throw new Error("Instagram 429"); } }, { uid: "UID", now: T(12) });
assert.equal(r3.durum, "hata_durduruldu"); assert.equal(D3.durdur_kadar, T(12) + 36e5);
assert.equal((await OC.tur(D3, ig, { uid: "UID", now: T(12) + 30 * 6e4 })).durum, "durduruldu");
assert.ok(!OC.KALIPLAR.some((k) => /cevap(ı|i)\s|doğru cevap/i.test(k)), "quiz cevabı yok");
console.log("otocevap testleri tamam", g.length, "kuru gönderim");
