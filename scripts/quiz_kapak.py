"""Harf quiz kapagi (Kapak_Her_Harfe stili). Kullanim: quiz_kapak.py script.json kapak.jpg [--bolum N] [--format harf-bul]
script.json "kapak" (Hizli Studyo Kapak karti; panel onizlemesi dashboard/onizleme.mjs kapakCiz ile AYNI kurallar):
  {"baslik": "HER HARFE BİR TARİH SORUSU", "kanca": "22 SORU · KAÇINI BİLECEKSİN?", "bolum": "6. BÖLÜM" | "",
   "renk": "#e8c478", "halka": true, "arka_plan": "parsomen"}
"kapak" yoksa eski kapak (baslik + N SORU + KAÇINI BİLECEKSİN?) cizilir."""
import argparse, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harf_quiz
from harf_quiz import base, ring, up, F, CX, WHITE
from PIL import Image, ImageDraw, ImageFilter

def bol2(t):
    """Kelimeleri iki satira dengeli bol (panelle ayni): en uzun satiri en kisa yapan ilk bolme."""
    w = t.split()
    if len(w) < 2 or len(t) <= 9: return [t]
    k = min(range(1, len(w)), key=lambda i: max(len(" ".join(w[:i])), len(" ".join(w[i:]))))
    return [" ".join(w[:k]), " ".join(w[k:])]

def sigdir(d, t, ad, s, mw, smin=36):
    while s > smin and d.textlength(t, font=F(ad, s)) > mw: s -= 2
    return F(ad, s)

def hex2rgb(h, vars):  # vars = varsayilan
    try: h = h.lstrip("#"); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4)) if len(h) == 6 else vars
    except Exception: return vars

def kapak(script, out, bolum=None):
    SJ = json.load(open(script)); S = [" ".join(x["lines"]) for x in SJ["sahneler"]]
    n = (len(S) - 2)//2; letters = [S[1+2*k].split(" harfi.", 1)[0].strip() for k in range(n)]
    harf_quiz.tema_uygula(SJ.get("tema"), SJ.get("hesap")); GOLD = harf_quiz.GOLD
    nz = sum(1 for k in range(n) if SJ["sahneler"][1+2*k].get("zorluk") == "zor")
    K = SJ.get("kapak") if isinstance(SJ.get("kapak"), dict) else None
    if K:
        GOLD = harf_quiz.GOLD = hex2rgb(str(K.get("renk") or ""), GOLD)
        tema = SJ.get("tema") or "tarih"; apl = K.get("arka_plan", SJ.get("arka_plan")) or ("burc" if tema == "astro" else None)
        bg = harf_quiz.ozel_arka_plan(script, SJ, pay=1.0) if apl == "ozel" else harf_quiz.arka_plan_ciz(apl) if apl in harf_quiz.ARKA_PLANLAR.get(tema, []) else None
        im = base(bg, baslik=False); d = ImageDraw.Draw(im)
        if K.get("halka", True): ring(d, letters, set(range(n)), None)
    else:
        im = base(harf_quiz.arka_plan_ciz("burc") if SJ.get("tema") == "astro" else None); d = ImageDraw.Draw(im); ring(d, letters, set(range(n)), None)
    g = Image.new("L", im.size, 0); ImageDraw.Draw(g).ellipse((CX-330, 1060-330, CX+330, 1060+330), fill=110)
    g = g.filter(ImageFilter.GaussianBlur(120)); im = Image.composite(Image.new(im.mode, im.size, harf_quiz.TEMA["kapak_isik"]), im, g); d = ImageDraw.Draw(im)
    if K:
        bas = up(str(K.get("baslik") or f"HER HARFE BİR {harf_quiz.TEMA['baslik']}")).split(); l1, l2 = (" ".join(bas[:-2]), " ".join(bas[-2:])) if len(bas) >= 3 else ("", " ".join(bas))
        if l1:
            f = sigdir(d, l1, "Montserrat-900", 44, 900); ws = [d.textlength(ch, font=f) for ch in l1]; x = CX - (sum(ws) + 9*(len(l1)-1))/2
            for ch, w in zip(l1, ws): d.text((x, 235), ch, font=f, fill=WHITE, anchor="ls"); x += w + 9
        d.text((CX, 340), l2, font=sigdir(d, l2, "Cinzel-700", 92, 1000), fill=GOLD, anchor="ms")
        bl = up(str(K.get("bolum") or "").strip())
        if bl: d.text((CX, 880), bl, font=F("Montserrat-900", 28), fill=(225, 210, 190), anchor="ms")
        kan = up(str(K.get("kanca") or "{n} SORU · KAÇINI BİLECEKSİN?").replace("{n}", str(n)))
        parca = kan.split(" · ", 1); kucuk, buyuk = (parca[0], parca[1]) if len(parca) == 2 else ("", kan)
        if kucuk: d.text((CX, 945), kucuk, font=sigdir(d, kucuk, "Montserrat-900", 40, 640), fill=WHITE, anchor="ms")
        L = bol2(buyuk)
        if len(L) == 1: d.text((CX, 1120), L[0], font=sigdir(d, L[0], "Cinzel-700", 104, 660), fill=GOLD, anchor="ms")
        else:
            d.text((CX, 1075), L[0], font=sigdir(d, L[0], "Cinzel-700", 104, 660), fill=GOLD, anchor="ms")
            d.text((CX, 1180), L[1], font=sigdir(d, L[1], "Cinzel-700", 88, 640), fill=GOLD, anchor="ms")
    else:
        bolum = bolum or SJ.get("bolum_no")  # Hizli Studyo: aciklamadaki bolum numarasiyla ayni
        if bolum: d.text((CX, 880), f"{bolum}. BÖLÜM", font=F("Montserrat-900", 28), fill=(225, 210, 190), anchor="ms")
        d.text((CX, 945), f"{n} SORU", font=F("Montserrat-900", 40), fill=WHITE, anchor="ms")
        d.text((CX, 1075), "KAÇINI", font=F("Cinzel-700", 104), fill=GOLD, anchor="ms")
        d.text((CX, 1180), "BİLECEKSİN?", font=F("Cinzel-700", 80), fill=GOLD, anchor="ms")
    if nz:  # quiz 3+: zor soru sayisi, kirmizi hap
        zf = F("Montserrat-900", 32); zt = f"{nz} ZOR SORU"; w = d.textlength(zt, font=zf) + 44
        d.rounded_rectangle((CX - w/2, 1215, CX + w/2, 1267), 26, fill=(196, 48, 40), outline=GOLD, width=2)
        d.text((CX, 1242), zt, font=zf, fill=(250, 235, 210), anchor="mm")
    im.convert("RGB").save(out, quality=93)

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("script"); ap.add_argument("out"); ap.add_argument("--bolum", type=int)
    ap.add_argument("--format", default="", help="harf-bul = 'HARFLERDEN BUL' kapagi (script.json format alani da secer)")
    a = ap.parse_args()
    if json.load(open(a.script)).get("format") in ("dogru_yanlis", "soz_kimin"):
        from kart_quiz import kapak as k_kapak; k_kapak(a.script, a.out)
    elif a.format == "harf-bul" or json.load(open(a.script)).get("format") == "harf-bul":
        from harf_bul import kapak as hb_kapak; hb_kapak(a.script, a.out, a.bolum)
    else: kapak(a.script, a.out, a.bolum)
