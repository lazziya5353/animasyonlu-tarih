// 📬 Detay penceresi (gelen.html + Hızlı Stüdyo önerileri ortak). Detay.ac(kayit, { api, sonra(kayit), listeyeEkle(kayit)?, listede? })
// Açılınca okundu sayılır (öneri: goruldu, mesaj/reklam: yeni → okundu) → rozet düşer. Kapat: ✕, ESC, arka plana dokun. Telefonda tam ekran.
(() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tarih = (z) => (z ? new Date(z).toLocaleString("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
  const DURUM = { inceleniyor: ["⏳ Bekliyor", "r-bekle"], daha_once_sorulmus: ["🔁 Daha önce sorulmuş", "r-red"], bankaya_eklendi: ["✅ Bankada", "r-ok"], reddedildi: ["✗ Reddedildi", "r-red"], yeni: ["🆕 Yeni", "r-bekle"], okundu: ["👀 Okundu", ""], cevaplandi: ["💬 Cevaplandı", "r-ok"] };
  const OLAY = { gonderildi: "📨 Gönderildi", goruldu: "👀 Açıldı (görüldü)", okundu: "👀 Okundu", cevap: "💬 Cevap yazıldı", reddedildi: "✗ Reddedildi", daha_once_sorulmus: "🔁 Daha önce sorulmuş", beklemeye_alindi: "↩︎ Beklemeye alındı", bankaya_eklendi: "✅ Bankaya eklendi", duzenlendi: "✏️ Düzenlendi" };
  const TUR = { soru: "💡 Soru önerisi", mesaj: "✉️ Mesaj", reklam: "📢 Reklam / iş birliği" };
  const css = `.dt-arka{position:fixed;inset:0;z-index:90;background:#000a;display:flex;align-items:center;justify-content:center;padding:16px}
  .dt-kutu{width:min(620px,100%);max-height:90vh;overflow:auto;background:var(--kart,var(--card));color:var(--yazi,var(--txt));border:1px solid var(--cizgi,var(--line));border-radius:16px;box-shadow:0 20px 60px #000a;font-size:14.5px}
  .dt-bas{position:sticky;top:0;display:flex;align-items:center;gap:10px;padding:12px 14px;background:var(--kart,var(--card));border-bottom:1px solid var(--cizgi,var(--line));z-index:1}
  .dt-bas b{flex:1;color:var(--v,var(--gold));font-size:16px}.dt-x{background:none;border:1px solid var(--cizgi,var(--line));color:var(--yazi,var(--txt));border-radius:10px;width:38px;height:38px;font-size:18px;cursor:pointer}
  .dt-ic{padding:12px 14px 18px}.dt-alan{display:grid;grid-template-columns:110px 1fr;gap:6px 10px;margin:8px 0;font-size:13.5px}.dt-alan>span{color:var(--mut)}.dt-alan>div{word-break:break-word}
  .dt-metin{white-space:pre-wrap;word-break:break-word;background:var(--giris,#0b0907);border:1px solid var(--cizgi,var(--line));border-radius:10px;padding:10px 12px;margin:8px 0;line-height:1.5}
  .dt-h{font-size:12px;font-weight:800;letter-spacing:.06em;color:var(--mut);margin:14px 0 6px;text-transform:uppercase}
  .dt-tk{border:1px solid #d4a72c;background:#d4a72c18;border-radius:10px;padding:9px 11px;font-size:13.5px}.dt-tk.yok{border-color:var(--cizgi,var(--line));background:none;color:var(--mut)}
  .dt-gc{border-left:2px solid var(--cizgi,var(--line));margin-left:6px;padding-left:12px}.dt-gc div{margin:6px 0;font-size:13px}.dt-gc small{color:var(--mut);display:block}.dt-gc .m{white-space:pre-wrap;background:var(--giris,#0b0907);border-radius:8px;padding:6px 9px;margin-top:3px}
  .dt-kutu input[type=text],.dt-kutu textarea{width:100%;padding:9px 10px;border-radius:9px;border:1px solid var(--cizgi,var(--line));background:var(--giris,#0b0907);color:var(--yazi,var(--txt));font:inherit;font-size:14.5px;margin-top:4px}
  .dt-kutu textarea{min-height:76px;resize:vertical}.dt-g2{display:grid;grid-template-columns:56px 1fr;gap:8px}.dt-g2 input:first-child{text-align:center;font-weight:800;color:var(--v,var(--gold))}
  .dt-dug{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}.dt-dug button{padding:10px 13px;border-radius:10px;border:1px solid var(--cizgi,var(--line));background:transparent;color:var(--yazi,var(--txt));font-weight:700;cursor:pointer;font-size:13.5px}
  .dt-dug .ok{background:var(--ok-bg,#12351f);border-color:#3c8f5a}.dt-dug .red{background:var(--red-bg,#3a1210);border-color:#a0453d}.dt-dug .alt{background:var(--v2,var(--card2));border-color:var(--v,var(--gold))}
  .dt-msj{font-size:13px;margin-top:8px;min-height:1em}.dt-msj.h{color:#ff8a80}.dt-msj.o{color:#8fe0a8}
  html[data-tema=parsomen] .dt-msj.h{color:#a3201a}html[data-tema=parsomen] .dt-msj.o{color:#1d6b42}html[data-tema=parsomen] .dt-arka{background:#3a2a1499}
  .dt-roz{display:inline-block;padding:2px 9px;border-radius:10px;font-size:12px;font-weight:700;border:1px solid var(--cizgi,var(--line))}
  .dt-tp{border:1px solid var(--v,var(--gold));border-radius:12px;padding:10px 12px;margin:10px 0;background:var(--v2,var(--card2))}.dt-tp .sat{margin:7px 0}.dt-tp .sat>small{color:var(--mut);font-weight:700}
  .dt-tp .es{font-size:12.5px;color:var(--mut);margin:2px 0}.dt-tp del{background:#a0453d44;color:inherit}.dt-tp ins{background:#3c8f5a55;text-decoration:none}.dt-tp .uy{font-size:13px;margin:3px 0}
  @media (max-width:640px){.dt-arka{padding:0}.dt-kutu{width:100%;height:100%;max-height:none;border-radius:0;border:0}.dt-alan{grid-template-columns:92px 1fr}}`;
  const turu = (x) => x.tur || (x.soru != null || x.cevap != null || x.harf ? "soru" : "mesaj");
  const KAY = { banka: "Panel bankası", yedek: "Excel (yedek banka)", quiz: "Yayınlanan quiz", oneri: "Başka öneri" };
  function eslHtml(x) {
    const E = x.eslesmeler; if (!Array.isArray(E)) return x.tekrar ? `<div class="dt-tk">🔁 ${esc(x.tekrar)}</div>` : "";
    if (!E.length) return `<div class="dt-tk yok">✓ Banka, Excel, yayınlanan quizler ve diğer önerilerle eşleşmedi.</div>`;
    return E.map((e, i) => { const bl = e.bolum ? `${e.bolum}. bölüm` : e.quiz || "";
      const bas = e.kaynak === "quiz" ? `⚠️ Daha önce videoda soruldu (${esc(bl)}${e.harf ? ", harf " + esc(e.harf) : ""})`
        : e.kaynak === "oneri" ? `⚠️ Başka bir öneriyle aynı (${esc(e.kod)} · ${esc(tarih(e.zaman))})`
        : `⚠️ ${e.kaynak === "yedek" ? "Excel'de" : "Panel bankasında"} var — ${e.kullanildi ? `kullanıldı (${esc(bl)})` : `henüz kullanılmadı (${e.kaynak === "yedek" ? "yedek banka " : ""}${esc(e.id)})`}`;
      const dg = (e.kaynak === "banka" || e.kaynak === "yedek") && !e.kullanildi && x.durum === "inceleniyor" ? `<button type="button" class="alt" data-dt="degistir" data-i="${i}" style="margin-top:6px;padding:6px 10px;border-radius:8px;border:1px solid var(--v,var(--gold));background:var(--v2,var(--card2));color:inherit;cursor:pointer;font-weight:700">🔁 Bununla değiştir</button>` : "";
      return `<div class="dt-tk" style="margin-bottom:6px"><b>${bas}</b> <small style="color:var(--mut)">${esc(KAY[e.kaynak] || "")}${e.tur === "cevap" ? " · aynı cevap" : ""}</small><div style="margin-top:5px">${e.harf ? "<b>" + esc(e.harf) + "</b> · " : ""}${esc(e.soru)} <b>→ ${esc(e.cevap)}</b></div>${dg}</div>`; }).join("");
  }
  const silHtml = (o) => `<div class="dt-h">Sil</div><div class="dt-dug" id="dt-sil">${o.silOnay ? `<span style="align-self:center;font-weight:700">Emin misin? Geri alınamaz.</span><button class="red" data-dt="sil_evet">🗑 Evet, sil</button><button data-dt="sil_vazgec">Vazgeç</button>` : `<button class="red" data-dt="sil">🗑 Sil</button>`}</div>`;
  // kelime düzeyinde fark (LCS): eski → yeni, silinen <del>, eklenen <ins>
  function fark(a, b) { const A = String(a || "").split(/(\s+)/), B = String(b || "").split(/(\s+)/), n = A.length, m = B.length, L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0, o = ""; while (i < n || j < m) { if (i < n && j < m && A[i] === B[j]) { o += esc(A[i]); i++; j++; } else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) { o += `<ins>${esc(B[j++])}</ins>`; } else o += `<del>${esc(A[i++])}</del>`; } return o; }
  const ALAN = [["harf", "Harf"], ["soru", "Soru"], ["cevap", "Cevap"], ["kisa", "Göbek (kısa)"], ["alt", "Alt bilgi"]];
  function toparlaHtml(t) { const O = t.orijinal, Y = t.sonuc.oneri, E = t.esl || [];
    const uy = [...t.sonuc.uyarilar, ...E.map((e) => `Olası tekrar: ${KAY[e.kaynak] || e.kaynak}${e.id ? " " + e.id : e.kod ? " " + e.kod : ""} — ${e.soru} → ${e.cevap}`)];
    return `<div class="dt-tp" id="dt-tp"><b>🪄 Düzenle önerisi</b> <small style="color:var(--mut)">kural tabanlı · olgular/sayılar/isimler değişmez · düzenleyebilirsin</small>
      ${ALAN.map(([k, ad]) => `<div class="sat"><small>${ad}</small>${k === "kisa" ? "" : `<div class="es">${O[k] === Y[k] ? "✓ değişiklik yok" : "Fark: " + fark(O[k], Y[k])}</div>`}<input type="text" data-tp="${k}" value="${esc(Y[k])}" ${k === "harf" ? 'maxlength="1" style="width:56px;text-align:center;font-weight:800"' : ""} ${k === "kisa" ? "readonly" : ""}></div>`).join("")}
      <div class="uy">⏱ ~${t.sonuc.sure.once} sn${t.sonuc.kisaltildi ? ` → ~${t.sonuc.sure.sonra} sn (kısaltıldı)` : ""}</div>
      ${uy.length ? uy.map((u) => `<div class="uy">⚠️ ${esc(u)}</div>`).join("") : '<div class="uy">✓ Uyarı yok</div>'}
      <div class="dt-dug"><button class="ok" data-dt="tp_onay">✓ Böyle onayla</button><button data-dt="tp_orijinal">Orijinali onayla</button><button data-dt="tp_vazgec">Vazgeç</button></div></div>`; }
  let BKm = null; const bkYukle = () => (BKm ||= import(new URL("banka.mjs", document.baseURI).href));
  let acik = null;
  function kapat() { if (!acik) return; acik.el.remove(); document.removeEventListener("keydown", acik.tus); document.body.style.overflow = acik.ov; const f = acik.odak; acik = null; f?.focus?.(); }
  function gecmis(x) {
    let G = Array.isArray(x.gecmis) ? [...x.gecmis] : [];
    if (!G.length) { G.push({ zaman: x.zaman, olay: "gonderildi" }); if (x.cevap_admin) G.push({ zaman: x.cevap_zaman || x.guncelleme, olay: "cevap", metin: x.cevap_admin }); }
    return G;
  }
  function html(x, o) {
    const [d, c] = DURUM[x.durum] || [x.durum, ""], soru = turu(x) === "soru";
    const kim = soru ? ([x.gonderen, x.soran].find((g) => g && g !== "anonim") || "anonim") : x.tur === "reklam" ? x.firma : x.isim || "anonim";
    let h = (soru ? `<div id="dt-esl">${o.yukleniyor ? '<div class="dt-tk yok">Tekrar kontrolü yükleniyor…</div>' : eslHtml(x)}</div>` : "") + `<div class="dt-alan"><span>Durum</span><div><span class="dt-roz rozet ${c}">${d}</span></div>
${soru ? "" : `<span>Takip kodu</span><div><b style="font-family:ui-monospace,Menlo,monospace;letter-spacing:.08em">${esc(x.kod)}</b> <button type="button" data-dt="kopya" style="margin-left:6px;padding:2px 8px;border-radius:7px;border:1px solid var(--cizgi,var(--line));background:none;color:inherit;cursor:pointer;font-size:12px">📋</button></div>`}
      <span>Tarih</span><div>${esc(tarih(x.zaman))}</div>
      <span>${soru ? "Soran" : x.tur === "reklam" ? "Firma" : "Gönderen"}</span><div><b>${esc(kim)}</b></div>
      ${soru ? `<span>İzin</span><div>${kim === "anonim" ? "Anonim" : x.riza?.verildi ? `✅ Gösterim izni verdi — ${esc(tarih(x.riza.zaman))}<div style="font-size:12px;color:var(--mut)">“${esc(x.riza.metin || "")}”</div>` : `⚠️ İzin kaydı yok <small style="color:var(--mut)">(videoda/açıklamada anonim)</small><label style="display:block;font-size:13px;margin-top:4px"><input type="checkbox" data-a="riza_override" ${x.riza_override ? "checked" : ""}> Yönetici onayı: Soran olarak göster</label>`}</div>` : ""}
      ${x.instagram ? `<span>Instagram</span><div>${esc(x.instagram)}</div>` : ""}
      ${x.telefon ? `<span>📞 Telefon</span><div><a href="tel:${esc(x.telefon)}">${esc(x.telefon)}</a> <small style="color:var(--mut)">(yalnız yönetici görür)</small></div>` : ""}
      ${x.banka_id ? `<span>Banka id</span><div>${esc(x.banka_id)}</div>` : ""}
      ${x.not ? `<span>Gönderene not</span><div>${esc(x.not)}</div>` : ""}</div>`;
    if (soru) {
      h += `<div class="dt-h">Soru</div><div class="dt-g2"><input type="text" data-a="harf" value="${esc(x.harf)}" maxlength="1" aria-label="harf"><input type="text" data-a="soru" value="${esc(x.soru)}" aria-label="soru"></div>
        <div class="dt-g2"><span></span><input type="text" data-a="cevap" value="${esc(x.cevap)}" aria-label="cevap" placeholder="cevap"></div>
        <div class="dt-g2"><span></span><input type="text" data-a="alt" value="${esc(x.alt || "")}" aria-label="alt bilgi" placeholder="alt bilgi / kaynak"></div>
`;
      h += `<div class="dt-h">İşlem</div><textarea data-a="not" placeholder="Not (isteğe bağlı — reddetme sebebi vb., gönderen takipte görür)">${esc(x.not || "")}</textarea>
        <div id="dt-tpk"></div><div class="dt-dug">${x.durum !== "bankaya_eklendi" && x.kod ? '<button class="ok" data-dt="bankaya_ekle">✅ Onayla (bankaya ekle)</button><button class="alt" data-dt="toparla">🪄 Toparla</button>' : ""}${x.durum !== "reddedildi" && x.kod ? '<button class="red" data-dt="reddet">❌ Reddet</button>' : ""}${o.listeyeEkle ? `<button class="alt" data-dt="liste">${o.listede ? "✓ Listede (yeniden ekle)" : "➕ Listeye ekle"}</button>` : ""}${x.kod ? '<button data-dt="kaydet">✏️ Kaydet</button>' : ""}${x.durum !== "daha_once_sorulmus" ? '<button data-dt="tekrar">🔁 Daha önce sorulmuş</button>' : ""}${x.durum !== "inceleniyor" && x.durum !== "bankaya_eklendi" ? '<button data-dt="geri">↩︎ Beklemeye al</button>' : ""}</div>`;
    } else {
      h += `<div class="dt-h">Mesaj</div><div class="dt-metin">${esc(x.mesaj)}</div>
        <div class="dt-h">Cevap yaz</div><textarea data-a="cevap" placeholder="Gönderen takip kodu / cihazından görür">${esc(x.cevap_admin || "")}</textarea>
        <div class="dt-dug"><button class="ok" data-dt="cevap">💬 Cevabı gönder</button>${x.durum === "yeni" ? '<button data-dt="okundu">👀 Okundu</button>' : ""}</div>`;
    }
    h += `<div class="dt-msj" id="dt-msj"></div>` + silHtml(o) + `<div class="dt-h">Geçmiş</div><div class="dt-gc">${gecmis(x).map((g) => `<div><b>${esc(OLAY[g.olay] || g.olay)}</b><small>${esc(tarih(g.zaman))}</small>${g.metin ? `<div class="m">${esc(g.metin)}</div>` : ""}</div>`).join("")}</div>`;
    return h;
  }
  function ac(x, o = {}) {
    kapat();
    if (!document.getElementById("dt-css")) { const s = document.createElement("style"); s.id = "dt-css"; s.textContent = css; document.head.appendChild(s); }
    const el = document.createElement("div"); el.className = "dt-arka"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
    el.innerHTML = `<div class="dt-kutu"><div class="dt-bas"><b>${TUR[turu(x)] || "Kayıt"}</b><button type="button" class="dt-x" data-dt="kapat" aria-label="Kapat">✕</button></div><div class="dt-ic"></div></div>`;
    const tus = (e) => { if (e.key === "Escape") kapat(); };
    acik = { el, tus, ov: document.body.style.overflow, odak: document.activeElement, x };
    document.body.appendChild(el); document.addEventListener("keydown", tus); document.body.style.overflow = "hidden";
    const ic = el.querySelector(".dt-ic"), ciz = () => { ic.innerHTML = html(acik.x, o); };
    const tpAc = () => { if (o.toparla && acik?.el === el) { o.toparla = false; ic.querySelector('[data-dt="toparla"]')?.click(); } }; // açılışta 🪄 önizleme
    ciz(); el.querySelector(".dt-x").focus();
    if (x.kod && o.api) { o.yukleniyor = turu(x) === "soru"; ciz(); o.api("iletisim_detay", { kod: x.kod }).then((j) => { if (acik && acik.x === x) { acik.x = { ...x, ...j.kayit }; o.yukleniyor = false; ciz(); tpAc(); } }).catch(() => { o.yukleniyor = false; if (acik) { ciz(); tpAc(); } }); } else tpAc();
    el.addEventListener("click", async (e) => {
      if (e.target === el) return kapat();
      const b = e.target.closest("[data-dt]"); if (!b) return; const is = b.dataset.dt; const X = acik.x;
      if (is === "kapat") return kapat();
      if (is === "sil") { o.silOnay = true; return ciz(); }
      if (is === "sil_vazgec") { o.silOnay = false; return ciz(); }
      if (is === "sil_evet") { const m = ic.querySelector("#dt-msj"); b.disabled = true;
        try { await o.api("iletisim_sil", { kod: X.kod || "", banka_id: X.banka_id || "", bankadan: !X.kod }); o.silindi?.(X); o.sonra?.({ ...X, silindi: true }); kapat(); }
        catch (err) { b.disabled = false; o.silOnay = false; ciz(); const m2 = ic.querySelector("#dt-msj"); m2.className = "dt-msj h"; m2.textContent = err.message; } return; }
      if (is === "kopya") { navigator.clipboard?.writeText(X.kod); b.textContent = "✓"; return; }
      if (is === "toparla" || (is === "bankaya_ekle" && !o.tpGec)) { const BK = await bkYukle(), q = (a) => ic.querySelector(`[data-a="${a}"]`)?.value ?? "";
        const orj = { harf: q("harf"), soru: q("soru"), cevap: q("cevap"), alt: q("alt") }; orj.kisa = BK.kisaCevap(orj.cevap);
        const t = { orijinal: orj, sonuc: BK.soruToparla(orj), esl: X.eslesmeler || [] };
        const k = ic.querySelector("#dt-tpk"); k.innerHTML = toparlaHtml(t); k.querySelector("#dt-tp").scrollIntoView?.({ block: "nearest" });
        k.querySelector('[data-tp="cevap"]').addEventListener("input", (ev) => { k.querySelector('[data-tp="kisa"]').value = BK.kisaCevap(BK.up(ev.target.value)); }); return; }
      if (is === "tp_vazgec") { ic.querySelector("#dt-tpk").innerHTML = ""; return; }
      if (is === "tp_onay" || is === "tp_orijinal") { const k = ic.querySelector("#dt-tpk");
        if (is === "tp_onay") for (const a of ["harf", "soru", "cevap", "alt"]) { const el = ic.querySelector(`[data-a="${a}"]`); if (el) el.value = k.querySelector(`[data-tp="${a}"]`).value; }
        o.tpGec = true; o.tpOrijinal = is === "tp_orijinal"; k.innerHTML = ""; ic.querySelector('[data-dt="bankaya_ekle"]')?.click(); o.tpGec = false; return; }
      const v = (a) => ic.querySelector(`[data-a="${a}"]`)?.value, ov = ic.querySelector('[data-a="riza_override"]'), izinli = X.riza === true || X.riza?.verildi === true || (ov ? ov.checked : X.riza_override === true), m = ic.querySelector("#dt-msj");
      if (is === "liste") { o.listeyeEkle({ ...X, gonderen: izinli ? X.gonderen : "anonim", harf: v("harf") || X.harf, soru: v("soru") || X.soru, cevap: v("cevap") || X.cevap, alt: v("alt") ?? X.alt }); o.listede = true; m.className = "dt-msj o"; m.textContent = "✓ Listeye eklendi"; b.textContent = "✓ Listede"; return; }
      const e2 = is === "degistir" ? X.eslesmeler?.[+b.dataset.i] : null;
      const body = turu(X) === "soru" ? { kod: X.kod, is: is === "kaydet" ? "" : is, ...(e2 ? { hedef_id: e2.id, hedef_kaynak: e2.kaynak } : {}), harf: v("harf"), soru: v("soru"), cevap: v("cevap"), alt: v("alt"), not: v("not"), ...(is === "bankaya_ekle" ? { toparla: !o.tpOrijinal } : {}), ...(ov ? { riza_override: ov.checked } : {}) } : { kod: X.kod, is, cevap: v("cevap") };
      b.disabled = true; m.className = "dt-msj"; m.textContent = "Kaydediliyor…";
      try { const j = await o.api("iletisim_guncelle", body); acik.x = { ...j.kayit, eslesmeler: j.kayit.durum === "inceleniyor" ? X.eslesmeler : [] }; o.sonra?.(j.kayit); ciz();
        const m2 = ic.querySelector("#dt-msj"); m2.className = "dt-msj o"; m2.textContent = is === "bankaya_ekle" || is === "degistir" ? `✓ Onaylandı — bankada (${j.kayit.banka_id}), 👥 Takipçi soruları'nda görünür` : is === "reddet" ? "✓ Reddedildi" : is === "cevap" ? "✓ Cevap gönderildi" : "✓ Kaydedildi"; }
      catch (err) { b.disabled = false; m.className = "dt-msj h"; m.textContent = err.message; }
    });
    // açıldı → okundu say (rozet düşer)
    if (x.kod && ((turu(x) === "soru" && !x.goruldu) || (turu(x) !== "soru" && x.durum === "yeni"))) o.api("iletisim_guncelle", { kod: x.kod, is: "goruldu" }).then((j) => { if (acik && acik.x.kod === x.kod) { acik.x = { ...acik.x, goruldu: j.kayit.goruldu, durum: j.kayit.durum }; } o.sonra?.(j.kayit, true); }).catch(() => {});
  }
  // 🗑 satır içi sil: <button data-sil-kod data-sil-bid data-sil-banka> → "Silinsin mi? Evet / Hayır" (confirm() yok). Detay.silBagla(kap, api, sonra({kod, banka_id}))
  const silBtn = (kod, bid, bankadan) => `<button type="button" class="dt-silb" data-sil-kod="${esc(kod || "")}" data-sil-bid="${esc(bid || "")}" data-sil-banka="${bankadan ? 1 : ""}" title="Sil" style="padding:3px 8px;border-radius:8px;border:1px solid #a0453d;background:none;color:inherit;cursor:pointer;font-size:13px">🗑</button>`;
  function silBagla(kap, api, sonra) {
    kap.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-sil-kod],[data-sil-evet],[data-sil-hayir]"); if (!b || !kap.contains(b)) return; e.stopPropagation(); e.preventDefault();
      if (b.dataset.silHayir != null) { const k = b.closest(".dt-silk"); k.replaceWith(k._btn); return; }
      if (b.dataset.silKod != null) { const k = document.createElement("span"); k.className = "dt-silk"; k._btn = b; k.style.cssText = "display:inline-flex;gap:5px;align-items:center;flex-wrap:wrap;font-size:13px";
        k.innerHTML = `<b>Silinsin mi?</b><button type="button" data-sil-evet style="padding:3px 9px;border-radius:8px;border:1px solid #a0453d;background:var(--red-bg,#3a1210);color:inherit;cursor:pointer;font-weight:700">Evet</button><button type="button" data-sil-hayir style="padding:3px 9px;border-radius:8px;border:1px solid var(--cizgi,var(--line));background:none;color:inherit;cursor:pointer">Hayır</button><span class="dt-silm" style="color:#ff8a80"></span>`;
        b.replaceWith(k); return; }
      const k = b.closest(".dt-silk"), d = k._btn.dataset, m = k.querySelector(".dt-silm"); b.disabled = true; m.textContent = "";
      try { await api("iletisim_sil", { kod: d.silKod, banka_id: d.silBid, bankadan: !!d.silBanka }); const sat = k.closest("[data-sil-satir]"); if (sat) sat.remove(); sonra?.({ kod: d.silKod, banka_id: d.silBid }); }
      catch (err) { b.disabled = false; m.textContent = err.message; }
    }, true);
  }
  window.Detay = { ac, kapat, silBtn, silBagla };
})();
