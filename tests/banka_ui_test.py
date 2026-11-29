# python3 tests/banka_ui_test.py [xlsx] — Hızlı Stüdyo Soru Bankası arayüzü (sahte /api ile)
import json, subprocess, sys, time, os, pathlib
from playwright.sync_api import sync_playwright
KOK = pathlib.Path(__file__).resolve().parent.parent
B = json.loads((KOK / "data/soru_bankasi.json").read_text())
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8765", "-d", str(KOK / "dashboard")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
cagri = []
def api(route):
    b = json.loads(route.request.post_data or "{}"); a = b.get("action"); cagri.append(b)
    out = {"banka_oku": {"banka": B}, "studyo_sorulanlar": {"proje": [], "studyo": [], "yayinda": []}, "quiz_liste": {"quizler": []},
           "banka_ekle": {"ok": True, "ozet": {"eklenen": 0, "atlanan": 800}}, "banka_isaretle": {"ok": True, "n": 1},
           "studyo_olustur": {"ok": True, "slug": "her-harfe-tarih-99"}, "studyo_durum": {"slug": "her-harfe-tarih-99", "asama": "sirada"}}.get(a, {})
    route.fulfill(status=200, content_type="application/json", body=json.dumps(out))
try:
    with sync_playwright() as p:
        br = p.chromium.launch(); pg = br.new_page(viewport={"width": 430, "height": 900})
        hata = []; pg.on("pageerror", lambda e: hata.append(str(e)))
        pg.add_init_script("localStorage.setItem('at_token','x')")
        pg.route("**/api", api)
        pg.goto("http://localhost:8765/hizli-studyo.html"); pg.wait_for_function("document.querySelector('#bk-say').textContent.includes('kullanılmamış')")
        print("sayaç:", pg.inner_text("#bk-say")); assert "400 kullanılmamış" in pg.inner_text("#bk-say")
        print("az kalan harfler:", pg.eval_on_selector_all("#bk-harfler button.az, #bk-harfler button.yok", "b=>b.map(x=>x.innerText.replace('\\n',''))"))
        pg.screenshot(path="/tmp/bk1.png", full_page=False)
        pg.click("#bk-doldur"); pg.wait_for_timeout(300)
        n = pg.locator("#liste .soru").count(); print("dolduruldu:", n, "|", pg.inner_text("#bk-mesaj")); assert n >= 22
        assert pg.locator("[data-is=degistir]").count() == n
        once = pg.input_value("#liste .soru >> nth=0 >> input[data-k=soru]")
        pg.click("[data-is=degistir] >> nth=0"); pg.wait_for_timeout(200)
        sonra = pg.input_value("#liste .soru >> nth=0 >> input[data-k=soru]"); print("değiştir:", once[:40], "→", sonra[:40]); assert once != sonra
        assert pg.inner_text("#liste .soru >> nth=0 >> .harf").startswith("A")
        print("süre:", pg.inner_text("#sure").replace("\n", " ")[:160])
        # Dönem filtresi
        pg.select_option("#bk-donem", "İslam Tarihi"); pg.once("dialog", lambda d: d.accept()); pg.click("#bk-doldur"); pg.wait_for_timeout(300)
        ids = pg.eval_on_selector_all("#liste .rozet", "r=>r.map(x=>x.textContent).filter(t=>t.startsWith('banka'))")
        don = {next(x for x in B["sorular"] if x["id"] == i.split()[1])["donem"] for i in ids}; print("İslam Tarihi doldur:", len(ids), don); assert don == {"İslam Tarihi"}
        # 7 harfi çıkar → sığmalı, oluştur → banka_id gider
        for k in range(7): pg.check(f"#liste .soru >> nth={k} >> [data-is=cikT]")
        pg.wait_for_timeout(200); print("engel:", pg.inner_text("#engel"))
        pg.click("#olustur"); pg.wait_for_timeout(500)
        ol = [c for c in cagri if c["action"] == "studyo_olustur"][-1]
        print("gönderilen:", len(ol["sorular"]), "soru, banka_id'li:", sum(1 for q in ol["sorular"] if q.get("banka_id"))); assert all(q.get("banka_id") for q in ol["sorular"])
        # şüpheli listesi + işaretle
        pg.select_option("#bk-durum", "supheli"); pg.evaluate("localStorage.removeItem('x')"); (pg.is_visible('#bk-liste-kutu') or pg.click("[data-katla=bk-liste-kutu]")); pg.wait_for_timeout(200)
        print("şüpheli liste:", pg.locator("#bk-liste .bk-oge").count())
        # Excel yükleme (gerçek dosya) → önizleme
        if len(sys.argv) > 1:
            (pg.is_visible('#bk-yukle-kutu') or pg.click("[data-katla=bk-yukle-kutu]"))
            pg.set_input_files("#bk-dosya", sys.argv[1]); pg.wait_for_function("document.querySelector('#bk-onizle').textContent.includes('satır')", timeout=15000)
            print("excel önizleme:", pg.inner_text("#bk-onizle"))
            csv = "/tmp/yeni.csv"; open(csv, "w").write("Harf;Dönem;Soru Metni;Cevap;Kısa Bilgi Notu;Zorluk\nA;Yakın Tarih;Deneme sorusu nedir acaba?;ATATÜRK;1881;Kolay\nB;Yakın Tarih;İkinci deneme hangisi olabilir?;KARS;x;Orta\n")
            pg.set_input_files("#bk-dosya", csv); pg.wait_for_function("document.querySelector('#bk-onizle').textContent.includes('satır okundu')")
            print("csv önizleme:", pg.inner_text("#bk-onizle")); pg.click("#bk-ekle"); pg.wait_for_timeout(400)
            e = [c for c in cagri if c["action"] == "banka_ekle"][-1]; print("banka_ekle:", e["sayfa"], len(e["satirlar"]), e["satirlar"][0])
        pg.screenshot(path="/tmp/bk2.png", full_page=True)
        assert not hata, hata; print("UI TAMAM")
        br.close()
finally:
    srv.terminate()
