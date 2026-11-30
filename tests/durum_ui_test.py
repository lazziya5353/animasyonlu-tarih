# python3 tests/durum_ui_test.py — Hızlı Stüdyo 📡 Durum (sahte /api): önizleme video, ▶ dinle, kapak kaydet/yeniden oluştur, kontrol listesi, saat, zip, sabit yorum, 👥 takipçi filtresi
import json, subprocess, sys, time, pathlib, zipfile, io, os
from playwright.sync_api import sync_playwright
KOK = pathlib.Path(__file__).resolve().parent.parent
B = json.loads((KOK / "data/soru_bankasi.json").read_text()); B["sorular"][0] = {**B["sorular"][0], "gonderen": "@kaan.tarih", "oneri_kod": "OKOD22"}
IG = json.loads((KOK / "data/instagram.json").read_text())
MP4 = pathlib.Path("/tmp/durum-test.mp4")
if not MP4.exists(): subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=270x480:rate=10:duration=40", "-pix_fmt", "yuv420p", str(MP4)], check=True)
EKRAN = sys.argv[1] if len(sys.argv) > 1 else "/home/claude/onizleme/durum-yeni.png"
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8766", "-d", str(KOK / "dashboard")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); cagri = []
AC = lambda b: f"{b} · 22 SORU · KAÇINI BİLECEKSİN?\n\n👀 Kaçını bildin? Arkadaşına gönder, bakalım o kaç tane bilecek!\n\nHer harfe bir tarih sorusu! 🏛️\n22 soru, 4 ZOR soru 🔥. Bakalım kaçını bileceksin? 🤔\nVideoyu durdurmak yok, puanını yorumlara yaz 👇\n\n🙌 Soru önerenler:\n🙋 G harfi sorusu: @ali\n(Sen de iletişim linkinden soru öner)\n💡 Soru öner / iletişim: https://animasyonlu-tarih.netlify.app/iletisim"
DURUM = {"slug": "her-harfe-tarih-10", "asama": "bitti", "sure": 176.1, "ses_motoru": "Edge TTS tr-TR-AhmetNeural", "mp4": "http://localhost:8766/__v.mp4", "kapak": "http://localhost:8766/icon-192.png",
  "uyarilar": ["Ç sesi cevaba benzemiyor, dinle", "E sesi cevaba benzemiyor, dinle", "V sesi cevaba benzemiyor, dinle"], "aciklama": AC("8. BÖLÜM"), "hashtagler": "#tarih #quiz",
  "kapak_ayar": {"baslik": "HER HARFE BİR TARİH SORUSU", "kanca": "22 SORU · KAÇINI BİLECEKSİN?", "bolum": "8. BÖLÜM"}, "soranlar": [{"harf": "G", "soran": "@ali"}],
  "sabit_yorum": "Bu bölümde soru önerenler 🙌 G harfi: @ali — Sen de bio'daki linkten soru öner!", "n": 22, "zamanlar": {"Ç": {"soru": 21.9, "cevap": 27, "tahmini": True}, "E": {"soru": 30.1, "cevap": 35}, "V": {"soru": 33.0, "cevap": 38}}, "yayin": {"yayinlandi": False, "tarih": None}}
def api(route):
    b = json.loads(route.request.post_data or "{}"); a = b.get("action"); cagri.append(b)
    if a == "studyo_dosya":
        body = MP4.read_bytes() if b["ad"] == "video.mp4" else b"\xff\xd8kapak"
        return route.fulfill(status=200, content_type="application/octet-stream", body=body)
    sys.path.insert(0, str(KOK))
    out = {"banka_oku": {"banka": B}, "studyo_sorulanlar": {"proje": [], "studyo": [], "yayinda": []}, "quiz_liste": {"quizler": []}, "studyo_durum": DURUM,
           "ig_ozet": {"ok": True, "takipci": 1000, "izlenme": 1, "begeni": 1, "gonderi": 27, "saat": {"saat": 20, "metin": "En iyi saat: bugün 20:30 civarı", "neden": "Son 27 gönderide 20:00–21:00 arası paylaşılanlar (6 gönderi) ortalamadan %64 fazla izlendi · en iyi gün: Perşembe."}},
           "studyo_kapak_kaydet": {"ok": True, "aciklama": AC((b.get("kapak") or {}).get("bolum", "8. BÖLÜM"))}, "studyo_kapak_olustur": {"ok": True, "aciklama": AC("8. BÖLÜM"), "kuyrukta": True},
           "studyo_yayinlandi": {"ok": True, "yayin": {"yayinlandi": not b.get("geri"), "tarih": "2026-11-29T17:30:00Z"}}, "bolum_sirasi": {"ok": True, "bolum": 9}}.get(a, {})
    route.fulfill(status=200, content_type="application/json", body=json.dumps(out))
def vid(r): # Range desteği (seek için)
    V = MP4.read_bytes(); rg = r.request.headers.get("range", "")
    if rg.startswith("bytes="):
        a, _, b = rg[6:].partition("-"); a = int(a or 0); b = int(b) if b else len(V) - 1
        return r.fulfill(status=206, body=V[a:b + 1], headers={"content-type": "video/mp4", "accept-ranges": "bytes", "content-range": f"bytes {a}-{b}/{len(V)}"})
    r.fulfill(status=200, body=V, headers={"content-type": "video/mp4", "accept-ranges": "bytes"})
try:
    with sync_playwright() as p:
        br = p.chromium.launch(); cx = br.new_context(viewport={"width": 760, "height": 1100}, accept_downloads=True); pg = cx.new_page()
        cx.grant_permissions(["clipboard-read", "clipboard-write"], origin="http://localhost:8766")
        hata = []; pg.on("pageerror", lambda e: hata.append(str(e)))
        pg.add_init_script("localStorage.setItem('at_token','x'); localStorage.setItem('hs_son','her-harfe-tarih-10')")
        pg.route("**/api", api); pg.route("**/__v.mp4", vid)
        pg.goto("http://localhost:8766/hizli-studyo.html"); pg.wait_for_selector("#ds-video")
        assert pg.input_value("#aciklama-kutu").startswith("8. BÖLÜM"), "güncel açıklama"
        assert pg.locator("[data-dinle]").count() == 3
        pg.wait_for_function("document.querySelector('#ds-video').readyState >= 1")
        pg.click("[data-dinle] >> nth=1"); pg.wait_for_timeout(500); t = pg.evaluate("document.querySelector('#ds-video').currentTime"); print("▶ dinle E →", round(t, 1)); assert 29 < t < 32
        pg.evaluate("document.querySelector('#ds-video').pause()")
        pg.fill("#ds-bolum", "9. BÖLÜM"); pg.wait_for_timeout(1600); assert any(c.get("action") == "studyo_kapak_kaydet" and c["kapak"]["bolum"] == "9. BÖLÜM" for c in cagri); assert pg.input_value("#aciklama-kutu").startswith("9. BÖLÜM")
        pg.fill("#ds-bolum", "8. BÖLÜM"); pg.click("#ds-kapak-yeni"); pg.wait_for_timeout(400); assert cagri[-1]["action"] == "studyo_kapak_olustur"; print("kapak:", pg.inner_text("#ds-kp-m"))
        pg.click("#ds-ac-kopya"); pg.wait_for_timeout(200); assert pg.is_checked("#pk-aciklama")
        with pg.expect_download() as d: pg.click("#ds-zip")
        z = zipfile.ZipFile(d.value.path()); ad = sorted(z.namelist()); print("zip:", ad, z.getinfo("Tarih_8_Bolum.mp4").file_size); assert ad == ["Tarih_8_Bolum.mp4", "Tarih_8_Bolum_kapak.jpg", "aciklama.txt", "yorum.txt"] and d.value.suggested_filename == "Tarih_8_Bolum.zip"; assert z.testzip() is None
        assert z.read("Tarih_8_Bolum.mp4") == MP4.read_bytes() and "@ali" in z.read("yorum.txt").decode()
        assert pg.is_checked("#pk-video") and pg.is_checked("#pk-kapak")
        pg.check("#pk-yuklendi"); pg.wait_for_timeout(300); assert cagri[-2]["action"] == "studyo_yayinlandi" or any(c["action"] == "studyo_yayinlandi" for c in cagri); print("yayın:", pg.inner_text("#pk-m"))
        assert "20:30" in pg.inner_text("#ds-saat"); assert "G harfi: @ali" in pg.input_value("#yorum-kutu")
        pg.evaluate("document.querySelector('#ds-video').currentTime = 22"); pg.wait_for_timeout(300)
        pg.locator("#durum-kart").screenshot(path=EKRAN); print("ekran:", EKRAN)
        # 👥 Takipçi soruları filtresi
        pg.select_option("#bk-donem", "__takipci__"); pg.wait_for_timeout(200); print("takipçi:", pg.inner_text("#bk-liste")[:60]); assert pg.locator("#bk-liste .bk-oge").count() == 1
        assert not hata, hata; print("DURUM UI TAMAM")
finally: srv.terminate()
