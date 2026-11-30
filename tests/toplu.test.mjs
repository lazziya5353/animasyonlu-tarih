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
console.log('toplu.test ok');
