// Tek seferlik: Excel'den çıkarılmış satırları (JSON) data/soru_bankasi.json'a ekler; yayınlanmış quizleri "kullanildi" sayar.
// Kullanım: node scripts/banka_ice_aktar.mjs satirlar.json [tarih|spor] [supheli.json]
import fs from "node:fs";
import { bankayaEkle } from "../dashboard/banka.mjs";
const [, , girdi, sayfa = "tarih", suph] = process.argv;
const YAYINDA = (process.env.YAYINDA || "").split(/\s+/).filter(Boolean);
const eski = [];
for (const slug of YAYINDA) {
  const f = `projects/${slug}/script.json`; if (!fs.existsSync(f)) continue; const d = JSON.parse(fs.readFileSync(f, "utf8"));
  if (Array.isArray(d.sorular)) for (const q of d.sorular) eski.push({ q: q.soru || "", a: q.cevap ?? (Array.isArray(q.secenekler) ? q.secenekler[q.dogru] : ""), kaynak: slug });
  else if (Array.isArray(d.sahneler)) { const L = d.sahneler.map((x) => String(x.lines?.[0] || "").trim()); for (let i = 0; i < L.length - 1; i++) { const m = L[i].match(/^([A-ZÇĞİÖŞÜ]) harfi\.\s*(.+)$/); if (m) eski.push({ q: m[2], a: L[i + 1].replace(/[.]+$/, ""), harf: m[1], kaynak: slug }); } }
}
const yol = "data/soru_bankasi.json", banka = fs.existsSync(yol) ? JSON.parse(fs.readFileSync(yol, "utf8")) : null;
const R = JSON.parse(fs.readFileSync(girdi, "utf8"));
const { banka: B, ozet } = bankayaEkle(banka, R, sayfa, eski, { birebirAtla: false });
if (suph) { const S = JSON.parse(fs.readFileSync(suph, "utf8")); for (const x of B.sorular) { const n = S[x.cevap]; if (n) { x.supheli = true; x.notlar = [x.notlar, n].filter(Boolean).join("; "); } } }
fs.writeFileSync(yol, JSON.stringify(B, null, 0).replace(/\},\{/g, "},\n{"));
console.log(JSON.stringify(ozet), "eski", eski.length);
