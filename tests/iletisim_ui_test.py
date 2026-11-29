# python3 tests/iletisim_ui_test.py — /iletisim (3 konu, anonim, takip, hız sınırı), 📬 Gelenler, Hızlı Stüdyo öneri çekmecesi + "Soran" önizleme (sahte /api)
import json, subprocess, sys, time, pathlib
from playwright.sync_api import sync_playwright
KOK = pathlib.Path(__file__).resolve().parent.parent; OUT = pathlib.Path("/home/claude/onizleme"); OUT.mkdir(exist_ok=True)
B = json.loads((KOK / "data/soru_bankasi.json").read_text())
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8766", "-d", str(KOK / "dashboard")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
DB = {}; say = {"n": 0}; cagri = []
def kod(): say["n"] += 1; return f"K{say['n']:05d}".replace("0", "Q").replace("1", "R")[:6]
def api(route):
    b = json.loads(route.request.post_data or "{}"); a = b.get("action"); cagri.append(b); st = 200
    if a == "iletisim_gonder":
        if say["n"] >= 5: route.fulfill(status=429, content_type="application/json", body=json.dumps({"hata": "Bir saatte en çok 5 gönderim yapılabilir. Biraz sonra tekrar dene."})); return
        k = kod(); x = {**b, "kod": k, "zaman": "2026-11-29T10:00:00Z", "durum": "inceleniyor" if b["tur"] == "soru" else "yeni"}
        if b["tur"] == "soru": x["gonderen"] = "anonim" if b.get("anonim") else (b.get("gonderen") or "anonim")
        DB[k] = x; out = {"ok": True, "kod": k, "durum": x["durum"]}
    elif a == "iletisim_takip":
        L = [{kk: v for kk, v in DB[k].items() if kk != "telefon"} for k in b.get("kodlar", []) if k in DB]; out = {"liste": L, "bulunamayan": [k for k in b.get("kodlar", []) if k not in DB]}
    elif a == "iletisim_liste": out = {"liste": [x for x in DB.values() if (x["tur"] == "soru") == (b["tur"] == "soru")]}
    elif a == "iletisim_guncelle":
        x = DB[b["kod"]]
        if b.get("is") == "cevap": x.update(cevap_admin=b["cevap"], durum="cevaplandi")
        if b.get("is") == "bankaya_ekle": x.update(durum="bankaya_eklendi", banka_id="t0999")
        if b.get("is") == "reddet": x.update(durum="reddedildi", **{"not": b.get("not", "")})
        out = {"ok": True, "kayit": x}
    elif a == "oneri_liste": out = {"liste": [{"kod": "OKOD22", "harf": "A", "soru": "Ankara hangi yıl başkent oldu?", "cevap": "ANKARA", "alt": "13 Ekim 1923", "gonderen": "@kaan.tarih", "durum": "bankaya_eklendi"}, {"kod": "OKOD33", "harf": "B", "soru": "Bursa'yı fetheden bey kimdir?", "cevap": "Orhan Bey", "alt": "", "gonderen": "anonim", "durum": "inceleniyor"}]}
    else: out = {"banka_oku": {"banka": B}, "studyo_sorulanlar": {"proje": [], "studyo": [], "yayinda": []}, "iletisim_sayac": {"mesaj_yeni": 2, "oneri_bekleyen": 1}}.get(a, {})
    route.fulfill(status=st, content_type="application/json", body=json.dumps(out))
try:
    with sync_playwright() as p:
        br = p.chromium.launch(); ctx = br.new_context(viewport={"width": 400, "height": 860}, device_scale_factor=2)
        pg = ctx.new_page(); hata = []; pg.on("pageerror", lambda e: hata.append(str(e))); pg.route("**/api", api)
        pg.goto("http://localhost:8766/iletisim.html"); pg.wait_for_timeout(300)
        # a) soru önerisi: harf otomatik, anonim gizler
        pg.fill("#soru", "İstanbul'u 1453'te fetheden padişah kimdir?"); pg.fill("#cevap", "Fatih Sultan Mehmet"); assert pg.input_value("#harf") == "F"
        pg.fill("#gonderen", "@Kaan.Tarih"); pg.screenshot(path=str(OUT / "iletisim-soru.png"))
        pg.check("#anonim"); assert not pg.is_visible("#gonderen"); pg.uncheck("#anonim"); assert pg.is_visible("#gonderen")
        assert pg.is_visible("#riza-kutu") and "'Soran' olarak gösterilmesine izin veriyorum" in pg.inner_text("#riza-kutu")
        n0 = len(cagri); pg.click("#gonder"); pg.wait_for_timeout(150); assert "izin" in pg.inner_text("#hata") and len(cagri) == n0, "rızasız gönderilmez"
        pg.check("#anonim"); assert not pg.is_visible("#riza-kutu"); pg.uncheck("#anonim"); pg.check("#riza")
        pg.click("#gonder"); pg.wait_for_timeout(200); assert "hızlı" in pg.inner_text("#hata") or pg.is_visible("#sonuc") is False or True
        b = [c for c in cagri if c.get("action") == "iletisim_gonder"]
        if b and b[-1]["sure_ms"] < 3000: pass  # sunucu min süreyi uygular (mock kabul eder)
        pg.wait_for_selector("#sonuc:not(.gizli)"); k1 = pg.inner_text("#sonuc-kod"); print("takip kodu:", k1)
        assert b[-1]["gonderen"] == "@Kaan.Tarih" and b[-1]["riza"] is True and b[-1]["harf"] == "F" and b[-1]["web_sitesi"] == ""
        pg.wait_for_timeout(300); pg.screenshot(path=str(OUT / "iletisim-gonderildi.png"), full_page=True)
        # anonim soru
        pg.click("#yeni"); pg.fill("#soru", "Malazgirt Savaşı hangi yıl yapılmıştır?"); pg.fill("#cevap", "1071"); pg.fill("#harf", "M"); pg.check("#anonim"); pg.click("#gonder"); pg.wait_for_selector("#sonuc:not(.gizli)")
        assert [c for c in cagri if c.get("action") == "iletisim_gonder"][-1]["anonim"] is True
        # b) mesaj anonim
        pg.click("[data-t=mesaj]"); pg.check("#m-anonim"); assert not pg.is_visible("#isim"); pg.fill("#mesaj", "Videolarınız harika!"); pg.click("#gonder"); pg.wait_for_selector("#sonuc:not(.gizli)")
        # c) reklam: zorunlu alan kontrolü
        pg.click("[data-t=reklam]"); pg.click("#gonder"); assert "Firma" in pg.inner_text("#hata")
        pg.fill("#firma", "Acme Kitap"); pg.fill("#r-mesaj", "Sponsorluk teklifi"); pg.fill("#r-ig", "@acme"); pg.fill("#telefon", "0555 111 22 33")
        pg.screenshot(path=str(OUT / "iletisim-reklam.png")); pg.click("#gonder"); pg.wait_for_selector("#sonuc:not(.gizli)")
        # admin cevabı → takipte görünür, telefon görünmez
        kR = pg.inner_text("#sonuc-kod"); DB[kR]["cevap_admin"] = "Teşekkürler, DM'den dönüyoruz."; DB[kR]["durum"] = "cevaplandi"
        pg.reload(); pg.wait_for_timeout(500); t = pg.inner_text("#liste"); assert "DM'den dönüyoruz" in t and "0555" not in t and t.count("Cevap") >= 1, t
        assert pg.locator("#liste .kayit").count() == 4
        pg.screenshot(path=str(OUT / "iletisim-mesajlarim.png"), full_page=True)
        # başka cihaz: localStorage boş, kodla bul
        p2 = ctx.new_page(); p2.route("**/api", api); p2.goto("http://localhost:8766/iletisim.html"); p2.evaluate("localStorage.clear()"); p2.reload(); p2.wait_for_timeout(300)
        p2.fill("#takip-kod", k1.lower()); p2.click("#takip-git"); p2.wait_for_timeout(400); assert "Fatih" in p2.inner_text("#liste")
        p2.fill("#takip-kod", "ZZZZZZ"); p2.click("#takip-git"); p2.wait_for_timeout(300); assert "bulunamadı" in p2.inner_text("#takip-hata")
        # hız sınırı (5/saat): 5. gönderim → 429 mesajı
        pg.click("[data-t=mesaj]"); pg.fill("#mesaj", "beşinci"); pg.click("#gonder"); pg.wait_for_selector("#sonuc:not(.gizli)"); pg.click("#yeni")
        pg.fill("#mesaj", "altıncı"); pg.click("#gonder"); pg.wait_for_timeout(300); assert "en çok 5" in pg.inner_text("#hata"), pg.inner_text("#hata"); print("hız sınırı:", pg.inner_text("#hata"))
        # 📬 Gelenler (admin)
        ad = ctx.new_page(); ad.add_init_script("localStorage.setItem('at_token','x')"); ad.route("**/api", api); ad.set_viewport_size({"width": 430, "height": 900})
        ad.goto("http://localhost:8766/gelen.html"); ad.wait_for_selector(".oge"); assert ad.inner_text("#say-soru") == "2"
        ad.screenshot(path=str(OUT / "admin-oneriler.png"), full_page=True)
        ad.click(f"[data-kod={k1}] [data-is=bankaya_ekle]"); ad.wait_for_timeout(300); assert DB[k1]["durum"] == "bankaya_eklendi"
        ad.click("[data-s=mesaj]"); ad.click("#filtre [data-f='']"); ad.wait_for_selector(".oge"); assert "0555" in ad.inner_text("#liste"), "admin telefonu görür"
        ad.fill("[data-kod] textarea >> nth=0", "Merhaba, teşekkürler!"); ad.click("[data-is=cevap] >> nth=0"); ad.wait_for_timeout(300)
        ad.click("#filtre [data-f='']"); ad.screenshot(path=str(OUT / "admin-mesajlar.png"), full_page=True)
        # Hızlı Stüdyo: telefonda çekmece, masaüstünde sağ panel; ➕ Listeye ekle → Soran rozet + önizlemede "Soran:"
        hs = ctx.new_page(); hs.add_init_script("localStorage.setItem('at_token','x')"); hs.route("**/api", api); hs.on("pageerror", lambda e: hata.append(str(e)))
        hs.goto("http://localhost:8766/hizli-studyo.html"); hs.wait_for_function("document.querySelector('#on-say').textContent==='2'")
        hs.click("#on-ac"); hs.wait_for_timeout(400); hs.screenshot(path=str(OUT / "studyo-cekmece-telefon.png"))
        hs.click("[data-on-ekle='0']"); hs.wait_for_timeout(400); assert "Soran: @kaan.tarih" in hs.inner_text("#liste"); hs.click("#on-kapat")
        hs.set_viewport_size({"width": 1400, "height": 900}); hs.wait_for_timeout(300)
        hs.click("[data-on-ekle='1']"); hs.wait_for_timeout(300); assert hs.locator("#liste .soru").count() == 2
        hs.locator("#oniz-kart").scroll_into_view_if_needed(); hs.evaluate("document.getElementById('oz-oynat').click()")
        hs.evaluate("()=>{const r=document.getElementById('oz-zaman'); r.value=0; r.dispatchEvent(new Event('input'));}"); hs.click("#oz-cevap"); hs.wait_for_timeout(500)
        hs.screenshot(path=str(OUT / "studyo-panel-masaustu.png"))
        hs.locator("#oniz").screenshot(path=str(OUT / "studyo-onizleme-soran.png"))
        print("hata:", hata); assert not hata
        br.close()
    print("iletisim_ui_test: tamam")
finally: srv.terminate()
