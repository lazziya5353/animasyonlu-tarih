# python3 tests/cengel_ui_test.py — 🧩 Çengel Bulmaca (sahte /api, 390 px, tüm sayfalar): liste ✓/✗, ⚡ çıkar, önizleme karesi, Oluştur isteği (tohum + sorular)
import json, subprocess, sys, time, pathlib
from playwright.sync_api import sync_playwright
KOK = pathlib.Path(__file__).resolve().parent.parent
CIKTI = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cengel_ui"); CIKTI.mkdir(parents=True, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8767", "-d", str(KOK / "dashboard")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); cagri = []
def api(route):
    b = json.loads(route.request.post_data or "{}"); a = b.get("action"); cagri.append(b)
    out = {"banka_oku": {"banka": {"sorular": []}}, "studyo_sorulanlar": {"proje": [], "studyo": [], "yayinda": []}, "quiz_liste": {"quizler": []}, "studyo_olustur": {"ok": True, "slug": "cengel-astro-1"}}.get(a, {})
    route.fulfill(status=200, content_type="application/json", body=json.dumps(out))
BURC = [("Ateş grubunun ilk burcu", "KOÇ"), ("Venüs'ün yönettiği toprak burcu", "BOĞA"), ("Merkür'ün yönettiği hava burcu", "İKİZLER"), ("Ay'ın yönettiği su burcu", "YENGEÇ"), ("Güneş'in yönettiği burç", "ASLAN"),
        ("Mükemmeliyetçi toprak burcu", "BAŞAK"), ("Dengeyi seven hava burcu", "TERAZİ"), ("Plüton'un yönettiği su burcu", "AKREP"), ("Okçu sembollü ateş burcu", "YAY"), ("Satürn'ün yönettiği toprak burcu", "OĞLAK"),
        ("Su taşıyıcısı sembollü burç", "KOVA"), ("Neptün'ün yönettiği su burcu", "BALIK")]
METIN = "\n".join(f"{i+1}. {a} | {b}" for i, (a, b) in enumerate(BURC)) + "\nHiç ortak harfi olmayan | ÜFÜ"
try:
    with sync_playwright() as p:
        br = p.chromium.launch()
        for tema in ["astro", "tarih", "spor"]:
            pg = br.new_page(viewport={"width": 390, "height": 860}); hata = []; pg.on("pageerror", lambda e: hata.append(str(e)))
            pg.add_init_script("localStorage.clear(); localStorage.setItem('at_token','x')"); pg.route("**/api", api)
            pg.goto(f"http://localhost:8767/hizli-studyo.html?tema={tema}"); pg.wait_for_timeout(600)
            pg.click("#format [data-v=cengel]"); pg.wait_for_timeout(100)
            assert pg.is_visible("#cg-kutu") and pg.is_visible("#oniz-kart") and pg.is_visible("#olustur")
            pg.fill("#metin", METIN); pg.wait_for_timeout(900)
            d = pg.inner_text("#durum"); print(tema, "durum:", d.splitlines()[0] if d else d); assert "12/13 uygun" in d, d
            assert "ortak harfi yok" in pg.inner_text("#liste")
            pg.click("#cg-cikar"); pg.wait_for_timeout(300); d = pg.inner_text("#durum"); assert "12/12 uygun" in d, d
            print(" ızgara:", pg.inner_text("#cg-durum").replace("\n", " "))
            print(" süre:", pg.inner_text("#sure").splitlines()[0])
            # önizleme: ipucu anı ve kapanış
            pg.select_option("#oz-sec", "2"); pg.click("#oz-oynat"); pg.wait_for_timeout(200)
            pg.evaluate("document.fonts.ready")
            pg.locator("#oniz").screenshot(path=str(CIKTI / f"onizleme_{tema}.png"))
            pg.locator("#cg-kutu").screenshot(path=str(CIKTI / f"izgara_{tema}.png"))
            gen = pg.evaluate("document.documentElement.scrollWidth"); assert gen <= 390, gen
            kucuk = pg.eval_on_selector_all("#cg-kutu button", "b=>b.filter(x=>x.offsetParent&&x.getBoundingClientRect().height<40).map(x=>x.textContent)"); assert not kucuk, kucuk
            okn = pg.input_value("#okunacak").splitlines(); assert len(okn) == 14 and okn[0].startswith("Çengel bulmaca"), okn[:3]
            assert okn[1].startswith("Bir, "), okn[1]
            if tema == "astro":
                pg.click("#cg-karistir"); pg.wait_for_timeout(300)
                if pg.is_enabled("#olustur"):
                    pg.click("#olustur"); pg.wait_for_timeout(500)
                    c = [x for x in cagri if x.get("action") == "studyo_olustur"][-1]; assert c["format"] == "cengel" and c["tohum"] != 7 and len(c["sorular"]) == 12, c
                    print(" oluştur:", c["format"], "tohum", c["tohum"], len(c["sorular"]), "soru")
                else: print(" oluştur kapalı:", pg.inner_text("#engel"))
            assert not hata, hata
        # diğer formatlar etkilenmedi: harf formatında cg kutusu görünmez
        pg = br.new_page(viewport={"width": 390, "height": 860}); pg.add_init_script("localStorage.clear(); localStorage.setItem('at_token','x')"); pg.route("**/api", api)
        pg.goto("http://localhost:8767/hizli-studyo.html"); pg.wait_for_timeout(500); assert not pg.is_visible("#cg-kutu")
        br.close()
    print("cengel ui testi tamam")
finally: srv.terminate()
