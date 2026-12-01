"""Panelden yuklenen dis ses (ElevenLabs vb.) icin yardimci.
  harici_ses.py hazirla <slug>   -> projects/<slug>/ses_harici.* varsa (parcaliysa birlestirir) ffmpeg ile ses.wav yapar
                                    (mono, 24000 Hz, loudnorm). Cikis kodu 0 = dis ses kullanildi, 3 = dis ses yok.
  harici_ses.py hata <kontrol.log> -> kontrol bekcisi dustuyse Turkce hata satirini basar.
  harici_ses.py bol <slug>       -> "Kendi sesim" (Hizli Studyo): ses.wav'i ~1 sn'lik sessizliklerden 2n+2 satira boler
                                    (giris, her harf icin soru [+ cevap, cevap_oku true ise], kapanis) -> segmentler.json. Sayi tutmazsa HATA + supheli harfler.
"""
import glob, os, re, subprocess, sys

ORNEK = 24000  # quiz_studyo_ses.py / generate_assets.py ile ayni ornekleme hizi
TR_ABC = "ABCÇDEFGĞHIİJKLMNOÖPRSŞTUVYZ"
UZANTI = ("mp3", "wav", "m4a", "aac", "mp4", "mov", "webm")   # video da olur: ffmpeg yalniz sesini alir (-vn)

def bul(d):
    for ext in UZANTI:
        p = os.path.join(d, f"ses_harici.{ext}")
        parc = sorted(glob.glob(p + ".part*"))
        if parc:  # buyuk dosya parca parca yuklendi: birlestir
            with open(p, "wb") as o:
                for x in parc: o.write(open(x, "rb").read())
        if os.path.exists(p) and os.path.getsize(p) > 0: return p
    return None

def hazirla(slug):
    d = os.path.join("projects", slug); src = bul(d)
    if not src: print("dis ses yok, Gemini TTS kullanilacak"); return 3
    out = os.path.join(d, "ses.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vn", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", str(ORNEK), "-ac", "1", out], check=True)
    print(f"dis ses kullanildi: {src} -> {out}"); return 0

def hata(log):
    t = open(log, encoding="utf-8", errors="ignore").read()
    satir = [l for l in t.splitlines() if re.search(r"eslesm|uyusm|ses yok|ic durak|kayma", l, re.I)]
    x = 0
    for l in satir:
        m = re.search(r"soru (\d+)", l) or re.search(r"bekci (\d+)\.", l)
        if m: x = int(m.group(1)); break
        m = re.search(r'"([A-ZÇĞİÖŞÜ]) (soru|cevap)', l)
        if m and m.group(1) in TR_ABC: x = TR_ABC.index(m.group(1)) + 1; break
        if "giris" in l: x = 0; break
    print(f"::error::Yüklenen ses metinle eşleşmiyor: {x}. sorudan sonra kayma var")
    print(f"Yüklenen ses metinle eşleşmiyor: {x}. sorudan sonra kayma var")

def bol(slug):
    import json
    import numpy as np
    d = os.path.join("projects", slug); S = json.load(open(os.path.join(d, "script.json")))
    L0 = [x["lines"][0] for x in S["sahneler"]]; N = (len(L0) - 2)//2
    co = S.get("cevap_oku", True) is not False   # Hayir: yalniz giris + sorular + kapanis kaydedilir (1 + N + 1)
    tip = ("sorusu", "cevabı") if co else ("sorusu",)
    L = [L0[0]] + [L0[1+2*i+j] for i in range(N) for j in range(len(tip))] + [L0[-1]]; E = len(L)
    kartf = S.get("format") in ("dogru_yanlis", "soz_kimin", "cengel")   # kart formatlari: ayni 1 + N(x2) + 1 satir duzeni, etiket "3. soru"
    etiket = ["giriş"] + [(f"{i+1}. soru" + ("" if t == "sorusu" else " cevabı")) if kartf else f"{L0[1+2*i].split(' harfi.')[0]} {t}" for i in range(N) for t in tip] + ["kapanış"]
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(d, "ses.wav"), "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.float32); k = 160; fr = np.sqrt((a[:len(a)//k*k].reshape(-1, k)**2).mean(1))
    esik = max(10**(-45/20), np.percentile(fr[fr > 0], 30) * 0.5) if (fr > 0).any() else 1e-4; q = fr < esik
    sil, j = [], 0   # 10 ms kareler; >= 0.45 sn sessizlik = satir arasi
    while j < len(q):
        if q[j]:
            e = j
            while e < len(q) and q[e]: e += 1
            if j > 0 and e < len(q) and e - j >= 45: sil.append((j, e))
            j = e
        else: j += 1
    ses = np.where(~q)[0]
    if not len(ses): print("HATA: Yüklenen ses dosyası sessiz"); return 1
    bas, son = ses[0], ses[-1] + 1
    sil = [g for g in sil if g[0] > bas and g[1] < son]
    fazla = len(sil) + 1 - E
    if fazla >= max(2, N//2) and sorted(g[1] - g[0] for g in sil)[fazla - 1] >= 70:  # cok fazla UZUN bosluk = fazla satir okunmus
        print(f"::error::Kendi sesim: {len(sil) + 1} satır bulundu, {E} olmalı." + ("" if co else " Cevapları da seslendir = Hayır seçili, cevapları okuma."))
        print(f"HATA: Kendi sesim: {len(sil) + 1} satır bulundu, {E} olmalı (fazla satır){'' if co else '; cevaplar okunmuş olabilir'}")
        return 1
    if fazla > 0:   # fazla bosluk (satir ici nefes): en kisa bosluklar birlestirilir
        sil = sorted(sorted(sil, key=lambda g: g[1] - g[0])[fazla:])
        print(f"uyari: {fazla} kısa duraklama satır içi sayıldı")
    if len(sil) + 1 != E:
        # supheli satirlar: beklenen (karakter orani) ile bulunan sure karsilastirilir, ilk sapan satir bildirilir
        top = son - bas; ch = [len(x) for x in L]; oran = top / sum(ch)
        bul = [g[0] for g in sil] + [son]; t0 = bas; sup = []
        for i, b in enumerate(bul):
            if i >= E: break
            bek = ch[i] * oran
            if (b - t0) > 1.6 * bek or (b - t0) < 0.5 * bek: sup.append(f"{etiket[i]} (\"{L[i][:40]}\")")
            t0 = b
            if len(sup) >= 3: break
        print(f"::error::Kendi sesim: {len(sil) + 1} satır bulundu, {E} olmalı (giriş + {N} soru{' ve cevap' if co else ''} + kapanış). Şüpheli: {', '.join(sup[:1]) or 'baştan kontrol et'}. Satırlar arasında ~1 sn sessizlik bırak.")
        print(f"HATA: Kendi sesim: {len(sil) + 1} satır bulundu, {E} olmalı. Şüpheli yer: {', '.join(sup) or 'baştan kontrol et'}")
        return 1
    sinir = [bas] + [x for g in sil for x in g] + [son]
    seg = [{"satir": L[i], "bas": round(max(0, sinir[2*i] - 4) * 0.01, 3), "bit": round(min(len(fr), sinir[2*i+1] + 8) * 0.01, 3)} for i in range(E)]
    json.dump({"kaynak": "kendi-ses", "segmentler": seg}, open(os.path.join(d, "segmentler.json"), "w"), ensure_ascii=False, indent=1)
    print(f"kendi ses: {E} satır ayrıldı -> segmentler.json"); return 0

if __name__ == "__main__":
    if sys.argv[1] == "bol": sys.exit(bol(sys.argv[2]))
    if sys.argv[1] == "hazirla": sys.exit(hazirla(sys.argv[2]))
    if sys.argv[1] == "hata": hata(sys.argv[2])
