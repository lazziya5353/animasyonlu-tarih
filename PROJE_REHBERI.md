# PROJE REHBERİ — Animasyonlu Tarih (devir teslim)

Yeni bir Claude oturumu bu dosyayı okuyup işe hemen devam edebilsin diye yazıldı. Secret değeri yok, olmamalı.

## 1. Proje özeti
- **Instagram sayfaları:** @animasyon.tarih (tarih quiz/hikâye videoları), spor tarihi sayfası (arkadaşla), astroloji sayfası (astrolog arkadaş için; `projects/cengel-astro-*` vb.).
- **Panel (Netlify):** `dashboard/` klasörü. Ana sayfa `hizli-studyo.html`; ayrıca `index.html`, `studyo.html`, `gelen.html`, `iletisim.html` (iletişim sayfası). Site: https://animasyonlu-tarih.netlify.app
- **Netlify functions:** `dashboard/netlify/functions/api.mjs` (panel API), `video.mjs` (video/release servis), `zamanlayici.mjs`. Veri kalıcılığı Netlify Blobs.
- **GitHub Actions (`.github/workflows/`):**
  - `quiz.yml` — Her Harfe Bir Tarih Sorusu videosu (slug, ses, bolum, baslik_olcek, yazi_olcek)
  - `quiz_studyo.yml` — Quiz Stüdyo formatları (D/Y, Söz Kimin, Çengel…)
  - `quiz_taslak.yml` — ajan taslağı; `quiz_test_kuyruk.yml` — günlük test kuyruğu
  - `harf_bul.yml` — Harflerden Bul boşluk doldurma quizi
  - `kapak.yml` — kapağı yeniden oluştur
  - `hikaye.yml` — hikâye seslendirme
  - `sil.yml` — panelden silme
  - `instagram_analiz.yml` — 3 saatte bir IG analiz; `weekly_rapor.yml` — haftalık IG raporu
  - `yorumcu.yml` — yorum ajanı; `yayinci.yml` — yayıncı (Instagram; kullanıcı onayı olmadan paylaşım yok)
  - `yonetici.yml` — panelden mesaj; `is-tetikle.yml` — sohbetten iş tetikle
  - Eski hat: `weekly-report.yml`, `write-script.yml`, `generate-assets.yml`, `render.yml`, `blender.yml`, `3d-birlestir.yml`, `kontrol.yml`, `analist.yml`
  - Araçlar: `arma.yml` (Osmanlı arması PNG), `uydu.yml` (uydu altlığı)
- **Scriptler (`scripts/`):** `harf_quiz.py` (Her Harfe), `kart_quiz.py` / `dy_quiz.py` / `soz_quiz.py` (kart tabanlı formatlar), `cengel_quiz.py` (Çengel), `quiz_kapak.py` (kapak), `satir_ses.py` (satır satır ses), `harici_ses.py` (kendi sesi/ElevenLabs yükleme), `hikaye_ses.py` + `hikaye_video.py` (hikâye), `quiz_kontrol.py` (kontrol), `quiz_hazirla.py`, `quiz_studyo*.py`, `gemini.py`/`gemini_sayac.py`, `instagram*.py`, `yorumcu.py`, `sil.py`.
- **Veri (`data/`):** `soru_bankasi.json` (+ `soru_bankasi_yedek.json`), `taslaklar.json`, `format_kurallari.json`, `instagram.json`, `analiz.json`, `status.json`.
- **projects/<slug>/**: her video bir klasör (script.json, sesler, kapak…). `_taslak` şablon.
- **Releases = bitmiş videolar** (tag `video-<slug>`). `gh release download` bazı ortamlarda engelli; REST kullan:
  ```
  gh api repos/lazziya5353/animasyonlu-tarih/releases/tags/video-<slug> --jq '.assets[]|[.id,.name]'
  gh api -H "Accept: application/octet-stream" repos/lazziya5353/animasyonlu-tarih/releases/assets/<id> > video.mp4
  ```

## 2. Formatlar
| Format | Soru sayısı |
|---|---|
| Her Harfe | 4 – ~24 |
| Doğru mu Yanlış mı | 2 – 15 (en fazla 18) |
| Bu Söz Kimin | 2 – ~16 |
| Çengel Bulmaca | 2 – 15 (ideal 12) |
| Hikâye videoları | klip + seslendirme + müzik |

- Panel satır formatları her formatın panel ekranında/`data/format_kurallari.json` içinde; değiştirmeden önce oku.
- **Süre:** video ≤ 177 sn kesin sınır, hedef ≤ 172 sn.
- **Sesler:** Edge Ahmet/Emel (ücretsiz); Gemini Charon (1. anahtar veya `GEMINI_API_KEY_2` seçimi); kendi sesini yükleme (~1 sn aralarla) / ElevenLabs kopyala butonu (`<break time="1.0s" />`). Cevap okuma seçeneği var; ses hızı 85–120.

## 3. Kurallar (kullanıcının kalıcı tercihleri)
- Türkçe, samimi dil ("kral").
- Bilgiler doğru olmalı; tartışmalıysa "rivayete göre". Açıklamada cevap yok.
- Caption/hashtag kopyalanabilir kod bloğunda.
- Önce kısaca plan söyle, sonra tek seferde yap. "Başlama, konuşalım" derse bekle. Kendi fikirlerini getir.
- Kullanımı minimumda tut: işleri arka plan ajanlarına ver, bekleme/polling yapma, bitince teslim et.
- Mevcut çıktıları bozma: framemd5 ile regresyon kontrolü, varsayılanlar birebir aynı kalmalı.
- Secret/token asla yazdırma. Instagram'a paylaşım yapma. Flow kredisi harcamak ve indirme kullanıcı onayıyla.
- Gerçek kişilerin AI yüzleri/deepfake yok; kulüp armaları/logolar çizdirilmez; Hz. Peygamber/sahabe tasviri yok; AI'ya Arapça yazı yazdırma; Göktürk yazımlarına "yaklaşıktır" notu.

## 4. Commit kuralı
- Doğrudan `main`'e commit + push. Mesaj sonuna şu satırlar:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01PhuuRzZCeScbR24mnZ3PHu
  ```
- Panel (`dashboard/`) değişince `dashboard/sw.js` içindeki `CACHE = "panel-..."` sürümünü artır.

## 5. Bilinen, önceden var olan test hataları
`tests/banka.test.mjs`, `tests/durum_ui_test.py`, `tests/iletisim_ui_test.py`, `tests/toplu_ui_test.py` — senin değişikliğinden kaynaklanmıyor.

## 6. Bekleyen işler / fikirler
- Üyelik sistemi planı: üyeler, süre, giriş, günlük ses sayacı, ElevenLabs/Clipchamp rehberi.
- İlerleme barı süre tahmini: ortanca (median) ile düzelt.
- 136 yeni sorunun kaynakla doğrulanması önerisi.
- Hikâye fikirleri: Rum Suresi, Yavuz şiiri.

## 7. Hızlı komutlar
```
# Workflow tetikle
gh api -X POST repos/lazziya5353/animasyonlu-tarih/actions/workflows/quiz.yml/dispatches \
  -f ref=main -f 'inputs[slug]=her-harfe-tarih-3'
# Hikâye videosu render
python3 scripts/hikaye_video.py projects/<p> --klipler <dir> --muzik <file> --cikti <dir>
```
