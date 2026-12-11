// Oto-cevap ortamı (Netlify): Blobs durumu, Instagram istemcisi, Gemini, soru bankası cevapları. Zamanlayıcı, arka plan oturumu ve api.mjs ortak kullanır.
import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";
import * as OC from "./otocevap.mjs";
const REPO = process.env.GITHUB_REPO || "lazziya5353/animasyonlu-tarih";
export const durumStore = () => getStore({ name: "ayar", consistency: "strong" });
export async function durumOku() { return { ...OC.bosDurum(), ...((await durumStore().get("oto_cevap", { type: "json" }).catch(() => null)) || {}) }; }
export const durumYaz = (D) => durumStore().setJSON("oto_cevap", D);
// Arka plan fonksiyonu tetikleme imzası (PANEL_SIFRE'den; dışarıdan oturum başlatılamaz)
export const bgImza = (id) => crypto.createHmac("sha256", "oc-bg|" + (process.env.PANEL_SIFRE || "").trim()).update(String(id)).digest("hex");
export async function bgTetikle(id, taban) {
  const url = (taban || process.env.URL || "").replace(/\/$/, "") + "/.netlify/functions/otocevap-background";
  await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, imza: bgImza(id) }) }).catch(() => {});
}
// ListModels sonucu 1 gün Blobs'ta (anahtarın kısa özetiyle; anahtar saklanmaz)
export const modelOnb = () => ({ oku: () => durumStore().get("gemini_modeller", { type: "json" }), yaz: (v) => durumStore().setJSON("gemini_modeller", v) });
export async function aiHazirla() {
  let key = null; try { const enc = await durumStore().get("gemini_anahtar"); if (enc) key = OC.igCoz(enc); } catch {}
  key = key || process.env.GEMINI_API_KEY || null;
  return OC.geminiAi(key, { modeller: () => OC.modelListesi(key, { onb: modelOnb() }) });
}
let bankaOnb = null;
export async function yasakliYukle() {
  if (bankaOnb && Date.now() - bankaOnb.t < 6e5) return bankaOnb.v;
  let v = [];
  try { const r = await fetch(`https://api.github.com/repos/${REPO}/contents/data/soru_bankasi.json`, { headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: "application/vnd.github.raw" }, signal: AbortSignal.timeout(8000) });
    if (r.ok) v = OC.bankaCevaplari(await r.json()); } catch {}
  bankaOnb = { t: Date.now(), v }; return v;
}
export async function igHazirla() {
  const enc = await getStore({ name: "ig", consistency: "strong" }).get("tok").catch(() => null);
  let tok = null; try { tok = enc && OC.igCoz(enc); } catch {}
  if (!tok) return { hata: "token_yok" };
  const uid = process.env.IG_USER_ID || "17841480918392807"; let host = null;
  for (const h of ["graph.instagram.com", "graph.facebook.com"]) { const r = await fetch(`https://${h}/v25.0/${uid}?fields=id`, { headers: { Authorization: `Bearer ${tok}` } }).catch(() => null); if (r?.ok) { host = h; break; } }
  if (!host) return { hata: "Instagram anahtarı geçersiz" };
  const cagir = async (method, yol, p) => {
    const get = method === "GET";
    const r = await fetch(`https://${host}/v25.0/${yol}${get ? "?" + new URLSearchParams(p) : ""}`, { method, headers: { Authorization: `Bearer ${tok}`, ...(get ? {} : { "content-type": "application/x-www-form-urlencoded" }) }, body: get ? undefined : new URLSearchParams(p) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`Instagram ${r.status}: ${j.error?.message || ""}`.slice(0, 180)); return j;
  };
  return { uid, ig: { get: (y, p) => cagir("GET", y, p), post: (y, p) => cagir("POST", y, p) } };
}
// Tek tur (oturum aktif değilse Instagram'a hiç dokunmaz)
export async function otoCevapTuru(opts = {}) {
  const D = await durumOku();
  if (!OC.oturumAktif(D)) { if (D.oturum) { OC.oturumDurdur(D); await durumYaz(D); } return { durum: "kapali" }; }
  const I = await igHazirla();
  if (I.hata) { D.durdur_kadar = Date.now() + 36e5; D.son_hata = I.hata; await durumYaz(D); return { durum: "hata_durduruldu" }; }
  const sonuc = await OC.tur(D, I.ig, { uid: I.uid, ai: await aiHazirla(), yasakli: await yasakliYukle(), ...opts });
  // tur sırasında panelden durdurulduysa onu ezme
  const S = await durumOku(); if (!S.oturum || S.oturum.id !== D.oturum?.id) { D.oturum = S.oturum; D.kuyruk = []; }
  await durumYaz(D); return sonuc;
}
