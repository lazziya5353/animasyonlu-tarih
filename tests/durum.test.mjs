// node tests/durum.test.mjs — Hızlı Stüdyo "Durum": güncel açıklama, ▶ dinle zamanları, kapak kaydet/yeniden oluştur, yayınlandı + bölüm, saat önerisi, takipçi filtresi, iletişim videoda durumu
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { BlobsServer } from "@netlify/blobs/server";
import * as BK from "../dashboard/banka.mjs";
const R = (p) => JSON.parse(fs.readFileSync(new URL("../" + p, import.meta.url)));
const SC = R("projects/her-harfe-tarih-10/script.json"), SEG = R("projects/her-harfe-tarih-10/segmentler.json"), KON = R("projects/her-harfe-tarih-10/kontrol.json");
// saf yardımcılar
const sc2 = structuredClone(SC); sc2.aciklama = "ESKİ METİN 7. BÖLÜM"; sc2.sahneler[13].soran = "@ali"; // G harfi
assert.match(BK.projeAciklama(sc2), /^8\. BÖLÜM · 22 SORU/); assert.match(BK.projeAciklama(sc2), /G harfi sorusu: @ali/);
assert.equal(BK.sabitYorum(BK.projeSoranlar(sc2)), "Bu bölümde soru önerenler 🙌 G harfi: @ali — Sen de bio'daki linkten soru öner!");
assert.equal(BK.sabitYorum([], 22), "Kaç tane bildin? 👇 22/22 yapan var mı?"); assert.doesNotMatch(BK.sabitYorum(BK.projeSoranlar(sc2)), /AKHUN/i, "cevap anahtarı yok");
assert.equal(BK.uyariHarf("Ç sesi cevaba benzemiyor, dinle"), "Ç"); assert.equal(BK.uyariHarf("Gemini sesi üretilemedi"), "");
const Z = BK.harfZamanlari(null, SEG, SC); assert.ok(Z.A.tahmini && Z.A.soru > 2 && Z.V.soru > Z.Ç.soru && Z.V.soru < (KON.sure || 177), JSON.stringify(Z.V));
assert.deepEqual(BK.harfZamanlari([{ harf: "Ç", soru_t: 31.2, cevap_t: 36 }], SEG).Ç, { soru: 31.2, cevap: 36 }, "times.json öncelikli");
const IG = R("data/instagram.json"), s1 = BK.enIyiSaat(IG.medya, new Date("2026-11-29T08:00:00Z"));
assert.ok(!s1.yok && /^En iyi saat: (bugün|yarın) \d\d:30 civarı$/.test(s1.metin) && s1.neden, JSON.stringify(s1));
assert.ok(BK.enIyiSaat(IG.medya.slice(0, 3)).yok, "az veri");
const rel = (n, t) => ({ tag_name: `video-her-harfe-tarih-${n}`, published_at: t, assets: [{ name: "video.mp4" }] });
const RL = [rel(3, "2026-11-01"), rel(5, "2026-11-02"), rel(6, "2026-11-03"), rel(7, "2026-11-04")];
assert.equal(BK.bolumSay(RL, "tarih"), 5); assert.equal(BK.bolumSay(RL, "tarih", "", { "her-harfe-tarih-5": "x" }), 3, "son yayınlanana kadar");
const BB = { sorular: [{ id: "t1", sayfa: "tarih", harf: "A", donem: "Osmanlı", durum: "kullanilmamis", supheli: false, cevap: "ANKARA", zorluk: "Orta" }, { id: "t2", sayfa: "tarih", harf: "B", donem: "Osmanlı", durum: "kullanilmamis", supheli: false, cevap: "BURSA", zorluk: "Orta", gonderen: "@kaan", oneri_kod: "ABC234" }] };
assert.deepEqual(BK.adaylar(BB, { donem: BK.TAKIPCI }).map((x) => x.id), ["t2"]); assert.equal(BK.adaylar(BB, {}).length, 2, "Karışık dahil");
// API (GitHub sahte)
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "blobs-")), port = 8972;
const srv = new BlobsServer({ directory: dir, port, token: "t" }); await srv.start();
process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ siteID: "s", token: "t", edgeURL: `http://localhost:${port}`, uncachedEdgeURL: `http://localhost:${port}` })).toString("base64");
process.env.PANEL_SIFRE = "test-sifre"; process.env.GITHUB_TOKEN = "x";
const yazilan = {}, disp = [], gf = globalThis.fetch, J = (o, s = 200) => Promise.resolve(new Response(JSON.stringify(o), { status: s }));
const DOSYA = { "projects/her-harfe-tarih-10/script.json": sc2, "projects/her-harfe-tarih-10/kontrol.json": KON, "projects/her-harfe-tarih-10/segmentler.json": SEG, "data/instagram.json": IG };
globalThis.fetch = (u, o) => { const s = String(u); if (!s.includes("api.github.com")) return gf(u, o);
  if (o?.method === "PUT") { const b = JSON.parse(o.body), k = s.split("/contents/")[1]; yazilan[k] = JSON.parse(Buffer.from(b.content, "base64").toString()); DOSYA[k] = yazilan[k]; return J({}); }
  if (s.includes("/dispatches")) { disp.push([s.split("/workflows/")[1].split("/")[0], JSON.parse(o.body).inputs]); return Promise.resolve(new Response(null, { status: 204 })); }
  if (s.includes("/actions/workflows/quiz.yml/runs")) return J({ workflow_runs: [{ id: 1, status: "completed", conclusion: "success", display_title: "Quiz · Her Harfe · her-harfe-tarih-10", created_at: "2026-11-28T10:00:00Z", html_url: "u" }] });
  if (s.includes("/releases/tags/video-her-harfe-tarih-10")) return J({ assets: [{ id: 9, name: "video.mp4", browser_download_url: "https://g/v.mp4" }, { id: 8, name: "kapak.jpg", browser_download_url: "https://g/k.jpg" }] });
  if (s.includes("/releases/assets/9")) return Promise.resolve(new Response(new Uint8Array([1, 2, 3]), { status: 200 }));
  if (s.includes("/releases?")) return J(RL);
  const k = s.split("/contents/")[1]; if (k && DOSYA[k]) return J(DOSYA[k]);
  if (k === "data/soru_bankasi.json") return J({ sorular: [] });
  return J(s.includes("/contents/") ? {} : [], s.includes("/contents/") ? 404 : 200); };
const { default: api } = await import("../dashboard/netlify/functions/api.mjs");
const crypto = await import("node:crypto"); const TOK_EXP = Date.now() + 864e5, TOK = `v2.${TOK_EXP}.` + crypto.createHmac("sha256", "test-sifre").update("animasyonlu-tarih-panel|v2|" + TOK_EXP).digest("hex");
const cagir = async (body) => { const r = await api(new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json", "x-panel-token": TOK }, body: JSON.stringify(body) })); return [r.status, r.headers.get("content-type")?.includes("json") ? await r.json() : new Uint8Array(await r.arrayBuffer())]; };
let [st, j] = await cagir({ action: "studyo_durum", slug: "her-harfe-tarih-10" });
assert.equal(st, 200); assert.equal(j.asama, "bitti"); assert.match(j.aciklama, /^8\. BÖLÜM/, "kayıtlı eski metin değil"); assert.doesNotMatch(j.aciklama, /ESKİ/);
assert.equal(j.kapak_ayar.bolum, "8. BÖLÜM"); assert.ok(j.zamanlar.Ç); assert.match(j.sabit_yorum, /G harfi: @ali/); assert.equal(j.yayin.yayinlandi, false);
[st, j] = await cagir({ action: "studyo_kapak_kaydet", slug: "her-harfe-tarih-10", kapak: { bolum: "9. BÖLÜM", kanca: "ZOR MOD · KAÇINI BİLECEKSİN?" } });
assert.equal(st, 200); assert.match(j.aciklama, /^9\. BÖLÜM · ZOR MOD/); assert.equal(yazilan["projects/her-harfe-tarih-10/script.json"].kapak.bolum, "9. BÖLÜM"); assert.equal(yazilan["projects/her-harfe-tarih-10/script.json"].aciklama, j.aciklama);
[st, j] = await cagir({ action: "studyo_kapak_olustur", slug: "her-harfe-tarih-10", kapak: { bolum: "8. BÖLÜM" } });
assert.equal(j.kuyrukta, true); assert.deepEqual(disp.at(-1), ["kapak.yml", { slug: "her-harfe-tarih-10" }]);
[st, j] = await cagir({ action: "studyo_yayinlandi", slug: "her-harfe-tarih-10" }); assert.equal(j.yayin.yayinlandi, true); assert.equal(DOSYA["projects/her-harfe-tarih-10/script.json"].yayinlandi, true);
[st, j] = await cagir({ action: "bolum_sirasi", tema: "tarih" }); assert.equal(st, 200); assert.equal(j.bolum, 5, "tarih-10 sürümü yok → yayınlanan sayısı tabanı");
[st, j] = await cagir({ action: "studyo_dosya", slug: "her-harfe-tarih-10", ad: "video.mp4" }); assert.deepEqual([...j], [1, 2, 3]);
[st, j] = await cagir({ action: "studyo_dosya", slug: "her-harfe-tarih-10", ad: "../x" }); assert.equal(st, 400);
[st, j] = await cagir({ action: "ig_ozet" }); assert.ok(j.saat?.metin, "saat önerisi");
await srv.stop(); console.log("durum.test: tamam", s1.metin, "·", s1.neden);
