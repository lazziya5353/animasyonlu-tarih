// panel sürümü: 2026-12-01v (iPhone video oynatma: /api/video akışı, ⬇️ İndir); önce: 2026-11-30t1 (sayfa dekorları: Osmanlı çini+portolan / saha / Samanyolu, ilerleme çubuğu, 🎉 kutlama); önce: 2026-11-29z3 (🔮 Astroloji sayfası, Kendi sesim tüm formatlarda, 🎙 Ses nasıl yapılır?); önce: 2026-11-29y (Hızlı Stüdyo Format seçici: Doğru mu Yanlış mı?, Bu Söz Kimin?); önce: 2026-11-29n (öneri detayı: soru düzeni, onayla/reddet/sil, ayrıntılı tekrar uyarıları); önce: 2026-11-29j (bölüm = yayınlanan video sayısı+1, IG özet kartı, takipçi soruları, katlanır son quizler); önce: 2026-11-29h (📬 detay penceresi, sayaç rozetleri 60 sn, katlanır önerilen sorular, 🎨 panel temaları; önce: iletişim sayfası + Gelenler)
// HTML/JS/CSS her zaman AĞDAN istenir (cache: "no-store" → telefonda/PWA'da eski sayfa kalmaz); ağ yoksa son kopya gösterilir.
const CACHE = "panel-2026-12-11oc3";
self.addEventListener("install", (e) => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api") || u.pathname.startsWith("/.netlify") || r.headers.has("range") || r.destination === "video" || r.destination === "audio" || /\.(mp4|mov|webm|wav|mp3|m4a)$/.test(u.pathname)) return; // video/ses (Range) isteklerine dokunma
  if (!(r.mode === "navigate" || /\.(html|m?js|css|webmanifest)$/.test(u.pathname) || u.pathname.endsWith("/"))) return;
  e.respondWith(fetch(r, { cache: "no-store" }).then((res) => {
    if (res.ok) { const k = res.clone(); caches.open(CACHE).then((c) => c.put(r, k)).catch(() => {}); }
    return res;
  }).catch(() => caches.match(r).then((m) => m || Response.error())));
});
// telefona bildirim: video hazır, iş hata verdi vs.
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data.json(); } catch { d = { baslik: "Animasyon Tarih", metin: e.data?.text() || "" }; }
  e.waitUntil(self.registration.showNotification(d.baslik || "Animasyon Tarih", { body: d.metin || "", icon: "/icon-192.png", badge: "/icon-192.png", data: { url: d.url || "/" }, tag: d.url || "genel" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close(); const url = e.notification.data?.url || "/";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    for (const c of cs) if ("focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
