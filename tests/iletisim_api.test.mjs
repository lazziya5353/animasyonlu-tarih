// node tests/iletisim_api.test.mjs — /api iletisim_* uçları yerel Blobs sunucusuyla (GitHub çağrıları sahte: banka okunamaz → yine de çalışmalı)
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { BlobsServer } from "@netlify/blobs/server";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "blobs-")), port = 8971;
const srv = new BlobsServer({ directory: dir, port, token: "t" }); await srv.start();
process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ siteID: "s", token: "t", edgeURL: `http://localhost:${port}`, uncachedEdgeURL: `http://localhost:${port}` })).toString("base64");
process.env.PANEL_SIFRE = "test-sifre"; process.env.GITHUB_TOKEN = "x";
const B = JSON.parse(fs.readFileSync(new URL("../data/soru_bankasi.json", import.meta.url)));
const gf = globalThis.fetch;
const yazilan = {};
globalThis.fetch = (u, o) => { const s = String(u);
  if (s.includes("api.github.com") && o?.method === "PUT") { const b = JSON.parse(o.body); yazilan[s.split("/contents/")[1]] = Buffer.from(b.content, "base64").toString(); return Promise.resolve(new Response("{}", { status: 200 })); }
  if (s.includes("/dispatches")) return Promise.resolve(new Response(null, { status: 204 }));
  if (s.includes("api.github.com")) { if (s.endsWith("data/soru_bankasi.json")) return Promise.resolve(new Response(JSON.stringify(B), { status: 200 })); return Promise.resolve(new Response("[]", { status: s.includes("/contents/") ? 404 : 200 })); }
  return gf(u, o); };
const { default: api } = await import("../dashboard/netlify/functions/api.mjs");
const crypto = await import("node:crypto"); const TOK_EXP = Date.now() + 864e5, TOK = `v2.${TOK_EXP}.` + crypto.createHmac("sha256", "test-sifre").update("animasyonlu-tarih-panel|v2|" + TOK_EXP).digest("hex");
const cagir = async (body, ip = "1.2.3.4", tok) => { const r = await api(new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json", "x-nf-client-connection-ip": ip, ...(tok ? { "x-panel-token": tok } : {}) }, body: JSON.stringify(body) })); return [r.status, await r.json()]; };
let [s, j] = await cagir({ action: "iletisim_gonder", tur: "mesaj", mesaj: "selam", sure_ms: 500 }); assert.equal(s, 400, "çok hızlı");
[s, j] = await cagir({ action: "iletisim_gonder", tur: "mesaj", mesaj: "selam", sure_ms: 5000, web_sitesi: "spam" }); assert.equal(s, 400, "bal küpü");
[s, j] = await cagir({ action: "iletisim_gonder", tur: "soru", soru: "<script>x</script>Fatih'in babası kimdir acaba?", cevap: "Uydurmahan Qwe", alt: "<b>not</b>", gonderen: "@Kaan.T", sure_ms: 5000 }, "7.7.7.7"); assert.equal(s, 400, "isim var, rıza yok → red"); assert.match(j.hata, /izin/);
[s, j] = await cagir({ action: "iletisim_gonder", tur: "soru", soru: "<script>x</script>Fatih'in babası kimdir acaba?", cevap: "Uydurmahan Qwe", alt: "<b>not</b>", gonderen: "@Kaan.T", riza: true, sure_ms: 5000 });
assert.equal(s, 200, JSON.stringify(j)); assert.match(j.kod, /^[A-HJKMNP-Z2-9]{6}$/); assert.equal(j.durum, "inceleniyor"); const kodS = j.kod;
const b0 = B.sorular[3];
[s, j] = await cagir({ action: "iletisim_gonder", tur: "soru", soru: b0.soru, cevap: b0.cevap, anonim: true, gonderen: "@gizli", sure_ms: 5000 }); assert.equal(j.durum, "daha_once_sorulmus", "bankada var"); const kodT = j.kod;
[s, j] = await cagir({ action: "iletisim_gonder", tur: "reklam", firma: "Acme", mesaj: "reklam teklifi", telefon: "0555 111 22 33", instagram: "acme", sure_ms: 5000 }); const kodR = j.kod;
[s, j] = await cagir({ action: "iletisim_gonder", tur: "mesaj", mesaj: "beşinci", sure_ms: 5000 }); assert.equal(s, 200);
[s, j] = await cagir({ action: "iletisim_gonder", tur: "mesaj", isim: "Ali", mesaj: "beşinci 2", sure_ms: 5000 }); assert.equal(s, 200);
[s, j] = await cagir({ action: "iletisim_gonder", tur: "mesaj", mesaj: "fazla", sure_ms: 5000 }); assert.equal(s, 429, "saatte 5");
[s, j] = await cagir({ action: "iletisim_gonder", tur: "mesaj", mesaj: "başka ip", sure_ms: 5000 }, "9.9.9.9"); assert.equal(s, 200);
// takip: telefon ve ip asla dönmez, HTML temizlenir
[s, j] = await cagir({ action: "iletisim_takip", kodlar: [kodS, kodT, kodR, "ZZZZZZ"] }); assert.equal(s, 200);
const ts = JSON.stringify(j); assert.ok(!ts.includes("0555") && !ts.includes('"ip"') && !ts.includes("telefon") && !ts.includes("<"), ts);
const S0 = j.liste.find((x) => x.kod === kodS); assert.equal(S0.gonderen, "@kaan.t"); assert.equal(S0.harf, "U"); assert.equal(j.liste.find((x) => x.kod === kodT).gonderen, "anonim"); assert.deepEqual(j.bulunamayan, ["ZZZZZZ"]);
// admin: girişsiz reddedilir
[s, j] = await cagir({ action: "iletisim_liste", tur: "mesaj" }); assert.equal(s, 401);
[s, j] = await cagir({ action: "iletisim_sayac" }, "1.1.1.1", TOK); assert.equal(j.mesaj_yeni + j.reklam_yeni, 4); assert.equal(j.oneri_yeni, 1); assert.equal(j.toplam, 5); assert.equal(j.oneri_bekleyen, 1);
// detay penceresi: goruldu → öneri rozeti düşer, mesaj okundu olur; geçmiş tutulur
[s, j] = await cagir({ action: "iletisim_guncelle", kod: kodS, is: "goruldu" }, "1.1.1.1", TOK); assert.ok(j.kayit.goruldu); assert.equal(j.kayit.durum, "inceleniyor"); assert.equal(j.kayit.gecmis.at(-1).olay, "goruldu");
[s, j] = await cagir({ action: "iletisim_guncelle", kod: kodR, is: "goruldu" }, "1.1.1.1", TOK); assert.equal(j.kayit.durum, "okundu");
[s, j] = await cagir({ action: "iletisim_sayac" }, "1.1.1.1", TOK); assert.equal(j.oneri_yeni, 0); assert.equal(j.oneri_bekleyen, 1); assert.equal(j.reklam_yeni, 0); assert.equal(j.toplam, 3);
[s, j] = await cagir({ action: "iletisim_liste", tur: "soru" }, "1.1.1.1", TOK); { const R = j.liste.find((x) => x.kod === kodS).riza; assert.equal(R.verildi, true); assert.equal(R.metin, "Kullanıcı adımın/ismimin videoda ve açıklamada 'Soran' olarak gösterilmesine izin veriyorum."); assert.ok(R.zaman && R.ip_hash); assert.ok(!j.liste.find((x) => x.kod === kodT).riza, "anonimde rıza yok"); }
[s, j] = await cagir({ action: "iletisim_liste", tur: "mesaj" }, "1.1.1.1", TOK); assert.ok(j.liste.find((x) => x.kod === kodR).telefon.includes("0555"), "admin telefonu görür");
[s, j] = await cagir({ action: "iletisim_guncelle", kod: kodR, is: "cevap", cevap: "Teşekkürler, dönüş yapacağız." }, "1.1.1.1", TOK); assert.equal(j.kayit.durum, "cevaplandi"); assert.equal(j.kayit.gecmis.at(-1).metin, "Teşekkürler, dönüş yapacağız.");
[s, j] = await cagir({ action: "iletisim_guncelle", kod: kodS, is: "reddet", not: "Bilgi doğrulanamadı" }, "1.1.1.1", TOK); assert.equal(j.kayit.durum, "reddedildi");
[s, j] = await cagir({ action: "iletisim_takip", kod: kodR }); assert.equal(j.liste[0].cevap_admin, "Teşekkürler, dönüş yapacağız.");
[s, j] = await cagir({ action: "iletisim_takip", kod: kodS }); assert.equal(j.liste[0].not, "Bilgi doğrulanamadı");
[s, j] = await cagir({ action: "oneri_liste" }, "1.1.1.1", TOK); assert.equal(j.liste.length, 0);
// Hızlı Stüdyo: soran + açıklama + bölüm kapakla aynı
const Q = [["A", "Ankara hangi yıl başkent oldu?", "ANKARA"], ["B", "Bursa'yı fetheden kimdir?", "BURSA"], ["C", "Cumhuriyet hangi yıl ilan edildi?", "CUMHURİYET"], ["D", "Divan nedir?", "DİVAN"]].map(([harf, soru, cevap], i) => ({ harf, soru, cevap, alt: "", zor: i === 0, soran: i === 1 ? "@Kaan.T" : i === 2 ? "anonim" : undefined }));
[s, j] = await cagir({ action: "studyo_olustur", tema: "tarih", ses: "ahmet", sorular: Q, kapak: { baslik: "", kanca: "{n} SORU · KAÇINI BİLECEKSİN?", bolum: "7. BÖLÜM" } }, "1.1.1.1", TOK);
assert.equal(s, 200, JSON.stringify(j)); const SC = JSON.parse(yazilan[`projects/${j.slug}/script.json`]);
assert.equal(SC.sahneler[3].soran, "@kaan.t"); assert.ok(!SC.sahneler[5].soran, "anonim yazılmaz");
assert.equal(SC.kapak.bolum, "7. BÖLÜM", "kullanıcının yazdığı bölüm değişmez"); assert.ok(SC.aciklama.startsWith("7. BÖLÜM · 4 SORU"), SC.aciklama); assert.match(SC.aciklama, /1 ZOR/); assert.match(SC.aciklama, /harfi sorusu: @kaan\.t/);
[s, j] = await cagir({ action: "studyo_olustur", tema: "tarih", ses: "ahmet", sorular: Q }, "1.1.1.1", TOK); const SC2 = JSON.parse(yazilan[`projects/${j.slug}/script.json`]); assert.equal(SC2.bolum_no, 1); assert.ok(SC2.aciklama.startsWith("1. BÖLÜM"));
[s, j] = await cagir({ action: "studyo_olustur", tema: "tarih", ses: "ahmet", sorular: Q, kapak: { baslik: "B", kanca: "Bunu bilen yok", bolum: "Özel Bölüm" } }, "1.1.1.1", TOK); { const S3 = JSON.parse(yazilan[`projects/${j.slug}/script.json`]); assert.equal(S3.kapak.bolum, "Özel Bölüm"); assert.equal(S3.aciklama.split("\n")[0], "ÖZEL BÖLÜM · BUNU BILEN YOK".replace("BILEN", "BİLEN")); }
[s, j] = await cagir({ action: "studyo_olustur", tema: "tarih", ses: "ahmet", sorular: Q, kapak: { baslik: "B", kanca: "K", bolum: "" } }, "1.1.1.1", TOK); { const n = j.slug.split("-").pop(), S4 = JSON.parse(yazilan[`projects/${j.slug}/script.json`]); assert.equal(S4.kapak.bolum, "", "boş → bölüm yazılmaz"); void n; assert.ok(S4.aciklama.startsWith("K") && !S4.aciklama.includes("BÖLÜM")); }
console.log(SC.aciklama);
// güvenlik: eski sabit anahtar ve süresi geçmiş anahtar reddedilir, ../ proje adı reddedilir, takip sorgusu sınırlı
{ const eski = crypto.createHmac("sha256", "test-sifre").update("animasyonlu-tarih-panel").digest("hex");
  let [s2] = await cagir({ action: "iletisim_liste" }, "1.1.1.1", eski); assert.equal(s2, 401, "eski sabit anahtar");
  const ex = Date.now() - 1000; [s2] = await cagir({ action: "iletisim_liste" }, "1.1.1.1", `v2.${ex}.` + crypto.createHmac("sha256", "test-sifre").update("animasyonlu-tarih-panel|v2|" + ex).digest("hex")); assert.equal(s2, 401, "süresi geçmiş");
  [s2] = await cagir({ action: "project", slug: "../../etc" }, "1.1.1.1", TOK); assert.equal(s2, 400, "yol kaçışı");
  let son; for (let k = 0; k < 7; k++) [son] = await cagir({ action: "iletisim_takip", kodlar: Array(20).fill("ABCDEF") }, "9.9.9.9"); assert.equal(son, 429, "takip sınırı");
  [s2] = await cagir({ action: "login", sifre: "yanlis" }, "8.8.8.8"); assert.equal(s2, 401); }
await srv.stop(); console.log("iletisim_api.test: tamam");
process.exit(0);
