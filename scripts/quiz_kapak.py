"""Harf quiz kapagi (Kapak_Her_Harfe stili). Kullanim: quiz_kapak.py script.json kapak.jpg [--bolum N] [--format harf-bul] [--baslik-olcek 1.5] [--yazi-olcek '{"bolum":1.5}']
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

def olcek_al(v, vars=1.0):
    """Kapak baslik boyutu carpani (panel: Normal/Buyuk/Cok buyuk + kaydirici %80-200). Gecersiz -> vars."""
    try: v = float(v)
    except (TypeError, ValueError): return vars
    return min(2.0, max(0.8, v)) if v == v else vars

def baslik_ciz(d, l1, l2, k, G, sp=9, ku=1.0):
    """Olcekli baslik (k/ku != 1; ikisi 1 iken eski cizimle birebir ayni kalir). Ust beyaz satir 44*k*ku, altin satir 92*k;
    sigmazsa altin satir ikiye bolunur, yine sigmazsa kuculur: genislik <= 900/960 (cerceve icinde), son satir halkanin ustunde (<= 560)."""
    def gen1(s): f = F("Montserrat-900", s); return sum(d.textlength(ch, font=f) for ch in l1) + sp*(len(l1)-1)
    s1 = int(44*k*ku/2 + 0.5)*2
    if l1:
        while s1 > 16 and gen1(s1) > 900: s1 -= 2
    s2 = int(92*k/2 + 0.5)*2
    L = bol2(l2) if len(l2.split()) >= 2 and d.textlength(l2, font=F("Cinzel-700", s2)) > 960 else [l2]
    def yer(s2):
        y1 = 191 + s1 if l1 else 235; y = y1 + 105 + 0.75*(s2 - 92) + (0.75*(s1 - 44) if l1 and ku != 1 else 0)
        return y1, [y + i*1.05*s2 for i in range(len(L))]
    while s2 > 20 and (max(d.textlength(t, font=F("Cinzel-700", s2)) for t in L) > 960 or yer(s2)[1][-1] > 560): s2 -= 2
    while l1 and s1 > 16 and yer(s2)[1][-1] > 560: s1 -= 2   # ust satir cok buyukse o da kuculur
    y1, ys = yer(s2)
    if l1:
        f = F("Montserrat-900", s1); ws = [d.textlength(ch, font=f) for ch in l1]; x = CX - (sum(ws) + sp*(len(l1)-1))/2
        for ch, w in zip(l1, ws): d.text((x, y1), ch, font=f, fill=WHITE, anchor="ls"); x += w + sp
    for t, y in zip(L, ys): d.text((CX, int(y + 0.5)), t, font=F("Cinzel-700", s2), fill=G, anchor="ms")

# Kapaktaki HER yazinin boyut carpani (panel "Yazi boyutlari": hazir + kaydirici %80-200). script.json kapak.yazi_olcek
# {"ust":1.2,"bolum":1.5,...} (yalniz != 1 olanlar), baslik icin geriye uyumlu kapak.baslik_olcek. Hepsi 1 -> eski cizim birebir.
YAZI = ("ust", "baslik", "bolum", "kucuk", "kanca", "zor", "hesap", "alt")
def olcekler(K, cli=None, baslik=None):
    K = K if isinstance(K, dict) else {}; src = K.get("yazi_olcek") if isinstance(K.get("yazi_olcek"), dict) else {}
    if isinstance(cli, str) and cli.strip():
        try: c = json.loads(cli); src = {**src, **c} if isinstance(c, dict) else src
        except ValueError: pass
    o = {k: olcek_al(src.get(k)) for k in YAZI}
    if "baslik" not in src: o["baslik"] = olcek_al(K.get("baslik_olcek"))
    if baslik is not None: o["baslik"] = olcek_al(baslik)
    return o

CAP = {"Montserrat-900": 0.72, "Cinzel-700": 0.70}
def orta_ciz(d, bl, kucuk, buyuk, nz, G, o, halka=True, krem=(225, 210, 190)):
    """Olcekli orta blok (bolum / kucuk kanca / buyuk kanca / ZOR SORU hapi), dashboard/onizleme.mjs ortaCiz ile AYNI.
    Ust uste dizilir (merkez 1063), birbirine girmez; halka varsa her satir halkanin ic dairesine (r 364) sigar, yoksa 960 px; sigmazsa kuculur."""
    E = []   # [anahtar, font, boyut, metin]
    if bl: E.append(["bolum", "Montserrat-900", 28*o["bolum"], bl])
    if kucuk: E.append(["kucuk", "Montserrat-900", 40*o["kucuk"], kucuk])
    L = bol2(buyuk)
    if len(L) == 1 and len(buyuk.split()) >= 2 and d.textlength(buyuk, font=F("Cinzel-700", int(104*o["kanca"]))) > 660: L = [buyuk.split()[0], " ".join(buyuk.split()[1:])]
    for i, t in enumerate(L): E.append(["kanca", "Cinzel-700", (104 if i == 0 else 88)*o["kanca"], t])
    if nz: E.append(["zor", "Montserrat-900", 32*o["zor"], f"{nz} ZOR SORU"])
    for e in E: e[2] = max(16, int(e[2]/2 + 0.5)*2)
    def gen(e): w = d.textlength(e[3], font=F(e[1], e[2])); return w + 44*e[2]/32 if e[0] == "zor" else w
    def yuk(e): return 52*e[2]/32 if e[0] == "zor" else CAP[e[1]]*e[2]
    def yer():
        hs = [yuk(e) for e in E]; gs = [12 + 0.4*max(E[i][2], E[i+1][2]) for i in range(len(E)-1)]
        y = 1063 - (sum(hs) + sum(gs))/2; out = []
        for i, h in enumerate(hs): out.append((y, y + h)); y += h + (gs[i] if i < len(gs) else 0)
        return out
    def mw(e, a, b):
        if not halka: return 960
        dy = max(abs(a - 1060), abs(b - 1060)); return max(0, 2*(max(0, 364**2 - dy**2))**0.5 - 40)
    for _ in range(400):
        Y = yer(); kotu = [i for i, e in enumerate(E) if gen(e) > mw(e, *Y[i]) and e[2] > 16]
        if Y and (Y[0][0] < (700 if halka else 600) or Y[-1][1] > (1420 if halka else 1500)): kotu = [i for i, e in enumerate(E) if e[2] > 16]
        if not kotu: break
        for i in kotu: E[i][2] -= 2
    for e, (a, b) in zip(E, yer()):
        f = F(e[1], e[2])
        if e[0] == "zor":
            w = gen(e); r = (b - a)/2
            d.rounded_rectangle((CX - w/2, a, CX + w/2, b), r, fill=(196, 48, 40), outline=G, width=2)
            d.text((CX, (a + b)/2), e[3], font=f, fill=(250, 235, 210), anchor="mm")
        else: d.text((CX, int(b + 0.5)), e[3], font=f, fill=krem if e[0] == "bolum" else WHITE if e[0] == "kucuk" else G, anchor="ms")

def hex2rgb(h, vars):  # vars = varsayilan
    try: h = h.lstrip("#"); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4)) if len(h) == 6 else vars
    except Exception: return vars

def kapak(script, out, bolum=None, olcek=None, yazi=None):
    SJ = json.load(open(script)); S = [" ".join(x["lines"]) for x in SJ["sahneler"]]
    n = (len(S) - 2)//2; letters = [S[1+2*k].split(" harfi.", 1)[0].strip() for k in range(n)]
    harf_quiz.tema_uygula(SJ.get("tema"), SJ.get("hesap")); GOLD = harf_quiz.GOLD
    nz = sum(1 for k in range(n) if SJ["sahneler"][1+2*k].get("zorluk") == "zor")
    K = SJ.get("kapak") if isinstance(SJ.get("kapak"), dict) else None
    if K:
        GOLD = harf_quiz.GOLD = hex2rgb(str(K.get("renk") or ""), GOLD)
        tema = SJ.get("tema") or "tarih"; apl = K.get("arka_plan", SJ.get("arka_plan")) or ("burc" if tema == "astro" else None)
        bg = harf_quiz.ozel_arka_plan(script, SJ, pay=1.0) if apl == "ozel" else harf_quiz.arka_plan_ciz(apl) if apl in harf_quiz.ARKA_PLANLAR.get(tema, []) else None
        O = olcekler(K, yazi, olcek)
        im = base(bg, baslik=False, hesap_k=O["hesap"]); d = ImageDraw.Draw(im)
        if K.get("halka", True): ring(d, letters, set(range(n)), None)
    else:
        im = base(harf_quiz.arka_plan_ciz("burc") if SJ.get("tema") == "astro" else None); d = ImageDraw.Draw(im); ring(d, letters, set(range(n)), None)
    g = Image.new("L", im.size, 0); ImageDraw.Draw(g).ellipse((CX-330, 1060-330, CX+330, 1060+330), fill=110)
    g = g.filter(ImageFilter.GaussianBlur(120)); im = Image.composite(Image.new(im.mode, im.size, harf_quiz.TEMA["kapak_isik"]), im, g); d = ImageDraw.Draw(im)
    if K:
        bas = up(str(K.get("baslik") or f"HER HARFE BİR {harf_quiz.TEMA['baslik']}")).split(); l1, l2 = (" ".join(bas[:-2]), " ".join(bas[-2:])) if len(bas) >= 3 else ("", " ".join(bas))
        k = O["baslik"]
        if k != 1.0 or O["ust"] != 1.0: baslik_ciz(d, l1, l2, k, GOLD, ku=O["ust"]); k = 0
        elif l1:
            f = sigdir(d, l1, "Montserrat-900", 44, 900); ws = [d.textlength(ch, font=f) for ch in l1]; x = CX - (sum(ws) + 9*(len(l1)-1))/2
            for ch, w in zip(l1, ws): d.text((x, 235), ch, font=f, fill=WHITE, anchor="ls"); x += w + 9
        if k == 1.0: d.text((CX, 340), l2, font=sigdir(d, l2, "Cinzel-700", 92, 1000), fill=GOLD, anchor="ms")
        bl = up(str(K.get("bolum") or "").strip())
        kan = up(str(K.get("kanca") or "{n} SORU · KAÇINI BİLECEKSİN?").replace("{n}", str(n)))
        parca = kan.split(" · ", 1); kucuk, buyuk = (parca[0], parca[1]) if len(parca) == 2 else ("", kan)
        if any(O[x] != 1.0 for x in ("bolum", "kucuk", "kanca", "zor")): orta_ciz(d, bl, kucuk, buyuk, nz, GOLD, O, K.get("halka", True)); nz = 0; bl = kucuk = ""; L = []
        else: L = bol2(buyuk)
        if bl: d.text((CX, 880), bl, font=F("Montserrat-900", 28), fill=(225, 210, 190), anchor="ms")
        if kucuk: d.text((CX, 945), kucuk, font=sigdir(d, kucuk, "Montserrat-900", 40, 640), fill=WHITE, anchor="ms")
        if not L: pass
        elif len(L) == 1: d.text((CX, 1120), L[0], font=sigdir(d, L[0], "Cinzel-700", 104, 660), fill=GOLD, anchor="ms")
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
    ap.add_argument("--baslik-olcek", default="", help="kapak baslik boyutu carpani 0.8-2.0 (bos = script.json kapak.baslik_olcek, o da yoksa 1.0)")
    ap.add_argument("--yazi-olcek", default="", help='diger yazilar JSON: {"ust":1.2,"bolum":1.5,"kucuk":1,"kanca":1,"zor":1,"hesap":1,"alt":1} (bos = script.json kapak.yazi_olcek)')
    a = ap.parse_args(); o = olcek_al(a.baslik_olcek, None) if a.baslik_olcek else None; y = a.yazi_olcek or None
    if json.load(open(a.script)).get("format") == "cengel":
        from cengel_quiz import kapak as c_kapak; c_kapak(a.script, a.out, o, y)
    elif json.load(open(a.script)).get("format") in ("dogru_yanlis", "soz_kimin"):
        from kart_quiz import kapak as k_kapak; k_kapak(a.script, a.out, o, y)
    elif a.format == "harf-bul" or json.load(open(a.script)).get("format") == "harf-bul":
        from harf_bul import kapak as hb_kapak; hb_kapak(a.script, a.out, a.bolum, olcekler(json.load(open(a.script)).get("kapak"), y, o))
    else: kapak(a.script, a.out, a.bolum, o, y)
