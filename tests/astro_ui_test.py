"""🔮 Astroloji sayfası + format değiştirme + Kendi sesim (tüm formatlar) UI testi (mock API: /home/claude/onizleme/araclar/srv.py).
Kullanım: python3 tests/astro_ui_test.py  → ekranlar /home/claude/onizleme/astro-*.png"""
import json, os, subprocess, sys, time, wave
from playwright.sync_api import sync_playwright
O = "/home/claude/onizleme"; SRV = subprocess.Popen([sys.executable, f"{O}/araclar/srv.py"]); time.sleep(1)
with wave.open("/tmp/astro_test.wav", "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000); w.writeframes(b"\0\0" * 8000)
hata = []
def ok(k, m):
    print(("✓ " if k else "✗ ") + m)
    if not k: hata.append(m)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); c = b.new_context(viewport={"width": 760, "height": 900}); c.grant_permissions(["clipboard-read", "clipboard-write"])
        pg = c.new_page(); pg.add_init_script("localStorage.setItem('at_token','x')")
        pg.on("pageerror", lambda e: hata.append(f"JS: {e}"))
        pg.goto("http://127.0.0.1:8765/hizli-studyo.html"); pg.wait_for_timeout(1500)
        pg.click("#sayfa [data-v=astro]"); pg.wait_for_timeout(400)
        ok(pg.evaluate("document.body.classList.contains('astro')"), "astro sayfası seçildi (mor tema)")
        ok("ASTROLOJİ" in pg.input_value("#kp-baslik"), "kapak başlığı: " + pg.input_value("#kp-baslik"))
        ok(pg.locator("#apl [data-apl=burc].on").count() == 1 and pg.locator("#apl [data-apl=yildizli]").count() == 1, "arka planlar: Burç çarkı (varsayılan) + Yıldızlı gece")
        ok(pg.is_visible("#hesap") and pg.input_value("#hesap") == "@astroloji" and pg.locator("#ses [data-v=emel].on").count() == 1, "Filigran alanı görünür (@astroloji), ses Emel")
        pg.fill("#hesap", "Yildiz.test"); ok(pg.evaluate("localStorage.getItem('hs_hesap_astro')") == "@yildiz.test", "hesap localStorage'a yazıldı")
        pg.fill("#metin", "A | Ateş grubunun ilk burcu? | KOÇ | 21 Mart\nB | Kova'nın yönetici gezegeni? | URANÜS | modern\nC | Terazi'nin elementi? | HAVA | hava\nD | Yay'ın gezegeni? | JÜPİTER | genişleme".replace("A | Ateş grubunun ilk burcu? | KOÇ", "K | Ateş grubunun ilk burcu? | KOÇ").replace("B | Kova", "U | Kova").replace("C | Terazi", "H | Terazi").replace("D | Yay", "J | Yay"))
        ok(pg.locator("#cevapoku [data-v=hayir].on").count() == 1, "🔊 Cevaplar da sesli okunsun: varsayılan Kapalı")
        pg.click("#cevapoku [data-v=evet]"); pg.wait_for_timeout(700); pg.click("#ses [data-v=kendi]"); pg.wait_for_timeout(200)
        L = pg.input_value("#okunacak").split("\n"); ok(len(L) == 10 and L[0] == "Her harfe bir astroloji sorusu! Hazır mısın?", f"Her Harfe okunacak satırlar: {len(L)} (1+2×4+1)")
        pg.click("#eleven-kopya"); pg.wait_for_timeout(200); cb = pg.evaluate("navigator.clipboard.readText()")
        ok(cb.count('<break time="1.0s" />') == 9, "ElevenLabs kopyası 9 break içeriyor")
        pg.wait_for_timeout(1200); pg.locator("#oniz-kart").screenshot(path=f"{O}/astro-panel-onizleme.png")
        for fmt, metin in (("soz_kimin", "Hayatta en hakiki mürşit ilimdir. | Atatürk | | 1924\nBildiğim tek şey hiçbir şey bilmediğimdir. | Sokrates | Platon | Savunma"),
                           ("dogru_yanlis", "Güneş bir yıldızdır. | DOĞRU | G tipi\nAy'ın kendi ışığı vardır. | YANLIŞ | yansıtır")):
            pg.click(f"#format [data-v={fmt}]"); pg.fill("#metin", metin); pg.wait_for_timeout(700)
            ok(pg.is_visible("#ses [data-v=kendi]") and pg.locator("#ses [data-v=kendi].on").count() == 1, f"{fmt}: Kendi sesim açık ve seçili kaldı")
            L = pg.input_value("#okunacak").split("\n"); ok(len(L) == 6 and pg.inner_text("#satir-say") == "6 satır olmalı.", f"{fmt}: {len(L)} satır (1+2×2+1), ilk: {L[1][:40]}")
            pg.click("#cevapoku [data-v=hayir]"); pg.wait_for_timeout(200); ok(len(pg.input_value("#okunacak").split("\n")) == 4, f"{fmt}: cevaplar okunmazsa 4 satır"); pg.click("#cevapoku [data-v=evet]")
        pg.set_input_files("#dosya", "/tmp/astro_test.wav"); pg.wait_for_timeout(300)
        ok(not pg.is_disabled("#olustur"), "Oluştur açık (soz değil, D/Y + kendi ses)")
        pg.click("#olustur"); pg.wait_for_timeout(800)
        j = json.load(open(f"{O}/son_olustur.json"))
        ok(j.get("tema") == "astro" and j.get("hesap") == "@yildiz.test" and j.get("format") == "dogru_yanlis" and j.get("ses") == "kendi", f"studyo_olustur: tema={j.get('tema')} hesap={j.get('hesap')} format={j.get('format')} ses={j.get('ses')}")
        pg.click("#format [data-v=harf]"); pg.click("#sayfa [data-v=tarih]"); pg.wait_for_timeout(300); ok(pg.input_value("#hesap") == "@animasyon.tarih" and pg.locator("#ses [data-v=ahmet].on").count() == 1 and "TARİH" in pg.input_value("#kp-baslik"), "tarih'e dönünce filigran @animasyon.tarih + Ahmet, başlık TARİH")
        m = b.new_page(viewport={"width": 390, "height": 844}); m.add_init_script("localStorage.setItem('at_token','x')"); m.goto("http://127.0.0.1:8765/hizli-studyo.html"); m.wait_for_timeout(1200)
        m.click("#ses [data-v=kendi]"); m.wait_for_timeout(200)
        m.locator("#kendi-kutu").screenshot(path=f"{O}/astro-ses-yardim-mobil.png"); ok(m.is_visible("text=Duraklatma ekle 1.0 sn"), "🎙 Ses nasıl yapılır? açılıyor (mobil)")
        b.close()
finally: SRV.terminate()
print("HATA:" if hata else "astro_ui_test: tamam", *hata, sep="\n")
sys.exit(1 if hata else 0)
