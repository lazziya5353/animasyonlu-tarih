#!/usr/bin/env python3
"""Cengel Bulmaca quiz renderer (format "cengel"). Kullanim: cengel_quiz.py script.json ses.wav cikti.mp4
harf_quiz.py / kart_quiz.py'ye DOKUNMAZ; tema, arka plan, font, filigran ve zamanlama (ses hizlandirma, 177 sn siniri) oradan.
script.json: "sorular": numara sirasinda [{"no","dir": "h"|"v","r","c","w" (izgara kelimesi),"ipucu","cevap"}],
"cengel": {"w","h","hucre": ["A|B||C", ...]}; sahneler 2n+2 (giris, her kelime ipucu + cevap, kapanis). Yerlesim panelde
(dashboard/cengel.mjs) ayni tohumla kurulur; burada yalniz cizilir (panel onizleme karesi kareCiz ile ayni olculer).
Akis: tum izgara ekranda; her kelime: hucreleri vurgulanir + ipucu okunur -> 3 sn geri sayim -> harfler tek tek dolar
(kesisen harfler dolu kalir) -> (cevap_oku ise cevap okunur) -> bekleme. Sonda tamamlanmis izgara + kapanis."""
import json, math, os, subprocess, sys, wave
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harf_quiz as H
import kart_quiz as KQ
from harf_quiz import F, W, H as HH, CX, FPS, WHITE

KREM = (247, 240, 227); HUCRE = (255, 253, 248); CIZGI = (59, 42, 74); NO = (91, 58, 140); HARF = (42, 26, 62)
KART = (70, 300, 1010, 1240)
UST = {"spor": "SPOR", "astro": "BURÇLAR"}
SESSIZ_CEVAP = KQ.SESSIZ_CEVAP
DOLUM = 0.6   # harfler bu surede tek tek dolar

def izgara_al(SJ):
    C = SJ["cengel"]; hucre = [[x or None for x in str(r).split("|")] for r in C["hucre"]]
    assert len(hucre) == C["h"] and all(len(r) == C["w"] for r in hucre), "cengel.hucre boyutu tutmuyor"
    for q in SJ["sorular"]:
        for k, ch in enumerate(q["w"]):
            r, c = (q["r"] + k, q["c"]) if q["dir"] == "v" else (q["r"], q["c"] + k)
            assert hucre[r][c] == ch, f"{q['no']}: {q['w']} izgara ile tutmuyor"
    return hucre

def hucreler(q): return [((q["r"] + k, q["c"]) if q["dir"] == "v" else (q["r"], q["c"] + k)) for k in range(len(q["w"]))]

def olcu(w, h):
    x0, y0, x1, y1 = KART; s = int(min(110, (x1 - x0 - 60)/w, (y1 - y0 - 60)/h))
    return s, round((W - w*s)/2), round(y0 + (y1 - y0 - h*s)/2)

def zemin(bg, tema):
    im = H.base(bg, baslik=False); d = ImageDraw.Draw(im, "RGBA")
    d.text((CX, 150), UST.get(tema, "TARİH"), font=F("Montserrat-900", 40), fill=WHITE, anchor="ms")
    d.text((CX, 245), "ÇENGEL BULMACA", font=KQ.sig(d, "ÇENGEL BULMACA", "Cinzel-700", 84, 1000), fill=H.GOLD, anchor="ms")
    x0, y0, x1, y1 = KART
    d.rounded_rectangle(KART, 30, fill=KREM, outline=H.GOLD, width=4)
    d.rounded_rectangle((x0 + 12, y0 + 12, x1 - 12, y1 - 12), 22, outline=H.GOLD, width=2)
    for a, b in ((x0 + 30, y0 + 30), (x1 - 30, y0 + 30), (x0 + 30, y1 - 30), (x1 - 30, y1 - 30)):
        d.line([(a - 8, b), (a + 8, b)], fill=H.GOLD, width=3); d.line([(a, b - 8), (a, b + 8)], fill=H.GOLD, width=3)
    return im

def izgara_ciz(im, hucre, nos, aktif, dolu):
    d = ImageDraw.Draw(im); h, w = len(hucre), len(hucre[0]); s, ox, oy = olcu(w, h)
    fn = F("Montserrat-700", max(12, round(s*0.26))); fh = F("Montserrat-700", round(s*0.56)); lw = max(2, round(s*0.04))
    for r in range(h):
        for c in range(w):
            ch = hucre[r][c]
            if not ch: continue
            a, b = ox + c*s, oy + r*s
            d.rectangle((a, b, a + s, b + s), fill=H.GOLD if (r, c) in aktif else HUCRE, outline=CIZGI, width=lw)
            if (r, c) in nos: d.text((a + s*0.07, b + s*0.05), str(nos[(r, c)]), font=fn, fill=NO, anchor="lt")
            if (r, c) in dolu: d.text((a + s/2, b + s*0.56), ch, font=fh, fill=HARF, anchor="mm")

def ipucu_ciz(im, q):
    d = ImageDraw.Draw(im)
    d.text((CX, 1335), f"{q['no']} · {'AŞAĞI' if q['dir'] == 'v' else 'SOLDAN SAĞA'}", font=F("Montserrat-900", 46), fill=H.GOLD, anchor="ms")
    f, ls = KQ.satirlar(d, q["ipucu"], "Montserrat-700", 64, 940, 3, 36)
    for i, l in enumerate(ls): d.text((CX, 1420 + i*f.size*1.2), l, font=f, fill=WHITE, anchor="ms")

def sayac(im, p, kal=None):
    d = ImageDraw.Draw(im); r = 64; y = 1665
    d.ellipse((CX - r, y - r, CX + r, y + r), outline=(90, 80, 70), width=10)
    if p > 0: d.arc((CX - r, y - r, CX + r, y + r), -90, -90 + 360*min(1, p), fill=(200, 60, 50), width=10)
    if kal is not None and kal > 0:  # buyuk geri sayim rakami 3-2-1 (harf_quiz geri_sayim ile ayni: Cinzel, tema rengi, her saniye basinda kisa pop), halkanin icinde
        rk = str(max(1, math.ceil(kal))); fz = 1 - (math.ceil(kal) - kal)
        d.text((CX, y + 4), rk, font=F("Cinzel-700", int(84 + 18*max(0, fz - 0.8)/0.2)), fill=H.GOLD, anchor="mm")

def ana():
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("script"); ap.add_argument("wav"); ap.add_argument("out"); ap.add_argument("--no-wm", action="store_true")
    ap.add_argument("--kare", default="", help="yalniz tek kare PNG yaz (ornek: 12.5:cikti.png)")
    a = ap.parse_args(); SJ = json.load(open(a.script))
    if SJ.get("format") != "cengel": sys.exit("HATA: format cengel değil")
    tema = SJ.get("tema") or "tarih"; H.tema_uygula(tema, SJ.get("hesap")); Q = SJ["sorular"]; n = len(Q)
    if len(SJ["sahneler"]) != 2*n + 2: sys.exit("HATA: sahne sayısı 2n+2 olmalı")
    hucre = izgara_al(SJ); nos = {(q["r"], q["c"]): q["no"] for q in Q}
    BG = None
    if SJ.get("arka_plan") == "ozel": BG = H.ozel_arka_plan(a.script, SJ)
    elif SJ.get("arka_plan") in H.ARKA_PLANLAR.get(tema, []) and not H.astro_mu(SJ): BG = H.arka_plan_ciz(SJ["arka_plan"])
    AST = H.Astro(H.astro_mu(SJ)) if BG is None and H.astro_mu(SJ) else None
    if AST: BG = AST.kare(0)
    B = zemin(H.arkaplan_kare(BG, 0, 1, False) if BG is not None else None, tema)
    SEGY = os.path.join(os.path.dirname(os.path.abspath(a.script)), "segmentler.json")
    if not os.path.exists(SEGY): sys.exit("HATA: segmentler.json yok (bu format satır satır ses ister)")
    SEG = json.load(open(SEGY))["segmentler"]; CO = SJ.get("cevap_oku", True) is not False
    bek = 2*n + 2 if CO else n + 2
    if len(SEG) != bek: sys.exit(f"HATA: segmentler.json {len(SEG)} satır, {bek} olmalı")
    tempo = float(SJ.get("tempo") or 1.12)
    if SJ.get("ses_carpan"): tempo = tempo*min(1.2, max(0.85, float(SJ["ses_carpan"])))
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
        if top() > 177: sys.exit(f"HATA: Video {top():.1f} sn olur, sınır 177 sn; kelime sayısını azalt ya da ipuçlarını kısalt.")
    print(f"zaman cizelgesi: konusma {kon():.1f} sn, dusunme {pause}, bekleme {hold}, toplam {top():.1f} sn")
    z = lambda t: np.zeros(int(t*SR), np.float32)
    parts, t = [segs[0], z(0.2)], len(segs[0])/SR + 0.2; ev = []
    for k in range(n):
        qa, aa = segs[1+2*k], segs[2+2*k]; qs = t; qe = qs + len(qa)/SR; as_ = qe + pause; ae = as_ + len(aa)/SR; gone = ae + hold + 0.25
        parts += [qa, z(pause), aa, z(hold + 0.25)]; ev.append((qs, qe, as_, ae, gone)); t = gone
    outro = t; parts += [segs[-1], z(1.0)]; A = np.concatenate(parts); dur = len(A)/SR
    WMf = F("Montserrat-900", 36); wb = WMf.getbbox(H.TEMA["hesap"])
    WM = Image.new("RGBA", (wb[2]+8, wb[3]+8), (0, 0, 0, 0)); ImageDraw.Draw(WM).text((4, 4), H.TEMA["hesap"], font=WMf, fill=(255, 255, 255, 43))
    onceki = [set() for _ in range(n + 1)]   # k. kelime basladiginda dolu hucreler
    for k in range(n): onceki[k + 1] = onceki[k] | set(hucreler(Q[k]))
    hepsi = onceki[n]; onb = {}

    def kare(t):
        nonlocal B
        if AST and int(t*FPS) % 2 == 0: B = zemin(AST.kare(t), tema); onb.clear()
        if t >= outro or t < ev[0][0]:
            key = "o" if t >= outro else "i"
            if key not in onb:
                im = B.copy(); izgara_ciz(im, hucre, nos, set(), hepsi if key == "o" else set()); d = ImageDraw.Draw(im)
                if key == "o": KQ.ct(d, 1430, "KAÇINI", F("Cinzel-700", 100), H.GOLD); KQ.ct(d, 1545, "BİLDİN?", F("Cinzel-700", 100), H.GOLD); KQ.ct(d, 1625, "ARKADAŞINA GÖNDER", F("Montserrat-900", 40), WHITE)
                else: KQ.ct(d, 1440, f"{n} SORU", F("Cinzel-700", 96), H.GOLD); KQ.ct(d, 1520, "KAÇINI ÇÖZEBİLECEKSİN?", F("Montserrat-900", 42), WHITE)
                onb[key] = im
            if key == "i":
                if "i0" not in onb: im0 = B.copy(); izgara_ciz(im0, hucre, nos, set(), set()); onb["i0"] = im0
                return Image.blend(onb["i0"], onb["i"], min(1, t/0.4))
            if "o0" not in onb: im0 = B.copy(); izgara_ciz(im0, hucre, nos, set(), hepsi); onb["o0"] = im0
            return Image.blend(onb["o0"], onb["o"], min(1, (t - outro)/0.3))
        cur = max(i for i, e in enumerate(ev) if t >= e[0]); qs, qe, as_, ae, gone = ev[cur]; q = Q[cur]; hc = hucreler(q)
        m = 0 if t < as_ else min(len(hc), 1 + int((t - as_)/DOLUM*len(hc)))
        ck = (cur, m, t >= gone - 0.25)
        if ck not in onb:
            for x in [x for x in onb if isinstance(x, tuple) and x[0] != cur]: onb.pop(x)
            im0 = B.copy(); son = t >= gone - 0.25
            izgara_ciz(im0, hucre, nos, set() if son else set(hc), onceki[cur] | set(hc[:m])); ipucu_ciz(im0, q)
            if q.get("soran"): H.soran_ciz(im0, q["soran"])
            onb[ck] = im0
        im = onb[ck]
        if t < as_: im = im.copy(); sayac(im, 0 if t < qe else (t - qe)/(as_ - qe), as_ - t if t >= qe else None)
        return im

    def wm(im, t):
        if a.no_wm: return im
        wx = int(CX - WM.width/2 + 230*math.sin(t*0.21)); wy = int(1272 - WM.height/2 + 6*math.sin(t*0.13 + 1.1))
        im = im.convert("RGBA"); im.alpha_composite(WM, (wx, wy)); return im.convert("RGB")

    if a.kare:
        tt, yol = a.kare.split(":", 1); wm(kare(float(tt)), float(tt)).save(yol); print("kare", yol); return
    tmpa = a.out + ".a.wav"
    with wave.open(tmpa, "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(A, -1, 1)*32767).astype("<i2").tobytes())
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{HH}", "-r", str(FPS), "-i", "-", "-i", tmpa, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
                          "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", a.out], stdin=subprocess.PIPE)
    for fi in range(int(dur*FPS)):
        t = fi/FPS; p.stdin.write(wm(kare(t), t).tobytes())
    p.stdin.close(); p.wait(); os.remove(tmpa)
    json.dump([dict(harf=str(q["no"]), soru_t=round(e[0], 2), soru_bit=round(e[1], 2), cevap_t=round(e[2], 2), cevap_bit=round(e[3], 2)) for q, e in zip(Q, ev)], open(a.out + ".times.json", "w"), ensure_ascii=False)
    print("sure", dur)

def kapak(script, out, olcek=None, yazi=None):
    """quiz_kapak.py format dali: kart_quiz kapagi, varsayilan baslik 'ÇENGEL BULMACA'."""
    KQ.BASLIK.setdefault("cengel", ("ÇENGEL", "BULMACA")); KQ.kapak(script, out, olcek, yazi)

if __name__ == "__main__": ana()
