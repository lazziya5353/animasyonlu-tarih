#!/usr/bin/env python3
"""Harf quiz Reel renderer (soru -> 3 sn yay -> cevap akisi).
Kullanim: harf_quiz.py script.json ses.wav cikti.mp4 [--timed project.timed.json] [--kapak kapak.jpg]
script.json sahneleri: 0=intro, her harf icin (soru "X harfi. ...", cevap), son=outro.
Ses, sessizliklere (silencedetect) gore kesilip yeniden dizilir: soru sesi, 2.5 sn sessiz yay,
cevap sesi, 0.7 sn bekleme, 0.25 sn kararma; ses atempo ile hizlanir. timed.json verilirse sinirlar en yakin sessizlige oturtulur,
verilmezse sessizlikler sirayla kullanilir.
"""
import json, math, subprocess, sys, os, argparse
from PIL import Image, ImageDraw, ImageFont, ImageFilter
R = os.path.dirname(os.path.abspath(__file__)) + "/../engine/fonts/"
W, H, FPS = 1080, 1920, 30
GOLD = (232, 196, 120); WHITE = (255, 255, 255); BG = (14, 10, 7)
F = lambda n, s: ImageFont.truetype(R + n + ".ttf", s)
CX, CY, RAD, RR = 540, 1060, 440, 36
# temalar: script.json "tema" (tarih = altin, varsayilan; spor = panelin yesili). Renk/baslik/filigran buradan gelir.
TEMALAR = {"tarih": dict(vurgu=(232, 196, 120), baslik="TARİH SORUSU", hesap="@animasyon.tarih", isik=(70, 45, 22), kapak_isik=(150, 110, 60), zemin=(14, 10, 7)),
           "spor": dict(vurgu=(94, 224, 181), baslik="SPOR SORUSU", hesap="@animasyon.spor", isik=(16, 64, 46), kapak_isik=(40, 130, 95), zemin=(6, 14, 11)),
           # astro: koyu mor/indigo + altin; hesap adi panelden (script.json "hesap", varsayilan @astroloji); zemin hareketli burc carki (Astro)
           "astro": dict(vurgu=(236, 200, 120), baslik="ASTROLOJİ SORUSU", hesap="@astroloji", isik=(58, 30, 104), kapak_isik=(104, 66, 160), zemin=(12, 7, 28))}
TEMA = TEMALAR["tarih"]
def tema_uygula(ad, hesap=None):
    global GOLD, TEMA
    TEMA = TEMALAR.get(ad or "tarih", TEMALAR["tarih"]); GOLD = TEMA["vurgu"]
    if hesap: TEMA = dict(TEMA, hesap=str(hesap)[:30])  # panel "Filigran (hesap adı)", her sayfa

def baslik_font(d, t, s=92):
    """Cinzel baslik; uzun baslik (ASTROLOJİ SORUSU) 1000 px'e sigana kadar kuculur (tarih/spor zaten sigar: boyut degismez)."""
    while s > 56 and d.textlength(t, font=F("Cinzel-700", s)) > 1000: s -= 2
    return F("Cinzel-700", s)

class Astro:
    """Astroloji hareketli zemini (kodla): mor-indigo nebula gradyani + yavas donen soluk burc carki (12 glif, ince cizgiler)
    + goz kirpan yildizlar. ad: 'burc' (cark + yildiz) | 'yildizli' (yalniz yildiz + nebula). kare(t) -> RGB W x H."""
    GLIF = "♈♉♊♋♌♍♎♏♐♑♒♓"
    def __init__(self, ad="burc"):
        import numpy as np, random
        self.ad = ad; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); r = np.sqrt(((xx - CX)/W)**2 + ((yy - CY)/H)**2)
        neb = _gurultu(21, 160, 0.9) + _gurultu(22, 50, 0.25)
        a = np.array((8, 5, 20), np.float32)*(1 - np.clip(0.9 - r*1.4, 0, 1))[..., None] + np.array((40, 22, 78), np.float32)*np.clip(0.9 - r*1.4, 0, 1)[..., None]
        a = a + np.clip(neb, 0, 1)[..., None]*np.array((70, 30, 90), np.float32)*0.55 + np.clip(-neb, 0, 1)[..., None]*np.array((20, 30, 90), np.float32)*0.45
        self.zemin = Image.fromarray(np.clip(a, 0, 255).astype("uint8"), "RGB")
        rg = random.Random(7); self.yil = [(rg.uniform(0, W), rg.uniform(0, H), rg.uniform(0.8, 2.6), rg.uniform(0.6, 2.2), rg.uniform(0, 6.28)) for _ in range(170)]
        self.cark = None
        if ad == "burc":
            S = 1300; c = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(c); m = S/2; G = (236, 200, 120)
            for rr, al in ((620, 70), (560, 55), (430, 45), (180, 35)): d.ellipse((m-rr, m-rr, m+rr, m+rr), outline=G + (al,), width=2)
            gf = ImageFont.truetype(R + "DejaVuSansMono-Bold.ttf", 66)
            for k in range(12):
                a0 = math.radians(k*30); d.line((m + 430*math.cos(a0), m + 430*math.sin(a0), m + 620*math.cos(a0), m + 620*math.sin(a0)), fill=G + (50,), width=2)
                a1 = math.radians(k*30 + 15); d.text((m + 495*math.cos(a1), m + 495*math.sin(a1)), self.GLIF[k], font=gf, fill=G + (78,), anchor="mm")
                for j in range(3): b = math.radians(k*30 + 7.5*(j + 1)); d.line((m + 560*math.cos(b), m + 560*math.sin(b), m + 585*math.cos(b), m + 585*math.sin(b)), fill=G + (40,), width=2)
            for k in range(6): a0 = math.radians(k*60 + 10); d.line((m + 180*math.cos(a0), m + 180*math.sin(a0), m + 180*math.cos(a0 + 2.1), m + 180*math.sin(a0 + 2.1)), fill=G + (28,), width=1)
            self.cark = c
    def kare(self, t):
        im = self.zemin.copy()
        if self.cark is not None:
            c = self.cark.rotate(-t*2.4, resample=Image.BILINEAR); im.paste(c, (CX - c.width//2, CY - c.height//2), c)
        d = ImageDraw.Draw(im, "RGBA")
        for x, y, r, v, ph in self.yil:
            a = 0.5 + 0.5*math.sin(t*v + ph); al = int(60 + 180*a*a)
            if r > 2.0: d.line((x - r*3, y, x + r*3, y), fill=(255, 240, 210, al//3)); d.line((x, y - r*3, x, y + r*3), fill=(255, 240, 210, al//3))
            d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 246, 225, al))
        return im

def arkaplan_hazirla(yol):
    """Tematik arka plan (quiz 3+): kapla-kirp, hafif bulanik, %38 parlaklik. Metin okunur kalsin diye karartilir."""
    from PIL import ImageEnhance, ImageOps
    im = ImageOps.fit(Image.open(yol).convert("RGB"), (int(W*1.08), int(H*1.08)), Image.LANCZOS)
    return ImageEnhance.Brightness(im.filter(ImageFilter.GaussianBlur(6))).enhance(0.38)

def ozel_arka_plan(script_yolu, SJ, pay=1.04):
    """Hizli Studyo "Kendi arka planim": script.json "arka_plan": "ozel" + "karartma" (0-0.9, varsayilan 0.45) ->
    ayni klasordeki arka_plan.jpg kapla-kirp, siyah katmanla karartilir (panel onizlemesiyle ayni formul: renk*(1-karartma)).
    pay: arkaplan_kare %4 orta kirpim yaptigi icin resim 1.04 buyuk hazirlanir (kare = resmin tamami)."""
    from PIL import ImageOps
    yol = os.path.join(os.path.dirname(os.path.abspath(script_yolu)), "arka_plan.jpg")
    if not os.path.exists(yol): sys.exit(f"HATA: arka_plan 'ozel' ama resim yok: {yol}")
    k = min(0.9, max(0.0, float(SJ.get("karartma", 0.45) or 0)))
    im = ImageOps.fit(Image.open(yol).convert("RGB"), (round(W*pay), round(H*pay)), Image.LANCZOS)
    return Image.blend(im, Image.new("RGB", im.size, (0, 0, 0)), k)

def arkaplan_kare(src, t, dur, kb):
    """Cok yavas Ken Burns: sure boyunca %0 -> %8 yakinlasma (kb kapaliysa sabit orta kirpim)."""
    z = 1.0 + (0.08*min(1, t/max(dur, 1)) if kb else 0.04)
    w, h = int(src.width/z), int(src.height/z); x, y = (src.width - w)//2, (src.height - h)//2
    return src.crop((x, y, x+w, y+h)).resize((W, H), Image.BILINEAR)

# --- istege bagli gorsel ekler (script.json "arka_plan" + "efektler"); hepsi kapaliyken goruntu eskisiyle AYNI
ARKA_PLANLAR = {"tarih": ["harita", "parsomen", "osmanli", "tas"], "spor": ["varsayilan", "stadyum", "cim", "tribun", "gradyan"], "astro": ["burc", "yildizli"]}
def astro_mu(SJ):
    """Astroloji temasinda hareketli zemin adi ('burc' varsayilan, 'yildizli'); ozel resim ya da baska tema -> None."""
    if SJ.get("tema") != "astro": return None
    ad = SJ.get("arka_plan") or "burc"
    return ad if ad in ("burc", "yildizli") else None
def _gurultu(seed, olcek, guc):
    import numpy as np
    r = np.random.default_rng(seed); n = r.random((H//olcek + 2, W//olcek + 2)).astype(np.float32)
    im = Image.fromarray((n*255).astype("uint8")).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(olcek/2))
    return (np.asarray(im, np.float32)/255 - 0.5)*guc
def arka_plan_ciz(ad):
    """Prosedurel (kodla cizilen) arka planlar: gradyan/desen/gurultu, telifsiz, logo yok. Koyu tutulur, metin okunur kalir.
    None doner = temanin varsayilan zemini (tarih 'harita', spor 'varsayilan')."""
    import numpy as np
    if ad in (None, "", "harita", "varsayilan"): return None
    if ad in ("burc", "yildizli"): return Astro(ad).kare(0)   # astro: hareketli zeminin ilk karesi (kapak, statik kullanim)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    r = np.sqrt(((xx - CX)/W)**2 + ((yy - CY)/H)**2)   # merkezden uzaklik (vinyet)
    def rgb(a): return Image.fromarray(np.clip(a, 0, 255).astype("uint8"), "RGB")
    def renk(c0, c1, t): t = np.clip(t, 0, 1)[..., None]; return np.array(c0, np.float32)*(1 - t) + np.array(c1, np.float32)*t
    if ad == "parsomen":   # koyu kahve parsomen: lekeli gurultu + kenar yanigi
        t = 0.55 - r*1.1 + _gurultu(3, 90, 0.5) + _gurultu(4, 12, 0.12)
        a = renk((12, 8, 5), (62, 44, 24), t)
    elif ad == "osmanli":  # koyu zemin uzerinde soluk sekiz koseli yildiz deseni (geometrik, kodla)
        a = renk((10, 8, 6), (44, 30, 16), 0.7 - r*1.3 + _gurultu(5, 120, 0.25))
        m = Image.new("L", (W, H), 0); md = ImageDraw.Draw(m); s = 120
        for gy in range(-1, H//s + 2):
            for gx in range(-1, W//s + 2):
                x, y = gx*s + (s//2 if gy % 2 else 0), gy*s
                for rot in (0, 45):
                    pts = [(x + 34*math.cos(math.radians(rot + 90*k)), y + 34*math.sin(math.radians(rot + 90*k))) for k in range(4)]
                    md.polygon(pts, outline=255)
                md.ellipse((x-6, y-6, x+6, y+6), outline=255)
        m = np.asarray(m.filter(ImageFilter.GaussianBlur(0.8)), np.float32)/255
        a = a + m[..., None]*np.array(GOLD, np.float32)*0.16*np.clip(0.5 + r, 0, 1)[..., None]
    elif ad == "tas":      # koyu tas: iri ve ince gurultu, gri-kahve
        t = 0.45 - r*0.9 + _gurultu(6, 60, 0.45) + _gurultu(7, 6, 0.18)
        a = renk((9, 9, 9), (52, 48, 42), t)
    elif ad == "stadyum":  # tepeden yumusak projektor huzmeleri
        a = renk((3, 10, 8), (10, 40, 30), 0.6 - r*1.2)
        for lx in (140, 540, 940):
            ang = np.abs(np.arctan2(xx - lx, yy + 200)); beam = np.clip(1 - ang/0.22, 0, 1)**2*np.clip(1 - yy/H, 0, 1)
            a = a + beam[..., None]*np.array((70, 90, 80), np.float32)*0.55
            a = a + (np.exp(-((xx - lx)**2 + (yy + 30)**2)/(2*60**2)))[..., None]*120
    elif ad == "cim":      # cim saha: koyu yesil seritler + orta saha cizgisi/daire (soluk)
        band = ((yy // 160) % 2).astype(np.float32)
        a = renk((5, 22, 13), (16, 56, 34), 0.75 - r*1.3 + band*0.12 + _gurultu(8, 4, 0.08))
        m = Image.new("L", (W, H), 0); md = ImageDraw.Draw(m)
        md.line((0, CY, W, CY), fill=255, width=5); md.ellipse((CX-300, CY-300, CX+300, CY+300), outline=255, width=5)
        a = a + (np.asarray(m.filter(ImageFilter.GaussianBlur(1.5)), np.float32)/255)[..., None]*28
    elif ad == "tribun":   # tribun: alttan yukari sira sira bulanik kalabalik noktalari
        a = renk((4, 10, 8), (12, 36, 28), 0.6 - r*1.1)
        m = Image.new("L", (W, H), 0); md = ImageDraw.Draw(m); rg = __import__("random").Random(9)
        for row in range(26):
            y = 470 + row*55
            for _ in range(46): x = rg.randint(0, W); rr = rg.randint(6, 11); md.ellipse((x-rr, y-rr, x+rr, y+rr), fill=rg.randint(60, 200))
            md.line((0, y + 18, W, y + 18), fill=90, width=3)
        m = np.asarray(m.filter(ImageFilter.GaussianBlur(5)), np.float32)/255
        a = a + m[..., None]*np.array((40, 70, 58), np.float32)*np.clip(r*1.6, 0.25, 1)[..., None]
    elif ad == "gradyan":  # koyu yesil gradyan: ustten alta, merkezde hafif isik
        a = renk((2, 6, 5), (14, 52, 38), 1 - yy/H*0.6 - r*0.9)
    else: return None
    return rgb(a)

def baslik_katman():
    lay = Image.new("RGBA", (W, 470), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    def ct(y, t, f, c, sp=0):
        if sp:
            ws = [d.textlength(ch, font=f) for ch in t]; x = CX - (sum(ws) + sp*(len(t)-1))/2
            for ch, w in zip(t, ws): d.text((x, y), ch, font=f, fill=c, anchor="ls"); x += w + sp
        else: d.text((CX, y), t, font=f, fill=c, anchor="ms")
    ct(235, "HER HARFE BİR", F("Montserrat-900", 44), WHITE, 9)
    ct(340, TEMA["baslik"], baslik_font(d, TEMA["baslik"]), GOLD)
    ct(408, "kaçını bileceksin?", F("Montserrat-700", 38), (225, 210, 190))
    return lay

class Parcacik:
    """Yavas suzulen soluk isik/toz parcaciklari (arka planda, yazilarin altinda)."""
    def __init__(self, n=46):
        import random; rg = random.Random(11)
        self.p = [(rg.uniform(0, W), rg.uniform(0, H), rg.uniform(1.5, 4.5), rg.uniform(8, 22), rg.uniform(0, 6.28), rg.uniform(0.25, 0.6)) for _ in range(n)]
    def ciz(self, im, t):
        d = ImageDraw.Draw(im, "RGBA")
        for x, y, r, v, ph, al in self.p:
            yy = (y - v*t) % H; xx = x + 18*math.sin(t*0.3 + ph)
            if yy < 440 or yy > 1770: continue   # baslik ve hesap adinin ustune gelmez
            a = int(255*al*(0.55 + 0.45*math.sin(t*1.3 + ph))*0.5)
            for k, f in ((2.4, 0.25), (1, 1)): rr = r*k; d.ellipse((xx-rr, yy-rr, xx+rr, yy+rr), fill=GOLD + (int(a*f),))

def parilti(im, p):
    """Cevap acilinca ~0.6 sn: gobek etrafinda disari sacilan kivilcimlar (cevap yazisinin ALTINDA cizilir)."""
    import random; rg = random.Random(5); d = ImageDraw.Draw(im, "RGBA"); e = 1 - (1 - p)**2; a = int(255*(1 - p)**1.2)
    for k in range(34):
        ang = rg.uniform(0, 6.283); r0 = rg.uniform(120, 200); r1 = r0 + rg.uniform(90, 190); rr = r0 + (r1 - r0)*e
        x, y = CX + rr*math.cos(ang), CY + 40 + rr*math.sin(ang)*0.8; s = rg.uniform(3, 7)*(1 - 0.5*p)
        c = (GOLD if k % 3 else WHITE) + (a,)
        if k % 2: d.polygon([(x, y-s*2.2), (x+s*0.6, y), (x, y+s*2.2), (x-s*0.6, y)], fill=c); d.polygon([(x-s*2.2, y), (x, y+s*0.6), (x+s*2.2, y), (x, y-s*0.6)], fill=c)
        else: d.ellipse((x-s, y-s, x+s, y+s), fill=c)

def hesap_ciz(d, k=1.0, y=1820, hesap=None):
    """Alttaki hesap adi; k = kapak yazi boyutu carpani (1 -> eski 34 px birebir), 960 px'e sigar."""
    t = hesap or TEMA["hesap"]; s = 34 if k == 1.0 else max(16, int(34*k/2 + 0.5)*2)
    while s > 16 and d.textlength(t, font=F("Montserrat-700", s)) > 960: s -= 2
    d.text((CX, y), t, font=F("Montserrat-700", s), fill=WHITE, anchor="ms")

def base(bg=None, baslik=True, hesap_k=1.0):
    if bg is not None: im = bg.copy()
    else:
        im = Image.new("RGB", (W, H), TEMA["zemin"])
        g = Image.new("L", (W, H), 0); ImageDraw.Draw(g).ellipse((CX-620, CY-620, CX+620, CY+620), fill=255)
        g = g.filter(ImageFilter.GaussianBlur(260))
        im = Image.composite(Image.new("RGB", (W, H), TEMA["isik"]), im, g)
    d = ImageDraw.Draw(im)
    if not baslik:
        if hesap_k != 1.0: hesap_ciz(d, hesap_k); return im
        d.text((CX, 1820), TEMA["hesap"], font=F("Montserrat-700", 34), fill=WHITE, anchor="ms"); return im
    def ct(y, t, f, c, sp=0):
        if sp:
            ws = [d.textlength(ch, font=f) for ch in t]; x = CX - (sum(ws) + sp*(len(t)-1))/2
            for ch, w in zip(t, ws): d.text((x, y), ch, font=f, fill=c, anchor="ls"); x += w + sp
        else: d.text((CX, y), t, font=f, fill=c, anchor="ms")
    ct(235, "HER HARFE BİR", F("Montserrat-900", 44), WHITE, 9)
    ct(340, TEMA["baslik"], baslik_font(d, TEMA["baslik"]), GOLD)
    ct(408, "kaçını bileceksin?", F("Montserrat-700", 38), (225, 210, 190))
    d.text((CX, 1820), TEMA["hesap"], font=F("Montserrat-700", 34), fill=WHITE, anchor="ms")
    return im

def pos(i, n):
    st = 360 / n; a = math.radians(90 + st/2 + i*st)
    return CX + RAD*math.cos(a), CY + RAD*math.sin(a)

def wrap(d, t, f, mw):
    out, cur = [], ""
    for w in t.split():
        s = (cur + " " + w).strip()
        if d.textlength(s, font=f) <= mw or not cur: cur = s
        else: out.append(cur); cur = w
    return out + [cur]

def fitlines(d, t, name, size, mw, maxl, minsize=40):
    while True:
        f = F(name, size); ls = wrap(d, t, f, mw)
        if (len(ls) <= maxl and all(d.textlength(l, font=f) <= mw for l in ls)) or size <= minsize: return f, ls
        size -= 4

ZOR_RENK = (196, 48, 40)
def zor_etiket(d, x, y):
    """Balonun altinda kucuk kirmizi 'ZOR' etiketi (kendi stilimiz: koyu kirmizi hap, krem yazi)."""
    f = F("Montserrat-900", 17); w = d.textlength("ZOR", font=f) + 16
    d.rounded_rectangle((x - w/2, y + RR + 15, x + w/2, y + RR + 37), 11, fill=ZOR_RENK, outline=GOLD, width=1)
    d.text((x, y + RR + 26), "ZOR", font=f, fill=(250, 235, 210), anchor="mm")

def ring(d, letters, done, cur, pulse=0, prog=None, zor=(), pop=None):
    lf = F("Montserrat-900", 34); n = len(letters)
    for i, L in enumerate(letters):
        x, y = pos(i, n)
        if i in zor: zor_etiket(d, x, y)
        if pop is not None and i == pop[0] and i in done:  # "Harf pop": yumusak buyuyup geri doner, renk vurgudan yesile gecer
            p = pop[1]; R2 = RR*(1 + 0.2*math.sin(math.pi*p)); m = lambda a, b: tuple(int(a[j] + (b[j] - a[j])*p) for j in range(3))
            d.ellipse((x-R2, y-R2, x+R2, y+R2), fill=m(GOLD, (40, 120, 70)), outline=m(WHITE, (80, 190, 120)), width=4)
            d.text((x, y+2), L, font=F("Montserrat-900", int(34*R2/RR)), fill=WHITE if p > 0.35 else (20, 14, 8), anchor="mm")
            continue
        if i in done: d.ellipse((x-RR, y-RR, x+RR, y+RR), fill=(40, 120, 70), outline=(80, 190, 120), width=4)
        else: d.ellipse((x-RR, y-RR, x+RR, y+RR), fill=(16, 11, 7), outline=GOLD, width=3)
        d.text((x, y+2), L, font=lf, fill=WHITE, anchor="mm")
        if i == cur:
            r = RR + 11 + pulse
            d.ellipse((x-r, y-r, x+r, y+r), outline=(225, 50, 45), width=5)
            if prog is not None:
                r2 = RR + 20
                d.arc((x-r2, y-r2, x+r2, y+r2), -90, -90 + 360*prog, fill=GOLD, width=4)

# guvenli metin alani: halka yaricapi - balon yaricapi - pay; satirin dikey konumundaki kirisle de sinirli
SAFE_R = RAD - RR - 40
SAFE_W = min(720, 2*SAFE_R)
def safe_w(y0, y1):
    dy = max(abs(y0 - CY), abs(y1 - CY))
    return int(min(SAFE_W, 2*math.sqrt(max(0, SAFE_R**2 - dy**2)))) if dy < SAFE_R else 0
KUTU = []   # son center() cagrisinda cizilen metin kutulari (x0,y0,x1,y1), kontrol icin

def soran_ciz(im, sor):
    """Soruyu oneren izleyici: halkanin altinda, hesap adinin (y 1820) ustunde kucuk krem satir."""
    d = ImageDraw.Draw(im); t = f"Soran: {sor}"; f = F("Montserrat-700", 30)
    while d.textlength(t, font=f) > 760 and f.size > 20: f = F("Montserrat-700", f.size - 2)
    d.text((CX, 1752), t, font=f, fill=(225, 210, 190), anchor="ms")

SORAN_IKON = None
def cevap_alt(q_y, ans, hint):
    """center() cevap blogunun (cevap + alt bilgi) alt kenari, cizmeden olculur (soru yazisi q_y'de bitiyor).
    center() ile AYNI yerlesim kurallari; cevap henuz gorunmezken de konum sabit kalsin diye kullanilir."""
    d = ImageDraw.Draw(Image.new("RGBA", (8, 8))); top = max(q_y + 20, 1060 - 10); yy = 10
    for sz in range(84, 25, -2):
        f = F("Cinzel-700", sz)
        if d.textlength(ans, font=f) <= safe_w(top + yy, top + yy + sz): break
    yy += int(f.size*1.18)
    if hint:
        ht = f"•  {hint}  •"; yy += 18
        for sz in range(34, 21, -2):
            hf = F("Montserrat-900", sz); hl = [ht] if d.textlength(ht, font=hf) <= safe_w(top + yy, top + yy + sz) else wrap(d, hint, hf, safe_w(top + yy, top + yy + int(sz*2.4)))
            if len(hl) <= 2 and all(d.textlength(l, font=hf) <= safe_w(top + yy + i*int(sz*1.25), top + yy + (i+1)*int(sz*1.25)) for i, l in enumerate(hl)): break
        yy += len(hl)*int(hf.size*1.25)
    return top + yy

def soran_halka(im, sor, alt, min_y=0):
    """Halkanin ICINDE, cevap yazisinin hemen ALTINDA '🙋 Soran: @ad' (soru ekrandayken + cevapta). Tek satir >=26 px sigarsa
    tek satir (34 -> 26); sigmazsa iki satir: ustte kucuk '🙋 Soran:', altta '@ad' (34 -> 20 px, yine sigmazsa '…').
    Yer yoksa (cevap blogu halkanin dibine kadar iniyorsa) hic cizilmez. Konum sabit (alt onceden hesaplanir)."""
    global SORAN_IKON
    if SORAN_IKON is None: SORAN_IKON = Image.open(R + "emoji_soran.png").convert("RGBA")
    t = str(sor).strip(); t = t if t.startswith("@") else "@" + t
    d = ImageDraw.Draw(im); y0 = max(int(alt) + 14, min_y); dib = CY + SAFE_R - 26; RENK = (225, 210, 190)
    def ikonlu(y, s, metin):  # ikon + metin, ortali; kutu dondurur
        f = F("Montserrat-700", s); iw = int(s*1.15); tw = d.textlength(metin, font=f); x0 = CX - (iw + s*0.3 + tw)/2
        ik = SORAN_IKON.resize((iw, int(iw*SORAN_IKON.height/SORAN_IKON.width)), Image.LANCZOS)
        im.paste(ik, (int(x0), y + (int(s*1.15) - ik.height)//2), ik)
        d.text((x0 + iw + s*0.3, y + int(s*1.15)//2), metin, font=f, fill=RENK, anchor="lm")
        return (int(x0), y, int(x0 + iw + s*0.3 + tw) + 1, y + int(s*1.15))
    tek = "Soran: " + t
    for s in range(34, 25, -2):  # tek satir
        if y0 + s*1.15 > dib: continue
        mw = safe_w(y0, y0 + int(s*1.15)) - 16
        if int(s*1.15) + s*0.3 + d.textlength(tek, font=F("Montserrat-700", s)) <= mw: return ikonlu(y0, s, tek)
    for s in range(34, 19, -2):  # iki satir: ust 'Soran:' (kucuk), alt '@ad'
        s1 = max(20, int(round(s*0.75))); h1 = int(s1*1.15); y1 = y0 + h1
        if y1 + s*1.15 > dib: continue
        mw = safe_w(y1, y1 + int(s*1.15)) - 16
        if d.textlength(t, font=F("Montserrat-700", s)) <= mw: break
    else:
        s = 20; s1 = 20; h1 = int(s1*1.15); y1 = y0 + h1
        if y1 + s*1.15 > dib: return None
        f = F("Montserrat-700", s); mw = safe_w(y1, y1 + int(s*1.15)) - 16
        while len(t) > 2 and d.textlength(t + "…", font=f) > mw: t = t[:-1]
        t += "…"
    k1 = ikonlu(y0, s1, "Soran:")
    f = F("Montserrat-700", s); d.text((CX, y1 + int(s*1.15)//2), t, font=f, fill=RENK, anchor="mm"); tw = d.textlength(t, font=f)
    return (min(k1[0], int(CX - tw/2)), y0, max(k1[2], int(CX + tw/2) + 1), y1 + int(s*1.15))

QSON = [875]   # son center() cagrisinda soru yazisinin bittigi y (soran_halka konumu icin)
def center(im, k, n, q, ans, hint, a_alpha, a_scale, q_anim=None, rot=0.0, glow=0.0):
    """q_anim = (mod, p): soru yazisi animasyonu (daktilo/kelime/kayma, p 0..1; yerlesim TAM metne gore, kayma yok).
    rot: cevap donusu (derece, saat yonu +; pivot (CX, top+60)); glow: cevap parlamasi (0..1). Hepsi 0 = eski gorunum."""
    d = ImageDraw.Draw(im); KUTU.clear()
    MW = SAFE_W
    if k is not None:
        d.text((CX, 840), f"{k} / {n}", font=F("Montserrat-900", 40), fill=GOLD, anchor="ms")
    y = 875
    if q:
        for sz in range(50, 33, -2):
            f, ls = fitlines(d, q, "Montserrat-700", sz, MW, 3, sz)
            h = int(f.size*1.3)
            if all(d.textlength(l, font=f) <= safe_w(y + i*h, y + i*h + f.size) for i, l in enumerate(ls)) and len(ls) <= 3: break
        mod, qp = q_anim if q_anim else ("yok", 1.0)
        qp = max(0.0, min(1.0, qp))
        if mod == "daktilo": kalan = int(round(sum(len(l) for l in ls)*qp))           # harf harf
        elif mod == "kelime": kalan = int(math.ceil(sum(len(l.split()) for l in ls)*qp - 1e-9))  # kelime kelime
        else: kalan = None
        e = 1 - (1 - qp)**3; dy = int(round(60*(1 - e))) if mod == "kayma" else 0
        da = ImageDraw.Draw(im, "RGBA")
        for l in ls:
            if mod in ("daktilo", "kelime"):
                if mod == "daktilo": g = l[:max(0, kalan)]; kalan -= len(l)
                else: w_ = l.split(); g = " ".join(w_[:max(0, kalan)]); kalan -= len(w_)
                if g: d.text((CX - d.textlength(l, font=f)/2, y), g, font=f, fill=WHITE, anchor="lt")
            elif mod == "kayma": da.text((CX, y + dy), l, font=f, fill=(255, 255, 255, int(255*min(1, qp/0.6))), anchor="mt")
            else: d.text((CX, y), l, font=f, fill=WHITE, anchor="mt")
            b = d.textbbox((CX, y), l, font=f, anchor="mt"); KUTU.append(b); y += int(f.size*1.3)
    QSON[0] = y
    if ans and a_alpha > 0:
        lay = Image.new("RGBA", (W, 620), (0, 0, 0, 0)); ld = ImageDraw.Draw(lay)
        top = max(y + 20, 1060 - 10) if len(q or "") else 1000
        yy = 10; lb = []; ls = [ans]   # cevap TEK satir: kelime bolunmez, halkanin kirisine sigana kadar kuculur
        for sz in range(84, 25, -2):
            f = F("Cinzel-700", sz)
            if ld.textlength(ans, font=f) <= safe_w(top + yy, top + yy + sz): break
        for l in ls: ld.text((CX, yy), l, font=f, fill=GOLD + (255,), anchor="mt"); lb.append(ld.textbbox((CX, yy), l, font=f, anchor="mt")); yy += int(f.size*1.18)
        if hint:
            ht = f"•  {hint}  •"; yy += 18
            for sz in range(34, 21, -2):  # alt bilgi: once kucult, sigmazsa 2 satira bol
                hf = F("Montserrat-900", sz); hl = [ht] if ld.textlength(ht, font=hf) <= safe_w(top + yy, top + yy + sz) else wrap(ld, hint, hf, safe_w(top + yy, top + yy + int(sz*2.4)))
                if len(hl) <= 2 and all(ld.textlength(l, font=hf) <= safe_w(top + yy + i*int(sz*1.25), top + yy + (i+1)*int(sz*1.25)) for i, l in enumerate(hl)): break
            for l in hl: ld.text((CX, yy), l, font=hf, fill=(225, 210, 190, 255), anchor="mt"); lb.append(ld.textbbox((CX, yy), l, font=hf, anchor="mt")); yy += int(hf.size*1.25)
            yy += 20
        lay = lay.crop((0, 0, W, yy + 10))
        if a_scale != 1:
            lay = lay.resize((int(W*a_scale), int(lay.height*a_scale)), Image.LANCZOS)
        if a_alpha < 1: lay.putalpha(lay.getchannel("A").point(lambda v: int(v*a_alpha)))
        ox, oy = CX - lay.width//2, top + int((1 - a_scale)*60)
        if rot:   # "Donerek": pivot (CX, top+60), tasma olmasin diye dikey pay
            big = Image.new("RGBA", (lay.width, lay.height + 800), (0, 0, 0, 0)); big.paste(lay, (0, 400))
            lay = big.rotate(-rot, resample=Image.BICUBIC, center=(CX - ox, top + 60 - oy + 400)); oy -= 400
        if glow > 0:  # "Parlayarak": yazinin arkasinda sicak beyaz isilti, sonup gider
            ga = lay.getchannel("A").filter(ImageFilter.GaussianBlur(14)).point(lambda v: min(255, int(v*1.6*glow)))
            gl = Image.new("RGBA", lay.size, (255, 240, 200, 0)); gl.putalpha(ga); im.paste(gl, (ox, oy), gl)
        im.paste(lay, (ox, oy), lay)
        for b in lb: KUTU.append((int(ox + b[0]*a_scale), int(oy + b[1]*a_scale), int(ox + b[2]*a_scale + 1), int(oy + b[3]*a_scale + 1)))

def sikistir(sg, SR):
    """Toplu seste (Gemini tek istek) satir basi/sonu sessizligini kirp (40 ms on, 80 ms son pay) ve satir ici
    0.2 sn'den uzun duraklari 0.12 sn'ye indir: konusma hizi degismeden ~20 sn kazanir (dusunme_sabit projeleri)."""
    import numpy as np
    k = SR//100; fr = np.sqrt((sg[:len(sg)//k*k].reshape(-1, k)**2).mean(1)) if len(sg) >= k else np.zeros(0)
    ses = np.where(fr > 10**(-40/20))[0]
    if not len(ses): return sg
    a, b = max(0, ses[0] - 4), min(len(fr), ses[-1] + 1 + 8); fr = fr[a:b]; sg = sg[a*k:b*k]
    q = fr < 10**(-42/20); out, son, j = [], 0, 0
    while j < len(q):
        if q[j]:
            e = j
            while e < len(q) and q[e]: e += 1
            if e - j > 20 and j > 0 and e < len(q): out.append(sg[son*k:(j + 6)*k]); son = e - 6
            j = e
        else: j += 1
    return np.concatenate(out + [sg[son*k:]])

def soru_ilerleme(mod, t, qs, qe):
    """Soru animasyonu ilerlemesi 0..1. daktilo/kelime: okuma suresinin %85'inde tamamlanir (sesle birlikte); kayma: 0.45 sn."""
    if mod == "kayma": return min(1.0, max(0.0, (t - qs)/0.45))
    return min(1.0, max(0.0, (t - qs)/max(0.3, 0.85*(qe - qs))))

def cevap_anim(mod, dt):
    """Cevap acilis animasyonu -> (alfa, olcek, donus derece, isilti). Hepsi 0.35 sn'de biter (kontrol kutulari as+0.35'te alinir)."""
    p = min(1.0, max(0.0, dt/0.35)); e = 1 - (1 - p)**3
    if mod == "buyume":
        c1 = 1.70158; b = 1 + (c1 + 1)*(p - 1)**3 + c1*(p - 1)**2   # easeOutBack
        return min(1.0, p/0.2), 0.25 + 0.75*b, 0.0, 0.0
    if mod == "donme": return min(1.0, p/0.25), 0.6 + 0.4*e, -180*(1 - e), 0.0
    k = min(1.0, dt/0.3)
    if mod == "parlama": return k, 0.9 + 0.1*k, 0.0, max(0.0, 1 - dt/0.8)
    return k, 0.9 + 0.1*k, 0.0, 0.0

TR = str.maketrans("iı", "İI")
def up(t): return t.translate(TR).upper()

def silences(wav, d=0.12):
    o = subprocess.run(["ffmpeg", "-i", wav, "-af", f"silencedetect=n=-35dB:d={d}", "-f", "null", "-"], capture_output=True, text=True).stderr
    st = [float(l.split("silence_start: ")[1]) for l in o.splitlines() if "silence_start" in l]
    en = [float(l.split("silence_end: ")[1].split()[0]) for l in o.splitlines() if "silence_end" in l]
    return list(zip(st, en))

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("script"); ap.add_argument("wav"); ap.add_argument("out")
    ap.add_argument("--timed"); ap.add_argument("--kapak")
    ap.add_argument("--pause", type=float, default=2.5); ap.add_argument("--hold", type=float, default=0.7)
    ap.add_argument("--tempo", type=float, default=1.08)
    ap.add_argument("--no-wm", action="store_true", help="filigrani kapat")
    a = ap.parse_args()
    import numpy as np
    SJ = json.load(open(a.script)); S = [" ".join(x["lines"]) for x in SJ["sahneler"]]
    tema_uygula(SJ.get("tema"), SJ.get("hesap"))
    n = (len(S) - 2)//2; Q = []
    for k in range(n):
        q = S[1+2*k]; L, rest = q.split(" harfi.", 1)
        Q.append((L.strip(), rest.strip(), up(S[2+2*k].strip().rstrip("."))))
    HINT = {"A": "Soyadı Kanunu · 1934", "B": "1326 · Orhan Bey", "C": "Türkiye Cumhuriyeti · 1923", "D": "Divan-ı Hümayun",
            "E": "I. Murad döneminde başkent", "F": "29 Mayıs 1453", "G": "Çanakkale Cephesi · 1915", "H": "İstanbul kuşatması · 1453",
            "İ": "Başkent · 1453–1922", "K": "46 yıl · 1520–1566", "M": "Mohaç Meydan Muharebesi · 1526", "N": "Niğbolu Savaşı · 1396",
            "O": "Osmanlı Beyliği · 1299", "P": "Preveze Deniz Savaşı · 1538", "R": "Balkanlar", "S": "Süleymaniye · Selimiye",
            "Ş": "Osman Gazi'nin kayınpederi", "T": "Padişahın imzası", "U": "İstanbul'un Fethi · 1453", "V": "I. Viyana Kuşatması · 1529",
            "Y": "I. Selim · 1517", "Z": "Büyük Taarruz · 1922"}
    HINT = json.load(open(a.script)).get("alt_bilgi") or HINT
    letters = [x[0] for x in Q]
    # quiz 3+: sorularin zorlugu (sahneler[soru]["zorluk"] = kolay/orta/zor) ve istege bagli tematik arka plan
    ZOR = {k for k in range(n) if SJ["sahneler"][1+2*k].get("zorluk") == "zor"}
    BGSRC = None
    if SJ.get("arkaplan"):
        yol = os.path.join(os.path.dirname(os.path.abspath(a.script)), SJ["arkaplan"])
        if not os.path.exists(yol): sys.exit(f"HATA: arkaplan bulunamadi: {yol}")
        BGSRC = arkaplan_hazirla(yol)
    KB = bool(SJ.get("arkaplan_kenburns")) and BGSRC is not None
    EF = SJ.get("efektler") or {}; EF = {k: bool(EF.get(k)) for k in ("parilti", "harf_pop", "parcacik", "baslik_giris")}
    APL = SJ.get("arka_plan") if SJ.get("arka_plan") in ARKA_PLANLAR.get(SJ.get("tema") or "tarih", []) else None
    if BGSRC is None and SJ.get("arka_plan") == "ozel": BGSRC = ozel_arka_plan(a.script, SJ); print("arka plan: ozel (kendi resmi), karartma", SJ.get("karartma", 0.45))
    AST = Astro(astro_mu(SJ)) if BGSRC is None and astro_mu(SJ) else None   # astroloji: hareketli zemin (her 2 karede yeniden)
    if BGSRC is None and APL and not AST: BGSRC = arka_plan_ciz(APL)
    if APL: print("arka plan:", APL, "| efektler:", ",".join(k for k, v in EF.items() if v) or "yok")
    PAR = Parcacik() if EF["parcacik"] else None
    QAN = SJ.get("soru_anim") if SJ.get("soru_anim") in ("daktilo", "kelime", "kayma") else None   # yazi animasyonlari: sure DEGISMEZ
    AAN = SJ.get("cevap_anim") if SJ.get("cevap_anim") in ("buyume", "donme", "parlama") else None
    if QAN or AAN: print("yazi animasyonu: soru", QAN or "yok", "| cevap", AAN or "yok")
    B = base(AST.kare(0) if AST else arkaplan_kare(BGSRC, 0, 1, False) if BGSRC is not None else None)
    if EF["baslik_giris"]: B0 = base(AST.kare(0) if AST else arkaplan_kare(BGSRC, 0, 1, False) if BGSRC is not None else None, baslik=False); BL = baslik_katman()
    if a.kapak:
        im = B.copy(); d = ImageDraw.Draw(im); ring(d, letters, set(range(n)), None)
        d.text((CX, 1010), "KAÇINI", font=F("Cinzel-700", 104), fill=GOLD, anchor="ms")
        d.text((CX, 1130), "BİLDİN?", font=F("Cinzel-700", 104), fill=GOLD, anchor="ms")
        d.text((CX, 1200), f"{n} HARF · {n} SORU", font=F("Montserrat-900", 34), fill=WHITE, anchor="ms")
        im.save(a.kapak, quality=93)
    # segmentler.json (Hizli Studyo: satir satir TTS ya da onaylanmis dis ses sinirlari) varsa AYNEN kullanilir, sessizlik tespiti yapilmaz
    SEGY = os.path.join(os.path.dirname(os.path.abspath(a.script)), "segmentler.json")
    SEG = json.load(open(SEGY))["segmentler"] if os.path.exists(SEGY) else None
    if SEG is not None:
        CO = SJ.get("cevap_oku", True) is not False   # Hizli Studyo "Cevaplari da seslendir": Hayir = cevap sessiz
        bek = 2*n + 2 if CO else n + 2
        if len(SEG) != bek: sys.exit(f"HATA: segmentler.json {len(SEG)} satır içeriyor, {bek} olmalı (giriş + {n} soru{'/cevap' if CO else ''} + kapanış)")
        a.tempo = float(SJ.get("tempo") or 1.12)
    if SJ.get("ses_carpan"): a.tempo = a.tempo*min(1.2, max(0.85, float(SJ["ses_carpan"])))   # panel "Ses hızı" (Gemini/kendi ses): atempo, perde degismez
    a.pause = float(SJ.get("dusunme") or a.pause); a.hold = float(SJ.get("bekleme") or a.hold)
    # --- sesi sessizliklerle 2n+2 parcaya bol
    SR = 48000
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", a.wav, "-af", f"atempo={a.tempo}", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    au = np.frombuffer(raw, np.float32); tot = len(au)/SR
    if SEG is not None:
        segs = []
        for x in SEG:  # zaman cizelgesi atempo sonrasina olceklenir
            sg = au[int(x["bas"]/a.tempo*SR):int(x["bit"]/a.tempo*SR)].copy()
            if len(sg) < 480: sg = np.zeros(int(0.3*SR), np.float32)
            f = min(240, len(sg)//2); r = np.linspace(0, 1, f, dtype=np.float32); sg[:f] *= r; sg[len(sg)-f:] *= r[::-1]
            segs.append(sg)
        if not CO:  # cevap sesi yok: her sorudan sonra sessiz cevap parcasi; ekranda cevap ~1.2 sn kalir (sessiz + bekleme + 0.25 kararma)
            a.hold = 0.3; sess = np.zeros(int(max(0.3, 1.2 - a.hold - 0.25)*SR), np.float32)
            segs = [segs[0]] + [x for q in segs[1:-1] for x in (q, sess.copy())] + [segs[-1]]
    else:
        fr = np.sqrt((au[:len(au)//480*480].reshape(-1, 480)**2).mean(1)); q = fr < 10**(-42/20); sil = []; j = 0
        while j < len(q):  # kendi enerji tabanli sessizlik tespiti (10 ms kare, -42 dB, >=80 ms)
            if q[j]:
                k = j
                while k < len(q) and q[k]: k += 1
                if k - j >= 8: sil.append((j*0.01, k*0.01))
                j = k
            else: j += 1
        q35 = fr < 10**(-35/20); sil35 = []; j = 0
        while j < len(q35):
            if q35[j]:
                k = j
                while k < len(q35) and q35[k]: k += 1
                if k - j > 40: sil35.append((j*0.01, k*0.01))
                j = k
            else: j += 1
        sil = [x for x in sil if x[0] > 0.05 and x[1] < tot - 0.05]
        if a.timed:
            sc = json.load(open(a.timed))["scenes"]; assert len(sc) == 2*n + 2
            gaps = []
            for k in range(1, len(sc)):
                b = (sc[k-1]["end"] + sc[k]["start"])/2
                g = min(sil, key=lambda g: abs((g[0]+g[1])/2 - b))
                gaps.append(g if abs((g[0]+g[1])/2 - b) < 0.4 and g not in gaps else (b - 0.08, b + 0.06))
        else:
            # once metin tabanli bolme (Whisper kelime zamanlari); guven dusukse sessizlik DP'sine don
            try:
                from ses_hizala import satir_sinirlari; sn = satir_sinirlari(au, SR, S)
            except Exception as e: print("uyari: metin hizalama calismadi:", e); sn = None
            gaps = [(b - 0.08, b + 0.06) for b in sn[1:-1]] if sn else None
        if gaps is None:
            # metin uzunluguna gore DP hizalama: en uzun sessizlikleri secmek cumle-ici duraklari
            # sahne siniri sanip soru/cevap seslerini kaydiriyordu (sessiz soru hatasi)
            ch = [len(x) for x in S]; rate = tot/sum(ch); m = len(sil); K = 2*n + 1
            mid = lambda j: (sil[j][0]+sil[j][1])/2
            def cost(t0, t1, c):
                return math.log(max(t1 - t0, 0.05)/(rate*c))**2
            def pen(k, i, j):  # yapi: soru "X harfi." + kisa durakla baslar; cevap tek parca (ic durak yok)
                ins = sil[i+1:j]
                if k % 2 == 1: return 0 if any(0.25 < g[0] - sil[i][1] < 1.0 for g in ins) else 3.0
                return 3.0 * sum(1 for g in ins if g[1] - g[0] > 0.2)
            INF = float("inf"); D = [[INF]*m for _ in range(K)]; P = [[-1]*m for _ in range(K)]
            cost0 = cost; cost = lambda t0, t1, c: cost0(t0, t1, c)
            for j in range(m): D[0][j] = cost(0, mid(j), ch[0])
            for k in range(1, K):
                for j in range(k, m):
                    for i in range(k-1, j):
                        v = D[k-1][i] + cost(mid(i), mid(j), ch[k]) - 1.5*(sil[j][1]-sil[j][0]) + pen(k, i, j)
                        if v < D[k][j]: D[k][j] = v; P[k][j] = i
            j = min(range(m), key=lambda j: D[K-1][j] + cost(mid(j), tot, ch[-1])); idx = []
            for k in range(K-1, -1, -1): idx.append(j); j = P[k][j]
            gaps = [sil[j] for j in reversed(idx)]
        assert len(set(gaps)) == 2*n + 1, "sessizlik sayisi yetmiyor"
        edges = [(0.0, None)] + gaps + [(None, tot)]
        segs = []
        for k in range(2*n + 2):
            s0 = edges[k][1] - 0.06 if edges[k][1] is not None else 0.0
            s1 = edges[k+1][0] + 0.08 if edges[k+1][0] is not None else tot
            sg = au[int(max(0, s0)*SR):int(s1*SR)].copy()
            # 0.4 sn'den uzun ic sessizlikleri 0.25 sn'ye kisalt
            ins = [g for g in sil35 if g[0] > s0 + 0.05 and g[1] < s1 - 0.05 and g[1] - g[0] > 0.4]
            for g in reversed(ins):
                c0 = int((g[0] - s0 + 0.125)*SR); c1 = int((g[1] - s0 - 0.125)*SR); sg = np.concatenate([sg[:c0], sg[c1:]])
            if SJ.get("dusunme_sabit"): sg = sikistir(sg, SR)
            f = min(240, len(sg)//2); r = np.linspace(0, 1, f, dtype=np.float32); sg[:f] *= r; sg[len(sg)-f:] *= r[::-1]
            segs.append(sg)
    # sure siniri 177 sn (2:57): once bekleme, sonra ZOR ek suresi, sonra dusunme suresi (en az 2 sn) kisalir
    konusma = sum(len(x) for x in segs)/SR; zb = float(SJ.get("zor_ek", 1.0))
    top = lambda: konusma + 0.2 + n*(a.pause + a.hold + 0.25) + len(ZOR)*zb + 1.0
    if SJ.get("dusunme_sabit") and top() > 177:
        # dusunme suresi ASLA kisalmaz (kural 16): once ses hizlanir (toplam tempo en cok 1.35), sonra bekleme en az 0.3
        sabit = top() - konusma; ek = min(konusma/max(1, 177 - sabit), 1.35/a.tempo)
        def hizla(x):
            o = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-af", f"atempo={ek:.4f}", "-f", "f32le", "-"],
                               input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
            return np.frombuffer(o, np.float32).copy()
        segs = [hizla(x) for x in segs]; konusma = sum(len(x) for x in segs)/SR
        print(f"sure siniri: ses x{ek:.3f} hizlandi (toplam tempo {a.tempo*ek:.3f})")
        while top() > 177 and a.hold > 0.3: a.hold = round(max(0.3, a.hold - 0.05), 3)
        if top() > 177: sys.exit(f"HATA: Video {top():.1f} sn olur, sınır 177 sn. Ses x1.35'e kadar hızlandı, düşünme {a.pause} sn sabit; soru sayısını azalt ya da soruları kısalt.")
    while top() > 177 and a.hold > 0.3: a.hold = round(max(0.3, a.hold - 0.05), 3)
    if top() > 177: zb = 0.0
    while top() > 177 and a.pause > 2.0: a.pause = round(max(2.0, a.pause - 0.05), 3)
    if top() > 177: sys.exit(f"HATA: Video {top():.1f} sn olur, sınır 177 sn (2:57). Düşünme 2 sn'ye, bekleme 0.3 sn'ye indirildi yine de sığmıyor; soru sayısını azalt ya da soruları kısalt.")
    print(f"zaman cizelgesi: konusma {konusma:.1f} sn, dusunme {a.pause} sn, bekleme {a.hold} sn, toplam {top():.1f} sn")
    z = lambda t: np.zeros(int(t*SR), np.float32)
    parts, t = [segs[0], z(0.2)], len(segs[0])/SR + 0.2
    ev = []  # (q_start, q_end, a_start, a_end, gone)
    for k in range(n):
        qa, aa = segs[1+2*k], segs[2+2*k]
        qs = t; qe = qs + len(qa)/SR; as_ = qe + a.pause + (zb if len(ev) in ZOR else 0); ae = as_ + len(aa)/SR; gone = ae + a.hold + 0.25
        parts += [qa, z(a.pause + (zb if len(ev) in ZOR else 0)), aa, z(a.hold + 0.25)]; ev.append((qs, qe, as_, ae, gone)); t = gone
    outro = t; parts += [segs[-1], z(1.0)]
    A = np.concatenate(parts); dur = len(A)/SR
    tmpa = a.out + ".a.wav"
    import wave
    with wave.open(tmpa, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(A, -1, 1)*32767).astype("<i2").tobytes())
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                          "-i", tmpa, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", a.out], stdin=subprocess.PIPE)
    # hirsizliga karsi filigran: orta alanda yavasca gezinen yari saydam (~30% beyaz) "@animasyon.tarih"
    WMf = F("Montserrat-900", 44); wb = WMf.getbbox(TEMA["hesap"])
    WM = Image.new("RGBA", (wb[2]+8, wb[3]+8), (0, 0, 0, 0)); ImageDraw.Draw(WM).text((4, 4), TEMA["hesap"], font=WMf, fill=(255, 255, 255, 43))
    SORAN_ALT = {}
    kutular = {}   # kart -> cevap tam gorunurken metin kutulari + filigran kutusu
    for fi in range(int(dur*FPS)):
        t = fi / FPS
        if KB and fi % 2 == 0: B = base(arkaplan_kare(BGSRC, t, dur, True))
        if AST and fi % 2 == 0:
            z = AST.kare(t); B = base(z)
            if EF["baslik_giris"] and t < 0.9: B0 = base(z, baslik=False)
        if EF["baslik_giris"] and t < 0.9:  # "Baslik girisi": baslik yukaridan kayarak belirir (0.9 sn)
            e = min(1, t/0.9); e = 1 - (1 - e)**3; im = B0.copy().convert("RGBA"); bl = BL.copy()
            bl.putalpha(bl.getchannel("A").point(lambda v: int(v*e))); dy = int(60*(1 - e)); im.alpha_composite(bl.crop((0, dy, W, 470)), (0, 0))
            im = im.convert("RGB")
        else: im = B.copy()
        if PAR: PAR.ciz(im, t)
        d = ImageDraw.Draw(im)
        if t >= outro:
            ring(d, letters, set(range(n)), None, zor=ZOR)
            center(im, None, n, "", "ZORLARIN KAÇINI BİLDİN?" if ZOR else "KAÇINI BİLDİN?", f"{len(ZOR)} ZOR SORU · ARKADAŞINA GÖNDER" if ZOR else "ARKADAŞINA GÖNDER", min(1, (t-outro)/0.3), 1)
        elif t < ev[0][0]:
            ring(d, letters, set(), None, zor=ZOR)
            center(im, None, n, "", f"{n} HARF", f"{n} SORU", min(1, t/0.4), 1)
        else:
            cur = max(i for i, e in enumerate(ev) if t >= e[0]); qs, qe, as_, ae, gone = ev[cur]
            ansv = t >= as_; done = set(range(cur + (1 if ansv else 0)))
            ring(d, letters, done, cur, 0 if ansv else int(3*math.sin(t*8)), zor=ZOR,
                 pop=(cur, (t - as_)/0.4) if EF["harf_pop"] and ansv and t < as_ + 0.4 else None)
            if EF["parilti"] and ansv and t < as_ + 0.6: parilti(im, (t - as_)/0.6)
            if qe <= t < as_:  # sessiz bekleme: kirmizi yay 12'den saat yonunde dolar
                r2 = 392; dd = ImageDraw.Draw(im)
                dd.arc((CX-r2, CY-r2, CX+r2, CY+r2), -90, -90 + 360*min(1, (t-qe)/(as_-qe)), fill=(200, 60, 50), width=6)
            bg = im.copy()
            if qe <= t < as_ and SJ.get("geri_sayim", False):  # buyuk geri sayim rakami (3-2-1), sorunun altinda, halkanin icinde
                kal = as_ - t; rk = str(max(1, math.ceil(kal))); fz = 1 - (math.ceil(kal) - kal)
                cf = F("Cinzel-700", int(110 + 20*max(0, fz - 0.8)/0.2)); ImageDraw.Draw(im).text((CX, 1215), rk, font=cf, fill=GOLD, anchor="mm")
            qan = (QAN, soru_ilerleme(QAN, t, qs, qe)) if QAN else None
            if ansv:
                k, sc_, rot, gl = cevap_anim(AAN, t - as_)
                center(im, cur+1, n, Q[cur][1], Q[cur][2], up(HINT.get(Q[cur][0], "")), k, sc_, q_anim=qan, rot=rot, glow=gl)
            else:
                center(im, cur+1, n, Q[cur][1], "", "", 0, 1, q_anim=qan)
            if cur in ZOR and qs <= t < qs + 1.2:  # kisa "ZOR SORU" flasi: sayacin ustunde kirmizi hap, parlayip soner
                fa = min(1, (t - qs)/0.15, (qs + 1.2 - t)/0.3); fl = Image.new("RGBA", (W, H), (0, 0, 0, 0)); fd = ImageDraw.Draw(fl)
                ff = F("Montserrat-900", 40); w = fd.textlength("ZOR SORU", font=ff) + 50; yb = 770
                fd.rounded_rectangle((CX - w/2, yb - 30, CX + w/2, yb + 30), 30, fill=ZOR_RENK + (int(235*fa),), outline=GOLD + (int(255*fa),), width=3)
                fd.text((CX, yb + 2), "ZOR SORU", font=ff, fill=(255, 240, 215, int(255*fa)), anchor="mm")
                im = im.convert("RGBA"); im.alpha_composite(fl); im = im.convert("RGB")
            sor = SJ["sahneler"][1+2*cur].get("soran")
            if sor:  # soruyu oneren: halkanin icinde, cevabin altinda "🙋 Soran: @ad" (onizleme.mjs soranHalka ayni); soru yoksa hic cizilmez
                sk = (cur, QSON[0])
                if sk not in SORAN_ALT: SORAN_ALT[sk] = cevap_alt(QSON[0], Q[cur][2], up(HINT.get(Q[cur][0], "")))
                soran_halka(im, sor, SORAN_ALT[sk], 1285 if SJ.get("geri_sayim", False) else 0)
            al = min(1, (t - qs)/0.25, max(0, (gone - t)/0.25))
            if al < 1: im = Image.blend(bg, im, al)
        acik = ev[0][0] <= t < outro and t >= ev[cur][2]
        if not a.no_wm:
            wx = int(CX - WM.width/2 + 230*math.sin(t*0.21)); wy = int(CY - WM.height/2 + 330*math.sin(t*0.13 + 1.1))
        if not a.no_wm:  # filigran HER karede: soluk (%17), kesintisiz suzulur, yazilarin ustunden gecer
            im = im.convert("RGBA"); im.alpha_composite(WM, (wx, wy)); im = im.convert("RGB")
        if acik and ev[cur][2] + 0.35 <= t and cur not in kutular:
            kutular[cur] = dict(metin=[list(b) for b in KUTU], filigran=None if a.no_wm else [wx, wy, wx + WM.width, wy + WM.height])
        p.stdin.write(im.tobytes())
    p.stdin.close(); p.wait(); os.remove(tmpa)
    json.dump([dict(harf=Q[i][0], soru_t=round(e[0], 2), soru_bit=round(e[1], 2), cevap_t=round(e[2], 2), cevap_bit=round(e[3], 2)) for i, e in enumerate(ev)], open(a.out + ".times.json", "w"), ensure_ascii=False)
    bal = [[round(x), round(y), RR] for x, y in (pos(i, n) for i in range(n))]
    json.dump(dict(balonlar=bal, kartlar={Q[i][0]: v for i, v in kutular.items()}), open(a.out + ".kutular.json", "w"), ensure_ascii=False)
    print("sure", dur)

if __name__ == "__main__": main()
