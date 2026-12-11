// Oto-cevap süreli oturumu (Netlify background function, ≤15 dk): oturum boyunca ~1 dk'da bir tur atar.
// 15 dk'dan uzun oturumda süre dolmadan kendini zincirleme yeniden tetikler. Yalnız imzalı istekle başlar.
import * as OC from "../../otocevap.mjs";
import { durumOku, otoCevapTuru, bgImza, bgTetikle } from "../../oc_ortam.mjs";
const uyku = (ms) => new Promise((r) => setTimeout(r, ms));
export default async (req) => {
  let b = {}; try { b = await req.json(); } catch {}
  if (!b.id || b.imza !== bgImza(b.id)) return;
  const bas = Date.now(), taban = new URL(req.url).origin;
  while (Date.now() - bas < 13.5 * 6e4) {
    const D = await durumOku();
    if (!OC.oturumAktif(D) || D.oturum.id !== b.id) { await otoCevapTuru().catch(() => {}); return; } // durduruldu/bitti → kapat
    await otoCevapTuru().catch(() => {});
    await uyku(60e3);
  }
  const D = await durumOku();
  if (OC.oturumAktif(D) && D.oturum.id === b.id) await bgTetikle(b.id, taban); // zincir
};
