"""Seslendirme metninde rakamları Türkçe yazıya çevirir: "1453'te" -> "bin dört yüz elli üçte", "II. Mahmud" -> "İkinci Mahmud"."""
import re
B=["","bir","iki","üç","dört","beş","altı","yedi","sekiz","dokuz"]; O=["","on","yirmi","otuz","kırk","elli","altmış","yetmiş","seksen","doksan"]
def yaz(n):
    if n==0: return "sıfır"
    p=[]
    for d,ad in ((10**9,"milyar"),(10**6,"milyon"),(1000,"bin")):
        if n>=d: k,n=divmod(n,d); p.append(("" if (d==1000 and k==1) else yaz(k)+" ")+ad)
    if n>=100: k,n=divmod(n,100); p.append(("" if k==1 else B[k]+" ")+"yüz")
    if n>=10: p.append(O[n//10]); n%=10
    if n: p.append(B[n])
    return " ".join(p)
SES="aeıioöuü"
def _ek(soz, ek):
    # ekin ünlüsünü sözcüğün son ünlüsüne uydurur; ek zaten uyumluysa olduğu gibi bırakılır (yaklaşık ama okunuş için yeterli)
    return soz + ek
SIRA={"bir":"birinci","iki":"ikinci","üç":"üçüncü","dört":"dördüncü","beş":"beşinci","altı":"altıncı","yedi":"yedinci","sekiz":"sekizinci","dokuz":"dokuzuncu","on":"onuncu","yirmi":"yirminci","otuz":"otuzuncu","kırk":"kırkıncı","elli":"ellinci","altmış":"altmışıncı","yetmiş":"yetmişinci","seksen":"sekseninci","doksan":"doksanıncı","yüz":"yüzüncü","bin":"bininci"}
def sira(n):
    w=yaz(n).split(); w[-1]=SIRA.get(w[-1],w[-1]); return " ".join(w)
def metni_yaziya(t):
    t=re.sub(r"\b(\d+)\. (?=[a-zçğıöşü])", lambda m: sira(int(m.group(1)))+" ", t)
    t=re.sub(r"\bII\. ", "İkinci ", t); t=re.sub(r"\bIII\. ", "Üçüncü ", t); t=re.sub(r"\bIV\. ", "Dördüncü ", t)
    t=re.sub(r"\bMÖ ", "Milattan önce ", t); t=re.sub(r"\bMS ", "Milattan sonra ", t)
    def r(m):
        n=int(m.group(1).replace(".","")); ek=m.group(2) or ""
        return yaz(n)+ek.replace("'","")
    return re.sub(r"(\d{1,3}(?:\.\d{3})+|\d+)('[a-zçğıöşü]+)?", r, t)

# --- Ters yön: altyazı için Türkçe sayı sözcüklerini rakama çevir ("bin beş yüz on üçte" -> "1513'te") ---
_DEG = {**{w: i for i, w in enumerate(B) if w}, **{w: i * 10 for i, w in enumerate(O) if w}, "yüz": 100, "bin": 1000, "milyon": 10**6, "milyar": 10**9}
_EKLER = sorted("de da te ta den dan ten tan e a ye ya i ı u ü yi yı yu yü in ın un ün nin nın nun nün lik lık luk lük li lı lu lü ler lar dir dır".split(), key=len, reverse=True)
_NOK = ".,;:?!…\"»)"
def _kucuk(w): return w.replace("İ", "i").replace("I", "ı").lower()
def _coz(w):
    """('deger', 'ek') ya da None. w noktalama/apostrof temizlenmiş, küçük harf."""
    if w in _DEG: return _DEG[w], ""
    for k in sorted(_DEG, key=len, reverse=True):
        if w.startswith(k):
            ek = w[len(k):].lstrip("'’")
            if ek in _EKLER: return _DEG[k], ek
    return None
def _topla(vals):
    tot = cur = 0
    for v in vals:
        if v >= 1000: tot += (cur or 1) * v; cur = 0
        elif v == 100: cur = (cur or 1) * 100
        else: cur += v
    return tot + cur
def kelimeleri_rakama(words):
    """words: sözcük listesi -> [(i1, i2, gosterim)] ; i1..i2-1 sözcükleri tek gösterim parçası olur."""
    out, i = [], 0
    while i < len(words):
        j, vals, ek, son = i, [], "", ""
        while j < len(words):
            w = words[j]; p = len(w.rstrip(_NOK)); r = _coz(_kucuk(w[:p]))
            if not r: break
            vals.append(r[0]); son = w[p:]; j += 1
            if r[1]: ek = r[1]; break
            if son: break
        n = _topla(vals) if vals else 0
        tek_kotu = len(vals) == 1 and (vals[0] < 10 or vals[0] in (100, 1000) or (ek and vals[0] < 20))
        if vals and not tek_kotu:
            out.append((i, j, str(n) + ("'" + ek if ek else "") + son)); i = j
        else:
            out.append((i, i + 1, words[i])); i += 1
    return out
