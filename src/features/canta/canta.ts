// #800 Çanta v20 Parça 1 (UX önerileri kanvası r37, not `nCanta20`): eşya listesi, gezinin türü ve gezi çantasının saf
// hesapları. Kategori ve etiket anahtarları veritabanındaki `canta_kategorileri()` / `canta_etiketleri()` ile aynı; adları tr.json'da.
import { t } from '@/i18n';
import { kisiRengi } from '@/lib/kisiRengi';
import { tarihAraligi } from '@/lib/takvim';

/**
 * Öntanımlı kategoriler, "Eşya ekle" ve "Eşyayı düzenle" hap sırası (kanvas r38 `Canta_v20_Duzenle`, #806 KK+T5): Kişisel bakım,
 * Kıyafet, Elektronik, Kamp ekipmanı, Sağlık, Plaj, Bebek, Belgeler, Çocuk, Yiyecek ve içecek; sonra kullanıcının kategorileri.
 */
export const KATEGORILER = ['kisisel_bakim', 'kiyafet', 'elektronik', 'kamp_ekipmani', 'saglik', 'plaj', 'bebek', 'belgeler', 'cocuk', 'yiyecek'] as const;
export type KategoriAnahtari = (typeof KATEGORILER)[number];

/**
 * #869 KK9 · KK5: tahmin bulunamayınca "Diğer" (veritabanında `canta_kategorileri()`ye 20270108200000 ile eklendi). Eşya
 * ekle/düzenle hap sırasında (KATEGORILER) yok; Hızlı ekle'nin kategori seçicisinde en sonda.
 */
export const DIGER = 'diger' as const;
/** Hızlı ekle kategori seçicisi: öntanımlılar, sonra "Diğer". */
export const SECICI_KATEGORILERI = [...KATEGORILER, DIGER] as const;

/** Gezi etiketleri ("Hangi gezilerde?", "Bu gezi ne tür?"). */
export const ETIKETLER = ['sehir', 'deniz', 'kamp', 'kaplica', 'kis', 'doga', 'yurtdisi', 'araba'] as const;
export type Etiket = (typeof ETIKETLER)[number];

/**
 * #869 madde 4 (kanvas `Profil_v41_BosHaller` C): gezi türü çoklu seçicisinde dokunuş. Boş dizi = "Her gezi". "Her gezi"
 * (`null`) seçilince diğer türler temizlenir; bir tür seçilince "Her gezi" kalkar; seçili türe dokununca kalkar, hiç tür
 * kalmazsa "Her gezi" kendiliğinden seçili olur. Sonuç `ETIKETLER` sırasında.
 */
export function geziTuruDokunus(secili: readonly string[], e: string | null): string[] {
  if (e === null) return [];
  return secili.includes(e) ? ETIKETLER.filter((x) => x !== e && secili.includes(x)) : ETIKETLER.filter((x) => x === e || secili.includes(x));
}

/** Eşya ve madde adı en çok 60, kategori adı en çok 40 karakter (veritabanı kısıtı). */
export const AD_EN_COK = 60;
export const KATEGORI_AD_EN_COK = 40;

export type Esya = { id: string; ad: string; kategori: string | null; kategori_id: string | null; etiketler: string[]; created_at: string };
export type OzelKategori = { id: string; ad: string };
export type CantaMaddesi = {
  id: string;
  trip_id: string;
  kapsam: 'kisisel' | 'ortak';
  sahip_id: string | null;
  ad: string;
  kategori: string | null;
  kategori_id: string | null;
  cantada: boolean;
  getiren_id: string | null;
  esya_id: string | null;
  created_at: string;
};
/** Kategori seçimi: öntanımlı anahtar ya da kullanıcının kategorisi. */
export type KategoriSecimi = { kategori: string; kategori_id: null } | { kategori: null; kategori_id: string };

/** KK2 başlangıç listesi (issue #800): ad anahtarı (tr.json `canta.baslangic`), kategori, gezi etiketleri (boş = her gezi). */
export const BASLANGIC: { ad: string; kategori: KategoriAnahtari; etiketler: Etiket[] }[] = [
  { ad: 'sarj', kategori: 'elektronik', etiketler: [] },
  { ad: 'powerbank', kategori: 'elektronik', etiketler: [] },
  { ad: 'kulaklik', kategori: 'elektronik', etiketler: [] },
  { ad: 'telefonTutucu', kategori: 'elektronik', etiketler: ['araba'] },
  { ad: 'kimlik', kategori: 'belgeler', etiketler: [] },
  { ad: 'pasaport', kategori: 'belgeler', etiketler: ['yurtdisi'] },
  { ad: 'disFircasi', kategori: 'kisisel_bakim', etiketler: [] },
  { ad: 'sampuan', kategori: 'kisisel_bakim', etiketler: [] },
  { ad: 'deodorant', kategori: 'kisisel_bakim', etiketler: [] },
  { ad: 'gunesKremi', kategori: 'kisisel_bakim', etiketler: ['deniz', 'kamp'] },
  { ad: 'agriKesici', kategori: 'saglik', etiketler: [] },
  { ad: 'yaraBandi', kategori: 'saglik', etiketler: [] },
  { ad: 'ruzgarlik', kategori: 'kiyafet', etiketler: ['kamp', 'doga'] },
  { ad: 'mayo', kategori: 'kiyafet', etiketler: ['deniz', 'kaplica'] },
  { ad: 'terlik', kategori: 'kiyafet', etiketler: ['deniz', 'kaplica'] },
  { ad: 'bere', kategori: 'kiyafet', etiketler: ['kis'] },
  { ad: 'uykuTulumu', kategori: 'kamp_ekipmani', etiketler: ['kamp'] },
  { ad: 'kafaLambasi', kategori: 'kamp_ekipmani', etiketler: ['kamp', 'doga'] },
  { ad: 'mat', kategori: 'kamp_ekipmani', etiketler: ['kamp'] },
  { ad: 'termos', kategori: 'kamp_ekipmani', etiketler: ['kamp', 'araba'] },
  { ad: 'plajHavlusu', kategori: 'plaj', etiketler: ['deniz'] },
  { ad: 'snorkel', kategori: 'plaj', etiketler: ['deniz'] },
  { ad: 'suMatarasi', kategori: 'yiyecek', etiketler: ['doga', 'kamp'] },
  { ad: 'atistirmalik', kategori: 'yiyecek', etiketler: ['araba'] },
];

/** `esya_listesi_baslat` gövdesi: adlar tr.json'dan. */
export function baslangicListesi(): { ad: string; kategori: string; etiketler: string[] }[] {
  return BASLANGIC.map((e) => ({ ad: t(`canta.baslangic.${e.ad}`), kategori: e.kategori, etiketler: [...e.etiketler] }));
}

/** Türkçe büyük harf (i → İ, ı → I); cihazın yerel ayarına bağlı değil. KK11: grup başlıkları. */
export function trBuyuk(metin: string): string {
  return metin.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();
}

/** Ad karşılaştırması: boşluk ve büyük/küçük harf farkı yok sayılır ("Çantada olan tekrar eklenmez"). */
export function adAnahtari(ad: string): string {
  return ad.trim().replace(/\s+/g, ' ').replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase();
}

export function etiketAdi(e: string): string {
  return t(`canta.etiketler.${e}`);
}

/** #893: Çantam tablosu ve hapları kısa adı kullanır ("Deniz", "Araba"; kanvas `Profil_v28_Cantam`). Seçici ve düzenleme uzun adla. */
export function etiketKisaAdi(e: string): string {
  return t(`canta.etiketKisa.${e}`);
}

/** Etiketleri sabit sırada, adlarıyla "Kamp, Araba yolculuğu". */
export function etiketMetni(etiketler: readonly string[]): string {
  return ETIKETLER.filter((e) => etiketler.includes(e)).map(etiketAdi).join(', ');
}

/** Kategori adı: öntanımlı anahtarın tr.json adı ya da kullanıcının kategorisinin adı. */
export function kategoriAdi(k: { kategori: string | null; kategori_id: string | null }, ozel: readonly OzelKategori[]): string {
  if (k.kategori) return t(`canta.kategoriler.${k.kategori}`);
  return ozel.find((o) => o.id === k.kategori_id)?.ad ?? '';
}

/** Grup anahtarı: öntanımlı kategori anahtarı ya da `ozel:<kimlik>`. */
export function grupAnahtari(k: { kategori: string | null; kategori_id: string | null }): string {
  return k.kategori ?? `ozel:${k.kategori_id ?? ''}`;
}

export type Grup<T> = { anahtar: string; baslik: string; ogeler: T[] };

/** KK3/KK5/KK6: kategori grupları, başlığa göre alfabetik (kanvas: Elektronik, Kamp ekipmanı, Kişisel bakım); grup içi sıra korunur. */
export function kategoriGruplari<T extends { kategori: string | null; kategori_id: string | null }>(ogeler: readonly T[], ozel: readonly OzelKategori[]): Grup<T>[] {
  const gruplar = new Map<string, Grup<T>>();
  for (const o of ogeler) {
    const anahtar = grupAnahtari(o);
    let g = gruplar.get(anahtar);
    if (!g) {
      g = { anahtar, baslik: kategoriAdi(o, ozel), ogeler: [] };
      gruplar.set(anahtar, g);
    }
    g.ogeler.push(o);
  }
  // #869: "Diğer" en sonda.
  return [...gruplar.values()].sort((a, b) => Number(a.anahtar === DIGER) - Number(b.anahtar === DIGER) || a.baslik.localeCompare(b.baslik, 'tr'));
}

export type Suzgec = 'tumu' | 'herGezi' | Etiket;

/** Etiketler, listede kaç eşyada geçtiğine göre çoktan aza; eşitlikte sabit sıra (ETIKETLER). */
export function siklikSirasi(esyalar: readonly Esya[], etiketler: readonly string[] = ETIKETLER): Etiket[] {
  const sayi = new Map<string, number>();
  for (const e of esyalar) for (const x of new Set(e.etiketler)) sayi.set(x, (sayi.get(x) ?? 0) + 1);
  return ETIKETLER.filter((e) => etiketler.includes(e)).sort((a, b) => (sayi.get(b) ?? 0) - (sayi.get(a) ?? 0));
}

/**
 * KK3 süzgeç hapları (kanvas `Canta_v20_Listem`: Tümü, Her gezi, Kamp, Deniz tatili, …): sonra listede kullanılan etiketler,
 * en çok eşyada geçenden aza.
 */
export function suzgecler(esyalar: readonly Esya[]): Suzgec[] {
  const kullanilan = new Set(esyalar.flatMap((e) => e.etiketler));
  return ['tumu', 'herGezi', ...siklikSirasi(esyalar).filter((e) => kullanilan.has(e))];
}

/**
 * Hap sırası (açılışta bir kez kurulur, dokunuşta zıplamaz): seçililer önde sabit sırada, sonra diğerleri. "Bu gezi ne tür?"de
 * diğerleri eşya listesinde kullanım sıklığına göre (kanvas `Canta_v20_Aktar`: Kamp, Araba yolculuğu ✓, sonra Doğa yürüyüşü,
 * Şehir); "Hangi gezilerde?"de sabit sırada (kanvas `Canta_v20_EsyaEkle`).
 */
export function hapSirasi(secili: readonly string[], esyalar?: readonly Esya[]): Etiket[] {
  const diger = ETIKETLER.filter((e) => !secili.includes(e));
  return [...ETIKETLER.filter((e) => secili.includes(e)), ...(esyalar ? siklikSirasi(esyalar, diger) : diger)];
}

export function suz(esyalar: readonly Esya[], suzgec: Suzgec): Esya[] {
  if (suzgec === 'tumu') return [...esyalar];
  if (suzgec === 'herGezi') return esyalar.filter((e) => e.etiketler.length === 0);
  return esyalar.filter((e) => e.etiketler.includes(suzgec));
}

/** Hap adı: etiketlerde kısa ad (#893). */
export function suzgecAdi(s: Suzgec): string {
  return s === 'tumu' ? t('canta.listem.tumu') : s === 'herGezi' ? t('canta.herGezi') : etiketKisaAdi(s);
}

// ---------------------------------------------------------------- #932 Çanta v36: kategoriye doğrudan ekle

/** #932 KK7: kategori varsayılan gezi türü (Kamp ekipmanı → Kamp, Plaj → Deniz); diğerleri "Her gezi" (boş). */
const KATEGORI_TURU: Partial<Record<string, Etiket>> = { kamp_ekipmani: 'kamp', plaj: 'deniz' };

/**
 * #932 KK7: "Hangi gezilerde?" ön seçimi. Süzgeç bir türse o tür, "Her gezi"yse boş (her gezi); "Tümü"yse kategorinin
 * varsayılanı.
 */
export function onSecimTurleri(k: { kategori: string | null }, suzgec: Suzgec = 'tumu'): string[] {
  if (suzgec === 'herGezi') return [];
  if (suzgec !== 'tumu') return [suzgec];
  const tur = k.kategori ? KATEGORI_TURU[k.kategori] : undefined;
  return tur ? [tur] : [];
}

/** #932 KK10: aynı adlı (boşluk ve büyük/küçük harf farkı yok sayılır) öğe bu kategoride var mı; varsa o öğe. */
export function kategorideAyni<T extends { ad: string; kategori: string | null; kategori_id: string | null }>(
  ogeler: readonly T[],
  ad: string,
  k: { kategori: string | null; kategori_id: string | null },
): T | undefined {
  const a = adAnahtari(ad);
  const g = grupAnahtari(k);
  return ogeler.find((o) => grupAnahtari(o) === g && adAnahtari(o.ad) === a);
}

/** #932 KK8 · KK10: satırın vurgu anahtarı (kategori + ad); yeni eklenen ve "zaten var" vurgusu bununla bulunur. */
export function vurguAnahtari(o: { ad: string; kategori: string | null; kategori_id: string | null }): string {
  return `${grupAnahtari(o)}|${adAnahtari(o.ad)}`;
}

/**
 * #932 KK8 (kanvas `Canta_v36_KategoriyeEkle`: yeni satır kutunun hemen altında): bu açılışta eklenenler kategorinin başına,
 * en yenisi üstte; diğerlerinin sırası korunur. `yeniler` eklenme sırasıyla vurgu anahtarları.
 */
export function yenilerOnde<T extends { ad: string; kategori: string | null; kategori_id: string | null }>(ogeler: readonly T[], yeniler: readonly string[]): T[] {
  if (yeniler.length === 0) return [...ogeler];
  const sira = (o: T) => yeniler.lastIndexOf(vurguAnahtari(o));
  const one = ogeler.filter((o) => sira(o) >= 0).sort((a, b) => sira(b) - sira(a));
  return [...one, ...ogeler.filter((o) => sira(o) < 0)];
}

/**
 * #932 KK1 · KK3: Profil › Çantam kategori grupları. "Tümü"de her kategori bandı görünür (boş olsa da, sayı "0": boş kategoriye ve
 * boş listeye ekleme bandın artısından; Ürün kararı, PR #942 inceleme 2). Boş bantlar dolu bantlardan sonra gelir. Süzgeç
 * seçiliyken süzgeçten sonra boş kalan bant gizlenir. `muaf` (bu açılışta eklenenlerin vurgu anahtarları) süzgeçten bağımsız
 * görünür. Her iki kümede sıra `kategoriGruplari` ile aynı (başlığa göre, "Diğer" en sonda).
 * KK6 · KK8: yalnız bu açılışta eklenenlerle dolan bant yerinde (boşların arasında) kalır; açık kutu ve "Eklendi" satırı ekrandan
 * kaçmaz. Kutu kapanınca (`muaf` sıfırlanır) dolu bantların arasına geçer.
 */
export function profilGruplari(esyalar: readonly Esya[], ozel: readonly OzelKategori[], suzgec: Suzgec, muaf: readonly string[] = []): Grup<Esya>[] {
  const suzulen = new Set(suz(esyalar, suzgec));
  const gruplar = kategoriGruplari(
    esyalar.filter((e) => suzulen.has(e) || muaf.includes(vurguAnahtari(e))),
    ozel,
  );
  // #1197 KK2: liste boşken (yalnız bu açılışta eklenenler varken de) her süzgeçte boş bantlar artılarıyla çizilir.
  const bosListe = esyalar.every((e) => muaf.includes(vurguAnahtari(e)));
  if (suzgec !== 'tumu' && !bosListe) return gruplar;
  const yalnizYeni = (g: Grup<Esya>) => g.ogeler.every((e) => muaf.includes(vurguAnahtari(e)));
  const dolu = gruplar.filter((g) => !yalnizYeni(g));
  const var_ = new Set(gruplar.map((g) => g.anahtar));
  const bos: Grup<Esya>[] = [
    ...gruplar.filter(yalnizYeni),
    ...[...SECICI_KATEGORILERI.map((k) => ({ kategori: k as string, kategori_id: null })), ...ozel.map((o) => ({ kategori: null, kategori_id: o.id }))]
      .filter((k) => !var_.has(grupAnahtari(k)))
      .map((k) => ({ anahtar: grupAnahtari(k), baslik: kategoriAdi(k, ozel), ogeler: [] })),
  ];
  return [...dolu, ...bos.sort((a, b) => Number(a.anahtar === DIGER) - Number(b.anahtar === DIGER) || a.baslik.localeCompare(b.baslik, 'tr'))];
}

/**
 * #951 KK3: bantlar bu oturumda yerinden oynamaz. `onceki` (son çizilen bant sırası) varsa, orada olan bantlar o sırayla kalır
 * (boş bandı dolduran ekleme, kutunun kapanması ya da bandın son eşyasının silinmesi bandı taşımaz); yeni gelen bant hesaplanan
 * sıradaki yerine, kendinden önceki bandın hemen arkasına girer. Ekran yeniden açılınca ya da süzgeç değişince sıra yeniden
 * hesaplanır (`onceki` verilmez).
 */
export function sabitSirala<T extends { anahtar: string }>(gruplar: readonly T[], onceki: readonly string[] | null): T[] {
  if (!onceki || onceki.length === 0) return [...gruplar];
  const varOlan = new Map(gruplar.map((g) => [g.anahtar, g]));
  const sira = onceki.filter((a) => varOlan.has(a));
  const yerlesik = new Set(sira);
  let son: string | null = null;
  for (const g of gruplar) {
    if (!yerlesik.has(g.anahtar)) {
      sira.splice(son === null ? 0 : sira.indexOf(son) + 1, 0, g.anahtar);
      yerlesik.add(g.anahtar);
    }
    son = g.anahtar;
  }
  return sira.map((a) => varOlan.get(a)!);
}

/** Grubun kategori seçimi (anahtardan). */
export function grupSecimi(anahtar: string): KategoriSecimi {
  return anahtar.startsWith('ozel:') ? { kategori: null, kategori_id: anahtar.slice(5) } : { kategori: anahtar, kategori_id: null };
}

/**
 * #932 KK6: kutu klavyenin (ya da alttaki alanın) üstünde kalsın diye listenin kayacağı yer; kutu zaten görünürse `null`.
 * `kutuUst`/`kutuAlt` içerikteki konum, `ofset` bugünkü kaydırma, `gorunum` kaydırma alanının yüksekliği, `ortu` alttan örtülen
 * yükseklik (klavye ya da alt alan). Aralık 8 pt.
 */
export function kaydirmaHedefi({ kutuUst, kutuAlt, ofset, gorunum, ortu }: { kutuUst: number; kutuAlt: number; ofset: number; gorunum: number; ortu: number }): number | null {
  const gorunurAlt = ofset + gorunum - ortu - 8;
  if (kutuAlt > gorunurAlt) return Math.max(0, Math.min(kutuUst - 8, kutuAlt - (gorunum - ortu - 8)));
  if (kutuUst < ofset) return Math.max(0, kutuUst - 8);
  return null;
}

/** Eşya zaten çantada mı: aynı kaynaktan ya da aynı adla eklenmiş bir madde varsa. */
export function cantadaVar(esya: Esya, maddeler: readonly CantaMaddesi[]): boolean {
  const ad = adAnahtari(esya.ad);
  return maddeler.some((m) => m.esya_id === esya.id || adAnahtari(m.ad) === ad);
}

/** `ortakGetiren`: aynı adlı ortak maddeyi getiren başka üye (Parça 2; satır işaretsiz gelir). */
export type UyanEsya = Esya & { eslesen: string[]; ortakGetiren: string | null };

/**
 * KK5: gezinin türüne uyan eşyalar — etiketsiz (her gezi) ya da etiketi türle kesişen; çantada olanlar (ortakta benim
 * getirdiklerim dahil) çıkar. `eslesen`: satır altında gösterilen eşleşen etiketler (sabit sırada). Listede aynı adlı iki eşya
 * varsa yalnız ilki gelir (çantaya iki kez girmez).
 */
export function uyanEsyalar(
  esyalar: readonly Esya[],
  turler: readonly string[],
  maddeler: readonly CantaMaddesi[],
  ortak: readonly CantaMaddesi[] = [],
  benId?: string,
): UyanEsya[] {
  const sonuc: UyanEsya[] = [];
  const gorulen = new Set<string>();
  for (const e of esyalar) {
    const eslesen = ETIKETLER.filter((x) => e.etiketler.includes(x) && turler.includes(x));
    if (e.etiketler.length > 0 && eslesen.length === 0) continue;
    if (cantadaVar(e, maddeler)) continue;
    const ad = adAnahtari(e.ad);
    if (gorulen.has(ad)) continue;
    // Ortak listede benim getirdiğim aynı adlı eşya zaten çantamda ("Üstlendiğin ortak eşyalar").
    const ortakGetiren = ortaktaGetiren(e.ad, ortak);
    if (ortakGetiren && ortakGetiren === benId) continue;
    gorulen.add(ad);
    sonuc.push({ ...e, eslesen, ortakGetiren });
  }
  return sonuc;
}

/** Eklenecekler ada göre tekil (Türkçe küçük harf, boşluk farkı yok sayılır); ilk geçen kalır. */
export function adaGoreTekil<T extends { ad: string }>(ogeler: readonly T[]): T[] {
  const gorulen = new Set<string>();
  return ogeler.filter((o) => {
    const ad = adAnahtari(o.ad);
    if (gorulen.has(ad)) return false;
    gorulen.add(ad);
    return true;
  });
}

/** KK6: "N/M çantada" ve çubuk oranı (0–1). */
export function ilerleme(maddeler: readonly { cantada: boolean }[]): { cantada: number; toplam: number; oran: number } {
  const toplam = maddeler.length;
  const cantada = maddeler.filter((m) => m.cantada).length;
  return { cantada, toplam, oran: toplam === 0 ? 0 : cantada / toplam };
}

/**
 * #869 KK8 (kanvas `Canta_v28_Benim`): başlığın alt satırı "18–20 Eylül · Kamp · Araba yolculuğu" — tarih aralığı (varsa; gezinin
 * yerel tarihleri) ve türler sabit sırada.
 */
export function cantaAltSatiri(seyahat: { start_date: string | null; end_date: string | null }, turler: readonly string[]): string {
  const tarih = seyahat.start_date && seyahat.end_date ? [tarihAraligi(seyahat.start_date, seyahat.end_date)] : [];
  return [...tarih, ...ETIKETLER.filter((e) => turler.includes(e)).map(etiketAdi)].join(t('canta.v28.ayrac'));
}

/**
 * #869 KK10: gezi sayfasındaki giriş satırı — "N/M hazır" (çantam: kişisel maddelerim ve üstlendiğim ortaklar) ve "K eşya
 * üstlenilmedi" (ortak listede getireni olmayan). Çantam boşsa hazır kısmı, üstlenilmeyen yoksa ikinci kısım yok.
 */
export function cantaGirisMetni(maddeler: readonly CantaMaddesi[], ortak: readonly CantaMaddesi[], benId: string | undefined): string | null {
  const benim = ilerleme([...maddeler, ...ustlendiklerim(ortak, benId)]);
  const bos = ortakOzeti(ortak).ustlenilmedi;
  const parcalar = [
    ...(benim.toplam > 0 ? [t('canta.giris.hazir', { n: benim.cantada, m: benim.toplam })] : []),
    ...(bos > 0 ? [t('canta.giris.ustlenilmedi', { n: bos })] : []),
  ];
  return parcalar.length ? parcalar.join(t('canta.v28.ayrac')) : null;
}

/** Kişisel madde için kategori alanları (eşyadan ya da seçimden). */
export function kategoriAlanlari(k: { kategori: string | null; kategori_id: string | null }): KategoriSecimi {
  return k.kategori ? { kategori: k.kategori, kategori_id: null } : { kategori: null, kategori_id: k.kategori_id ?? '' };
}

// ---------------------------------------------------------------- Parça 2: ortak liste (KK7–KK10)

/** Çantadaki kişi (gezinin üyesi): yüz rengi kanvas sırasıyla, önce ben. */
export type CantaKisi = { id: string; ad: string; ben: boolean; zemin: string; harf: string; foto: string | null };

/** Yüz rengi: zemin ve baş harf. */
export type YuzRengi = { zemin: string; harf: string };

/**
 * Kişi sırası (kanvas `Canta_v20_KimGetirecek`): önce ben, sonra üyeler katılma sırasıyla.
 *
 * Yüz rengi (#993 KK1, kanvas r47 `Canta_v37_KimGetirecek`): "Sen" her zaman `ben` rengini (Gece) alır. Diğer kişinin rengi
 * kimliğinden seçilir (`kisiRengi`, #692; #806 KK+P2-5): o renk boşsa kişi onu alır, bu yüzden sıra ya da üye sayısı değişse de
 * çoğunlukla aynı kalır. Daha önce katılan biri o renge düştüyse paletteki sıradaki boş renge geçer; palet kadar kişiye (Sen
 * dışında 3, dört kişilik gezi) kadar iki kişi aynı renge düşmez. Bütün Çanta ekranları bu tek listeyi kullanır.
 */
export function cantaKisileri(
  uyeler: readonly { user_id: string; display_name: string; photo_url?: string | null }[],
  benId: string | undefined,
  renk: { ben: YuzRengi; palet: readonly YuzRengi[] },
): CantaKisi[] {
  const sirali = [...uyeler.filter((u) => u.user_id === benId), ...uyeler.filter((u) => u.user_id !== benId)];
  const { palet } = renk;
  const dolu = new Set<number>();
  return sirali.map((u) => {
    const ben = u.user_id === benId;
    let r = renk.ben;
    if (!ben && palet.length > 0) {
      let i = palet.indexOf(kisiRengi(u.user_id, palet));
      // Palet dolduysa (beşinci kişiden sonra) kişi karma rengini korur.
      if (dolu.size < palet.length) {
        while (dolu.has(i)) i = (i + 1) % palet.length;
        dolu.add(i);
      }
      r = palet[i];
    }
    return { id: u.user_id, ad: u.display_name, ben, zemin: r.zemin, harf: r.harf, foto: u.photo_url ?? null };
  });
}

/** KK7: "N/M ortak eşya çantada" ve çubuk; üstlenilmeyen sayısı (seçici ve seyahat menüsü, KK10). */
export function ortakOzeti(ortak: readonly CantaMaddesi[]): { cantada: number; toplam: number; oran: number; ustlenilmedi: number } {
  return { ...ilerleme(ortak), ustlenilmedi: ortak.filter((m) => !m.getiren_id).length };
}

/**
 * #869 KK8: "↗ Ortak" bandı açıkken (ve yazılırken) ortak listede görünen geçici satırın kimlik öneki. Satırın gerçek kimliği
 * henüz yok: dokunma, kaydırma, işaret ve "Başkasına ver" bu satırda çalışmaz.
 */
export const GECICI_ONEK = 'gecici:';
export const geciciMi = (m: { id: string }) => m.id.startsWith(GECICI_ONEK);

/** KK7: "Üstlenilmedi" (üstte) ve "Üstlenilenler"; ikisinde de eklenme sırası korunur. */
export function ortakBolumleri(ortak: readonly CantaMaddesi[]): { ustlenilmedi: CantaMaddesi[]; ustlenilen: CantaMaddesi[] } {
  return { ustlenilmedi: ortak.filter((m) => !m.getiren_id), ustlenilen: ortak.filter((m) => !!m.getiren_id) };
}

/** KK9: "Üstlendiğin ortak eşyalar" — getireni ben olan ortak maddeler (Benim çantam'da ayrı grup; işaret iki listede aynı). */
export function ustlendiklerim(ortak: readonly CantaMaddesi[], benId: string | undefined): CantaMaddesi[] {
  return benId ? ortak.filter((m) => m.getiren_id === benId) : [];
}

// ---------------------------------------------------------------- #968 Çanta v37: ortak liste Benim çantam düzeninde

/**
 * #968 KK1: ortak madde kategori bandına göre; kategorisi olmayan eski ortak madde (Hızlı ekle öncesi) "Diğer" bandında. Ortak
 * maddede özel kategori yok (veritabanı kısıtı).
 */
export function ortakKategorili<T extends { kategori: string | null; kategori_id: string | null }>(ortak: readonly T[]): T[] {
  return ortak.map((m) => (m.kategori || m.kategori_id ? m : { ...m, kategori: DIGER }));
}

/** #968 KK1: ortak listenin kategori grupları (Benim çantam ile aynı sıra: başlığa göre, "Diğer" en sonda). */
export function ortakGruplari(ortak: readonly CantaMaddesi[]): Grup<CantaMaddesi>[] {
  return kategoriGruplari(ortakKategorili(ortak), []);
}

/** #968 KK2: "Sadece benimkiler" süzgeci — getireni ben olanlar. */
export function sadeceBenimkiler(ortak: readonly CantaMaddesi[], benId: string | undefined, acik: boolean): CantaMaddesi[] {
  return acik ? ustlendiklerim(ortak, benId) : [...ortak];
}

/** #968 KK4: "Kim getirecek?" sayfasında kişi başına üstlendiği ortak eşya sayısı. */
export function ustlenmeSayilari(ortak: readonly CantaMaddesi[]): Map<string, number> {
  const sayi = new Map<string, number>();
  for (const m of ortak) if (m.getiren_id) sayi.set(m.getiren_id, (sayi.get(m.getiren_id) ?? 0) + 1);
  return sayi;
}

/**
 * #968 KK5: getireni kim değiştirebilir (veritabanı kuralıyla aynı, `canta_maddeleri_ustlenen_yetkisi`): üstlenilmemişse her üye;
 * üstlenilmişse yalnız getiren ya da gezi yöneticisi.
 */
export function getireniDegistirebilir(m: { getiren_id: string | null }, benId: string | undefined, yonetici: boolean): boolean {
  return !m.getiren_id || (!!benId && m.getiren_id === benId) || yonetici;
}

/**
 * #1025 KK1: ortak eşyayı silebilir miyim? RLS `canta_maddeleri_delete` (20270118100000_canta_ustlenen_silme.sql:11-22) ile
 * aynı kural: üstlenilmemiş eşya, getiren bensem, gezi sahibiysem ya da getiren artık gezide değilse (`kisiler` gezinin üyeleri).
 * Silemiyorsam satırda kaydırınca "Sil" çıkmaz.
 */
export function ortakSilinebilir(m: { getiren_id: string | null }, benId: string | undefined, yonetici: boolean, kisiler: readonly { id: string }[]): boolean {
  return getireniDegistirebilir(m, benId, yonetici) || !kisiler.some((k) => k.id === m.getiren_id);
}

/** #1053 KK5: getiren boşaltıldıktan sonra o satırın "Ben getiririm"inin kapalı kaldığı süre (ms). */
export const CIFT_DOKUNUS_MS = 600;

/**
 * #1032 KK2 (Ürün kararı B): getiren artık gezide değilse yönetici olmayan üye getireni yalnız boşaltabilir (RLS
 * `canta_maddeleri_ustlenen_yetkisi`, #968 istisnası). Bu durumda hapa ya da kutuya dokununca bant ve sayfa yok; eşya doğrudan
 * "Üstlenilmedi"ye döner. Değiştirebiliyorsam (getiren ben ya da yöneticiyim) "Kim getirecek?" açılır, bu değil.
 */
export function getirenAyrildi(m: { getiren_id: string | null }, benId: string | undefined, yonetici: boolean, kisiler: readonly { id: string }[]): boolean {
  return !!m.getiren_id && !getireniDegistirebilir(m, benId, yonetici) && !kisiler.some((k) => k.id === m.getiren_id);
}

/**
 * KK5 (Parça 2 sonrası): listedeki eşyanın adı ortak listede varsa getireni. Getiren bensem eşya zaten çantamdadır (tekrar
 * eklenmez); başkasıysa satır işaretsiz gelir ve altında "Ortak listede · {ad} getiriyor" yazar. Üstlenilmeyen ortak madde
 * eşleşmez (henüz kimse getirmiyor).
 */
export function ortaktaGetiren(ad: string, ortak: readonly CantaMaddesi[]): string | null {
  const a = adAnahtari(ad);
  return ortak.find((m) => !!m.getiren_id && adAnahtari(m.ad) === a)?.getiren_id ?? null;
}

/**
 * #806 KK+P2-8: Realtime `canta_maddeleri` olayı benim çantamı (`'canta'` sorgusu) etkiler mi? Kayıt kişiselse (yalnız sahibine
 * gelir) ya da getireni bensem (önce ya da sonra). Güncellemede ve silmede `old` yalnız birincil anahtarı taşır (replica identity
 * varsayılan): silmede kimlik çantamdaysa etkiler.
 */
export function cantamiEtkiler(
  olay: { new?: Partial<Pick<CantaMaddesi, 'id' | 'kapsam' | 'getiren_id'>> | null; old?: Partial<Pick<CantaMaddesi, 'id' | 'kapsam' | 'getiren_id'>> | null },
  benId: string | undefined,
  cantamIdleri: readonly string[],
): boolean {
  for (const k of [olay.new, olay.old]) {
    if (!k) continue;
    if (k.kapsam === 'kisisel') return true;
    if (benId && k.getiren_id === benId) return true;
    if (k.id && cantamIdleri.includes(k.id)) return true;
  }
  return false;
}

/** Liste ve sayı birlikte yenilenince (`ortakYenile`, Realtime) sayının birkaç ms sonra gelmesi "sayı daha yeni" sayılmaz. */
const BIRLIKTE_YENILEME_PAYI_MS = 1000;

/**
 * #834 KK4: silme olayında ortak liste önbelleğinin kimlikleri ancak liste taze, boşta ve menüdeki ortak sayıdan eski değilse
 * ayırt etmeye yarar. Sayı listeden yeni ise (ör. kaçırılmış bir eklemeden sonra sayı yenilendi, liste yenilenmedi) silinen madde
 * listede olmayabilir ama sayıda vardır; o zaman kimlik verilmez (`undefined`) ve `ortagiEtkiler` her şeyi yeniler.
 */
export function ayirtEdilenOrtakIdleri(
  liste: { data?: readonly Pick<CantaMaddesi, 'id'>[]; isInvalidated: boolean; fetchStatus: string; dataUpdatedAt: number } | undefined,
  sayi: { isInvalidated: boolean; fetchStatus: string; dataUpdatedAt: number } | undefined,
): string[] | undefined {
  if (!liste?.data || liste.isInvalidated || liste.fetchStatus !== 'idle') return undefined;
  if (sayi && (sayi.isInvalidated || sayi.fetchStatus !== 'idle' || sayi.dataUpdatedAt > liste.dataUpdatedAt + BIRLIKTE_YENILEME_PAYI_MS)) return undefined;
  return liste.data.map((m) => m.id);
}

/**
 * #826 KK4: Realtime `canta_maddeleri` olayı ortak liste sorgularını (`'canta-ortak'`, `'canta-ortak-sayi'`) yenilesin mi?
 * Silme olayları süzgeçsiz gelir (Supabase DELETE'te `trip_id` filtresi uygulamaz), yani her gezinin silmesi her istemciye
 * düşer. Silmede kimlik önbellekteki ortak maddelerde yoksa yenilenmez. Ortak liste henüz önbellekte yoksa ya da kimlik
 * gelmediyse ayırt edilemez, yenilenir. Ekleme ve güncelleme süzgeçten geçtiği için hep yeniler. Bu gezideki kişisel
 * maddenin silinmesi de ortak listeyi yenilemez; beklenen budur (kişisel madde ortak listede ve sayıda yok).
 */
export function ortagiEtkiler(
  olay: { eventType?: string; old?: Partial<Pick<CantaMaddesi, 'id'>> | null },
  ortakIdleri: readonly string[] | undefined,
): boolean {
  if (olay.eventType !== 'DELETE') return true;
  const id = olay.old?.id;
  if (!id || !ortakIdleri) return true;
  return ortakIdleri.includes(id);
}
