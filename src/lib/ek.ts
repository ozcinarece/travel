// #143: sayının Türkçe iyelik eki — "1'i zaten listende", "6'sı", "10'u". Son okunan sayıya göre (birler basamağı varsa onun,
// yoksa onlar basamağının sesi; tam yüzler "yüz", tam binler "bin").
const BIR = ['', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'];
const ON = ['', 'u', 'si', 'u', 'ı', 'si', 'ı', 'i', 'i', 'ı'];

/** "1'i" · "2'si" · "6'sı" · "10'u" · "40'ı" · "100'ü" · "1000'i". */
export function iyelikEkli(n: number): string {
  const bir = n % 10;
  const on = Math.floor(n / 10) % 10;
  const ek = bir ? BIR[bir] : on ? ON[on] : n % 1000 === 0 && n > 0 ? 'i' : n > 0 ? 'ü' : 'ı';
  return `${n}'${ek}`;
}

// #408: sayının yönelme ve belirtme ekleri — "Cuma 16'ya", "Cumartesi 17'ye", "pazar 18'i ekler", "2'yi". Son okunan sayıya
// göre (birler basamağı varsa onun, yoksa onlar basamağının; tam yüzler "yüz", tam binler "bin").
const YONELME_BIR = ['', 'e', 'ye', 'e', 'e', 'e', 'ya', 'ye', 'e', 'a'];
const YONELME_ON = ['', 'a', 'ye', 'a', 'a', 'ye', 'a', 'e', 'e', 'a'];
const BELIRTME_BIR = ['', 'i', 'yi', 'ü', 'ü', 'i', 'yı', 'yi', 'i', 'u'];
const BELIRTME_ON = ['', 'u', 'yi', 'u', 'ı', 'yi', 'ı', 'i', 'i', 'ı'];

function sayiEki(n: number, bir: string[], on: string[], yuz: string, bin: string, sifir: string): string {
  const b = n % 10;
  const o = Math.floor(n / 10) % 10;
  const ek = b ? bir[b] : o ? on[o] : n % 1000 === 0 && n > 0 ? bin : n > 0 ? yuz : sifir;
  return `${n}'${ek}`;
}

/** "16'ya" · "17'ye" · "18'e" · "10'a" · "20'ye" · "100'e". */
export function yonelmeSayi(n: number): string {
  return sayiEki(n, YONELME_BIR, YONELME_ON, 'e', 'e', 'a');
}

/** "18'i" · "2'yi" · "3'ü" · "9'u" · "6'yı" · "30'u" · "100'ü". */
export function belirtmeSayi(n: number): string {
  return sayiEki(n, BELIRTME_BIR, BELIRTME_ON, 'ü', 'i', 'ı');
}

const KALIN = 'aıou';

/** #408: "de / da" bağlacı, önündeki kelimenin son ünlüsüne göre — "Mert de", "Okan da", "bir arkadaşın da". */
export function dahiBaglaci(onceki: string): 'de' | 'da' {
  const sonUnlu = [...onceki.trim().toLocaleLowerCase('tr')].reverse().find((h) => 'aeıioöuü'.includes(h));
  return sonUnlu && KALIN.includes(sonUnlu) ? 'da' : 'de';
}
const UNLU = 'aeıioöuü';

// #864: ı/i/u/ü'nün önündeki ünlüye göre iyelik ekinin beklenen ünlüsü (a/ı → ı, e/i → i, o/u → u, ö/ü → ü).
const IYELIK_UNLUSU: Record<string, string> = { a: 'ı', ı: 'ı', e: 'i', i: 'i', o: 'u', u: 'u', ö: 'ü', ü: 'ü' };

// #890 KK1: "l" ile biten, iyelik eki (-i) alan Türkçe kökler. #912 KK1: "Afrika Fili", "Bakır Teli".
const INCE_L_KOKLER = new Set(['il', 'el', 'bel', 'hal', 'dil', 'sel', 'yel', 'fil', 'tel']);
// #890 KK2: iyelik ekine benzeyen ama ek almamış bilinen son kelimeler ("Doğu Anadolu", -lı/-li/-lu ile biten ilçe adları).
// #912 KK2–KK4: "Orta Doğu", "Uzak Doğu"; -lı/-li/-lu ilçeler; yabancı "New Delhi".
const IYELIKSIZ_SON_KELIMELER = new Set([
  'anadolu',
  'şişli',
  'polatlı',
  'çiğli',
  'erdemli',
  'inebolu',
  'alaçatı',
  'doğu',
  'bayraklı',
  'torbalı',
  'dikili',
  'çorlu',
  'dereli',
  'tavşanlı',
  'delhi',
]);
// #912 KK4: kalın ünlüden sonra ince "l" ile okunan yabancı adlar; ek ince ünlü alır ("Nepal'e", "Seul'de").
const INCE_L_ADLAR = new Set(['nepal', 'seul']);

/** Ekin ünlüsü kalın mı (a/ı) — son ünlüye göre; ince "l"li yabancı adlarda (#912 KK4) ince. */
function kalinEkMi(kucuk: string): boolean {
  if (INCE_L_ADLAR.has(kucuk.split(/\s+/).pop()!)) return false;
  const sonUnlu = [...kucuk].reverse().find((h) => UNLU.includes(h));
  return !!sonUnlu && KALIN.includes(sonUnlu);
}

// #1300 KK1: bitişik yazılan, iyelik ekiyle biten tek kelimelik yer adlarının son bileşenleri ("Tepebaşı", "Beyoğlu",
// "Odunpazarı", "Rumelihisarı"). Tek kelimede ünlü uyumu yetmez ("Mudurnu", "Bolu" ek almamış), bu yüzden bilinen bileşenler.
// #890 ek not: "-adası" ve "-önü" ("Kuşadası'nda", "Eminönü'nde", "Sarayönü'nde").
const BITISIK_IYELIK_SONLARI = ['başı', 'oğlu', 'pazarı', 'hisarı', 'adası', 'önü'];

/** #1300 KK1: tek kelimelik ad, bilinen bir iyelikli bileşenle mi bitiyor (bileşenin kendisinden uzun olmalı)? */
function bitisikTamlamaMi(ad: string): boolean {
  const kucuk = ad.trim().toLocaleLowerCase('tr');
  return BITISIK_IYELIK_SONLARI.some((son) => kucuk.length > son.length && kucuk.endsWith(son));
}

/**
 * #864: çok kelimeli adın son kelimesi Türkçe iyelik ekiyle mi bitiyor ("Ağrı Dağı", "Eskişehir Gezisi", "Roma Tatili")?
 * Son ünlü ı/i/u/ü olmalı ve kelimedeki bir önceki ünlüyle uyumlu olmalı (ince "l"li alıntılar ve "saati" hariç). Uyumsuz ya da
 * tek ünlülü son kelime ("Abu Dabi", "Machu Picchu") yabancı ad sayılır. Okunuşu yazılıştan farklı adlar kapsam dışı.
 */
function iyelikliTamlamaMi(ad: string): boolean {
  if (!/\s/.test(ad)) return bitisikTamlamaMi(ad);
  const sonKelime = ad.trim().split(/\s+/).pop()!.toLocaleLowerCase('tr');
  if (IYELIKSIZ_SON_KELIMELER.has(sonKelime)) return false;
  const unluler = [...sonKelime].filter((h) => UNLU.includes(h));
  const son = sonKelime.slice(-1);
  if (!'ıiuü'.includes(son) || unluler.length < 2) return false;
  // "Saat" ("Galata Saati") ünlü uyumuna uymaz.
  if (son === 'i' && sonKelime.endsWith('saati')) return true;
  // #890 KK1: ince "l" ile biten alıntılar ("Festivali", "Finali", "Terminali") ancak 3+ ünlülüyse tamlama; "Bali", "Gili" yabancı ad.
  // Ancak ince "l"li Türkçe kökler ("Antalya İli", "Sertavul Beli", "Balık Hali") iki ünlüyle de tamlama.
  if (son === 'i' && sonKelime.endsWith('li')) return unluler.length >= 3 || INCE_L_KOKLER.has(sonKelime.slice(0, -1));
  return IYELIK_UNLUSU[unluler[unluler.length - 2]] === son;
}

/**
 * #144: özel adın yönelme eki — "Bursa'ya", "Eskişehir'e", "Eskişehir Gezisi'ne". Son ünlünün kalınlığına göre -a/-e (ince "l"li yabancı
 * adda -e: "Nepal'e", #912); ünlüyle
 * biten adda kaynaştırma -y-, çok kelimeli adın son kelimesi Türkçe iyelik ekiyle bitiyorsa ("Gezisi", "Tatili", "Dağı") -n-;
 * yabancı adda -y- ("Abu Dabi'ye", #864). Harfle bitmeyen adda (rakam vb.) karar verilemez → null.
 */
export function yonelmeEkli(ad: string): string | null {
  const temiz = ad.trim();
  const son = temiz.slice(-1).toLocaleLowerCase('tr');
  if (!/\p{L}/u.test(son)) return null;
  const ek = kalinEkMi(temiz.toLocaleLowerCase('tr')) ? 'a' : 'e';
  if (!UNLU.includes(son)) return `${temiz}'${ek}`;
  return `${temiz}'${iyelikliTamlamaMi(temiz) ? 'n' : 'y'}${ek}`;
}

// #1387 KK3: kalın ünlüden sonra ince "l" ile okunan kişi adları; ek ince ünlü alır ("Kemal'e", "Hilal'e").
// #1409 KK3: listede olmayan yaygın ince "l"li adlar ("Hayal'e", "İkbal'e", "Resul'e").
const INCE_L_KISI_ADLARI = new Set(['kemal', 'cemal', 'celal', 'bilal', 'hilal', 'nihal', 'meral', 'hayal', 'ikbal', 'resul', 'iclal']);

// #1409 KK2: kısaltma ve tek harfte ek, son harfin okunuşuna göre ("TK'ye", "BL'ye", "B'ye"). TDK'deki gibi Türkçe ünsüzler
// "-e" ile okunur (be, ce, ke, le, se…); tabloda yalnız Türkçede olmayan harfler var.
const HARF_OKUNUSU: Record<string, string> = { q: 'kü', x: 'iks', w: 've' };
const UNSUZ_HARFLER = 'bcçdfgğhjklmnprsştvyzqwx';

/**
 * #1387 KK2: kişi adının yönelme eki — "Ali Demirci'ye", "Elif Su'ya", "Kaan'a", "Deniz'e", "Kemal'e". Kişi adı iyelik ya da
 * tamlama kuralına girmez (#1377 KK2): ünlüyle biten her ad -y- alır. Kalınlık son kelimenin son ünlüsünden; ince "l"li adlarda
 * (KK3) ince. Son kelimede ünlü yoksa (kısaltma, tek harf: "TK", "B") son harfin okunuşundan (#1409 KK2). Harfle bitmeyen adda
 * ("Ayşe 2", "Mert.") karar verilemez → null (KK4).
 */
export function kisiYonelmeEkli(ad: string): string | null {
  const temiz = ad.trim();
  const kucuk = temiz.toLocaleLowerCase('tr');
  const son = kucuk.slice(-1);
  if (!/\p{L}/u.test(son)) return null;
  const sonKelime = kucuk.split(/\s+/).pop()!;
  // #1409 KK2: harf kuralı yalnız kısaltmada — özgün yazımda tamamı büyük harf ya da tek harf olan, Türkçe/Latin ünsüzle biten ve
  // ünlüsü (şapkalılar dahil) olmayan son kelime. "Lynn", "Wynn" gibi ünlüsüz yabancı adlar ve başka alfabedeki adlar eski kurala düşer.
  const ozgunSon = temiz.split(/\s+/).pop()!;
  const kisaltma = [...ozgunSon].length === 1 || ozgunSon === ozgunSon.toLocaleUpperCase('tr');
  if (kisaltma && UNSUZ_HARFLER.includes(son) && ![...sonKelime].some((h) => UNLU.includes(h) || 'âîû'.includes(h))) {
    const okunus = HARF_OKUNUSU[son] ?? `${son}e`;
    return `${temiz}'${kisiYonelmeEkli(okunus)!.slice(okunus.length + 1)}`;
  }
  // #1409 KK4: kalınlık belgedeki gibi son kelimeden ("Okan Иван" önceki kelimenin "a"sından kalın ek almaz).
  const sonUnlu = [...sonKelime].reverse().find((h) => UNLU.includes(h));
  const kalin = !INCE_L_KISI_ADLARI.has(sonKelime) && !!sonUnlu && KALIN.includes(sonUnlu);
  return `${temiz}'${UNLU.includes(son) ? 'y' : ''}${kalin ? 'a' : 'e'}`;
}

const SERT = 'fstkçşhp';

/**
 * #191: özel adın bulunma eki — "Eskişehir'de", "Bursa'da", "Kars'ta", "Sultanahmet'te", "Eskişehir Merkezi'nde". Son ünlünün
 * kalınlığına göre -da/-de; sert ünsüzle biten adda -ta/-te; çok kelimeli adın son kelimesi Türkçe iyelik ekiyle bitiyorsa
 * -nda/-nde, yabancı adda değil ("Abu Dabi'de", #890 KK3; kural `yonelmeEkli` ile aynı); #1300 KK1: bitişik iyelikli tek kelimelik
 * adlarda da ("Tepebaşı'nda", "Beyoğlu'nda", "Odunpazarı'nda"). Harfle bitmeyen adda karar verilemez → null.
 */
export function bulunmaEkli(ad: string): string | null {
  const temiz = ad.trim();
  const son = temiz.slice(-1).toLocaleLowerCase('tr');
  if (!/\p{L}/u.test(son)) return null;
  const unlu = kalinEkMi(temiz.toLocaleLowerCase('tr')) ? 'a' : 'e';
  if (UNLU.includes(son) && iyelikliTamlamaMi(temiz)) return `${temiz}'n${'d' + unlu}`;
  return `${temiz}'${SERT.includes(son) ? 't' : 'd'}${unlu}`;
}

/**
 * #754: özel adın ayrılma eki — "Bursa'dan", "Eskişehir'den", "Kars'tan", "Bursa Gezisi'nden". Bulunma ekinin sonuna -n
 * (aynı ünlü uyumu, aynı sertleşme, aynı -n- kaynaştırması). Harfle bitmeyen adda karar verilemez → null.
 */
export function ayrilmaEkli(ad: string): string | null {
  const bulunma = bulunmaEkli(ad);
  return bulunma ? `${bulunma}n` : null;
}

function belirtme(ad: string, tamlamaKurali: boolean): string | null {
  const temiz = ad.trim();
  const son = temiz.slice(-1).toLocaleLowerCase('tr');
  if (!/\p{L}/u.test(son)) return null;
  const kucuk = temiz.toLocaleLowerCase('tr');
  const sonUnlu = [...kucuk].reverse().find((h) => UNLU.includes(h)) ?? 'e';
  const yuvarlak = 'ouöü'.includes(sonUnlu);
  const unlu = kalinEkMi(kucuk) ? (yuvarlak ? 'u' : 'ı') : yuvarlak ? 'ü' : 'i';
  const kaynastirma = UNLU.includes(son) ? (tamlamaKurali && iyelikliTamlamaMi(temiz) ? 'n' : 'y') : '';
  return `${temiz}'${kaynastirma}${unlu}`;
}

/**
 * #1095 KK2: özel adın belirtme eki — "Deniz'i", "Ece'yi", "Okan'ı", "Burcu'yu", "Göktürk'ü". Dört yönlü uyum (kalınlık
 * `kalinEkMi`'den, yuvarlaklık son ünlüden; `ilgiEkli` ile aynı); ünlüyle biten adda kaynaştırma -y-. #890 ek not: yer adı iyelik
 * ekiyle bitiyorsa (`iyelikliTamlamaMi`, `yonelmeEkli` ile aynı kural) -n- ("Beyoğlu'nu", "Kuşadası'nı", "Ağrı Dağı'nı"). Kural
 * ünlü uyumuna bakan bir sezgi: son kelimesi yalın ama iyelikli görünen adlarda ("Spor ayakkabı") yanılır; kişi adı ve eşya
 * için `yalinBelirtmeEkli`. Harfle bitmeyen adda karar verilemez → null.
 */
export function belirtmeEkli(ad: string): string | null {
  return belirtme(ad, true);
}

/**
 * #890 ek not: tamlama kuralı olmadan belirtme eki; ünlüyle biten her ad -y- alır ("Karaoğlu'yu", "Spor ayakkabı'yı").
 * Kişi adları iyelik ya da tamlama kuralına girmez (#1377 KK2). Bavul eşyasında da bugünkü davranış bu; tamlama kuralına
 * geçip geçmeyeceği Ürün kararı ("Güneş gözlüğü'nü" doğrulaşır, "Spor ayakkabı'nı" bozulur).
 */
export function yalinBelirtmeEkli(ad: string): string | null {
  return belirtme(ad, false);
}

/**
 * #432 KK9: özel adın ilgi eki — "Ayşe'nin", "Mert'in", "Okan'ın", "Burcu'nun", "Göktürk'ün". Son ünlüye göre -ın/-in/-un/-ün;
 * ünlüyle biten adda kaynaştırma -n-. Harfle bitmeyen adda karar verilemez → null.
 */
export function ilgiEkli(ad: string): string | null {
  const temiz = ad.trim();
  const son = temiz.slice(-1).toLocaleLowerCase('tr');
  if (!/\p{L}/u.test(son)) return null;
  const kucuk = temiz.toLocaleLowerCase('tr');
  const sonUnlu = [...kucuk].reverse().find((h) => UNLU.includes(h)) ?? 'e';
  // #951 KK6: kalınlık `kalinEkMi`'den (ince "l"li yabancı adlar: "Nepal'in", "Seul'ün"), yuvarlaklık son ünlüden.
  const yuvarlak = 'ouöü'.includes(sonUnlu);
  const unlu = kalinEkMi(kucuk) ? (yuvarlak ? 'u' : 'ı') : yuvarlak ? 'ü' : 'i';
  return `${temiz}'${UNLU.includes(son) ? 'n' : ''}${unlu}n`;
}
