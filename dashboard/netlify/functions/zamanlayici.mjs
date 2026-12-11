// Zamanlayıcı (Netlify zamanlanmış fonksiyon, ücretsiz): 10 dakikada bir planlanan Instagram paylaşımlarına bakar,
// zamanı gelenler için Yayıncı ajanını GitHub'da başlatır. GitHub Actions dakikası harcamadan bekler.
import { getStore } from "@netlify/blobs";
import * as OC from "../../otocevap.mjs";
const REPO = process.env.GITHUB_REPO || "lazziya5353/animasyonlu-tarih";
const GH = "https://api.github.com";
const PATH = "data/yayin_kuyrugu.json";

const gh = (path, opts = {}) => fetch(GH + path, {
  ...opts,
  headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", ...(opts.headers || {}) },
});

// Oto-cevap (varsayılan kapalı; yalnız kendi medyamızdaki yorumlar, turda en fazla 1 cevap). Hata olursa paylaşım kısmını etkilemez.
export async function otoCevapTuru(opts = {}) {
  const st = getStore({ name: "ayar", consistency: "strong" });
  const D = { ...OC.bosDurum(), ...((await st.get("oto_cevap", { type: "json" }).catch(() => null)) || {}) };
  if (!D.ayar?.acik) return { durum: "kapali" };   // kapalıyken Instagram'a hiç dokunma
  const enc = await getStore({ name: "ig", consistency: "strong" }).get("tok").catch(() => null);
  let tok = null; try { tok = enc && OC.igCoz(enc); } catch {}
  if (!tok) return { durum: "token_yok" };
  const uid = process.env.IG_USER_ID || "17841480918392807"; let host = null;
  for (const h of ["graph.instagram.com", "graph.facebook.com"]) { const r = await fetch(`https://${h}/v25.0/${uid}?fields=id`, { headers: { Authorization: `Bearer ${tok}` } }).catch(() => null); if (r?.ok) { host = h; break; } }
  if (!host) { D.durdur_kadar = Date.now() + 36e5; D.son_hata = "Instagram anahtarı geçersiz"; await st.setJSON("oto_cevap", D); return { durum: "hata_durduruldu" }; }
  const cagir = async (method, yol, p) => {
    const get = method === "GET";
    const r = await fetch(`https://${host}/v25.0/${yol}${get ? "?" + new URLSearchParams(p) : ""}`, { method, headers: { Authorization: `Bearer ${tok}`, ...(get ? {} : { "content-type": "application/x-www-form-urlencoded" }) }, body: get ? undefined : new URLSearchParams(p) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`Instagram ${r.status}: ${j.error?.message || ""}`.slice(0, 180)); return j;
  };
  const sonuc = await OC.tur(D, { get: (y, p) => cagir("GET", y, p), post: (y, p) => cagir("POST", y, p) }, { uid, ...opts });
  await st.setJSON("oto_cevap", D); return sonuc;
}

export default async () => {
  let oc = ""; try { oc = " · oto-cevap: " + (await otoCevapTuru()).durum; } catch (e) { oc = " · oto-cevap hata"; }
  if (!process.env.GITHUB_TOKEN) return new Response("GITHUB_TOKEN yok" + oc);
  const r = await gh(`/repos/${REPO}/contents/${PATH}`);
  if (!r.ok) return new Response("kuyruk yok" + oc);
  const meta = await r.json();
  const q = JSON.parse(Buffer.from(meta.content, "base64").toString("utf8"));
  const now = Date.now(); let n = 0;
  // Instagram API sınırı: 24 saatte en fazla 25 paylaşım (güvenli tarafta 24)
  let son24 = (q.isler || []).filter((x) => ["gonderildi", "tamam"].includes(x.durum) && now - new Date(x.guncelleme || x.zaman).getTime() < 864e5).length;
  for (const it of q.isler || []) {
    if (it.durum !== "bekliyor" || new Date(it.zaman).getTime() > now) continue;   // yalnız panelden planlanmış işler (durum=bekliyor)
    if (son24 >= 24) { it.mesaj = "24 saatlik paylaşım sınırı dolu, sırada bekliyor"; n++; continue; }
    const d = await gh(`/repos/${REPO}/actions/workflows/yayinci.yml/dispatches`, { method: "POST", body: JSON.stringify({ ref: "main", inputs: { slug: it.slug || "", kuyruk: it.id } }) });
    if (d.ok) son24++;
    it.durum = d.ok ? "gonderildi" : "hata"; it.mesaj = d.ok ? "Yayıncı başlatıldı" : `Başlatılamadı (${d.status})`; it.guncelleme = new Date().toISOString(); n++;
  }
  if (n) {
    await gh(`/repos/${REPO}/contents/${PATH}`, { method: "PUT", body: JSON.stringify({ message: `Zamanlayıcı: ${n} paylaşım başlatıldı`, content: Buffer.from(JSON.stringify(q, null, 1)).toString("base64"), sha: meta.sha }) });
  }
  return new Response(`${n} iş başlatıldı` + oc);
};

export const config = { schedule: "*/10 * * * *" };
