"""Gemini TTS istek sayaci (tahmini; Gemini API kalan kota vermez). Anahtar degeri ASLA yazilmaz.
  ekle <n>          : GEMINI_SAYAC dosyasina n istek ekle
  kota              : kota (429) goruldu
  edge              : Gemini kullanilamadi, Edge'e dusuldu (GEMINI_ANAHTAR_YOK=1 ise anahtar eksik: kota sayilmaz)
  yaz <1|2> <cikti> : {anahtar, istek, kota, edge, anahtar_yok, gun(America/Los_Angeles)} -> cikti"""
import json, os, sys, datetime
from zoneinfo import ZoneInfo

def _yol(): return os.environ.get("GEMINI_SAYAC") or ""
def _oku():
    p = _yol()
    try: return json.load(open(p)) if p and os.path.exists(p) else {}
    except Exception: return {}
def _kaydet(d):
    p = _yol()
    if p: json.dump(d, open(p, "w"))

def ekle(n=1):
    if not _yol(): return
    d = _oku(); d["istek"] = int(d.get("istek", 0)) + int(n); _kaydet(d)
def kota():
    if not _yol(): return
    d = _oku(); d["kota"] = True; _kaydet(d)

if __name__ == "__main__":
    k = sys.argv[1]
    if k == "ekle": ekle(int(sys.argv[2]) if len(sys.argv) > 2 else 1)
    elif k == "kota": kota()
    elif k == "edge" and _yol():
        d = _oku(); d["edge"] = True
        if os.environ.get("GEMINI_ANAHTAR_YOK") == "1": d["anahtar_yok"] = True
        _kaydet(d)
    elif k == "yaz":
        d = _oku(); gun = datetime.datetime.now(ZoneInfo("America/Los_Angeles")).strftime("%Y-%m-%d")
        json.dump({"anahtar": "2" if sys.argv[2] == "2" else "1", "istek": int(d.get("istek", 0)), "kota": bool(d.get("kota")), "edge": bool(d.get("edge")),
                   "anahtar_yok": bool(d.get("anahtar_yok")), "gun": gun}, open(sys.argv[3], "w"))
