// #869 KK9 (Hızlı ekle "kategori (tahmin)") ve KK5 (Parça 2, profil "Yeni eşya yaz…"): eşya adından kategori tahmini. Saf; ağ
// isteği yok. Sıra: (1) verilen listede (profil eşya listesi) ya da başlangıç listesinde aynı ad, (2) basit sözlük, (3) listede adı
// yazılanı içeren eşya, (4) "Diğer". Karşılaştırma Türkçe harfe duyarsız ("sarj" = "şarj").
import { baslangicListesi, DIGER, type KategoriAnahtari } from './canta';

export type TahminKategorisi = KategoriAnahtari | typeof DIGER;

/** Türkçe küçük harf, aksansız (ç→c, ğ→g, ı→i, ö→o, ş→s, ü→u), noktalama boşluk, boşluklar tek. */
export function sade(metin: string): string {
  return metin
    .replace(/I/g, 'ı')
    .replace(/İ/g, 'i')
    .toLowerCase()
    .replace(/[çğıöşüâîû]/g, (h) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' })[h] ?? h)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Basit sözlük (sade yazım). Üç harf ve kısası yalnız tam kelimeyle eşleşir ("su", "pil"); uzunları kelime başıyla ("fener" →
 * "feneri"). Çok kelimeli anahtar önce denenir ("gunes kremi" Kişisel bakım, "krem" de öyle; "plaj havlusu" Plaj, "havlu" Kişisel
 * bakım).
 */
const SOZLUK: Record<KategoriAnahtari, string[]> = {
  elektronik: ['sarj', 'powerbank', 'power bank', 'kablo', 'kulaklik', 'hoparlor', 'telefon', 'tablet', 'laptop', 'bilgisayar', 'kamera', 'fotograf makinesi', 'adaptor', 'priz', 'pil', 'batarya', 'usb', 'uzatma', 'gopro', 'drone', 'kindle', 'akilli saat', 'fis'],
  kamp_ekipmani: ['mangal', 'komur', 'cadir', 'uyku tulumu', 'tulum', 'mat', 'kamp', 'fener', 'kafa lambasi', 'lamba', 'termos', 'ocak', 'tup', 'sandalye', 'caki', 'bicak', 'hamak', 'cakmak', 'kibrit', 'pusula', 'tente', 'baton', 'ip', 'kazma', 'kurek'],
  kisisel_bakim: ['dis fircasi', 'dis macunu', 'macun', 'sampuan', 'sabun', 'deodorant', 'parfum', 'krem', 'gunes kremi', 'tarak', 'havlu', 'tiras', 'jilet', 'makyaj', 'dus jeli', 'losyon', 'ped', 'tampon', 'mendil', 'islak mendil', 'tirnak', 'sac kurutma', 'fon makinesi', 'dudak', 'kolonya', 'lens', 'gozluk'],
  saglik: ['ilac', 'agri kesici', 'yara bandi', 'bandaj', 'sargi', 'maske', 'dezenfektan', 'termometre', 'vitamin', 'recete', 'sinek kovucu', 'alerji', 'antibiyotik', 'ates dusurucu', 'ilk yardim', 'serum'],
  kiyafet: ['tisort', 'gomlek', 'pantolon', 'sort', 'etek', 'elbise', 'mont', 'ceket', 'kazak', 'hirka', 'ruzgarlik', 'yagmurluk', 'corap', 'ic camasiri', 'pijama', 'ayakkabi', 'bot', 'terlik', 'sandalet', 'mayo', 'bikini', 'sapka', 'bere', 'eldiven', 'atki', 'kemer', 'esofman', 'polar', 'kaban', 'kiyafet', 'yelek', 'tayt'],
  plaj: ['plaj', 'plaj havlusu', 'snorkel', 'sinorkel', 'deniz gozlugu', 'simit', 'semsiye', 'sezlong', 'palet', 'deniz ayakkabisi', 'can yelegi'],
  bebek: ['bebek', 'bez', 'biberon', 'mama', 'emzik', 'puset', 'bebek arabasi', 'alt acma'],
  belgeler: ['kimlik', 'ehliyet', 'pasaport', 'vize', 'bilet', 'rezervasyon', 'sigorta', 'kredi karti', 'nakit', 'cuzdan', 'ruhsat', 'belge'],
  cocuk: ['cocuk', 'oyuncak', 'boyama', 'lego', 'oto koltugu'],
  yiyecek: ['su', 'matara', 'su matarasi', 'atistirmalik', 'yiyecek', 'icecek', 'kahve', 'cay', 'cips', 'kraker', 'meyve', 'sandvic', 'cikolata', 'biskuvi', 'kuruyemis', 'konserve', 'ekmek', 'sakiz', 'mayonez', 'ketcap'],
};

/** Uzun anahtar önce: "gunes kremi" "krem"den, "plaj havlusu" "havlu"dan önce denenir. */
const ANAHTARLAR: { anahtar: string; kategori: KategoriAnahtari }[] = (Object.entries(SOZLUK) as [KategoriAnahtari, string[]][])
  .flatMap(([kategori, liste]) => liste.map((anahtar) => ({ anahtar, kategori })))
  .sort((a, b) => b.anahtar.length - a.anahtar.length);

function sozluktenBul(ad: string): KategoriAnahtari | null {
  const kelimeler = ad.split(' ');
  for (const { anahtar, kategori } of ANAHTARLAR) {
    const parca = anahtar.split(' ');
    for (let i = 0; i + parca.length <= kelimeler.length; i++) {
      const uyar = parca.every((p, j) => {
        const k = kelimeler[i + j];
        // Son parça kelime başıyla (çekim eki: "feneri", "kremi"); kısa anahtar ve aradaki parçalar tam kelime.
        return j === parca.length - 1 && p.length > 3 ? k.startsWith(p) : k === p;
      });
      if (uyar) return kategori;
    }
  }
  return null;
}

/** Tahmine kaynak eşya: ad ve öntanımlı kategori (kullanıcının kendi kategorisindeki eşya kaynak olmaz). */
export type TahminKaynagi = { ad: string; kategori: string | null };

function tahminKategorisi(k: string | null): TahminKategorisi | null {
  return k && (k === DIGER || (Object.keys(SOZLUK) as string[]).includes(k)) ? (k as TahminKategorisi) : null;
}

/**
 * Addan kategori. `kaynak`: önce bakılan eşyalar (profil listesi); ardından başlangıç listesi (tr.json adlarıyla). Boş ad "Diğer".
 */
export function kategoriTahmini(ad: string, kaynak: readonly TahminKaynagi[] = []): TahminKategorisi {
  const s = sade(ad);
  if (!s) return DIGER;
  const liste = [...kaynak, ...baslangicListesi()].map((e) => ({ ad: sade(e.ad), kategori: tahminKategorisi(e.kategori) }));
  const ayni = liste.find((e) => e.kategori && e.ad === s);
  if (ayni?.kategori) return ayni.kategori;
  const sozluk = sozluktenBul(s);
  if (sozluk) return sozluk;
  // Yazılan, listedeki bir eşyanın adının kelime başında geçiyorsa ("fen" → "Kafa feneri") ya da listedeki ad yazılanın içinde tam
  // kelimelerle geçiyorsa ("Mayo 2 adet").
  const kismi = liste.find((e) => e.kategori && e.kategori !== DIGER && (` ${e.ad}`.includes(` ${s}`) || ` ${s} `.includes(` ${e.ad} `)));
  return kismi?.kategori ?? DIGER;
}
