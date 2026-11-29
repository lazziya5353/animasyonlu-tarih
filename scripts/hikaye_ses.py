#!/usr/bin/env python3
"""Hikaye seslendirme: projects/<slug>/metin.json -> ses.wav + kelimeler.json
Gemini TTS (TEK istek, tum metin); olmazsa Edge TTS. Kelime zamanlari faster-whisper ile, orijinal metne hizalanir.
  hikaye_ses.py <proje_klasoru>
"""
import difflib, json, os, re, subprocess, sys
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import satir_ses as S

def norm(t): return re.sub(r"[^a-zçğıöşü0-9]", "", t.replace("İ", "i").replace("I", "ı").lower().translate(str.maketrans("âîûÂÎÛ", "aiuaiu")))

def main(p):
    M = json.load(open(os.path.join(p, "metin.json"), encoding="utf-8"))
    # cumle: duz metin ya da {"seslendirme": konusulan, "altyazi": gosterilen (ops.), "klipler": [...] (ops.)}
    cum = [c["seslendirme"] if isinstance(c, dict) else c for c in M["cumleler"]]; metin = " ".join(cum); motor = "gemini"
    try:
        if os.environ.get("ZORLA_EDGE"): raise SystemExit("edge zorlandi")
        a = S.tts(metin, M.get("ses", "Charon"), M.get("stil", "")); sr = S.SR
    except SystemExit as e:
        print("Gemini olmadi:", e, "-> Edge"); motor = "edge"
        a = S.edge_tts(metin, M.get("edge_ses", "tr-TR-AhmetNeural"), "-5%"); sr = S.SR
    sf.write(os.path.join(p, "ses.wav"), a, sr)
    from faster_whisper import WhisperModel
    wm = WhisperModel("small", compute_type="int8")
    a16 = np.interp(np.arange(0, len(a) / sr, 1 / 16000), np.arange(len(a)) / sr, a).astype(np.float32)
    segs, _ = wm.transcribe(a16, language="tr", word_timestamps=True, initial_prompt=metin)
    W = [(w.word.strip(), w.start, w.end) for s in segs for w in s.words]
    O = []  # orijinal kelimeler
    for i, c in enumerate(cum):
        for w in c.split(): O.append({"w": w, "cumle": i})
    a_n = [norm(x["w"]) for x in O]; b_n = [norm(w[0]) for w in W]
    sm = difflib.SequenceMatcher(None, a_n, b_n, autojunk=False)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1): O[i1 + k]["s"], O[i1 + k]["e"] = W[j1 + k][1], W[j1 + k][2]
        elif tag == "replace" and j2 > j1:
            t0, t1 = W[j1][1], W[j2 - 1][2]; n = i2 - i1
            for k in range(n): O[i1 + k]["s"], O[i1 + k]["e"] = t0 + (t1 - t0) * k / n, t0 + (t1 - t0) * (k + 1) / n
    dur = len(a) / sr
    for i, o in enumerate(O):  # eslesmeyenleri komsulardan doldur
        if "s" not in o:
            prv = next((O[j]["e"] for j in range(i - 1, -1, -1) if "e" in O[j]), 0.0)
            nxt = next((O[j]["s"] for j in range(i + 1, len(O)) if "s" in O[j]), dur)
            o["s"], o["e"] = prv, max(prv + 0.05, min(nxt, prv + 0.4))
    eslesen = sum(1 for t in sm.get_opcodes() if t[0] == "equal" for _ in range(t[2] - t[1]))
    json.dump({"motor": motor, "ses": M.get("ses") if motor == "gemini" else M.get("edge_ses"), "sure": dur,
               "eslesme": f"{eslesen}/{len(O)}", "kelimeler": O, "whisper": [w[0] for w in W]},
              open(os.path.join(p, "kelimeler.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("motor:", motor, "sure:", round(dur, 1), "eslesme:", eslesen, "/", len(O))

if __name__ == "__main__": main(sys.argv[1])
