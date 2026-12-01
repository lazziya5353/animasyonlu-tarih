// 📥 Toplu ekle: topluAyir + bankayaEkle(format) — node tests/toplu.test.mjs
import assert from 'node:assert/strict';
import * as BK from '../dashboard/banka.mjs';
const dy = BK.topluAyir('BÖLÜM 1\nİfade\tCevap\tAçıklama\n1.\tGüneş bir yıldızdır\tDOĞRU\tAna kol yıldızı\t\n\n2) Ay bir gezegendir | yanlış | uydu\nbozuk satır\nX | belki', 'dogru_yanlis');
assert.equal(dy.length, 4); assert.equal(dy.filter((t) => !t.hata).length, 2); assert.equal(dy[1].q.cevap, 'YANLIŞ'); assert.equal(dy[0].q.alt, 'Ana kol yıldızı');
const sk = BK.topluAyir('"Yurtta sulh, cihanda sulh" | Atatürk | İnönü | 1931', 'soz_kimin');
assert.equal(sk[0].q.yanlis, 'İnönü'); assert.equal(sk[0].q.soru, 'Yurtta sulh, cihanda sulh');
const hf = BK.topluAyir('BÖLÜM 2\n1\tA\tİlk Osmanlı padişahının babası?\tErtuğrul Gazi', 'harf'); assert.equal(hf.length, 1); assert.equal(hf[0].hata, 'harf cevapla uyuşmuyor');
// bankaya ekleme: harf öğeleri etkilenmez, id çakışmaz (yedek id'leri dahil), birebir atlanır
const B0 = { sorular: [{ id: 't0005', sayfa: 'tarih', harf: 'A', soru: 'Güneş bir yıldızdır', cevap: 'Ankara', kisa: 'Ankara', durum: 'kullanilmamis' }] };
const R = dy.filter((t) => !t.hata).map((t) => t.q);
const r1 = BK.bankayaEkle(B0, R, 'tarih', [], { format: 'dogru_yanlis', haric: ['t0799'] });
assert.equal(r1.ozet.eklenen, 2); assert.deepEqual(r1.banka.sorular.slice(1).map((x) => x.id), ['t0800', 't0801']);
assert.ok(r1.banka.sorular.slice(1).every((x) => x.format === 'dogru_yanlis' && x.harf === '' && !x.tekrar));
const r2 = BK.bankayaEkle(r1.banka, R, 'tarih', [], { format: 'dogru_yanlis' });
assert.equal(r2.ozet.eklenen, 0); assert.equal(r2.ozet.atlanan, 2); assert.equal(r2.ozet.sonuc[0].d, 'var');
assert.equal(BK.bankayaEkle(r1.banka, R, 'spor', [], { format: 'dogru_yanlis' }).ozet.eklenen, 2); // başka sayfa ayrı
assert.equal(BK.bankayaEkle(r1.banka, R, 'tarih', [], { format: 'soz_kimin' }).ozet.atlanan, 0); // başka format ayrı
// sayılar / adaylar format ayrımı; Her Harfe yalnız formatsız öğeleri görür
assert.equal(BK.sayilar(r1.banka, 'tarih').kullanilmamis, 1); assert.equal(BK.sayilar(r1.banka, 'tarih', 'dogru_yanlis').kullanilmamis, 2);
assert.equal(BK.adaylar(r1.banka, { sayfa: 'tarih' }).length, 1);
// video bitti: kart öğeleri yalnız id ile işaretlenir
const d = BK.kullanildiIsaretle(r1.banka, 'dogru-yanlis-tarih-1', 'tarih', ['t0800'], [{ harf: '', a: 'DOĞRU' }]);
assert.deepEqual(d, ['t0800']);
// kopya denetimi: bankanın kullanılmamışları + liste içi; kullanılmışlar ayrı bilgi; çıkar → ilk kalır
const KB = { sorular: [
  { id: 't0001', sayfa: 'tarih', harf: 'O', soru: 'Osmanlı Devleti hangi yıl kuruldu?', cevap: 'Osman Bey', durum: 'kullanilmamis' },
  { id: 't0002', sayfa: 'tarih', harf: 'F', soru: 'İstanbul’u fetheden padişah kimdir?', cevap: 'Fatih Sultan Mehmet', durum: 'kullanildi' },
  { id: 't0003', sayfa: 'spor', harf: 'A', soru: 'Ankara takımı hangisidir?', cevap: 'Ankaragücü', durum: 'kullanilmamis' },
  { id: 't0004', sayfa: 'tarih', format: 'dogru_yanlis', harf: '', soru: 'Güneş bir yıldızdır', cevap: 'DOĞRU', durum: 'kullanilmamis' } ] };
const met = 'O | Osmanlı Devleti hangi yılda kuruldu? | Osman Bey\nF | İstanbul’u fetheden padişah kimdir? | Fatih Sultan Mehmet\nZ | Kanuni hangi savaşta öldü? | Zigetvar\nZ | Kanuni hangi savaşta öldü? | Zigetvar\nA | Ankara takımı hangisidir? | Ankaragücü';
const KT = BK.topluAyir(met, 'harf'), K = BK.topluKopya(KT, KB, 'tarih', 'harf');
assert.deepEqual(K.oz, { banka: 1, liste: 1, kullanilmis: 1 }); assert.equal(K.n, 2);
assert.equal(K.sonuc[0].id, 't0001'); assert.equal(K.sonuc[1].tur, 'kullanilmis'); assert.equal(K.sonuc[2], null); assert.equal(K.sonuc[3].tur, 'liste'); assert.equal(K.sonuc[3].ilk, 2); assert.equal(K.sonuc[4], null); // spor bankası ayrı
const kalan = BK.topluSatirSil(met, KT.filter((_, i) => K.sonuc[i] && K.sonuc[i].tur !== 'kullanilmis'));
assert.equal(kalan.split('\n').length, 3); assert.ok(kalan.split('Z | Kanuni').length === 2 && !kalan.includes('Osmanlı'));
// çok satırlı harf sorusu tümüyle silinir
const ms = 'O) Osmanlı Devleti hangi yılda kuruldu?\nCevap: Osman Bey\nB | Bursa’yı kim aldı? | Orhan Bey', MT = BK.topluAyir(ms, 'harf');
assert.equal(BK.topluSatirSil(ms, [MT[0]]), 'B | Bursa’yı kim aldı? | Orhan Bey');
// kart formatı: yalnız aynı format; liste içi tekrar
const KD = BK.topluAyir('Güneş bir yıldızdır | Doğru\nAy bir gezegendir | Yanlış\nAy bir gezegendir | Yanlış', 'dogru_yanlis'), KK = BK.topluKopya(KD, KB, 'tarih', 'dogru_yanlis');
assert.deepEqual(KK.oz, { banka: 1, liste: 1, kullanilmis: 0 }); assert.equal(KK.sonuc[0].id, 't0004');
assert.equal(BK.topluKopya(KD, KB, 'tarih', 'soz_kimin').oz.banka, 0);
// uzun soru + metne yazma
assert.ok(BK.uzunMu({ soru: 'x'.repeat(71) }, 'harf') && !BK.uzunMu({ soru: 'x'.repeat(70) }, 'harf'));
assert.equal(BK.topluSoruDegistir(met, KT[2], 'Kanuni nerede öldü?'), met.replace('Z | Kanuni hangi savaşta öldü?', 'Z | Kanuni nerede öldü?'));
assert.equal(BK.topluSoruDegistir(ms, MT[0], 'Osmanlı ne zaman kuruldu?'), 'O | Osmanlı ne zaman kuruldu? | Osman Bey\nB | Bursa’yı kim aldı? | Orhan Bey');
// hız: 500 satır × 3000 banka sorusu
const BB = { sorular: Array.from({ length: 3000 }, (_, k) => ({ id: 't' + k, sayfa: 'tarih', harf: 'A', soru: `Soru numara ${k} hangi olayla ilgilidir kelime${k % 97}?`, cevap: 'Ankara' + k, durum: 'kullanilmamis' })) };
const BT = BK.topluAyir(Array.from({ length: 500 }, (_, k) => `A | Yeni soru ${k} hangi konudadır terim${k % 50}? | Antalya${k}`).join('\n'), 'harf');
let t0 = Date.now(); BK.topluKopya(BT, BB, 'tarih', 'harf'); assert.ok(Date.now() - t0 < 1500, 'topluKopya yavaş: ' + (Date.now() - t0));
console.log('toplu.test ok');
