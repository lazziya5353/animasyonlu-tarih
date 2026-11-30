# python3 tests/toplu_ui_test.py — 📥 Toplu ekle + format bankası (sahte /api, 390 px, tüm sayfalar)
import json, subprocess, sys, time, pathlib
from playwright.sync_api import sync_playwright
KOK = pathlib.Path(__file__).resolve().parent.parent
B = json.loads((KOK / "data/soru_bankasi.json").read_text())
B["sorular"].append({"id": "t9001", "format": "dogru_yanlis", "sayfa": "tarih", "harf": "", "soru": "Ay bir gezegendir", "cevap": "YANLIŞ", "kisa": "YANLIŞ", "alt": "uydu", "durum": "kullanilmamis", "supheli": False, "zorluk": "Orta", "donem": ""})
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8766", "-d", str(KOK / "dashboard")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); cagri = []
def api(route):
    b = json.loads(route.request.post_data or "{}"); a = b.get("action"); cagri.append(b)
    out = {"banka_oku": {"banka": B}, "studyo_sorulanlar": {"proje": [], "studyo": [], "yayinda": []}, "quiz_liste": {"quizler": []},
           "banka_ekle": {"ok": True, "ozet": {"eklenen": 2, "atlanan": 1}}, "studyo_olustur": {"ok": True, "slug": "dogru-yanlis-tarih-9"}}.get(a, {})
    route.fulfill(status=200, content_type="application/json", body=json.dumps(out))
METIN = "BÖLÜM 1\n1.\tGüneş bir yıldızdır\tDOĞRU\tAna kol\n\n2) Ay bir gezegendir | yanlış | uydu\nbozuk\nOsmanlı 1299'da kuruldu | D | Söğüt"
try:
    with sync_playwright() as p:
        br = p.chromium.launch()
        for tema in ["tarih", "spor", "astro"]:
            pg = br.new_page(viewport={"width": 390, "height": 860}); hata = []; pg.on("pageerror", lambda e: hata.append(str(e)))
            pg.add_init_script("localStorage.setItem('at_token','x')"); pg.route("**/api", api)
            pg.goto(f"http://localhost:8766/hizli-studyo.html?tema={tema}"); pg.wait_for_function("document.querySelector('#bk-say').textContent.includes('kullanılmamış')")
            pg.click("#format [data-v=dogru_yanlis]"); pg.wait_for_timeout(200)
            assert pg.is_visible("#banka-kart") and not pg.is_visible("#bk-harfler") and not pg.is_visible("#bk-doldur")
            print(tema, "sayaç:", pg.inner_text("#bk-say"))
            pg.click("[data-katla=bk-toplu-kutu]"); pg.fill("#bk-toplu-metin", METIN); pg.click("#bk-toplu-onizle"); pg.wait_for_timeout(150)
            oz = pg.inner_text("#bk-toplu-ozet"); print(" önizleme:", oz)
            if tema == "tarih": assert oz.startswith("2 eklenecek · 1 hatalı · 1 zaten var"), oz
            else: assert oz.startswith("3 eklenecek · 1 hatalı · 0 zaten var"), oz
            pg.click("#bk-toplu-ekle"); pg.wait_for_timeout(300)
            c = [x for x in cagri if x.get("action") == "banka_ekle"][-1]; assert c["format"] == "dogru_yanlis" and c["sayfa"] == tema and c["satirlar"][0]["cevap"] == "DOĞRU"
            print(" kayıt:", pg.inner_text("#bk-toplu-ozet"))
            # liste + Kullan (tarih)
            pg.click("[data-katla=bk-liste-kutu]"); pg.wait_for_timeout(100)
            if tema == "tarih":
                pg.click("#bk-liste [data-id=t9001] [data-bk=kullan]"); pg.wait_for_timeout(400)
                assert "Ay bir gezegendir | YANLIŞ | uydu" in pg.input_value("#metin"), pg.input_value("#metin")
            # mobil: taşma yok, banka kartı düğmeleri ≥40 px
            gen = pg.evaluate("document.documentElement.scrollWidth"); assert gen <= 390, gen
            kucuk = pg.eval_on_selector_all("#banka-kart button", "b=>b.filter(x=>x.offsetParent&&x.getBoundingClientRect().height<40).map(x=>x.textContent.trim().slice(0,20))"); assert not kucuk, kucuk
            pg.locator("#banka-kart").screenshot(path=f"/tmp/toplu_{tema}.png")
            pg.click("#format [data-v=harf]"); pg.wait_for_timeout(200); assert pg.is_visible("#bk-harfler") and pg.is_visible("#bk-doldur")
            assert not hata, hata; pg.close()
    print("toplu_ui_test ok")
finally: srv.terminate()
