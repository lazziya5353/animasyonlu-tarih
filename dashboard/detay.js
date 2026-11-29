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
  @media (max-width:640px){.dt-arka{padding:0}.dt-kutu{width:100%;height:100%;max-height:none;border-radius:0;border:0}.dt-alan{grid-template-columns:92px 1fr}}`;
  let acik = null;
  function kapat() { if (!acik) return; acik.el.remove(); document.removeEventListener("keydown", acik.tus); document.body.style.overflow = acik.ov; const f = acik.odak; acik = null; f?.focus?.(); }
  function gecmis(x) {
    let G = Array.isArray(x.gecmis) ? [...x.gecmis] : [];
    if (!G.length) { G.push({ zaman: x.zaman, olay: "gonderildi" }); if (x.cevap_admin) G.push({ zaman: x.cevap_zaman || x.guncelleme, olay: "cevap", metin: x.cevap_admin }); }
    return G;
  }
  function html(x, o) {
    const [d, c] = DURUM[x.durum] || [x.durum, ""], soru = x.tur === "soru";
    const kim = soru ? (x.gonderen && x.gonderen !== "anonim" ? x.gonderen : "anonim") : x.tur === "reklam" ? x.firma : x.isim || "anonim";
    let h = `<div class="dt-alan"><span>Durum</span><div><span class="dt-roz rozet ${c}">${d}</span></div>
${x.tur === "soru" ? "" : `<span>Takip kodu</span><div><b style="font-family:ui-monospace,Menlo,monospace;letter-spacing:.08em">${esc(x.kod)}</b> <button type="button" data-dt="kopya" style="margin-left:6px;padding:2px 8px;border-radius:7px;border:1px solid var(--cizgi,var(--line));background:none;color:inherit;cursor:pointer;font-size:12px">📋</button></div>`}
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
        <div class="dt-h">Tekrar kontrolü</div>` + (x.tekrar ? `<div class="dt-tk">🔁 Eşleşti: <b>${esc(x.tekrar)}</b>${x.tekrar_eslesen?.soru ? `<div style="margin-top:6px">${x.tekrar_eslesen.harf ? "<b>" + esc(x.tekrar_eslesen.harf) + "</b> · " : ""}${esc(x.tekrar_eslesen.soru)} <b>→ ${esc(x.tekrar_eslesen.cevap)}</b></div>` : ""}</div>` : `<div class="dt-tk yok">✓ Otomatik kontrolde daha önceki bir soruyla eşleşmedi.</div>`);
      h += `<div class="dt-h">İşlem</div><textarea data-a="not" placeholder="Gönderene not (reddetme sebebi vb., takipte görünür)">${esc(x.not || "")}</textarea>
        <div class="dt-dug">${o.listeyeEkle ? `<button class="alt" data-dt="liste">${o.listede ? "✓ Listede (yeniden ekle)" : "➕ Listeye ekle"}</button>` : ""}${x.durum !== "bankaya_eklendi" ? '<button class="ok" data-dt="bankaya_ekle">✓ Bankaya ekle</button>' : ""}<button data-dt="kaydet">💾 Kaydet</button>${x.durum !== "reddedildi" ? '<button class="red" data-dt="reddet">✗ Reddet (notla)</button>' : ""}${x.durum !== "daha_once_sorulmus" ? '<button data-dt="tekrar">🔁 Daha önce sorulmuş</button>' : ""}${x.durum !== "inceleniyor" && x.durum !== "bankaya_eklendi" ? '<button data-dt="geri">↩︎ Beklemeye al</button>' : ""}</div>`;
    } else {
      h += `<div class="dt-h">Mesaj</div><div class="dt-metin">${esc(x.mesaj)}</div>
        <div class="dt-h">Cevap yaz</div><textarea data-a="cevap" placeholder="Gönderen takip kodu / cihazından görür">${esc(x.cevap_admin || "")}</textarea>
        <div class="dt-dug"><button class="ok" data-dt="cevap">💬 Cevabı gönder</button>${x.durum === "yeni" ? '<button data-dt="okundu">👀 Okundu</button>' : ""}</div>`;
    }
    h += `<div class="dt-msj" id="dt-msj"></div><div class="dt-h">Geçmiş</div><div class="dt-gc">${gecmis(x).map((g) => `<div><b>${esc(OLAY[g.olay] || g.olay)}</b><small>${esc(tarih(g.zaman))}</small>${g.metin ? `<div class="m">${esc(g.metin)}</div>` : ""}</div>`).join("")}</div>`;
    return h;
  }
  function ac(x, o = {}) {
    kapat();
    if (!document.getElementById("dt-css")) { const s = document.createElement("style"); s.id = "dt-css"; s.textContent = css; document.head.appendChild(s); }
    const el = document.createElement("div"); el.className = "dt-arka"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
    el.innerHTML = `<div class="dt-kutu"><div class="dt-bas"><b>${TUR[x.tur] || "Kayıt"}</b><button type="button" class="dt-x" data-dt="kapat" aria-label="Kapat">✕</button></div><div class="dt-ic"></div></div>`;
    const tus = (e) => { if (e.key === "Escape") kapat(); };
    acik = { el, tus, ov: document.body.style.overflow, odak: document.activeElement, x };
    document.body.appendChild(el); document.addEventListener("keydown", tus); document.body.style.overflow = "hidden";
    const ic = el.querySelector(".dt-ic"), ciz = () => { ic.innerHTML = html(acik.x, o); };
    ciz(); el.querySelector(".dt-x").focus();
    el.addEventListener("click", async (e) => {
      if (e.target === el) return kapat();
      const b = e.target.closest("[data-dt]"); if (!b) return; const is = b.dataset.dt; const X = acik.x;
      if (is === "kapat") return kapat();
      if (is === "kopya") { navigator.clipboard?.writeText(X.kod); b.textContent = "✓"; return; }
      const v = (a) => ic.querySelector(`[data-a="${a}"]`)?.value, ov = ic.querySelector('[data-a="riza_override"]'), izinli = X.riza === true || X.riza?.verildi === true || (ov ? ov.checked : X.riza_override === true), m = ic.querySelector("#dt-msj");
      if (is === "liste") { o.listeyeEkle({ ...X, gonderen: izinli ? X.gonderen : "anonim", harf: v("harf") || X.harf, soru: v("soru") || X.soru, cevap: v("cevap") || X.cevap, alt: v("alt") ?? X.alt }); o.listede = true; m.className = "dt-msj o"; m.textContent = "✓ Listeye eklendi"; b.textContent = "✓ Listede"; return; }
      if (is === "reddet" && !String(v("not") || "").trim() && !confirm("Not yazmadan reddedilsin mi?")) return;
      const body = X.tur === "soru" ? { kod: X.kod, is: is === "kaydet" ? "" : is, harf: v("harf"), soru: v("soru"), cevap: v("cevap"), alt: v("alt"), not: v("not"), ...(ov ? { riza_override: ov.checked } : {}) } : { kod: X.kod, is, cevap: v("cevap") };
      b.disabled = true; m.className = "dt-msj"; m.textContent = "Kaydediliyor…";
      try { const j = await o.api("iletisim_guncelle", body); acik.x = j.kayit; o.sonra?.(j.kayit); ciz();
        const m2 = ic.querySelector("#dt-msj"); m2.className = "dt-msj o"; m2.textContent = is === "bankaya_ekle" ? `✓ Bankaya eklendi (${j.kayit.banka_id})` : is === "cevap" ? "✓ Cevap gönderildi" : "✓ Kaydedildi"; }
      catch (err) { b.disabled = false; m.className = "dt-msj h"; m.textContent = err.message; }
    });
    // açıldı → okundu say (rozet düşer)
    if ((x.tur === "soru" && !x.goruldu) || (x.tur !== "soru" && x.durum === "yeni")) o.api("iletisim_guncelle", { kod: x.kod, is: "goruldu" }).then((j) => { if (acik && acik.x.kod === x.kod) { acik.x = { ...j.kayit }; } o.sonra?.(j.kayit, true); }).catch(() => {});
  }
  window.Detay = { ac, kapat };
})();
