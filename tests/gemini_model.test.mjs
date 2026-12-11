// node tests/gemini_model.test.mjs — Gemini model yedeği (mock fetch; ağ yok, anahtar yok)
import assert from "node:assert/strict";
import * as OC from "../dashboard/otocevap.mjs";
const KEY = "AIzaSahteAnahtar1234567890";
const yanit = (status, obj) => ({ ok: status < 300, status, json: async () => obj });
const cagri = [];
const fetchFn = (calisan, extra = {}) => async (url, o) => {
  cagri.push(url); assert.ok(!url.includes(KEY), "anahtar URL'de yok");
  if (url.includes("?pageSize")) return extra.liste ? yanit(200, { models: extra.liste }) : yanit(500, {});
  const m = url.match(/models\/([^:]+):/)[1];
  if (m === calisan) { const b = JSON.parse(o.body); if (!/2\.5/.test(m)) assert.ok(!b.generationConfig?.thinkingConfig); return yanit(200, { candidates: [{ content: { parts: [{ text: '{"ok":1}' }] } }] }); }
  return yanit(404, { error: { message: `models/${m} is not found for API version v1beta, key ${KEY}` } });
};
// 1) 404 → yedeğe geçer
let r = await OC.geminiIstek(KEY, { contents: [] }, { modeller: ["gemini-2.5-flash", "gemini-flash-latest"], fetchFn: fetchFn("gemini-flash-latest") });
assert.equal(r.model, "gemini-flash-latest"); assert.equal(r.atlanan[0].model, "gemini-2.5-flash"); assert.equal(r.atlanan[0].durum, 404);
assert.ok(!r.atlanan[0].msj.includes(KEY), "hata özetinde anahtar maskeli");
// 2) hepsi 404 → anlamlı hata
await assert.rejects(OC.geminiIstek(KEY, {}, { modeller: ["a", "b"], fetchFn: fetchFn("yok") }), (e) => e.durum === 404 && e.atlanan.length === 2 && /uygun model/.test(e.message));
// 3) 400 anahtar geçersiz → yedek denenmez
let n = 0; await assert.rejects(OC.geminiIstek(KEY, {}, { modeller: ["a", "b"], fetchFn: async () => { n++; return yanit(400, { error: { message: "API key not valid" } }); } }), (e) => e.durum === 400 && /key not valid/.test(e.msj)); assert.equal(n, 1);
// 4) ListModels seçimi + önbellek
const liste = [
  { name: "models/gemini-2.5-flash-preview-tts", supportedGenerationMethods: ["generateContent"] },
  { name: "models/gemini-3-flash", supportedGenerationMethods: ["generateContent"] },
  { name: "models/gemini-3-flash-lite", supportedGenerationMethods: ["generateContent"] },
  { name: "models/gemini-flash-latest", supportedGenerationMethods: ["generateContent"] },
  { name: "models/text-embedding-004", supportedGenerationMethods: ["embedContent"] },
  { name: "models/gemini-3-pro", supportedGenerationMethods: ["generateContent"] }];
assert.deepEqual(OC.modelleriSec(liste), ["gemini-flash-latest", "gemini-3-flash", "gemini-3-flash-lite"]);
let depo = null; const onb = { oku: async () => depo, yaz: async (v) => { depo = v; } };
cagri.length = 0; const L1 = await OC.modelListesi(KEY, { fetchFn: fetchFn("x", { liste }), onb });
assert.equal(L1[0], "gemini-flash-latest"); assert.ok(L1.includes("gemini-2.5-flash-lite")); assert.ok(depo && !JSON.stringify(depo).includes(KEY), "önbellekte anahtar yok");
cagri.length = 0; await OC.modelListesi(KEY, { fetchFn: fetchFn("x", { liste }), onb }); assert.equal(cagri.length, 0, "1 gün önbellekten");
await OC.modelListesi(KEY, { fetchFn: fetchFn("x", { liste }), onb, now: Date.now() + 2 * 864e5 }); assert.equal(cagri.length, 1, "süre dolunca yeniden sorgu");
assert.deepEqual(await OC.modelListesi(KEY, { fetchFn: fetchFn("x"), onb: null }), OC.METIN_MODELLER, "ListModels hata → sabit liste");
// 5) geminiAi (oto-cevap) yedekle çalışır, grounding formatı doğru
let govde = null; const ai = OC.geminiAi(KEY, { modeller: async () => ["gemini-2.5-flash", "gemini-2.5-flash-lite"], fetchFn: async (u, o) => { govde = JSON.parse(o.body); return fetchFn("gemini-2.5-flash-lite")(u, o); } });
assert.deepEqual(await ai("x"), { ok: 1 }); assert.deepEqual(await ai("y", { arama: true }), { ok: 1 }); assert.deepEqual(govde.tools, [{ google_search: {} }]);
console.log("gemini model testleri tamam");
// 6) fetch istisnası → ad + cause kodu görünür, anahtar maskeli
{ const hata = Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error("getaddrinfo ENOTFOUND x AIzaSyAAAAAAAAAAAAAAAA"), { code: "ENOTFOUND" }) });
  await assert.rejects(OC.geminiIstek(KEY, {}, { fetchFn: async () => { throw hata; } }), (e) => e.durum === 0 && /TypeError: fetch failed · cause: ENOTFOUND/.test(e.msj) && !/AIza/.test(e.msj));
  const to = Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
  await assert.rejects(OC.geminiIstek(KEY, {}, { fetchFn: async () => { throw to; } }), (e) => /^TimeoutError/.test(e.msj)); }
console.log("gemini hata özeti OK");
