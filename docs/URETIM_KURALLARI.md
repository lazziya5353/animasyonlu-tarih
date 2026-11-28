# Higgsfield'lı video üretim kuralları (12 Kasım derslerinden)

> **Quiz üretimi için önce [QUIZ_REHBERI.md](QUIZ_REHBERI.md) okunur** (akış, tasarım, kontroller, geçmiş hatalar, elle kontrol listesi). Senarist quiz konularında bu rehberi otomatik yükler.
> **"Harflerden Bul" (boşluk doldurma) quizi için [HARF_BUL_REHBERI.md](HARF_BUL_REHBERI.md) okunur** (script.json alanları, maske kuralları, harf_bul.yml, kontroller). Senarist `harflerden-bul-*` projelerinde bu rehberi otomatik yükler.
> **Yeni quiz formatları (Hangisi Önce?, Doğru mu Yanlış mı?, Bu Kim?, Haritada Bul, Yılı Tahmin Et, Emoji ile Tarih, Bir Kelime Eksik) için [QUIZ_STUDYO_REHBERI.md](QUIZ_STUDYO_REHBERI.md) okunur** (şemalar, quiz_studyo.yml, temalar, kontroller, dersler). Senarist bu formatlarda ve tüm quiz projelerinde bu rehberi otomatik yükler; panelde QUIZ bölümünden de üretilir.

1. Seslendirmede sayılar yazıyla (Senarist otomatik yapar). Rakam olursa Whisper tutmaz, altyazı/görüntü sesin önüne geçer.
2. Sahne-klip eşleşmesi: cümle süresi klip parçasının 1,8 katını geçmesin; geçerse komşu sahnelerden pay al.
3. Klip sınırlarında 0,3 sn pay (engine/klip.py otomatik). AI klibinde kesim tam saniyede olmuyor.
4. Uzun cümlede görüntü donmaz, yavaşlar (engine/klip.py).
5. Higgsfield klipli projelerde film filtresi kapalı (sade: true).
6. Kapanış inanç/din sorgulayan soru olmasın; son sahnenin ekrandaki başlığı (big/sub) da metinle uyumlu olsun.
7. Şiddet grafik değil; gerçek kişilerin yüzleri yakından çizilmez.
8. Render sonrası release videosu indirilip kontrol edilir: sahne sınırlarında sızma, senkron, son başlık.
9. Bekleme yok: iş verilir, tahmini süre + 2 dk sonrasına hatırlatma kurulur.
11. Quiz yerleşimi: soru, cevap ve alt bilgi halkanın içindeki güvenli genişliğe (en çok 720 px, satırın yüksekliğindeki kirişe göre) sığdırılır; sığmazsa küçültülür, gerekirse 2 satıra bölünür. Filigran her zaman görünür, %17 beyaz, ortada sürekli süzülür ve yazıların üstünden soluk geçer (gizleme yok). quiz_kontrol.py metin kutusu bir harf balonuna değerse koşuyu durdurur.
10. Quiz ses bekçisi: quiz.yml, quiz_kontrol.py --bekci ile girişi ve 1., 11., 22. soruyu Whisper ile yazıya döker; her biri script.json'daki kart metniyle bulanık eşleşmezse (oran < 0.6) ya da Whisper yüklenemezse koşu durur. Ses yalnızca projenin kendi metninden üretilir: script.json slug'ı klasörle aynı olmalı, seslendirme_metni sahnelerle uyuşmalı; metin/stil değişince (ses.kaynak özeti) ses yeniden üretilir, ses.wav yoksa koşu hata verir.

# Quiz formatı: "Her Harfe Bir Tarih Sorusu" (ücretsiz, Claude'suz)

Klasör: `projects/her-harfe-tarih-N/` (`script.json`, `project.json`, `images/bg.jpg`; N. bölüm için 1'den kopyala).

`script.json` şeması:
- `baslik`: "Her Harfe Bir Tarih Sorusu N"
- `sahneler`: tam 2·k+2 sahne, her sahnede **tek satır** (`lines: ["..."]`):
  - 0: giriş ("Her harfe bir tarih sorusu. Bakalım kaçını bileceksin?" — önüne kısa, neşeli bir cümle eklenebilir; emoji yok)
  - sonra her harf için iki sahne: soru `"X harfi. <soru>?"` ve cevap `"<Cevap>."` (soru metni cevap kelimesini içermemeli)
  - son: çıkış "Kaçını bildin? Yorumlara yaz. Kaçırmamak için animasyon tarih'i takip et."
- `alt_bilgi`: `{"X": "<tarih · kısa bilgi>"}` her harf için; cevap kartında cevabın altında görünür. Tarihler doğrulanmış olmalı.
- Zorluk karışımı (22 soru): ~10 kolay, ~7 orta, ~5 zor. Önceki quizlerdeki cevaplar tekrar edilmez.

Zamanlama (`scripts/harf_quiz.py` varsayılanları): soru sesinden sonra 2,5 sn yay, cevaptan sonra 0,7 sn bekleme, atempo 1,08, toplam ~3:00. Çizim yok, harf yeşile döner.

Çalıştırma: Actions → "Quiz · Her Harfe Bir Tarih Sorusu" (`quiz.yml`), girdi `slug` (+ isteğe bağlı `ses=1`, `bolum=N`). API:
`gh api -X POST repos/lazziya5353/animasyonlu-tarih/actions/workflows/quiz.yml/dispatches -f ref=main -f 'inputs[slug]=her-harfe-tarih-N' -f 'inputs[bolum]=N'`
Akış: ses (Gemini) → video + kapak (`scripts/quiz_kapak.py`) → `scripts/quiz_kontrol.py` (44 klipte ses, soruda cevap sızması yok, >0,4 sn iç durak yok, ses/görüntü kayması yok, alt bilgi görünüyor, süre 150–210 sn; biri bozuksa çalışma hata verir) → release `video-<slug>` (video.mp4 + kapak.jpg). Panelde iş türü: `quiz`.
12. ZOR soruları (quiz 3'ten itibaren; quiz 2'ye uygulanmaz): script.json'da her soru sahnesine "zorluk": "kolay" | "orta" | "zor". Zor sorular quizin başına, ortasına ve sonuna dağıtılır, sona yığılmaz. Harf balonunun altında baştan küçük kırmızı "ZOR" etiketi görünür; zor soru gelince sayacın üstünde kısa "ZOR SORU" flaşı çıkar ve düşünme süresine +1 sn eklenir. Kapanış "ZORLARIN KAÇINI BİLDİN?" sorar. Kapakta "N ZOR SORU" hapı çıkar (quiz_kapak.py otomatik sayar). Renk ve stil bizim: koyu kırmızı hap, altın çerçeve, krem yazı; rakip kanalın tasarımı kopyalanmaz.
13. Tematik arka plan (isteğe bağlı, quiz 3+): script.json "arkaplan": "images/xxx.jpg" (proje klasörüne göre). Konuya uygun tarihi sahne, %38 parlaklık ve hafif bulanıklıkla halkanın arkasına konur; "arkaplan_kenburns": true ile süre boyunca çok yavaş %8 yakınlaşma yapılır. Boşsa kahverengi/altın gradyan kalır. Tüm yazılar okunur kalmalı; kontrol kareleriyle bakılır.
14. Hareketli @animasyon.tarih filigranı varsayılan olarak açıktır (--no-wm yalnızca test için).

## Bilgi doğrulama (zorunlu, render öncesi)
- Her cümledeki tarih, sayı, isim ve "ilk/en" iddiası güvenilir kaynakla tek tek doğrulanır.
- Süre hesapları bugünün yılıyla yeniden hesaplanır (ör. 1324 → 2026 = ~700 yıl; "600 yıl" HATA idi, Orhan Gazi videosu).
- "İlk kez" iddialarında kronoloji kontrol edilir (ör. Rumeli'ye ilk ayak: Çimpe 1352, Gelibolu 1354 depremi sonrası).
- Doğrulanamayan alıntı/tarif çıkarılır veya "rivayete göre / kaynaklara göre" ile verilir.
- Doğrulama sonucu projede `dogrulama.md` olarak saklanır; yoksa render başlatılmaz.

## Quiz 6 dersleri (28 Kasım)
15. Gemini ücretsiz TTS kotası günde ~10 istek: satır satır sesli 40–55 satırlık quiz bunu aşar. Kota sorunu olmasın diye script.json'da `"ses_motoru": "edge"` (Microsoft Edge TTS, anahtarsız, kotasız; ses `tr-TR-AhmetNeural`, `"ses_hizi": "+8%"`) kullanılır; satir_ses.py her satırı ayrı ister, `audio/` önbelleği ve segmentler.json aynı kalır → kayma olmaz, bekçi her soruyu kendi satırıyla Whisper'la doğrular.
16. 177 sn sınırı önceden hesaplanır: soru başına ≈ (soru+cevap sesi)/tempo + düşünme 3 + bekleme 0,7 + 0,25. Edge sesiyle bu ~8,4 sn → giriş/kapanışla en fazla ~19 soru. Fazlaysa önce tekrar eden (önceki quizde sorulmuş), sonra en az ilgi çekici/aynı temadan çok olan sorular çıkarılır; düşünme 3 sn ve cevap ~1,6 sn korunur (renderer'ın otomatik kısaltmasına bırakılmaz).
17. Uzun quizlerde zor etiketi süre yemesin: `"zor_ek": 0` (etiket + flaş kalır, +1 sn eklenmez).
18. Düşünme süresinde halkanın içinde büyük altın geri sayım rakamı (3-2-1) çıkar (referans Passaparola videosu gibi); kapatmak için `"geri_sayim": false`.
19. Kullanıcı verisindeki tarih/kişi eşleşmeleri tek tek kontrol edilir (ör. Ümit Burnu'nu 1488'de Bartolomeu Dias dolaştı; 1497–98 Vasco da Gama'dır).
20. Hızlı Stüdyo dış ses: Clipchamp seçiliyken "Seslendirme metnini kopyala" düz satırlar verir (her satır bir satır, <break> yok); break etiketi yalnızca ElevenLabs için.
21. Hızlı Stüdyo (tarayıcı önizleme + İzlemeden Hızlı İndir) GitHub renderer'ı ile aynı kurallara uyar: göbekteki cevap TEK satır, kelime bölünmez, sığana kadar küçülür; gezen filigran başlık alanına (üst ~%30) girmez; tüm harf balonları eşit boyut (aktif harf büyümez, kırmızı halka ile işaretlenir); soru sesi bitmeden geri sayım rakamı gösterilmez (okurken harf, sonra altın 3-2-1), cevap ~1,6 sn (ses + 0,8 sn). Playwright ile sentetik segment sesle test edildi: okuma = ses + 0,25 sn, düşünme tam 3 sn, örtüşme yok.

## Spor quiz + panel otomasyonu dersleri (28 Kasım, her-harfe-spor-2)
22. Tema: script.json `"tema": "spor"` → yeşil vurgu (panel yeşili #5ee0b5), başlık "SPOR SORUSU", filigran ve alt yazı `@animasyon.spor`; varsayılan `tarih` (altın, @animasyon.tarih). harf_quiz.py `TEMALAR` sözlüğünden gelir, kapak da aynı temayı kullanır; renk elle kodlanmaz. Kural 18 geçersiz: quiz 3/4 görünümünde 3-2-1 YOK (`"geri_sayim": false`), yalnızca kırmızı yay.
23. Göbekteki cevap her zaman TEK satır, kelime bölünmez, sığana kadar küçülür. Cevap metni harfle başlamalı (ör. C → "Claudio Taffarel", D → "Didier Drogba"); uzun ad alt bilgiye.
24. Süre: `"dusunme": 3, "dusunme_sabit": true, "bekleme": 0.5` ile düşünme ASLA kısalmaz; 177 sn'yi aşarsa renderer sesi en çok toplam tempo x1.35'e hızlandırır, sonra bekleme en az 0,3; yine sığmazsa hata verir (soru kendiliğinden atılmaz). Gemini Charon toplu seste 23 soru için metin ~270 kelime olmalı (~0,39 sn/kelime @1.08); 300+ kelime sığmadı. Sayılar sesi uzatır ("1997 ve 2002" yerine "iki kez").
25. Ses: Gemini Charon tek istek (quiz 3/4 yöntemi) önce denenir; hata/kota olursa quiz.yml otomatik Edge TTS satır satır'a düşer. Kullanılan ses `ses.motor` dosyasına ve release notuna yazılır.
26. Bekçi artık HER soruyu (ve uyarı olarak her cevabı) Whisper ile kendi kart metniyle karşılaştırır; toplu seste bölme hatası (ör. "Uğur Boral" → "Boral") cevap uyarısında görünür, release'ten önce log'a bakılır.
27. Panel (Hızlı Stüdyo) → "GitHub'a gönder": sayfa Tarih/Spor seçimi başlığı + filigranı otomatik ayarlar; script.json `otomatik: true` ile quiz_hazirla.py sayıları yazıya çevirir ve boş açıklama/hashtag'i tema şablonuyla doldurur; release'e video.mp4 + kapak.jpg + aciklama.txt yüklenir, panel indirme bağlantısını ve açıklamayı gösterir. Gönderimden önce panel süreyi tahmin eder; sığmazsa hangi soruların çıkarılması/kısaltılması gerektiğini gösterir ve göndermez.
28. Hızlı İndir (tarayıcı MP4) quiz 3/4 karesini birebir çizer (renderQuiz34: aynı koordinatlar, halka, yay, tek satır cevap, %17 filigran); 3-2-1 yok, canlı önizlemede de göbekte sayı yerine harf.

## Hızlı Stüdyo tek akış (28 Kasım, akşam) — kullanıcı quizi YALNIZCA panelden yapar
29. Hızlı Stüdyo (dashboard/hizli-studyo.html) tek akıştır: 1) Sayfa (Tarih altın @animasyon.tarih / Spor yeşil @animasyon.spor) 2) soruları yapıştır ("HARF - Soru - CEVAP - Alt", "HARF | Soru | CEVAP | Alt", "X - Soru: ...?Cevap: ..." + isteğe bağlı "Alt bilgi: ...") 3) Ses 4) Oluştur. Clipchamp kopyası, segment düzenleyici, Hızlı İndir, Canlı Kaydet, tarayıcı önizlemesi KALDIRILDI (eski sürüm git geçmişinde).
30. Göbek cevabı harfle başlamalı; 16 karakterden uzun ve 3+ kelimeyse ilk ad + soyad gösterilir, tam ad alt bilgiye eklenir (kullanıcı listede düzeltebilir). Renderer cevabı tek satıra sığdırır.
31. Ses: "Ahmet (ücretsiz)" = Edge TTS tr-TR-AhmetNeural satır satır (+15%, tempo 1,1; sayılar yazıya çevrilir); "Gemini" = Charon tek istek, kota/hata olursa Ahmet'e düşer ve bu panelde uyarı olarak yazılır (ses.uyari → kontrol.json); "Kendi sesim" = tek dosya, satırlar arası ~1 sn sessizlik, harici_ses.py bol 2n+2 satıra böler; sayı tutmazsa koşu durur ve şüpheli harfi yazar.
32. Süre: panel, 6b/6c ölçümüyle (0,0627 sn/karakter @+15%, tempo 1,1) + düşünme 3 + bekleme 0,5 + 0,25 hesaplar; renderer'ın sıkıştırmasıyla (ses ~x1,2, bekleme 0,3) 176 sn'yi aşarsa "N soru fazla" der, kullanıcı hangi soruları çıkaracağını işaretler; asla kendiliğinden atılmaz. spor-3 deneyinde tahmin 191/169 sn, gerçek 175,9 sn (ses x1,14).
33. Tekrar kontrolü: yalnızca videosu yayınlanmış (release video-<slug>) quizler + stüdyo kaydı; aynı cevap ya da benzer soru sarı işaretlenir ("daha önce sorulmuş (quiz N)"), kullanıcı Çıkar / Yine de kullan der.
34. Kontroller koşuyu DURDURMAZ: quiz_kontrol.py --uyari kontrol.json harf harf Türkçe uyarı yazar (ör. "Ü sesi soruya benzemiyor, dinle"), panel gösterir. Tek sert sınır 177 sn. Otomatik yeniden deneme yok.
35. Panel API: studyo_olustur (script.json + quiz.yml dispatch; kendi seste quiz_ses_yukle son parçada başlatır), studyo_durum (sırada/ses/video/kontrol/bitti/hata + mp4, kapak, açıklama+hashtag, uyarılar). Panel 20 sn'de bir sorar. Açıklama quiz_hazirla.py şablonundan, gerçek soru sayısıyla, sayfaya göre hashtag.
36. Renderer varsayılanı geri_sayim=false: quiz 3/4 görünümü, 3-2-1 yok.
37. Görünüm ekleri İSTEĞE BAĞLI (Hızlı Stüdyo "Görünüm" kartı; varsayılan = eski görünüm, çıktı birebir aynı): script.json "arka_plan" (tarih: harita/parsomen/osmanli/tas; spor: varsayilan/stadyum/cim/tribun/gradyan — renderer'da kodla çizilir, resim/logo yok, koyu) ve "efektler" {parilti, harf_pop, parcacik, baslik_giris}. Ekler yalnızca çizimdir: içerik, zamanlama, süre değişmez; cevap/soru yazısı her zaman en üstte, filigran kuralı aynı. Önizlemeler dashboard/arkaplan/*.jpg.
38. Hızlı Stüdyo "Cevapları da seslendir" (script.json "cevap_oku", varsayılan true = eski davranış). false: yalnız giriş + sorular + kapanış seslendirilir (satir_ses.py cevap satırı üretmez; Gemini de satır satır), cevap sessiz açılır: soru sesi biter → 3 sn düşünme → cevap ekranda ~1,6 sn → sonraki. segmentler.json n+2 satır; Kendi sesim kaydı 1 + N + 1 satır (Evet: 1 + 2N + 1), satırlar arasında ~1 sn boşluk; harici_ses.py bol sayı tutmazsa şüpheli harfi söyler. quiz_kontrol cevap sesini kontrol etmez.

## Soru Bankası (29 Kasım)
39. Hızlı Stüdyo "📚 Soru Bankası": sorular `data/soru_bankasi.json` (repo) içinde; öğe = id, sayfa (tarih/spor), harf, donem, soru, cevap, kisa (göbek cevabı, harfle başlar; 16+ karakter ve 3+ kelimeyse ilk + son kelime), alt, zorluk (Kolay/Orta/Zor), durum (kullanilmamis/kullanildi), kullanildigi_quiz, supheli, notlar, tekrar. Ortak mantık `dashboard/banka.mjs` (panel + fonksiyon + testler aynı dosya). API: banka_oku, banka_ekle (Excel/CSV satırları), banka_isaretle (elle kullanıldı/kullanılmamış/şüpheli).
40. Excel/CSV yükle: sütunlar No, Harf, Dönem, Soru Metni, Cevap, Kısa Bilgi Notu (→ alt), Zorluk; başlıksız ya da "HARF | Soru | CEVAP | Alt" metni de olur. Sayfa yüklerken seçilir. Aynı harf + aynı cevap + benzer soru zaten varsa EKLENMEZ; yalnız aynı cevap/benzer soru "tekrar" notuyla eklenir; harf cevapla uyuşmazsa (Türkçe İ/I, Ç, Ş, Ö, Ü, Ğ) şüpheli. Yayınlanmış quizlerde (release video-<slug>) sorulmuş cevaplar baştan "kullanildi".
41. "Bankadan doldur": seçili sayfa + Dönem/Zorluk filtresiyle her harfe bir kullanılmamış, şüphesiz soru; Zor en çok 4; aynı cevap iki kez gelmez; yayınlanmış quizde/stüdyo kaydında sorulmuş olan atlanır. 177 sn aşılırsa önce uzun sorular AYNI HARFİN kısa sorusuyla değiştirilir (harf atılmaz); yine sığmazsa kullanıcı "çıkar" ile seçer. Her satırda "🔄 Değiştir" aynı harften başka soru getirir. Ahmet + cevap okunurken ~22 harf sığar, 26 harf ~4 fazla.
42. Video `bitti` olunca (studyo_durum) script.json `banka_ids` + quizdeki cevaplar bankada "kullanildi" + quiz slug olarak işaretlenir (sunucuda, idempotent; zaten işaretliyse yazmaz). Sayaçlar sayfa ve harf başına kullanılmamış/kullanılmış gösterir; 5'ten az kalan harf sarı, biten kırmızı.
43. İlk içe aktarma (800 tarih sorusu, Passaparola Excel'i): 58 kullanıldı (tarih-2/3/4/6b/6c/7, harflerden-bul-1), birebir tekrar yok, 3 şüpheli (ÇAV, AFANASYEVO, ZAĞANOS PAŞA — not yazıldı, bilgi değiştirilmedi). Testler: `node tests/banka.test.mjs`, `python3 tests/banka_ui_test.py <xlsx>`.

## Önizleme + Kapak + önbellek (29 Kasım)
41. Panel güncellemesi telefonda görünmezse sebep eski HTML'dir: sw.js HTML/JS/CSS'i ağ-öncelikli (`cache: "no-store"`) alır, ağ yoksa son kopyayı verir; netlify.toml `*.html/*.js/*.mjs` için `Cache-Control: no-cache`. Panel kodu her değişince sw.js sürüm satırı + `CACHE` adı artırılır. Hızlı Stüdyo sw.js'i kendisi de kaydeder (`updateViaCache: "none"`).
42. Hızlı Stüdyo "👁 Önizleme": `dashboard/onizleme.mjs` quiz 3/4 karesini (halka, kırmızı yay, tek satır cevap, alt bilgi, %17 gezen filigran, başlık, arka planlar, efektler) harf_quiz.py koordinatlarıyla canvas'ta çizer; giriş + ilk 3 soru, süreler panel tahmini, ses yok. harf_quiz.py'de çizim değişirse onizleme.mjs de aynı değiştirilir.
43. "🖼 Kapak": script.json `"kapak": {baslik, kanca, bolum, renk, halka, arka_plan}` → quiz_kapak.py (panel `kapakCiz` ile aynı kurallar: başlığın son 2 kelimesi büyük Cinzel satır; kancada " · " öncesi küçük beyaz satır, sonrası dengeli 2 satır; bölüm "N. BÖLÜM" ise API gerçek quiz numarasını yazar). "kapak" yoksa eski kapak. Önizlemede Instagram ızgarası için 4:5 ve 1:1 orta kırpım gösterilir; başlık 4:5'te kesilir, önemli yazı halkanın içinde kalır. "Kapağı indir" tarayıcıda 1080×1920 JPG üretir.

## Soru sayısı seçici + tam önizleme + kendi arka planım (29 Kasım, gece)
44. "🔢 Soru sayısı" seçici bankadan BAĞIMSIZ ve her zaman açıktır. Kök neden: Windows Chrome açılır listeyi yarı saydam (#0008) select zemininde beyaz çizip krem yazıyla seçenekleri görünmez yapıyordu; ayrıca banka yüklenemezse "Bankadan doldur" sessizce hiçbir şey yapmıyordu. Artık sayfada `color-scheme: dark` + koyu `option` zemini; banka yüklenemezse kırmızı Türkçe hata (sebep + ↻ Tekrar dene). Sayı değişince banka hazırsa ve liste boş/bankadan geldiyse liste hemen yeniden doldurulur. banka_oku raw medya tipiyle okur, olmazsa git blob API (contents API 1 MB üstünde içerik vermez); okunamazsa hata döner, bankaYaz okuyamazsa YAZMAZ (bankayı boşla ezmez).
45. Önizleme TÜM videoyu oynatır (giriş, bütün sorular, kapanış); süreler panel süre tahminiyle aynı (177 sn aşılırsa renderer sıkıştırması: ses /1,2, bekleme 0,3). Kaydırıcı + "Soru seç" atlama listesi; zaman çizelgesi yalnız liste/ayar değişince yeniden hesaplanır.
46. "➕ Kendi arka planım" (Görünüm kartı): jpg/png/webp tarayıcıda 1080×1920 kapla-kırp → JPG q 0,85 (≤ ~400 KB, gerekirse kalite düşer), karartma kaydırıcısı (varsayılan %45). Resim KARARTMASIZ saklanır; karartma çizimde uygulanır (renk × (1 − karartma)), önizleme/kapak/video aynı. Oluştur: `projects/<slug>/arka_plan.jpg` + script.json `"arka_plan": "ozel", "karartma": 0.45` (kapak "Videodakiyle aynı" ya da "Kendi resmim" ise kapak da). Yeni yüklenen resim kütüphaneye de yazılır: `dashboard/arkaplan/ozel/<tema>-<ad>.jpg` (API ile listelenir/okunur/silinir: arkaplan_liste/arkaplan_al/arkaplan_sil; netlify.toml ignore bu klasörü saymaz → yeni Netlify yayını tetiklemez). harf_quiz.py `ozel_arka_plan()`, quiz_kapak.py aynı fonksiyonu kullanır.
