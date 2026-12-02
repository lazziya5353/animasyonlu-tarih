#!/usr/bin/env python3
"""Hikaye Reel'i: sahne klipleri + ses.wav + kelimeler.json + muzik -> 1080x1920 video, kapak, aciklama.
  hikaye_video.py <proje_klasoru> [--klipler DIR] [--muzik DOSYA] [--cikti DIR]
Proje: metin.json (cumleler, baslik, kapak_baslik, kapak_sahne, aciklama?), ses.wav, kelimeler.json (hikaye_ses.py).
Klipler: <klipler>/1.mp4 .. N.mp4 (N = cumle sayisi), sahne i cumle i'nin altinda.
Cumle {"seslendirme","altyazi","klipler":["1b","7"]} de olabilir: altyazi gosterilen metin (kelime zamanlari konusulan
sozcuklerden eslenir, "bin beş yüz on üç" -> "1513"); altyazi yoksa sayi sozcukleri otomatik rakama cevrilir.
Birden cok klip: cumle suresi kliplere bolunur; klip kisa kalirsa (maks 0.7x yavaslatma) geri oynatilarak uzatilir.
"""
import argparse, math, difflib, json, os, re, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, "engine/fonts/Montserrat-900.ttf"); FONT_B = FONT  # Cinzel Turkce İ harfini dogru cizmiyor
HOOK = 2.0
W, H, FPS, XF, SES_OFS, KUYRUK, MAKS_YAVAS = 1080, 1920, 30, 0.3, 0.35, 1.6, 1 / 0.7
ALTIN = (240, 196, 92)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sayi_yazi as SY

def norm(t): return re.sub(r"[^a-zçğıöşü0-9]", "", t.replace("İ", "i").replace("I", "ı").lower().translate(str.maketrans("âîûÂÎÛ", "aiuaiu")))

def gosterim(M, K):
    """konusulan kelime zamanlari (K) -> gosterilecek kelimeler (rakamli)"""
    out = []
    for ci, c in enumerate(M["cumleler"]):
        k = [x for x in K if x["cumle"] == ci]
        if not k: continue
        alt = c.get("altyazi") if isinstance(c, dict) else None
        if not alt:
            for i1, i2, g in SY.kelimeleri_rakama([x["w"] for x in k]):
                out.append({"w": g, "cumle": ci, "s": k[i1]["s"], "e": k[i2 - 1]["e"]})
            continue
        tok = alt.split(); ac, sahip = [], []
        for ti, t in enumerate(tok):
            for w in SY.metni_yaziya(t).split(): ac.append(norm(w)); sahip.append(ti)
        es = {}
        for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, ac, [norm(x["w"]) for x in k], autojunk=False).get_opcodes():
            if tag in ("equal", "replace"):
                for a in range(i1, i2):
                    b0 = j1 + (a - i1) * (j2 - j1) // max(1, i2 - i1); b1 = j1 + ((a - i1 + 1) * (j2 - j1) + i2 - i1 - 1) // max(1, i2 - i1)
                    for b in range(b0, max(b0 + 1, b1)):
                        if b < j2: es.setdefault(sahip[a], []).append(b)
        for ti, t in enumerate(tok):
            if ti in es: s_, e_ = k[min(es[ti])]["s"], k[max(es[ti])]["e"]
            else:  # eslesmeyen: komsular arasina
                s_ = out[-1]["e"] if out and out[-1]["cumle"] == ci else k[0]["s"]
                nx = next((k[min(es[t2])]["s"] for t2 in range(ti + 1, len(tok)) if t2 in es), k[-1]["e"]); e_ = max(s_ + 0.05, min(nx, s_ + 0.4))
            out.append({"w": t, "cumle": ci, "s": s_, "e": e_})
    return out


def sh(c): subprocess.run(c, check=True)
def sure(f): return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], capture_output=True, text=True).stdout)

def yazi(metin, boyut, renk=(255, 255, 255), font=FONT, golge=10, cizgi=9, maks_g=980):
    f = ImageFont.truetype(font, boyut)
    while f.getlength(metin) > maks_g and boyut > 40: boyut -= 4; f = ImageFont.truetype(font, boyut)
    l, t, r, b = f.getbbox(metin, stroke_width=cizgi); w, h = r - l + 60, b - t + 60
    im = Image.new("RGBA", (w, h)); d = ImageDraw.Draw(im)
    g = Image.new("RGBA", (w, h)); ImageDraw.Draw(g).text((30 - l + 4, 30 - t + 8), metin, font=f, fill=(0, 0, 0, 200), stroke_width=cizgi, stroke_fill=(0, 0, 0, 200))
    im.alpha_composite(g.filter(ImageFilter.GaussianBlur(golge)))
    d.text((30 - l, 30 - t), metin, font=f, fill=renk, stroke_width=cizgi, stroke_fill=(10, 8, 6))
    return im

def ust(s): return s.replace("i", "İ").replace("ı", "I").upper()

def parcalar(K):
    """kelimeleri 1-2'lik gruplara bol (noktalama/uzun kelimede tek)"""
    out, i = [], 0
    while i < len(K):
        a = K[i]; tek = a["w"][-1] in ".,;?!…" or len(a["w"]) > 9
        if not tek and i + 1 < len(K) and K[i + 1]["cumle"] == a["cumle"] and len(a["w"] + K[i + 1]["w"]) <= 14:
            out.append((a["w"] + " " + K[i + 1]["w"], a["s"], K[i + 1]["e"])); i += 2
        else: out.append((a["w"], a["s"], a["e"])); i += 1
    for j in range(len(out) - 1):  # bosluk birakma: bir sonraki parcaya kadar ekranda kalsin (maks 0.6 sn bosluk)
        m, s, e = out[j]; out[j] = (m, s, min(out[j + 1][1], e + 0.6))
    return out

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("proje"); ap.add_argument("--klipler"); ap.add_argument("--muzik"); ap.add_argument("--cikti"); ap.add_argument("--no-wm", action="store_true", help="gezen filigrani kapat")
    A = ap.parse_args(); P = A.proje
    M = json.load(open(os.path.join(P, "metin.json"), encoding="utf-8")); KJ = json.load(open(os.path.join(P, "kelimeler.json"), encoding="utf-8"))
    kl = A.klipler or os.path.join(P, "klipler"); muz = A.muzik or os.path.join(P, M.get("muzik", "muzik.m4a"))
    out = A.cikti or os.path.join(P, "cikti"); os.makedirs(out, exist_ok=True); tmp = os.path.join(out, "_tmp"); os.makedirs(tmp, exist_ok=True)
    tp = float(M.get("tempo", 1.0)); tp = max(tp, min(1.25, sure(os.path.join(P, "ses.wav")) / (float(M.get("maks_sure", 89)) - SES_OFS - KUYRUK)))  # maks sureyi asma
    print("tempo:", round(tp, 3)); K = [dict(k, s=k["s"] / tp, e=k["e"] / tp) for k in KJ["kelimeler"]]
    n = len(M["cumleler"]); ses = os.path.join(P, "ses.wav"); sd = sure(ses) / tp
    bas = [min(k["s"] for k in K if k["cumle"] == i) + SES_OFS for i in range(n)]; bas[0] = 0.0
    toplam = sd + SES_OFS + KUYRUK; bit = bas[1:] + [toplam]
    # sahne klipleri: cumle suresi cumlenin kliplerine bolunur; yavaslat (maks 0.7x) / kes / gerekirse geri oynat, en son kisa dondurma
    seg = []  # (klip adi, hedef sure)
    for i in range(n):
        c = M["cumleler"][i]; ad = (c.get("klipler") if isinstance(c, dict) else None) or [str(i + 1)]
        T = bit[i] - bas[i]; seg += [(a, T / len(ad)) for a in ad]
    parca = []
    for j, (ad, T) in enumerate(seg):
        d = T + (XF if j < len(seg) - 1 else 0); m_ = re.match(r"^(.+?)(?:@([\d.]+))?(z)?$", ad); ofs_k = float(m_.group(2) or 0); zum = bool(m_.group(3))  # "8@3z": 3. sn'den, hafif zoom
        src = os.path.join(kl, f"{m_.group(1)}.mp4"); L = sure(src) - 0.05 - ofs_k; geri = d > L * MAKS_YAVAS + 0.3
        LL = 2 * L if geri else L; f = min(max(d / LL, 1.0), MAKS_YAVAS); pad = max(0.0, d - LL * f) + 0.1
        o = os.path.join(tmp, f"s{j}.mp4"); parca.append((o, d))
        on = "split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0," if geri else ""
        vf = (f"{on}setpts={f:.4f}*PTS,fps={FPS},scale={W}:{H}:flags=lanczos,{'scale=iw*1.12:ih*1.12,crop=' + str(W) + ':' + str(H) + ',' if zum else ''}setsar=1,tpad=stop_mode=clone:stop_duration={pad:.2f},"
              f"trim=duration={d:.3f},setpts=PTS-STARTPTS")
        sh(["ffmpeg", "-v", "error", "-y", "-ss", f"{ofs_k:.2f}", "-i", src, "-an", "-filter_complex" if geri else "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", o])
        print(f"parca {j + 1} ({ad}): {d:.2f} sn, hiz {1 / f:.2f}x, geri {'evet' if geri else 'hayir'}, dondurma {max(0, pad - 0.1):.2f} sn")
    # crossfade zinciri
    inp = sum([["-i", p] for p, _ in parca], []); fc, son, ofs = [], "[0:v]", 0.0
    for i in range(1, len(parca)):
        ofs += parca[i - 1][1] - XF; fc.append(f"{son}[{i}:v]xfade=transition=fade:duration={XF}:offset={ofs:.3f}[x{i}]"); son = f"[x{i}]"
    taban = os.path.join(tmp, "taban.mp4")
    sh(["ffmpeg", "-v", "error", "-y", *inp, "-filter_complex", ";".join(fc), "-map", son, "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", taban])
    # ses: anlatim + muzik (%13, ducking, fade)
    ses_m = os.path.join(tmp, "ses.m4a"); ms = int(SES_OFS * 1000)
    sh(["ffmpeg", "-v", "error", "-y", "-i", ses, "-stream_loop", "-1", "-i", muz, "-filter_complex",
        f"[0:a]atempo={tp},aresample=48000,adelay={ms}|{ms},apad,atrim=0:{toplam:.3f},asplit[v][sc];"
        f"[1:a]aresample=48000,atrim=0:{toplam:.3f},volume=0.13,afade=t=in:d=1.2,afade=t=out:st={toplam - 2.2:.3f}:d=2.2[m];"
        f"[m][sc]sidechaincompress=threshold=0.02:ratio=4:attack=30:release=400[md];"
        f"[v][md]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.95[a]",
        "-map", "[a]", "-ac", "2", "-c:a", "aac", "-b:a", "192k", ses_m])
    # alt yazi karelerini PIL ile bindir
    P2 = [(yazi(ust(m), 104), s + SES_OFS, e + SES_OFS) for m, s, e in parcalar(gosterim(M, K))]
    hs = [yazi(x, 150, ALTIN, FONT_B, cizgi=8) for x in M.get("baslik", "").split("|")]  # "|" = satir sonu
    hook = Image.new("RGBA", (max(h.width for h in hs), sum(h.height - 40 for h in hs) + 40)); yy = 0
    for h in hs: hook.alpha_composite(h, ((hook.width - h.width) // 2, yy)); yy += h.height - 40
    wm = yazi("@animasyon.tarih", 34, cizgi=3, golge=4)
    wm.putalpha(wm.getchannel("A").point(lambda a: a * 55 // 100))
    nf = int(toplam * FPS); dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", taban, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    video = os.path.join(out, "video.mp4")
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", ses_m,
                            "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "copy",
                            "-shortest", "-movflags", "+faststart", video], stdin=subprocess.PIPE)
    CY = int(H * 0.70)
    for fi in range(nf):
        raw = dec.stdout.read(W * H * 3)
        if len(raw) < W * H * 3: break
        t = fi / FPS; im = Image.frombuffer("RGB", (W, H), raw).convert("RGBA")
        if t < HOOK:
            a = min(1, t / 0.2, (HOOK - t) / 0.3); h2 = hook.copy(); h2.putalpha(h2.getchannel("A").point(lambda v: int(v * a)))
            im.alpha_composite(h2, ((W - hook.width) // 2, int(H * 0.40) - hook.height // 2))
        for c, s, e in P2:
            if s <= t < e:
                k = min(1.0, 0.85 + (t - s) * 1.5)  # hafif "pop"
                c2 = c if k >= 1 else c.resize((int(c.width * k), int(c.height * k)), Image.BILINEAR)
                im.alpha_composite(c2, ((W - c2.width) // 2, CY - c2.height // 2)); break
        if not A.no_wm:  # gezen filigran (quiz'lerdeki gibi): ust bantta yavasca suzulur; altyazi (~%70) ve orta/yuzler bos kalir
            wx = int((W - wm.width) / 2 + ((W - wm.width) / 2 - 40) * math.sin(t * 0.21))
            wy = int(H * 0.15 - wm.height / 2 + H * 0.07 * math.sin(t * 0.13 + 1.1))
            im.alpha_composite(wm, (wx, wy))
        enc.stdin.write(im.convert("RGB").tobytes())
    enc.stdin.close(); enc.wait(); dec.stdout.close(); dec.kill(); dec.wait()  # taban uzunsa decoder bloklanmasin
    # kapak
    ks = M.get("kapak_sahne", n) - 1; kt = bas[ks] + 0.75 * (bit[ks] - bas[ks])
    kp = os.path.join(tmp, "kapak.png"); sh(["ffmpeg", "-v", "error", "-y", "-ss", f"{kt:.2f}", "-i", taban, "-frames:v", "1", kp])
    im = Image.open(kp).convert("RGBA"); g = Image.new("RGBA", (W, H)); gd = ImageDraw.Draw(g)
    for y in range(H): gd.line([(0, y), (W, y)], fill=(0, 0, 0, int(170 * max(0, (y - H * 0.45) / (H * 0.55)))))
    im.alpha_composite(g); kb = M.get("kapak_baslik", M.get("baslik", "").replace("|", " ")).split(" ")
    satirlar = [" ".join(kb[:-2]), " ".join(kb[-2:])] if len(kb) > 2 else [" ".join(kb)]
    y = int(H * 0.66)
    for j, s in enumerate(satirlar):
        t_ = yazi(s, 120 if j else 96, ALTIN if j else (255, 255, 255), FONT_B if j else FONT, cizgi=7)
        im.alpha_composite(t_, ((W - t_.width) // 2, y)); y += t_.height - 10
    im.convert("RGB").save(os.path.join(out, "kapak.jpg"), quality=92)
    if M.get("aciklama"): open(os.path.join(out, "aciklama.txt"), "w", encoding="utf-8").write(M["aciklama"])
    print("bitti:", video, round(sure(video), 2), "sn")

if __name__ == "__main__": main()
