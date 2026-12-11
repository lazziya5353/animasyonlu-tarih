// Oto-cevap: YALNIZ kendi Instagram medyamızdaki yorumlara, sıkı limitlerle kısa cevap (zamanlayıcı her çalıştığında en fazla 1).
// Başka hesapların gönderilerine asla yorum yapmaz: medya listesi yalnız `${IG_UID}/media`'dan gelir ve gönderim yalnız `${yorum_id}/replies`.
// Durum/ayar Netlify Blobs: store "ayar", anahtar "oto_cevap". Varsayılan KAPALI.
import crypto from "node:crypto";

export const VARSAYILAN = { acik: false, oran: 25, saatlik: 15, gunluk: 120, bekleme_min: 2, bekleme_max: 10 };
export const KALIPLAR = [
  "çok teşekkürler 🙏", "sağ ol, iyi ki varsın 🙌", "yorumun için teşekkürler 😊", "helal olsun 👏", "eline sağlık, sağ ol 🙏",
  "desteğin için çok sağ ol 💪", "teşekkürler kral 🙌", "bir sonraki bölümde görüşürüz 👀", "çok sevindik, sağ ol 😊",
  "takipte kal, devamı geliyor 🔥", "güzel yorum, teşekkürler 🙏", "iyi ki buradasın 🙌",
];
const sinir = (v, a, b, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, Math.round(n))) : d; };
export function ayarTemizle(a = {}) {
  const o = { ...VARSAYILAN, ...a };
  const r = { acik: o.acik === true, oran: sinir(o.oran, 20, 35, 25), saatlik: sinir(o.saatlik, 1, 15, 15), gunluk: sinir(o.gunluk, 1, 120, 120),
    bekleme_min: sinir(o.bekleme_min, 2, 10, 2), bekleme_max: sinir(o.bekleme_max, 2, 10, 10) };
  if (r.bekleme_max < r.bekleme_min) r.bekleme_max = r.bekleme_min;
  return r;
}
export const bosDurum = () => ({ ayar: { ...VARSAYILAN }, gorulen: [], kuyruk: [], gonderimler: [], son_gonderim: 0, sonraki_izin: 0, durdur_kadar: 0, son_kalip: -1, son_hata: "" });
export function istSaat(now) { return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", hourCycle: "h23" }).format(new Date(now))); }
export const sessizMi = (now) => { const h = istSaat(now); return h >= 2 && h < 8; };
export function kalipSec(son, rnd = Math.random) { let i = Math.floor(rnd() * KALIPLAR.length); if (i === son) i = (i + 1) % KALIPLAR.length; return i; }

// Token çözme (api.mjs ile aynı şema; token asla loglanmaz/döndürülmez)
const igKey = () => crypto.createHash("sha256").update("ig-token-v1|" + (process.env.PANEL_SIFRE || "").trim()).digest();
export function igCoz(s) { const [iv, tag, e] = s.split(".").map((x) => Buffer.from(x, "base64")); const d = crypto.createDecipheriv("aes-256-gcm", igKey(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(e), d.final()]).toString("utf8"); }

// Tek tur. ig = { get(yol, p), post(yol, p) }; kuru=true ise gönderim yapılmaz (yalnız günlüğe "kuru" yazılır).
export async function tur(D, ig, { now = Date.now(), rnd = Math.random, kuru = false, uid } = {}) {
  D.ayar = ayarTemizle(D.ayar); const A = D.ayar;
  if (!A.acik) return { durum: "kapali" };
  if (now < (D.durdur_kadar || 0)) return { durum: "durduruldu" };
  if (sessizMi(now)) return { durum: "sessiz" };
  try {
    const ben = (await ig.get(uid, { fields: "id,username" })).username;
    const medya = ((await ig.get(`${uid}/media`, { fields: "id,comments_count", limit: 10 })).data || []);
    const gor = new Set(D.gorulen);
    for (const m of medya) {
      if (!(m.comments_count > 0)) continue;
      const c = await ig.get(`${m.id}/comments`, { fields: "id,username,timestamp,replies{username}", limit: 50 });
      for (const y of c.data || []) {
        if (!y.id || gor.has(y.id)) continue; gor.add(y.id); D.gorulen.push(y.id);
        if (!y.username || y.username === ben) continue;                       // kendi yorumumuz
        if ((y.replies?.data || []).some((r) => r.username === ben)) continue;  // zaten cevaplanmış
        if (rnd() * 100 < A.oran) D.kuyruk.push({ id: y.id, medya: m.id, kullanici: y.username });
      }
    }
    D.gorulen = D.gorulen.slice(-3000); D.kuyruk = D.kuyruk.slice(-200);
    if (now < (D.sonraki_izin || 0) || !D.kuyruk.length) return { durum: "bekliyor", kuyruk: D.kuyruk.length };
    const son = D.gonderimler.filter((g) => !g.kuru).map((g) => g.t);
    if (son.filter((t) => now - t < 36e5).length >= A.saatlik) return { durum: "saatlik_tavan" };
    if (son.filter((t) => now - t < 864e5).length >= A.gunluk) return { durum: "gunluk_tavan" };
    const it = D.kuyruk.shift(), k = kalipSec(D.son_kalip, rnd), mesaj = KALIPLAR[k];
    if (D.gonderimler.some((g) => g.id === it.id && !g.kuru)) return { durum: "tekrar_atlandi" };
    if (!kuru) await ig.post(`${it.id}/replies`, { message: mesaj });
    D.son_kalip = k; D.son_gonderim = now;
    D.sonraki_izin = now + (A.bekleme_min + rnd() * (A.bekleme_max - A.bekleme_min)) * 6e4;
    D.gonderimler.push({ id: it.id, kullanici: it.kullanici, mesaj, t: now, ...(kuru ? { kuru: true } : {}) });
    D.gonderimler = D.gonderimler.slice(-300); D.son_hata = "";
    return { durum: kuru ? "kuru_gonderim" : "gonderildi", mesaj };
  } catch (e) {
    D.durdur_kadar = now + 36e5; D.son_hata = String(e.message || e).slice(0, 200);
    return { durum: "hata_durduruldu", hata: D.son_hata };
  }
}
