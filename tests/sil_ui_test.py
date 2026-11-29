# python3 tests/sil_ui_test.py — 🗑 satır içi sil (gelen.html öneriler + takipçi, Hızlı Stüdyo öneri paneli + bekleyen), sahte /api
import json, subprocess, sys, time, pathlib
from playwright.sync_api import sync_playwright
KOK = pathlib.Path(__file__).resolve().parent.parent; OUT = pathlib.Path("/home/claude/onizleme"); OUT.mkdir(exist_ok=True)
B = json.loads((KOK / "data/soru_bankasi.json").read_text())
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8768", "-d", str(KOK / "dashboard")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
Q = lambda k, d="inceleniyor", bid=None: {"kod": k, "tur": "soru", "harf": "A", "soru": f"Soru {k} nedir?", "cevap": "Ankara", "alt": "", "gonderen": "anonim", "durum": d, "zaman": "2026-11-29T10:00:00Z", "goruldu": "x", **({"banka_id": bid} if bid else {})}
DB = {k: Q(k) for k in ["AAAAA1", "AAAAA2"]}; DB["VIDEO1"] = Q("VIDEO1", "bankaya_eklendi", "t0001"); sil = []
def api(route):
    b = json.loads(route.request.post_data or "{}"); a = b.get("action"); st = 200
    if a == "iletisim_sil":
        sil.append(b)
        if b.get("kod") == "VIDEO1": st, out = 409, {"hata": "Bu soru videoda kullanıldı (her-harfe-tarih-3) — silinemez, geçmiş bozulur."}
        else: DB.pop(b.get("kod"), None); out = {"ok": True}
    elif a == "iletisim_liste": out = {"liste": [x for x in DB.values() if b.get("tur") == "soru"]}
    elif a == "oneri_liste": out = {"liste": list(DB.values())}
    elif a == "takipci_sorulari": out = {"liste": [{"kod": x["kod"], "banka_id": x.get("banka_id"), "harf": "A", "soru": x["soru"], "cevap": "ANKARA", "soran": "anonim", "durum": "videoda" if x["kod"] == "VIDEO1" else "bekliyor", "kayit": x} for x in DB.values()]}
    else: out = {"banka_oku": {"banka": B}, "studyo_sorulanlar": {"proje": [], "studyo": [], "yayinda": []}, "iletisim_sayac": {"toplam": 1}}.get(a, {})
    route.fulfill(status=st, content_type="application/json", body=json.dumps(out))
try:
    with sync_playwright() as p:
        br = p.chromium.launch(); pg = br.new_page(viewport={"width": 430, "height": 900}); hata = []; pg.on("pageerror", lambda e: hata.append(str(e)))
        pg.add_init_script("localStorage.setItem('at_token','x'); localStorage.setItem('gelen_sek','soru')"); pg.route("**/api", api)
        pg.goto("http://localhost:8768/gelen.html"); pg.wait_for_selector("[data-kod=AAAAA1]")
        pg.click("[data-kod=AAAAA1] [data-sil-kod]"); assert "Silinsin mi?" in pg.inner_text("[data-kod=AAAAA1]") and not sil
        pg.click("[data-kod=AAAAA1] [data-sil-hayir]"); assert pg.locator("[data-kod=AAAAA1] [data-sil-kod]").count() == 1 and pg.locator(".dt-arka").count() == 0
        pg.click("[data-kod=AAAAA1] [data-sil-kod]"); pg.click("[data-kod=AAAAA1] [data-sil-evet]"); pg.wait_for_timeout(400)
        assert pg.locator("[data-kod=AAAAA1]").count() == 0 and sil[-1]["kod"] == "AAAAA1"
        pg.click("[data-s=takipci]"); pg.wait_for_selector("tr[data-t]"); r = pg.locator("tr[data-t]", has_text="VIDEO1")
        r.locator("[data-sil-kod]").click(); r.locator("[data-sil-evet]").click(); pg.wait_for_timeout(400)
        assert "videoda kullanıldı" in r.inner_text(), r.inner_text(); pg.screenshot(path=str(OUT / "sil-red.png"))
        hs = br.new_page(viewport={"width": 1400, "height": 900}); hs.on("pageerror", lambda e: hata.append(str(e))); hs.add_init_script("localStorage.setItem('at_token','x')"); hs.route("**/api", api)
        hs.goto("http://localhost:8768/hizli-studyo.html"); hs.wait_for_timeout(1200)
        n = hs.locator("#on-liste [data-sil-kod]").count(); assert n >= 1, n
        hs.locator("#on-liste [data-sil-kod]").first.click(); hs.locator("#on-liste [data-sil-evet]").click(); hs.wait_for_timeout(500)
        assert sil[-1]["kod"] == "AAAAA2" and hs.locator("#on-liste [data-sil-kod]").count() == n - 1
        assert not hata, hata; print("sil UI ✓")
finally: srv.terminate()
