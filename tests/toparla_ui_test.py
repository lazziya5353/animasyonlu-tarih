# python3 tests/toparla_ui_test.py — 🪄 Düzenle önerisi paneli (detay penceresi, sahte /api) → /home/claude/onizleme/toparla.png
import json, subprocess, sys, time, pathlib
from playwright.sync_api import sync_playwright
KOK = pathlib.Path(__file__).resolve().parent.parent; OUT = pathlib.Path("/home/claude/onizleme"); OUT.mkdir(exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8767", "-d", str(KOK / "dashboard")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
X = {"kod": "TPK123", "tur": "soru", "harf": "A", "soru": "1960 Askerî Darbesi'nde radyodan darbe bildirgesini okuyan kişi kimdir?", "cevap": "Alparslan Türkeş", "alt": "27 Mayıs 1960 - Albay - ", "gonderen": "@kaan.tarih", "durum": "inceleniyor", "zaman": "2026-11-29T10:00:00Z", "goruldu": "x", "eslesmeler": []}
cagri = []
def api(route):
    b = json.loads(route.request.post_data or "{}"); cagri.append(b)
    out = {"kayit": {**X, **({k: b[k] for k in ("harf", "soru", "cevap", "alt") if k in b}), **({"durum": "bankaya_eklendi", "banka_id": "t0999"} if b.get("is") == "bankaya_ekle" else {})}}
    route.fulfill(status=200, content_type="application/json", body=json.dumps(out))
try:
    with sync_playwright() as p:
        br = p.chromium.launch(); pg = br.new_page(viewport={"width": 640, "height": 1100}, device_scale_factor=2); hata = []; pg.on("pageerror", lambda e: hata.append(str(e)))
        pg.add_init_script("localStorage.setItem('at_token','x')"); pg.route("**/api", api); pg.goto("http://localhost:8767/gelen.html"); pg.wait_for_timeout(400)
        pg.evaluate("""x => Detay.ac(x, { api: (a, b) => fetch('/api', { method: 'POST', body: JSON.stringify({ action: a, ...b }) }).then(r => r.json()) })""", X); pg.wait_for_timeout(400)
        n0 = len(cagri); pg.click('[data-dt="bankaya_ekle"]'); pg.wait_for_selector("#dt-tp"); assert len(cagri) == n0, "önizleme önce gelir, istek yok"
        assert pg.input_value('[data-tp="alt"]') == "27 Mayıs 1960 · Albay" and pg.input_value('[data-tp="cevap"]') == "ALPARSLAN TÜRKEŞ"
        assert "→" in pg.inner_text("#dt-tp") and "sn" in pg.inner_text("#dt-tp")
        pg.locator(".dt-kutu").screenshot(path=str(OUT / "toparla.png"))
        pg.click('[data-dt="tp_vazgec"]'); assert pg.locator("#dt-tp").count() == 0
        pg.click('[data-dt="toparla"]'); pg.click('[data-dt="tp_onay"]'); pg.wait_for_timeout(400)
        s = [c for c in cagri if c.get("is") == "bankaya_ekle"][-1]; assert s["alt"] == "27 Mayıs 1960 · Albay" and s["toparla"] is True and "kişi" not in s["soru"], s
        assert not hata, hata; print("toparla UI ✓")
finally: srv.terminate()
