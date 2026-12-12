// #908 (UX önerileri kanvası r43 `Harita_v32_Secili`, `Harita_v32_Zoom`, not `nHarita32`; düzen #920 / v33): Yer ekle ve
// sihirbaz haritasının seçili durumu ve yakınlaştıkça ayrıntı kuralları. Saf hesap: seviye (uzak / orta / yakın), bölge
// kümeleri (KK5), seviyeye göre pinler (#964: numarasız kategori pinleri; "pinler asla anlamsız sayı kümelerine birleşmez")
// ve pinin ikinci satırı (KK1). Hepsi eldeki listeden ve kendi konum verimizden; Google isteği yok.
import { bolgeKumePini, v37KategoriPini } from '@/components/harita/cekirdek/pinler';
import type { HaritaBolgesi, HaritaPini, Konum } from '@/components/harita/tipler';
import { t } from '@/i18n';
import { kategoriEtiketi } from '@/lib/kategori';

import { bolgedekiler, gorunumKm, oneriSayisi, siraZ, sureMetni, type Bolge, type V24Yer } from './haritaV24';
import { ilKategorisi, kategoriGorunumu, v37ErisimMetni } from './haritaV37';

// ---------------------------------------------------------------- seviye

/** KK5–KK7: haritanın ayrıntı seviyesi — uzak (il: bölge kümeleri), orta (bölge: numaralı daire + kısa ad), yakın (sokak). */
export type HaritaSeviyesi = 'uzak' | 'orta' | 'yakin';

/** Gösterilen alanın uzun kenarı bundan genişse (km) uzak (il) seviyesi. Bölgeler en çok ~30 km çaplı (`BOLGE_AYRIM_M`). */
export const UZAK_KM = 40;
/** Gösterilen alan bundan darsa (km) yakın (sokak) seviyesi. */
export const YAKIN_KM = 12;
/** Eşiklerin iki yanında pay (oran): sınırda işaretçiler gidip gelmesin (v24 `BICIM_PAYI_KM` ile aynı amaç). */
export const SEVIYE_PAYI = 0.12;

/**
 * Bölgenin seviyesi. `onceki` verilirse eşik çevresinde seviye korunur (±%12). Bölge bilinmiyorsa önceki ya da orta.
 */
export function haritaSeviyesi(bolge: HaritaBolgesi | null, onceki?: HaritaSeviyesi): HaritaSeviyesi {
  if (!bolge || !(bolge.latDelta > 0) || !(bolge.lngDelta > 0)) return onceki ?? 'orta';
  const km = gorunumKm(bolge);
  const uzakEsik = onceki === 'uzak' ? UZAK_KM * (1 - SEVIYE_PAYI) : onceki ? UZAK_KM * (1 + SEVIYE_PAYI) : UZAK_KM;
  const yakinEsik = onceki === 'yakin' ? YAKIN_KM * (1 + SEVIYE_PAYI) : onceki ? YAKIN_KM * (1 - SEVIYE_PAYI) : YAKIN_KM;
  if (km > uzakEsik) return 'uzak';
  if (km < yakinEsik) return 'yakin';
  return 'orta';
}

/**
 * Ekranda kullanılan seviye: bölge yoksa (il listesi olmayan yer, tek bölgeli il, Listendekiler) uzak seviye ortaya iner
 * (kümelenecek bölge yok; pinler asla anlamsız sayı kümelerine birleşmez). "Tüm {il}" seçiliyken yakın seviye ortaya iner
 * (v24 KK4 kuralı: tüm il görünümü daireyle); #1057 ek (b): uzak seviye de ortaya iner.
 */
export function etkinSeviye(o: { ham: HaritaSeviyesi; bolgeVar: boolean; tumIl: boolean; bolgeSecili?: boolean }): HaritaSeviyesi {
  if (o.ham === 'uzak' && !o.bolgeVar) return 'orta';
  // KK5: kümeye (ya da bölge hapına) dokununca o bölgeye sığdırılır; zincirleme bölge 30 km'yi aşsa da görünüm uzak kalıp
  // aynı bölgeyi yine küme olarak göstermesin — bölge seçiliyken (elle gezinme yokken) uzak seviye ortaya iner.
  if (o.ham === 'uzak' && o.bolgeSecili) return 'orta';
  // #1057 ek (b): "Tüm {il}" görünümünde de bölgeler kümeye inmez — ilin yerleri tek tek (çakışan yana ayrılır); bölge kümeleri
  // yalnız elle uzaklaşınca ("Bu alanda").
  if (o.ham === 'uzak' && o.tumIl) return 'orta';
  if (o.ham === 'yakin' && o.tumIl) return 'orta';
  return o.ham;
}

/**
 * KK8 (kanvas `Harita_v32_Zoom` · `Harita_v32_Secili`): otel her seviyede ev ikonlu "Otel" hapı. Ek pinlerdeki ev dairesi
 * (`v24OtelPini(…, 'daire')`) hapa çevrilir; değişiklik yoksa aynı dizi.
 */
export function otelHapa(pinler: HaritaPini[]): HaritaPini[] {
  if (!pinler.some((p) => p.tur === 'daire' && p.hapRozet === 'ev')) return pinler;
  return pinler.map((p) => (p.tur === 'daire' && p.hapRozet === 'ev' ? { ...p, tur: 'hap' as const } : p));
}

/** Seviyenin pin biçimi (otel ve ek pinler için): uzak ve orta daire, yakın hap. */
export function seviyeBicimi(s: HaritaSeviyesi): 'daire' | 'hap' {
  return s === 'yakin' ? 'hap' : 'daire';
}

// ---------------------------------------------------------------- KK1 ikinci satır

/**
 * KK1 · KK7 (kanvas: "Çarşı · ~4 dk"): pinin ikinci satırı — kategori · otele süre (satırınkiyle aynı tahmin modeli, km yok).
 * Otel yoksa yalnız kategori; ikisi de yoksa boş (tek satırlı hap).
 */
export function pinAltMetni(kategori: string | null, yer: { lat: number | null; lng: number | null }, otel: Konum | null): string {
  const parcalar: (string | null)[] = [kategori];
  if (otel && typeof yer.lat === 'number' && typeof yer.lng === 'number') parcalar.push(sureMetni(otel, { lat: yer.lat, lng: yer.lng }));
  return parcalar.filter(Boolean).join(' · ');
}

// ---------------------------------------------------------------- KK5 bölge kümeleri

/** KK10: küme pininin ekran okuyucu metni — "Merkez, 8 yer, yakınlaştırmak için dokun". */
export function kumeErisimMetni(ad: string, n: number): string {
  return t('kesfet.v32.kumeEtiket', { ad, n });
}

/**
 * KK5: bölge kümeleri — her bölge için bir pin; konum bölgedeki (seçili kategoriden geçen, konumlu) yerlerin ortası. #1051 KK2:
 * sayı aynı bölgenin hapıyla aynı — o bölge seçiliyken listedeki öneri sayısı (`oneriSayisi`, `listede` olan düşer). Konumlu
 * yeri olmayan ya da önerisi kalmayan (sayı 0; hap da yok, #1051 KK1) bölge çizilmez.
 */
export function bolgeKumeleri(bolgeler: readonly Bolge[], gecenler: readonly V24Yer[], listede: (placeId: string) => boolean = () => false): HaritaPini[] {
  const ile = new Map(gecenler.map((y) => [y.place_id, y] as const));
  return bolgeler.flatMap((b) => {
    const noktalar = b.yerler.flatMap((id) => {
      const y = ile.get(id);
      return y && typeof y.lat === 'number' && typeof y.lng === 'number' ? [{ lat: y.lat, lng: y.lng }] : [];
    });
    const sayi = oneriSayisi(bolgedekiler(gecenler, [b], b.id), listede);
    if (noktalar.length === 0 || sayi === 0) return [];
    const konum = { lat: noktalar.reduce((a, n) => a + n.lat, 0) / noktalar.length, lng: noktalar.reduce((a, n) => a + n.lng, 0) / noktalar.length };
    return [bolgeKumePini({ bolgeId: b.id, konum, ad: b.ad, sayi, erisim: kumeErisimMetni(b.ad, sayi) })];
  });
}

// ---------------------------------------------------------------- KK6–KK8 seviyeye göre pinler

/**
 * #908 KK5 → #964 KK1–KK2 (kanvas r47 `Harita_v37_Isimli`): seviyeye göre yer pinleri (kimlik `o:<place_id>`, satır ↔ pin
 * eşleşmesi tek kimlikle). Numara YOK: her pin kategori renginde daire + beyaz glif + yanında ad (`v37KategoriPini`; ad
 * çakışırsa gizlenir, pin kalır). Pin hiçbir zoomda sayıya dönüşmez:
 * - uzak: bölge kümeleri (v32 "Merkez · 8" hapı, dokununca o bölgeye yakınlaşır); bu ekranda eklenen yer (turuncu tik) ve
 *   seçili yer kümeden ayrı çizilir; hiçbir bölgeye girmeyen yer (#975 ince grup) de kendi pininde (harita ve liste hiçbir
 *   an farklı yer göstermez);
 * - orta ve yakın: kategori pinleri.
 * Her pin ikinci satırını (`alt`) taşır: seçilince daire yerinde kalır, arkasında Lacivert hap ad + "kategori · otele süre".
 */
export function seviyePinleri(o: {
  yerler: readonly V24Yer[];
  seviye: HaritaSeviyesi;
  bolgeler: readonly Bolge[];
  /** KK4: bu ekranda listeye eklenen yer (turuncu tikli pin). */
  eklendi: (placeId: string) => boolean;
  altMetin: (placeId: string) => string;
  /** Seçili yerin kimliği (place_id): uzak seviyede de çizilir. */
  secili?: string | null;
  /** #1051 KK2: listedeki yer — küme sayısı hapınki gibi `oneriSayisi` (verilmezse hiçbiri listede değil). */
  listede?: (placeId: string) => boolean;
}): HaritaPini[] {
  const yerPini = (y: V24Yer & Konum): HaritaPini => {
    const ekli = o.eklendi(y.place_id);
    const g = kategoriGorunumu(y.kategori, y.primary_type);
    return v37KategoriPini({ id: `o:${y.place_id}`, konum: { lat: y.lat, lng: y.lng }, ad: y.ad, renk: g.renk, glif: g.glif, eklendi: ekli, z: siraZ(y.no), erisim: v37ErisimMetni(y.ad, ekli), alt: o.altMetin(y.place_id) });
  };
  const konumlular = o.yerler.filter((y): y is V24Yer & Konum => typeof y.lat === 'number' && typeof y.lng === 'number');
  if (o.seviye === 'uzak') {
    // #975 KK2: hiçbir bölge hapına girmeyen yer (ince grup, 6 sınırının dışı) kümesiz kalmasın: kendi pininde çizilir.
    const kumede = new Set(o.bolgeler.flatMap((b) => b.yerler));
    const tekler = konumlular.filter((y) => !kumede.has(y.place_id) || o.eklendi(y.place_id) || y.place_id === o.secili).map(yerPini);
    return [...bolgeKumeleri(o.bolgeler, o.yerler, o.listede), ...tekler];
  }
  return konumlular.map(yerPini);
}

// ---------------------------------------------------------------- #1056 KK3 listedeki yerler

/** #1056 KK3: listedeki yer pininin çizim sırası — otelin (3000) ve bölge kümesinin (1500) altında, önerilerin (≤ 999) üstünde. */
export const LISTEDE_Z = 1000;

/** #1056 KK3: geziye eklenmiş (listedeki) bir yer — konum ve tip listeden (`trip_places`), ad yalnız eldeyse (bellekte). */
export type ListedekiYer = { place_id: string; ad: string | null; lat: number | null; lng: number | null; primary_type: string | null };

/**
 * #1065 inceleme 1: listedeki yerin pin kimliği — öneri düzeninde (`HaritaListe`'ye giden `yerler`) ise o satırın kimliği `o:`,
 * değilse `m:`. `listedekiPinleri` ve ekranın seçili / arama pini aynı kümeden karar verir (seçili halka pine denk gelsin).
 */
export function listedekiPinKimligi(placeId: string, duzen: { has: (id: string) => boolean }): string {
  return `${duzen.has(placeId) ? 'o' : 'm'}:${placeId}`;
}

/**
 * #1125 KK3: adı bellekte olmayan listedeki yerin ekran okuyucu metni kategoriyi de okur ("Listendeki yer, Müze"); seçili
 * adsız pinde hap yok (#1065 KK10), kategoriyi duyan tek yol bu. Tipi yoksa ya da tanınmıyorsa ("Mekan") yalnız "Listendeki yer".
 */
export function listedeAdsizErisim(primaryType: string | null | undefined): string {
  const kategori = primaryType ? kategoriEtiketi(primaryType) : null;
  return kategori && kategori !== kategoriEtiketi(null) ? t('kesfet.v39.listedeAdsizKategori', { kategori }) : t('kesfet.v39.listedeAdsiz');
}

/**
 * #1056 KK3 (Ece: "Geziyle ilgili her yer haritada gözükmeli"): listedeki yerler (plandaki duraklar da listedeki yerlerdir,
 * `place_ref`) önerilerde gizlense de (#964 KK4) haritada her seviyede turuncu tikli kategori pininde (v37 `Harita_v37_Isimli`
 * "ekli yerde turuncu tik her seviyede") çizilir; sessizce gizlenmez. Önem sırası otel > listedekiler > öneriler > Google
 * yerleri (`LISTEDE_Z`). Öneri düzeninde (`yerler`) olan yer o satırın kimliğiyle (`o:`; dokununca o satırın yer kartı "Eklendi"),
 * olmayan `m:` kimliğiyle; zaten çizilen pin (`cizilen`, ör. bu ekranda eklenen öneri) tekrar çizilmez. Konumsuz yer çizilmez.
 * #1065 KK3: adı bellekte olmayan yer de aynı v37 tikli kategori pini (kategori glifi + `hapRozet: 'tik'`), boş daire değil;
 * ad saklanmaz (PRD §7), ekran okuyucu "Listendeki yer" (#1125 KK3: kategorisiyle, `listedeAdsizErisim`). #1065 KK5: `kategori` (seçili il kategorisi sekmesi) verilirse yalnız
 * o kategorideki listedeki yerler (öneri satırının kategorisi, yoksa birincil tipten tahmin; "Diğer" hiçbir sekmede yok).
 */
export function listedekiPinleri(o: {
  listedekiler: readonly ListedekiYer[];
  /** Öneri düzeninin yerleri (kategori, ad ve `o:` kimliği için). */
  yerler: readonly V24Yer[];
  cizilen: ReadonlySet<string>;
  /** #1065 KK5: seçili kategori sekmesi (il kategorisi); null / verilmezse hepsi. */
  kategori?: string | null;
  altMetin: (y: { place_id: string; lat: number; lng: number; primary_type: string | null; oneri: V24Yer | null }) => string;
}): HaritaPini[] {
  const oneriIle = new Map(o.yerler.map((y) => [y.place_id, y] as const));
  const goruldu = new Set<string>();
  return o.listedekiler.flatMap((m) => {
    if (typeof m.lat !== 'number' || typeof m.lng !== 'number' || goruldu.has(m.place_id)) return [];
    goruldu.add(m.place_id);
    const oneri = oneriIle.get(m.place_id) ?? null;
    const id = listedekiPinKimligi(m.place_id, oneriIle);
    if (o.cizilen.has(`o:${m.place_id}`) || o.cizilen.has(`m:${m.place_id}`)) return [];
    const tip = oneri?.primary_type ?? m.primary_type;
    if (o.kategori != null && ilKategorisi(oneri?.kategori ?? null, tip) !== o.kategori) return [];
    const ad = oneri?.ad ?? m.ad ?? '';
    const g = kategoriGorunumu(oneri?.kategori ?? null, tip);
    const pin = v37KategoriPini({
      id,
      konum: { lat: m.lat, lng: m.lng },
      ad,
      renk: g.renk,
      glif: g.glif,
      eklendi: true,
      erisim: ad ? v37ErisimMetni(ad, true) : listedeAdsizErisim(tip),
      alt: o.altMetin({ place_id: m.place_id, lat: m.lat, lng: m.lng, primary_type: m.primary_type, oneri }),
    });
    return [{ ...pin, z: LISTEDE_Z }];
  });
}
