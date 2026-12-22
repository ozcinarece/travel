// Places çağrıları — hepsi Supabase Edge Function üzerinden (PRD §7; Autocomplete dahil, ürün onayı PR #4).
// İstemci Google anahtarı taşımaz; oturum token'ı burada üretilir, seçimdeki places-full ile kapanır (#316 KK2).
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { useMemo, useSyncExternalStore } from 'react';

import { t } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { useGecikmeli } from '@/lib/useGecikmeli';

import type { DigerYer } from '../../../supabase/functions/_shared/digerYerler';

import { HafifOnbellek, type AlanGrubu, type Seviye } from './hafifOnbellek';

export type Oneri = { place_id: string; ana: string; ikincil: string; tipler: string[] };

export type HafifYer = {
  place_id: string;
  ad: string;
  lat: number;
  lng: number;
  primary_type: string | null;
  tz: string | null;
  puan: number | null;
  puan_sayisi: number | null;
  acik: boolean | null;
  ulke_kodu: string | null;
  /** Yalnız `saatler: true` ile: haftalık periyotlar (gun 0 = Pazar); boş dizi = her zaman açık; null = bilinmiyor. */
  periyotlar?: { gun: number; ac: string; kapaGun: number; kapa: string }[] | null;
  /** Yalnız `foto: true` ile (#29 önizleme): ilk fotoğraf, 400 px. */
  foto_uri?: string | null;
  /** #348: `foto_uri`'nin Google atfı ("Foto: {yazar} · Google Maps"); yalnız bellekte (PRD §7). */
  foto_yazar?: string | null;
  /** #351 KK1: yazarın Google Maps sayfası; atıfta yazar adına dokununca açılır. Yalnız bellekte (PRD §7). */
  foto_yazar_uri?: string | null;
  /** Yalnız `ozet: true` ile (#45 pin paneli): Google editoryal özeti. */
  ozet?: string | null;
  /** #316 KK1: yalnız Nearby cevabında — ilk fotoğrafın Place Photo adı (null = fotoğraf yok). Yalnız bellekte (PRD §7). */
  foto_ad?: string | null;
};

const HARFLER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** Autocomplete oturum token'ı: her arama oturumu için yeni, seçimde tüketilir. */
export function yeniOturumJetonu(): string {
  let j = '';
  for (let i = 0; i < 32; i++) j += HARFLER[Math.floor(Math.random() * HARFLER.length)];
  return j;
}

/** #226 KK4: Places fonksiyonu kullanıcının günlük sınırı doldu (429). Mesajı kullanıcıya gösterilecek metindir. */
export class GunlukSinir extends Error {
  constructor() {
    super(t('yerler.gunlukSinir'));
    this.name = 'GunlukSinir';
  }
}

/** supabase-js FunctionsHttpError'ın HTTP durumu (context: Response). */
export function hataDurumu(e: unknown): number | undefined {
  const ctx = (e as { context?: { status?: unknown } } | null)?.context;
  return typeof ctx?.status === 'number' ? ctx.status : undefined;
}

/** #226 KK4: sorgularda 429 yeniden denenmez (sonsuz deneme yok); diğer hatalar bir kez. */
export const birKezDene = (deneme: number, e: unknown) => !(e instanceof GunlukSinir) && deneme < 1;

/** Ekranın hata metni: günlük sınırsa sınır metni, değilse ekranın kendi metni. */
export function placesHatasi(e: unknown, varsayilan: string): string {
  return e instanceof GunlukSinir ? e.message : varsayilan;
}

async function cagir<T>(ad: string, govde: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(ad, { body: govde });
  if (error) throw hataDurumu(error) === 429 ? new GunlukSinir() : error;
  if (!data) throw new Error(`${ad}: boş cevap`);
  return data;
}

export type Merkez = { lat: number; lng: number; yaricapM?: number };

export async function otomatikTamamla(secenek: {
  girdi: string;
  oturum: string;
  tur?: 'cities' | 'lodging';
  limit?: number;
  merkez?: Merkez;
  /** #118: Autocomplete boş dönerse sunucu Text Search dener (içerik yerleri). */
  aramaYedegi?: boolean;
}): Promise<Oneri[]> {
  const cevap = await cagir<{ oneriler: Oneri[] }>('places-autocomplete', {
    input: secenek.girdi,
    sessionToken: secenek.oturum,
    tur: secenek.tur,
    limit: secenek.limit,
    merkez: secenek.merkez,
    ...(secenek.aramaYedegi ? { aramaYedegi: true } : {}),
  });
  return cevap.oneriler;
}

/**
 * #902 KK2: ad + konumla yalnız place_id (places-autocomplete `kimlik`: Text Search IDs Only, ücretsiz SKU). Google sırasıyla
 * en çok 3 kimlik; bulunamazsa boş dizi. Ad, konum ya da başka alan dönmez.
 */
export async function kimlikAra(metin: string, merkez: { lat: number; lng: number }): Promise<string[]> {
  const cevap = await cagir<{ idler?: string[] }>('places-autocomplete', { kimlik: true, input: metin, merkez: { lat: merkez.lat, lng: merkez.lng } });
  return Array.isArray(cevap.idler) ? cevap.idler.filter((x): x is string => typeof x === 'string' && x.length > 0) : [];
}

/** 4xx/5xx cevabının gövdesindeki `hata` metni (supabase-js FunctionsHttpError.context); yoksa mesaj. */
export async function fonksiyonHatasi(e: unknown): Promise<string> {
  const ctx = (e as { context?: Response })?.context;
  if (ctx && typeof ctx.json === 'function') {
    const g = await ctx.json().catch(() => null);
    if (g?.hata) return String(g.hata);
  }
  return e instanceof Error ? e.message : String(e);
}

export type LinkCozumu = { yer: HafifYer; kaynak: 'place_id' | 'arama' | 'koordinat' };

/** PRD 3.3 KK1: Google Maps linki → mekan. Desteklenmeyen/çözülemeyen linkte Error('desteklenmeyen_link' | 'cozulemedi'). */
export async function linkCoz(url: string, merkez?: Merkez): Promise<LinkCozumu> {
  const { data, error } = await supabase.functions.invoke<LinkCozumu | { hata: string }>('resolve-link', {
    body: { url, merkez },
  });
  // 4xx cevaplarında supabase-js hata nesnesi döner; gövde context'tedir.
  if (error) {
    if (hataDurumu(error) === 429) throw new GunlukSinir();
    const govde = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(govde?.hata ?? error.message);
  }
  if (!data || 'hata' in data) throw new Error((data as { hata?: string } | null)?.hata ?? 'cozulemedi');
  return data;
}

/** Yapıştırılan metin bir link mi? (http/https, kısa Google link, geo:) */
export function linkGibiMi(metin: string): boolean {
  return /^(https?:\/\/|geo:|maps\.app\.goo\.gl|goo\.gl\/|www\.google\.|maps\.google\.)/i.test(metin.trim());
}

/**
 * places-light ham çağrısı. #172 KK3: `puansiz` — puan / "şu an açık" göstermeyen çağrılar Pro maskeyle (Enterprise alanları
 * istenmez). Ekranlar bunu doğrudan değil `useHafifYerler` / `hafifOnbellek` üzerinden kullanır; doğrudan çağrı yalnız
 * otomatik tamamlama seçimi (oturum token'ını kapatır) ve şehir seçimi içindir.
 * #1379 KK1: sıra istenen (tekil) kimliklerle aynı; Google'ın tanımadığı (404 + NOT_FOUND) kimliğin yeri null — kalıcı
 * "bulunamadı" (hata değil; önbellek kayıt yazmaz, #1390 KK2: kimliği oturum boyunca bellekte hatırlar ve yeniden istemez;
 * çağıran "yok" gibi ele alır). Başka Google hataları bütün isteği 502 ile düşürür.
 */
export async function hafifYerler(
  ids: string[],
  secenek: { sehir?: boolean; oturum?: string; saatler?: boolean; foto?: boolean; ozet?: boolean; puansiz?: boolean } = {},
): Promise<(HafifYer | null)[]> {
  if (ids.length === 0) return [];
  const cevap = await cagir<{ yerler: (HafifYer | null)[] }>('places-light', {
    ids,
    sehir: secenek.sehir,
    saatler: secenek.saatler,
    foto: secenek.foto,
    ozet: secenek.ozet,
    puansiz: secenek.puansiz,
    sessionToken: secenek.oturum,
  });
  return cevap.yerler;
}

const SEVIYE_SECENEGI: Record<Seviye, { saatler?: boolean; foto?: boolean; puansiz?: boolean }> = {
  pro: { puansiz: true },
  hafif: {},
  saatli: { saatler: true },
  saatliFoto: { saatler: true, foto: true },
  proFoto: { foto: true, puansiz: true },
  foto: { foto: true },
};

/** #172 KK1–KK2: oturum boyunca tek önbellek — kimlik başına, alan grubu başına bir kez istenir. */
export const hafifOnbellek = new HafifOnbellek(
  (ids, seviye) => hafifYerler(ids, SEVIYE_SECENEGI[seviye]),
  undefined,
  // #316 KK1: Nearby fotoğraf adını verdiyse çekmece yalnız Place Photo ister (ayrıca Details yok); 400 px, ≤ 12'lik parça.
  async (adlar) => (await cagir<{ uriler: (string | null)[] }>('places-photo', { adlar, genislik: 400 })).uriler,
);

const aboneYok = () => () => undefined;
const sifir = () => 0;

/**
 * #595 KK4: ortak önbelleğe açılış saati girdikçe yeniden çizdirir (istek atmaz). Dönen sayı önbelleğin saat sürümü;
 * `hafifOnbellek.oku(id, ['saat'])` okuyan hesaplar bunu bağımlılık olarak kullanabilir.
 */
export function useSaatOnbellegi(etkin = true): number {
  return useSyncExternalStore(etkin ? hafifOnbellek.abone : aboneYok, etkin ? hafifOnbellek.saatAnlik : sifir, etkin ? hafifOnbellek.saatAnlik : sifir);
}

/**
 * #1065 KK8: ortak önbelleğe yeni bir yer adı girdikçe yeniden çizdirir (istek atmaz). Dönen sayı önbelleğin ad sürümü;
 * `hafifOnbellek.oku(id)?.ad` okuyan hesaplar (ör. sihirbazdaki listedeki yerin pin adı) bunu bağımlılık olarak kullanır.
 */
export function useAdOnbellegi(): number {
  return useSyncExternalStore(hafifOnbellek.adAbone, hafifOnbellek.adAnlik, hafifOnbellek.adAnlik);
}

/**
 * #1065 KK8 (inceleme 4): verilen kimliklerin önbellekteki adları (yalnız bellekte; istek atmaz). Önbelleğe başka bir yerin adı
 * girse de bu kimliklerin adları değişmedikçe aynı nesne döner: bağlı hesaplar (listedeki yerlerin pinleri) yeniden kurulmaz.
 */
export function useOnbellekAdlari(ids: readonly string[]): ReadonlyMap<string, string> {
  const surum = useAdOnbellegi();
  const anahtar = useMemo(
    () => JSON.stringify(ids.map((id) => [id, hafifOnbellek.oku(id)?.ad ?? null])),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- surum: önbellekteki ad değişince yeniden oku
    [ids, surum],
  );
  return useMemo(() => new Map((JSON.parse(anahtar) as [string, string | null][]).flatMap(([id, ad]) => (ad ? [[id, ad] as const] : []))), [anahtar]);
}

/** Ekranın gösterdiği alanlar → önbellek grupları. `puan`: puan ya da "şu an açık" gösteriliyor mu (KK3). */
export type HafifIhtiyac = { puan: boolean; saatler?: boolean; foto?: boolean };
function gruplar(i: HafifIhtiyac): AlanGrubu[] {
  const g: AlanGrubu[] = [];
  if (i.puan) g.push('puan');
  if (i.saatler) g.push('saat');
  if (i.foto) g.push('foto');
  return g;
}

/** Autocomplete yazım gecikmesi (PRD 3.2 KK1, 300 ms). #1140: `useOneriler` ve onun gecikmiş sorgusunu izleyen ekranlar
 * (Nereye, #1107 KK2) bu tek sabiti okur; süre yalnız burada değişir. */
export const ONERI_GECIKME_MS = 300;

export function useOneriler(anahtar: string, girdi: string, oturum: string, tur: 'cities' | 'lodging' | undefined, merkez?: Merkez, etkin = true) {
  const gecikmis = useGecikmeli(girdi.trim(), ONERI_GECIKME_MS);
  return useQuery({
    queryKey: [anahtar, gecikmis, oturum, merkez?.lat, merkez?.lng],
    enabled: etkin && gecikmis.length >= 2,
    staleTime: 5 * 60 * 1000,
    retry: birKezDene,
    // #1557 KK2: seçimin Details isteği oturumu kapatınca jeton yenilenir ve anahtar değişir. Yalnız jeton farkında (aynı metin,
    // aynı merkez) önceki öneriler yenisi gelene kadar ekranda kalır (liste bir an boşalmaz); metin ya da merkez değişince eski
    // liste taşınmaz, gösterge çıkar. Google istek sayısı değişmez.
    placeholderData: (onceki, oncekiSorgu) => {
      const k = oncekiSorgu?.queryKey;
      return k && k[1] === gecikmis && k[3] === merkez?.lat && k[4] === merkez?.lng ? onceki : undefined;
    },
    queryFn: () => otomatikTamamla({ girdi: gecikmis, oturum, tur, limit: 3, merkez }),
  });
}

/** PRD 3.2 KK1: şehir araması, ilk 3 sonuç; `ONERI_GECIKME_MS` debounce, 2 karakterden az arama yok. */
export function useSehirOnerileri(girdi: string, oturum: string) {
  return useOneriler('sehir-oneri', girdi, oturum, 'cities');
}

/** PRD 3.3 KK1: otel araması (lodging), seyahat şehri çevresine yanlı; link yapıştırıldığında kapalı. */
export function useOtelOnerileri(girdi: string, oturum: string, merkez: Merkez | undefined, etkin: boolean) {
  return useOneriler('otel-oneri', girdi, oturum, 'lodging', merkez, etkin);
}

/**
 * Nearby Search tip kümesi (Edge Function CIP_TIPLERI anahtarı). #69: Keşfet'te çip yok — karo istekleri `hepsi`
 * (gezilecek + müze + ibadet + park + manzara + yemek + kafe + alışveriş) ile; kategori filtresi seçiliyse o kategoriye özel
 * karo istekleri de atılır. `otel`: 3.3 otel adayları. Eski çipler (populer/yemek/sanat/manzara) kaldırıldı. #164: `turistik`
 * (gezilecek + müze + manzara tipleri) varsayılan Turistik grubunun ve sihirbazın "Görmen gerekenler" kümesidir; #178: ibadet
 * yerleri bu kümede yalnız turistik değerleri varsa gelir (sunucu süzgeci).
 */
export type OneriCipi =
  | 'otel'
  | 'hepsi'
  | 'turistik'
  | 'gezilecek'
  | 'muze'
  | 'ibadet'
  | 'yemek'
  | 'kafe'
  | 'park'
  | 'manzara'
  | 'alisveris'
  // #189 Ek 2: Keşfet şehir listesinde Turistik'in üç alt isteği.
  | 'turistik_muze'
  | 'turistik_tarihi'
  | 'turistik_manzara'
  // #400: sihirbazın "Görmen gerekenler" isteği (Turistik + doğa).
  | 'gormen';

/** Popülerlik puanı: puan × log10(yorum + 1); eşitlikte place_id (deterministik). */
export function oneriSirala<T extends { place_id: string; puan: number | null; puan_sayisi: number | null }>(yerler: T[]): T[] {
  const skor = (y: T) => (y.puan ?? 0) * Math.log10((y.puan_sayisi ?? 0) + 1);
  return [...yerler].sort((a, b) => skor(b) - skor(a) || a.place_id.localeCompare(b.place_id));
}

/**
 * #29: önizleme kartı — tek mekan, ilk fotoğrafla (fotoğraf başına fatura; yalnız kart açıkken). #172: ortak önbellekten;
 * ad ve tip zaten eldeyse yalnız fotoğraf istenir (Pro maskesi). `puan`: kart puanı bu cevaptan mı gösteriyor.
 */
export function useOnizleme(placeId: string | undefined, ihtiyac: { puan: boolean } = { puan: false }) {
  const gerek: AlanGrubu[] = ihtiyac.puan ? ['puan', 'foto'] : ['foto'];
  return useQuery({
    queryKey: ['onizleme', gerek.join('+'), placeId],
    enabled: !!placeId,
    staleTime: 24 * 60 * 60 * 1000,
    retry: birKezDene,
    queryFn: async () => (await hafifOnbellek.getirHepsi([placeId!], gerek))[placeId!] ?? null,
  });
}

/** #45: pin paneli — tek mekan, ilk fotoğraf + editoryal özet (pahalı SKU; yalnız panel açıkken, 24 sa). */
export function useMekanOzeti(placeId: string | undefined) {
  return useQuery({
    queryKey: ['mekan-ozeti', placeId],
    enabled: !!placeId,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: birKezDene,
    queryFn: async () => {
      const y = (await hafifYerler([placeId!], { foto: true, ozet: true }))[0] ?? null;
      // #172: aynı cevap ad, puan ve fotoğrafı da taşır — ortak önbelleğe yazılır (aynı kimlik ayrıca istenmez).
      // #1414 KK3: null (Google kimliği tanımıyor) da yazılır; kimlik oturum boyunca "bulunamadı" kümesine girer (#1390 KK2).
      hafifOnbellek.yaz([y], 'foto', [placeId!]);
      return y;
    },
  });
}

/** #31: Place Photo adı → URI (places-photo; istemci belleğinde 24 sa, sunucu tutmaz #321); yalnız görünür sayfa için çağrılır. */
export function usePlaceFoto(ad: string | undefined, genislik = 800) {
  return useQuery({
    queryKey: ['place-foto', ad, genislik],
    enabled: !!ad,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: birKezDene,
    queryFn: async () => (await cagir<{ uri: string | null }>('places-photo', { ad, genislik })).uri,
  });
}

/**
 * Liste ekranları için toplu hafif Details; istemci belleğinde 24 sa (PRD §7). #172: sorgu kümesi değişse de yalnız
 * önbellekte olmayan kimlikler istenir (KK1); `foto` ile fotoğraf aynı istekte gelir, ayrıca hafif istenmez (KK2); puan
 * göstermeyen ekran Pro maskeyle ister (KK3). Kayıt kimlikle anahtarlıdır.
 */
export function useHafifYerler(ids: string[], ihtiyac: HafifIhtiyac) {
  const sirali = [...new Set(ids)].sort();
  const gerek = gruplar(ihtiyac);
  return useQuery({
    queryKey: ['hafif-yerler', gerek.join('+') || 'temel', sirali],
    enabled: sirali.length > 0,
    // #61 §3: kimlik kümesi değişince (listeye ekleme) eski adlar yeni cevap gelene kadar kalır — etiketler yok olmaz.
    placeholderData: (onceki) => onceki,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: birKezDene,
    queryFn: () => hafifOnbellek.getirHepsi(sirali, gerek),
  });
}

export type TamYer = {
  place_id: string;
  ad: string;
  lat: number;
  lng: number;
  primary_type: string | null;
  puan: number | null;
  puan_sayisi: number | null;
  acik: boolean | null;
  kapanis: string | null;
  /** #80: kapalıysa bir sonraki açılış ("Kapalı · yarın 09:00"). */
  acilis: { gun: 'bugun' | 'yarin' | 'sonra'; saat: string } | null;
  saatler: string[];
  /** #80 KK7: bugünün saat aralığı ("08:00–22:00"); bilinmiyorsa null. */
  bugun: string | null;
  adres: string | null;
  /** #80 KK6 "Bilmen gerekenler". */
  ozet: string | null;
  foto_uri: string | null;
  /**
   * #31, #55: en fazla 10 fotoğraf (ad + Google atfı); URI'ler tembel (usePlaceFoto). #359 KK1: `yazar_uri` yazarın Google
   * sayfası (yalnız https); yalnız bellekte, cihaz önbelleğine yazılmaz (`tam-yer` kalıcı listede değil, PRD §7).
   */
  fotolar: { ad: string; yazar: string | null; yazar_uri?: string | null }[];
  google_maps_uri: string | null;
};

/** #80 KK10: tek Google yorumu; `yayin` ISO ("En yeni" sırası), `zaman` Google'ın göreli metni. */
export type Yorum = { yazar: string; puan: number | null; metin: string; zaman: string; yayin: string | null };
export type YorumOzeti = { place_id: string; puan: number | null; puan_sayisi: number | null; yorumlar: Yorum[] };

/** #80 panel Genel sekmesi: fotoğraflar, saatler, adres, özet — yorumsuz; istemci belleğinde 24 sa (sunucu tutmaz, #321). */
export function useTamYer(placeId: string | undefined, tz?: string) {
  return useQuery({
    queryKey: ['tam-yer', placeId, tz ?? null],
    enabled: !!placeId,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: birKezDene,
    queryFn: async () => (await cagir<{ yer: TamYer }>('places-full', { id: placeId, tz })).yer,
  });
}

/**
 * #316 KK2: arama seçimi. Autocomplete oturumunu panelin kullanacağı `places-full` isteği kapatır (ayrı hafif Details yok);
 * cevap panelin sorgusuna (`useTamYer`, aynı anahtar) ve ortak hafif önbelleğe yazılır, aynı yer için ikinci Details gitmez.
 */
export async function aramaSecimi(queryClient: QueryClient, placeId: string, oturum: string, tz?: string): Promise<HafifYer> {
  const { yer } = await cagir<{ yer: TamYer }>('places-full', { id: placeId, tz, sessionToken: oturum });
  queryClient.setQueryData(['tam-yer', placeId, tz ?? null], yer);
  const hafif: HafifYer = {
    place_id: yer.place_id,
    ad: yer.ad,
    lat: yer.lat,
    lng: yer.lng,
    primary_type: yer.primary_type,
    tz: null,
    puan: yer.puan,
    puan_sayisi: yer.puan_sayisi,
    acik: yer.acik,
    ulke_kodu: null,
  };
  hafifOnbellek.yaz([hafif], 'hafif', [placeId]);
  return hafif;
}

/** #80 KK8: yorumlar YALNIZ Yorumlar sekmesi açıkken istenir (`acik`); 24 sa bellek, DB'ye yazılmaz (PRD §7). */
/** #142 KK3: places-reviews günlük sınırı doldu — sekmede "Google'da aç". */
export class YorumSiniri extends Error {
  constructor() {
    super('yorum_siniri');
  }
}

/**
 * #80 KK8 / #142 KK3: yorumlar yalnız sekmeye dokununca istenir; aynı oturumda bellekte tutulur (ikinci açılışta istek yok),
 * diske ve DB'ye yazılmaz (PRD §7). #970 KK1: diğer Google sorguları gibi en çok 24 saat (sonsuz değil).
 * Sınır doluysa YorumSiniri (önbelleğe girmez; sonraki açılışta yeniden denenir).
 */
export function useYorumlar(placeId: string | undefined, acik: boolean) {
  return useQuery({
    queryKey: ['yorumlar', placeId],
    enabled: !!placeId && acik,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: (n, e) => !(e instanceof YorumSiniri) && birKezDene(n, e),
    queryFn: async () => {
      const cevap = await cagir<YorumOzeti | { sinir: true }>('places-reviews', { id: placeId });
      if ('sinir' in cevap && cevap.sinir) throw new YorumSiniri();
      return cevap as YorumOzeti;
    },
  });
}

/** Nearby Search (New) — tek çağrı; sunucu önbelleği yok (#321). Cevap yalnız istemci belleğinde tutulur (PRD §7). */
export async function yakinYerler(secenek: { cip: OneriCipi; merkez: Merkez; enFazla?: number }): Promise<HafifYer[]> {
  const cevap = await cagir<{ yerler: HafifYer[] }>('places-nearby', {
    merkez: { lat: secenek.merkez.lat, lng: secenek.merkez.lng },
    yaricapM: secenek.merkez.yaricapM ?? 3000,
    cip: secenek.cip,
    enFazla: secenek.enFazla,
  });
  // #172: Nearby cevabı ad, tip, konum, puan ve "şu an açık"ı taşır (hafif maskesiyle aynı alanlar, saat dilimi hariç) —
  // ortak önbelleğe yazılır; listeye eklenen öneri ya da çekmece fotoğrafı için bu alanlar yeniden istenmez.
  hafifOnbellek.yaz(cevap.yerler, 'hafif');
  return cevap.yerler;
}

/**
 * #189 Ek 2: Keşfet isteği. `sehir: true` şehir listesidir — yarıçapı sunucu ayardan seçer (varsayılan 8 km) ve cevapta döner;
 * değilse "Bu alanda ara" alanı (`merkez.yaricapM`). Sonuçlar ortak önbelleğe yazılır (yakinYerler gibi).
 */
export async function kesfetYerleri(secenek: { cip: OneriCipi; merkez: Merkez; sehir?: boolean }): Promise<{ yerler: HafifYer[]; yaricapM: number }> {
  const cevap = await cagir<{ yerler: HafifYer[]; yaricapM?: number }>('places-nearby', {
    merkez: { lat: secenek.merkez.lat, lng: secenek.merkez.lng },
    ...(secenek.sehir ? { sehir: true } : { yaricapM: secenek.merkez.yaricapM ?? 3000 }),
    cip: secenek.cip,
    enFazla: 20,
  });
  hafifOnbellek.yaz(cevap.yerler, 'hafif');
  return { yerler: cevap.yerler, yaricapM: cevap.yaricapM ?? secenek.merkez.yaricapM ?? 0 };
}

/**
 * #141/#142 → #172 KK8: yalnız fotoğraf gereken kartlar (adı DB'den gelen içerik kartları) — ortak önbellekten, eksik
 * kimlikler için Pro foto maskesi (12'lik parçalar). Kimlik → fotoğraf adresi (yoksa null).
 */
export function useYerFotolari(placeIds: string[]) {
  const sirali = [...new Set(placeIds)].sort();
  return useQuery({
    queryKey: ['yer-foto', sirali],
    enabled: sirali.length > 0,
    placeholderData: (onceki) => onceki,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: birKezDene,
    queryFn: async () => {
      const yerler = await hafifOnbellek.getirHepsi(sirali, ['foto']);
      return new Map(sirali.map((id) => [id, yerler[id]?.foto_uri ?? null] as const));
    },
  });
}

/**
 * #1020 KK7 · KK9 (Harita v38): "Yakındaki diğer yerler" — Yer ekle / sihirbaz listesinde önerilerimizin altındaki Google yerleri.
 * Yalnız ad, konum ve birincil tip gelir (en dar alan maskesi; Edge Function `places-nearby` `diger` isteği). Cevap yalnız bu
 * sorgunun belleğinde durur: ortak hafif önbelleğe ve cihaza yazılmaz (`kaliciOnbellek` izin listesinde değil), DB'ye yalnız
 * kullanıcı "Ekle"ye basınca mevcut ekleme yoluyla `place_id`, konum ve `primary_type` girer (PRD §7).
 */
export type { DigerYer };

/** Bölüm isteğinin alanı: bölge merkezi ve yarıçapı; `anahtar` aynı bölgeyi tanır (KK9: bölge + sekme başına tek çağrı). */
export type DigerAlani = { anahtar: string; merkez: { lat: number; lng: number }; yaricapM: number };

/**
 * KK6 (Ürün değişiklik isteği 2): bölgenin bir sekmesinin yerleri — sekme (`hepsi` ya da il kategorisi) kendi `istek` tipleriyle
 * çağrılır; sunucu cevabı aynı eşlemeyle süzer (`_shared/digerYerler.ts`). Bölge başına en çok bölümlü sekme sayısı kadar çağrı
 * (Hepsi, Yemek, Tatlı ve kahve, Tarih, Müze, Doğa, Çarşı: 7; Manzara ve Aktivite'de bölüm yok), yalnız açılan sekmeler; hepsi
 * aynı günlük `nearby` sınırında.
 */
export async function digerYerleri(alan: DigerAlani, sekme: string): Promise<DigerYer[]> {
  const cevap = await cagir<{ yerler: DigerYer[] }>('places-nearby', { merkez: { lat: alan.merkez.lat, lng: alan.merkez.lng }, yaricapM: alan.yaricapM, diger: sekme });
  return Array.isArray(cevap.yerler) ? cevap.yerler : [];
}

/** #1029 KK3: 4xx (Google'ın kesin hatası 422, geçersiz istek 400) yeniden denenmez; 429 kuralı `birKezDene`'de aynı. */
export const digerYenidenDene = (deneme: number, e: unknown) => {
  const durum = hataDurumu(e);
  return birKezDene(deneme, e) && !(durum !== undefined && durum >= 400 && durum < 500);
};

/**
 * KK6 · KK7 · KK9: bölüm bir bölge + sekmede görününce (`etkin`) bir kez istenir; ekran açıkken aynı bölge + sekme yeniden
 * istenmez — sekmeye geri dönülse de (`staleTime` sonsuz, odak / yeniden bağlanma yenilemez). Hata halindeki sorgu yeniden
 * kurulunca da denenmez (`retryOnMount: false`). 429 (günlük sınır) yeniden denenmez: bölüm "Şu an gösterilemiyor".
 */
export function useDigerYerler(alan: DigerAlani | null, sekme: string | null, etkin: boolean) {
  return useQuery({
    queryKey: ['diger-yerler', alan?.anahtar ?? null, sekme],
    enabled: etkin && !!alan && !!sekme,
    staleTime: Infinity,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    retryOnMount: false,
    retry: digerYenidenDene,
    queryFn: () => digerYerleri(alan!, sekme!),
  });
}
