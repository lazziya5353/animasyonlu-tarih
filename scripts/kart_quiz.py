#!/usr/bin/env python3
"""Kart quiz ortak renderer'i: "Dogru mu Yanlis mi?" (dy_quiz.py) ve "Bu Soz Kimin?" (soz_quiz.py).
harf_quiz.py'ye DOKUNMAZ; temalar, arka planlar (kod + ozel), fontlar, filigran ve Soran satiri oradan alinir.
script.json: "format": "dogru_yanlis" | "soz_kimin", "sorular": [...], sahneler 2n+2 (giris, her oge soru+cevap, kapanis).
  dogru_yanlis oge: {"ifade", "dogru": true/false, "aciklama", "soran"?}
  soz_kimin oge:    {"soz", "sahip", "yanlis" (ops.), "aciklama", "soran"?}
Ses: segmentler.json (satir_ses.py) ZORUNLU. Akis: kart + okuma -> 3 sn yay -> damga/sahip + aciklama -> bekleme.
Sure: <=177 sn; asarsa ses en cok toplam tempo x1.35 hizlanir, bekleme en az 0.3, dusunme 3 sn ASLA kisalmaz."""
import json, math, os, subprocess, sys, wave
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harf_quiz as H
from harf_quiz import F, W, H as HH, CX, FPS, WHITE

KREM = (225, 210, 190); YESIL = (70, 200, 120); KIRMIZI = (226, 64, 52)
BASLIK = {"dogru_yanlis": ("DOĞRU MU", "YANLIŞ MI?"), "soz_kimin": ("BU SÖZ", "KİMİN?")}
SORU = {"dogru_yanlis": "Doğru mu yanlış mı?", "soz_kimin": "Sence kimin?"}
SESSIZ_CEVAP = 2.5   # cevap_oku=false: cevap ekranda ~2.5 sn (aciklama okunabilsin; panel tahminiyle ayni)

def ct(d, y, t, f, c, sp=0):
    if sp:
        ws = [d.textlength(ch, font=f) for ch in t]; x = CX - (sum(ws) + sp*(len(t)-1))/2
        for ch, w in zip(t, ws): d.text((x, y), ch, font=f, fill=c, anchor="ls"); x += w + sp
    else: d.text((CX, y), t, font=f, fill=c, anchor="ms")

def sig(d, t, ad, s, mw, smin=30):
    while s > smin and d.textlength(t, font=F(ad, s)) > mw: s -= 2
    return F(ad, s)

IPUCU = ("bas", "bas_orta", "ilk_kelime", "rastgele")   # "kapali" / yok = gosterme
def ipucu_metin(cev, preset, k):
    """Bu Soz Kimin? ipucu: hucre listesi [(karakter, goster)] ; kelime arasi (" ", True). onizleme.mjs ipucuMetin ile AYNI."""
    if preset not in IPUCU: return None
    c = " ".join(str(cev or "").split()); lo = c.replace("I", "ı").replace("İ", "i").lower()
    if not c or len(c) > 24 or any(x in lo for x in ("belirsiz", "bilinmiyor", "anonim")): return None
    c = H.up(c); ws = c.split(" "); h = (k + 1) & 0xFFFFFFFF
    for ch in c: h = (h*31 + ord(ch)) & 0xFFFFFFFF
    out = []
    for j, w in enumerate(ws):
        L = [i for i, ch in enumerate(w) if ch.isalpha()]; goster = set()
        if L:
            if preset == "bas" or (preset in ("bas_orta", "ilk_kelime") and j == 0): goster = {L[0]}
            elif preset == "bas_orta": goster = {L[len(L)//2]}
            elif preset == "rastgele": goster = {L[((h + j*7919) & 0xFFFFFFFF) % len(L)]}
        if j: out.append((" ", True))
        out += [(ch, (not ch.isalpha()) or i in goster) for i, ch in enumerate(w)]
    return out

def ipucu_ciz(d, hs, y):
    s = 56
    while s > 26 and len(hs)*s*0.8 > 960: s -= 2
    f = F("Montserrat-900", s); cw = s*0.8; x = CX - len(hs)*cw/2
    for ch, g in hs:
        if ch == " ": pass
        elif g: d.text((x + cw/2, y), ch, font=f, fill=H.GOLD, anchor="ms")
        else: d.line([(x + cw*0.14, y + 4), (x + cw*0.86, y + 4)], fill=WHITE, width=max(3, s//12))
        x += cw

def zemin(bg, fmt):
    im = H.base(bg, baslik=False); d = ImageDraw.Draw(im); l1, l2 = BASLIK[fmt]
    ct(d, 235, l1, F("Montserrat-900", 44), WHITE, 9); ct(d, 340, l2, sig(d, l2, "Cinzel-700", 92, 1000), H.GOLD)
    return im

def satirlar(d, t, ad, s0, mw, maxl, smin=30):
    for s in range(s0, smin - 1, -2):
        f = F(ad, s); ls = H.wrap(d, t, f, mw)
        if len(ls) <= maxl and all(d.textlength(l, font=f) <= mw for l in ls): return f, ls
    return f, ls

def kart(im, fmt, q, k, n):
    d = ImageDraw.Draw(im, "RGBA")
    d.text((CX, 532), f"{k} / {n}", font=F("Montserrat-900", 44), fill=H.GOLD, anchor="ms")
    d.rounded_rectangle((50, 565, 1030, 1215), 44, fill=(0, 0, 0, 120), outline=H.GOLD + (255,), width=3)
    if fmt == "soz_kimin":
        qf = F("Cinzel-700", 210)
        d.text((88, 775), "“", font=qf, fill=H.GOLD + (200,), anchor="ls"); d.text((992, 1290), "”", font=qf, fill=H.GOLD + (200,), anchor="rs")
        f, ls = satirlar(d, q["soz"], "Cinzel-700", 78, 840, 6, 36)
    else: f, ls = satirlar(d, q["ifade"], "Montserrat-700", 70, 880, 7, 34)
    h = int(f.size*1.28); y = 890 - h*len(ls)/2
    for l in ls: d.text((CX, y), l, font=f, fill=WHITE, anchor="mt"); y += h

def zamanlayici(im, p):
    d = ImageDraw.Draw(im); r = 74; y = 1510
    d.ellipse((CX-r, y-r, CX+r, y+r), outline=(90, 80, 70), width=10)
    d.arc((CX-r, y-r, CX+r, y+r), -90, -90 + 360*min(1, p), fill=(200, 60, 50), width=10)

def aciklama_ciz(d, t, y0):
    if not t: return
    f, ls = satirlar(d, t, "Montserrat-700", 40, 920, 3, 26)
    for i, l in enumerate(ls): d.text((CX, y0 + i*int(f.size*1.3)), l, font=f, fill=KREM, anchor="mt")

def cevap(im, fmt, q, dt):
    p = min(1.0, dt/0.25); sc = 1.6 - 0.6*(1 - (1 - p)**3); al = min(1.0, dt/0.15)
    lay = Image.new("RGBA", (W, 420), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    if fmt == "dogru_yanlis":
        ok = bool(q.get("dogru")); c = YESIL if ok else KIRMIZI; t = "DOĞRU" if ok else "YANLIŞ"
        f = F("Montserrat-900", 96); tw = d.textlength(t, font=f); w = tw + 150 + 60; x0 = CX - w/2
        d.rounded_rectangle((x0, 120, x0 + w, 300), 28, outline=c + (255,), width=12, fill=c + (40,))
        ix = x0 + 40 + 45; iy = 210
        if ok: d.line([(ix - 38, iy), (ix - 10, iy + 30), (ix + 40, iy - 34)], fill=c + (255,), width=16, joint="curve")
        else: d.line([(ix - 34, iy - 34), (ix + 34, iy + 34)], fill=c + (255,), width=16); d.line([(ix - 34, iy + 34), (ix + 34, iy - 34)], fill=c + (255,), width=16)
        d.text((x0 + 150 + tw/2, 212), t, font=f, fill=c + (255,), anchor="mm")
        lay = lay.rotate(6, resample=Image.BICUBIC, center=(CX, 210))
    else:
        f, ls = satirlar(d, H.up(q["sahip"]), "Cinzel-700", 84, 900, 2, 36); y = 210 - int(f.size*1.18)*len(ls)/2
        for l in ls: d.text((CX, y), l, font=f, fill=H.GOLD + (255,), anchor="lt" if False else "mt"); y += int(f.size*1.18)
    if sc != 1: lay = lay.resize((int(W*sc), int(lay.height*sc)), Image.LANCZOS)
    if al < 1: lay.putalpha(lay.getchannel("A").point(lambda v: int(v*al)))
    im.paste(lay, (CX - lay.width//2, 1130 - (lay.height - 420)//2), lay)
    d = ImageDraw.Draw(im, "RGBA"); y = 1480
    if fmt == "soz_kimin" and q.get("yanlis"):
        t = f"Sanılan: {q['yanlis']}"; f = sig(d, t, "Montserrat-900", 58, 840, 30); tw = d.textlength(t, font=f); s = f.size; yb = 1520
        d.rounded_rectangle((CX - 30 - tw/2 - 30, yb - s*0.95, CX - 30 + tw/2 + 30 + 60, yb + s*0.3), 22, fill=(0, 0, 0, 150), outline=KIRMIZI + (255,), width=3)
        d.text((CX - 30, yb), t, font=f, fill=(255, 92, 80), anchor="ms")
        pre = d.textlength("Sanılan: ", font=f); x0 = CX - 30 - tw/2 + pre; x1 = CX - 30 + tw/2
        d.line([(x0, yb - s*0.33), (x1, yb - s*0.33)], fill=(255, 92, 80), width=6)
        cx = x1 + 38; cy = yb - s*0.35; r = 17
        d.line([(cx - r, cy - r), (cx + r, cy + r)], fill=(255, 92, 80), width=8); d.line([(cx - r, cy + r), (cx + r, cy - r)], fill=(255, 92, 80), width=8)
        y = 1572
    if dt > 0.15: aciklama_ciz(d, q.get("aciklama", ""), y)

def ana(fmt_beklenen=None):
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("script"); ap.add_argument("wav"); ap.add_argument("out"); ap.add_argument("--no-wm", action="store_true")
    a = ap.parse_args(); SJ = json.load(open(a.script)); fmt = SJ.get("format") or fmt_beklenen
    if fmt not in BASLIK: sys.exit(f"HATA: bilinmeyen format {fmt}")
    H.tema_uygula(SJ.get("tema"), SJ.get("hesap")); Q = SJ["sorular"]; n = len(Q)
    if len(SJ["sahneler"]) != 2*n + 2: sys.exit("HATA: sahne sayısı 2n+2 olmalı")
    BG = None; tema = SJ.get("tema") or "tarih"
    if SJ.get("arka_plan") == "ozel": BG = H.ozel_arka_plan(a.script, SJ)
    elif SJ.get("arka_plan") in H.ARKA_PLANLAR.get(tema, []) and not H.astro_mu(SJ): BG = H.arka_plan_ciz(SJ["arka_plan"])
    AST = H.Astro(H.astro_mu(SJ)) if BG is None and H.astro_mu(SJ) else None   # astroloji: hareketli zemin
    if AST: BG = AST.kare(0)
    B = zemin(H.arkaplan_kare(BG, 0, 1, False) if BG is not None else None, fmt)
    SEGY = os.path.join(os.path.dirname(os.path.abspath(a.script)), "segmentler.json")
    if not os.path.exists(SEGY): sys.exit("HATA: segmentler.json yok (bu format satır satır ses ister)")
    SEG = json.load(open(SEGY))["segmentler"]; CO = SJ.get("cevap_oku", True) is not False
    bek = 2*n + 2 if CO else n + 2
    if len(SEG) != bek: sys.exit(f"HATA: segmentler.json {len(SEG)} satır, {bek} olmalı")
    tempo = float(SJ.get("tempo") or 1.12)
    if SJ.get("ses_carpan"): tempo = tempo*min(1.2, max(0.85, float(SJ["ses_carpan"])))   # panel "Ses hızı" (Gemini/kendi ses)
    pause = float(SJ.get("dusunme") or 3); hold = float(SJ.get("bekleme") or 0.5)
    SR = 48000
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", a.wav, "-af", f"atempo={tempo}", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    au = np.frombuffer(raw, np.float32); segs = []
    for x in SEG:
        sg = au[int(x["bas"]/tempo*SR):int(x["bit"]/tempo*SR)].copy()
        if len(sg) < 480: sg = np.zeros(int(0.3*SR), np.float32)
        f = min(240, len(sg)//2); r = np.linspace(0, 1, f, dtype=np.float32); sg[:f] *= r; sg[len(sg)-f:] *= r[::-1]; segs.append(sg)
    if not CO:
        hold = 0.3; sess = np.zeros(int((SESSIZ_CEVAP - 0.3 - 0.25)*SR), np.float32)
        segs = [segs[0]] + [x for s in segs[1:-1] for x in (s, sess.copy())] + [segs[-1]]
    kon = lambda: sum(len(x) for x in segs)/SR
    top = lambda: kon() + 0.2 + n*(pause + hold + 0.25) + 1.0
    if top() > 177:
        sabit = top() - kon(); ek = min(kon()/max(1, 177 - sabit), 1.35/tempo)
        def hizla(x):
            o = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-af", f"atempo={ek:.4f}", "-f", "f32le", "-"], input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
            return np.frombuffer(o, np.float32).copy()
        segs = [hizla(x) for x in segs]; print(f"sure siniri: ses x{ek:.3f}")
        while top() > 177 and hold > 0.3: hold = round(max(0.3, hold - 0.05), 3)
        if top() > 177: sys.exit(f"HATA: Video {top():.1f} sn olur, sınır 177 sn; madde sayısını azalt ya da kısalt.")
    print(f"zaman cizelgesi: konusma {kon():.1f} sn, dusunme {pause}, bekleme {hold}, toplam {top():.1f} sn")
    z = lambda t: np.zeros(int(t*SR), np.float32)
    parts, t = [segs[0], z(0.2)], len(segs[0])/SR + 0.2; ev = []
    for k in range(n):
        qa, aa = segs[1+2*k], segs[2+2*k]; qs = t; qe = qs + len(qa)/SR; as_ = qe + pause; ae = as_ + len(aa)/SR; gone = ae + hold + 0.25
        parts += [qa, z(pause), aa, z(hold + 0.25)]; ev.append((qs, qe, as_, ae, gone)); t = gone
    outro = t; parts += [segs[-1], z(1.0)]; A = np.concatenate(parts); dur = len(A)/SR
    tmpa = a.out + ".a.wav"
    with wave.open(tmpa, "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(A, -1, 1)*32767).astype("<i2").tobytes())
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{HH}", "-r", str(FPS), "-i", "-", "-i", tmpa, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
                          "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", a.out], stdin=subprocess.PIPE)
    WMf = F("Montserrat-900", 44); wb = WMf.getbbox(H.TEMA["hesap"])
    WM = Image.new("RGBA", (wb[2]+8, wb[3]+8), (0, 0, 0, 0)); ImageDraw.Draw(WM).text((4, 4), H.TEMA["hesap"], font=WMf, fill=(255, 255, 255, 43))
    onb = {}
    for fi in range(int(dur*FPS)):
        t = fi/FPS
        if AST and fi % 2 == 0: B = zemin(AST.kare(t), fmt); onb.clear()   # zemin degisti: onbellekli kartlar yeniden cizilir
        if t >= outro or t < ev[0][0]:
            key = "o" if t >= outro else "i"
            if key not in onb:
                im = B.copy(); d = ImageDraw.Draw(im)
                if key == "o": ct(d, 1010, "KAÇINI", F("Cinzel-700", 104), H.GOLD); ct(d, 1130, "BİLDİN?", F("Cinzel-700", 104), H.GOLD); ct(d, 1215, "ARKADAŞINA GÖNDER", F("Montserrat-900", 38), WHITE)
                else: ct(d, 1010, f"{n} SORU", F("Cinzel-700", 104), H.GOLD); ct(d, 1100, "KAÇINI BİLECEKSİN?", F("Montserrat-900", 40), WHITE)
                onb[key] = im
            al = min(1, (t - outro)/0.3) if key == "o" else min(1, t/0.4)
            im = Image.blend(B, onb[key], al)
        else:
            cur = max(i for i, e in enumerate(ev) if t >= e[0]); qs, qe, as_, ae, gone = ev[cur]; q = Q[cur]
            ck = ("k", cur)
            if ck not in onb: onb.clear(); im0 = B.copy(); kart(im0, fmt, q, cur + 1, n); onb[ck] = im0
            im = onb[ck].copy(); d = ImageDraw.Draw(im)
            if t < as_:
                ct(d, 1290, SORU[fmt], F("Montserrat-700", 52), WHITE)
                if fmt == "soz_kimin" and t >= qe:
                    hs = ipucu_metin(q.get("sahip"), q.get("ipucu") or SJ.get("ipucu"), cur)
                    if hs: ipucu_ciz(d, hs, 1385)
                if t >= qe: zamanlayici(im, (t - qe)/(as_ - qe))
                else: zamanlayici(im, 0)
            else: cevap(im, fmt, q, t - as_)
            if q.get("soran"): H.soran_ciz(im, q["soran"])
            al = min(1, (t - qs)/0.25, max(0, (gone - t)/0.25))
            if al < 1: im = Image.blend(B, im, al)
        if not a.no_wm:
            wx = int(CX - WM.width/2 + 230*math.sin(t*0.21)); wy = int(418 - WM.height/2 + 12*math.sin(t*0.13 + 1.1))   # guvenli bant: baslik ile sayac arasi (kart/yay/cevaba girmez)
            im = im.convert("RGBA"); im.alpha_composite(WM, (wx, wy)); im = im.convert("RGB")
        p.stdin.write(im.tobytes())
    p.stdin.close(); p.wait(); os.remove(tmpa)
    json.dump([dict(harf=str(i+1), soru_t=round(e[0], 2), soru_bit=round(e[1], 2), cevap_t=round(e[2], 2), cevap_bit=round(e[3], 2)) for i, e in enumerate(ev)], open(a.out + ".times.json", "w"), ensure_ascii=False)
    print("sure", dur)

def kapak(script, out, olcek=None, yazi=None):
    """quiz_kapak.py format dali: baslik formata gore, kanca 'N SORU · KACINI BILECEKSIN?' (script.json kapak alanlari gecerli)."""
    SJ = json.load(open(script)); fmt = SJ.get("format"); H.tema_uygula(SJ.get("tema"), SJ.get("hesap")); n = len(SJ.get("sorular") or [])
    K = SJ.get("kapak") if isinstance(SJ.get("kapak"), dict) else {}
    G = H.GOLD
    try: h = str(K.get("renk") or "").lstrip("#"); G = tuple(int(h[i:i+2], 16) for i in (0, 2, 4)) if len(h) == 6 else G
    except Exception: pass
    tema = SJ.get("tema") or "tarih"; apl = K.get("arka_plan", SJ.get("arka_plan")) or ("burc" if tema == "astro" else None)
    bg = H.ozel_arka_plan(script, SJ, pay=1.0) if apl == "ozel" else H.arka_plan_ciz(apl) if apl in H.ARKA_PLANLAR.get(tema, []) else None
    import quiz_kapak as QK
    O = QK.olcekler(K, yazi, olcek)
    im = H.base(bg, baslik=False, hesap_k=O["hesap"]); d = ImageDraw.Draw(im)
    bas = H.up(str(K.get("baslik") or " ".join(BASLIK[fmt]))).split(); l1, l2 = (" ".join(bas[:-2]), " ".join(bas[-2:])) if len(bas) >= 3 else ("", " ".join(bas))
    k = O["baslik"]
    if k != 1.0 or O["ust"] != 1.0: QK.baslik_ciz(d, l1, l2, k, G, ku=O["ust"])
    else:
        if l1: ct(d, 235, l1, sig(d, l1, "Montserrat-900", 44, 900), WHITE, 9)
        ct(d, 340, l2, sig(d, l2, "Cinzel-700", 92, 1000), G)
    bl = H.up(str(K.get("bolum") or "").strip())
    if bl and all(O[x] == 1.0 for x in ("bolum", "kucuk", "kanca")): ct(d, 880, bl, F("Montserrat-900", 28), KREM)
    kan = H.up(str(K.get("kanca") or "{n} SORU · KAÇINI BİLECEKSİN?").replace("{n}", str(n))); pr = kan.split(" · ", 1)
    kucuk, buyuk = (pr[0], pr[1]) if len(pr) == 2 else ("", kan)
    if any(O[x] != 1.0 for x in ("bolum", "kucuk", "kanca")):
        QK.orta_ciz(d, bl, kucuk, buyuk, 0, G, O, False, KREM); im.convert("RGB").save(out, quality=93); return
    if kucuk: ct(d, 945, kucuk, sig(d, kucuk, "Montserrat-900", 40, 640), WHITE)
    import quiz_kapak as QK
    L = QK.bol2(buyuk)
    if len(L) == 1: ct(d, 1120, L[0], sig(d, L[0], "Cinzel-700", 104, 660), G)
    else: ct(d, 1075, L[0], sig(d, L[0], "Cinzel-700", 104, 660), G); ct(d, 1180, L[1], sig(d, L[1], "Cinzel-700", 88, 640), G)
    im.convert("RGB").save(out, quality=93)
