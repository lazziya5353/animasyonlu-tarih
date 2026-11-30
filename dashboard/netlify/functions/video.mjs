// 🎬 iPhone Safari için video akışı: GitHub release dosyası application/octet-stream + yönlendirmeyle geldiği için iOS oynatmıyor.
// Bu uç yalnız BU reponun release'lerindeki "video.mp4" dosyalarını video/mp4 + Range (206) desteğiyle aktarır (açık proxy değil).
// Kullanım: /api/video?tag=video-<slug>  ya da  /api/video?id=<asset id>   (&indir=Dosya_Adi.mp4 → indirme)
const GH = "https://api.github.com";
const REPO = process.env.GITHUB_REPO || "lazziya5353/animasyonlu-tarih";
const PARCA = 4 * 1024 * 1024; // tek yanıtta en çok 4 MB (Netlify akış sınırının altında; tarayıcı kalanını yeniden ister)
const ONBELLEK = new Map(); // anahtar → { id, son } (asset kimliği) / "u:"+id → { url, son } (imzalı adres)

const ghH = (accept) => ({ authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept, "x-github-api-version": "2022-11-28" });
const hata = (m, s) => new Response(m, { status: s, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

async function assetBul(q) {
  const tag = q.get("tag"), id = q.get("id");
  const k = tag ? "t:" + tag : "i:" + id, c = ONBELLEK.get(k);
  if (c && c.son > Date.now()) return c.id;
  let as = null;
  if (tag) {
    if (!/^[A-Za-z0-9._-]{1,100}$/.test(tag)) return null;
    const r = await fetch(`${GH}/repos/${REPO}/releases/tags/${encodeURIComponent(tag)}`, { headers: ghH("application/vnd.github+json") });
    if (!r.ok) return null; as = ((await r.json()).assets || []).find((x) => x.name === "video.mp4");
  } else {
    if (!/^\d{1,15}$/.test(id || "")) return null;
    const r = await fetch(`${GH}/repos/${REPO}/releases/assets/${id}`, { headers: ghH("application/vnd.github+json") });
    if (!r.ok) return null; as = await r.json(); if (as?.name !== "video.mp4") return null;
  }
  if (!as?.id) return null;
  ONBELLEK.set(k, { id: as.id, son: Date.now() + 10 * 60e3 }); return as.id;
}
async function imzaliUrl(id, yenile) {
  const c = ONBELLEK.get("u:" + id); if (!yenile && c && c.son > Date.now()) return c.url;
  const r = await fetch(`${GH}/repos/${REPO}/releases/assets/${id}`, { headers: ghH("application/octet-stream"), redirect: "manual" });
  const url = r.headers.get("location"); if (!url) return null;
  ONBELLEK.set("u:" + id, { url, son: Date.now() + 3 * 60e3 }); return url;
}
// "bytes=a-b" / "bytes=a-" / "bytes=-n" → GitHub'a gidecek (en çok PARCA büyüklüğünde) aralık
export function araligiKes(range) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(range || "").trim()); if (!m || (m[1] === "" && m[2] === "")) return null;
  if (m[1] === "") return `bytes=-${Math.min(Number(m[2]), PARCA)}`;
  const a = Number(m[1]), b = m[2] === "" ? a + PARCA - 1 : Math.min(Number(m[2]), a + PARCA - 1);
  return b < a ? null : `bytes=${a}-${b}`;
}

export default async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") return hata("GET gerekli", 405);
  if (!process.env.GITHUB_TOKEN) return hata("Sunucu ayarı eksik", 500);
  const q = new URL(req.url).searchParams;
  const id = await assetBul(q).catch(() => null); if (!id) return hata("Video bulunamadı", 404);
  const indir = /^[A-Za-z0-9_.-]{1,80}\.mp4$/.test(q.get("indir") || "") ? q.get("indir") : "";
  const rng = req.headers.get("range"), istek = rng ? araligiKes(rng) : `bytes=0-${PARCA - 1}`;
  if (rng && !istek) return new Response(null, { status: 416, headers: { "accept-ranges": "bytes" } });
  const al = async (yenile) => { const u = await imzaliUrl(id, yenile); return u ? fetch(u, { headers: { range: indir && !rng ? "bytes=0-" : istek } }) : null; };
  let r = await al(false).catch(() => null);
  if (!r || r.status === 403 || r.status === 400) r = await al(true).catch(() => null); // imza süresi dolmuşsa yenile
  if (!r) return hata("GitHub'a ulaşılamadı", 502);
  if (r.status === 416) return new Response(null, { status: 416, headers: { "accept-ranges": "bytes", "content-range": r.headers.get("content-range") || "bytes */*" } });
  if (!r.ok) return hata(`GitHub ${r.status}`, 502);
  const H = { "content-type": "video/mp4", "accept-ranges": "bytes", "cache-control": "private, max-age=300", "x-content-type-options": "nosniff" };
  if (r.headers.get("content-length")) H["content-length"] = r.headers.get("content-length");
  if (indir) H["content-disposition"] = `attachment; filename="${indir}"`;
  let durum = r.status;
  if (r.status === 206 && r.headers.get("content-range")) {
    H["content-range"] = r.headers.get("content-range");
    // Range'siz ilk istek (ör. masaüstü): tamamı tek parçaysa 200 ver; değilse 206 ile parça gönderilir, oynatıcı devamını ister
    if (indir && !rng) { durum = 200; delete H["content-range"]; }
    else if (!rng) { const m = /\/(\d+)$/.exec(H["content-range"]); if (m && Number(H["content-length"]) === Number(m[1])) { durum = 200; delete H["content-range"]; } }
  }
  return new Response(req.method === "HEAD" ? null : r.body, { status: durum, headers: H });
};
export const config = { path: "/api/video" };
