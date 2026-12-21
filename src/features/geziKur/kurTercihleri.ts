// #1573 Kur v52 P3 (UX önerileri kanvası r55 `Kur_v52_Soru1`, `Kur_v52_SoruTempo`, `Kur_v52_Soru2`, `Kur_v52_Soru3`; not
// `nKur52`; tempo ve mola: #1573 Ürün yorumu, 20 Aralık): "Planımı Tripmate hazırlasın" yolunun dört sorusu — saf kurallar,
// ilgi alanı verisi ve cevapların seyahate kaydı.
//
// Veri: ilgi alanları `il_ilgi_alanlari_oku(p_il)` RPC'sinden (#1574 B1; yayındaki ilin açık ve onaylı ilgi alanları, öneri ya
// da aday yerleriyle). Kendi tablomuz; Google'a istek yok. RPC henüz yoksa (B1 birleşmeden) ya da düşerse liste boş (soru boş
// haliyle açılır, plan önerilerden kurulur). Cevaplar `trips.kur_tercihleri`'ne (gezi yaratıcı #1570 okur).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { IlYeri } from '@/features/icerik/ilOnerileri';
import type { IlKategori } from '@/features/yonetim/ilOneri';
import { supabase } from '@/lib/supabase';

export type Tempo = 'sakin' | 'dengeli' | 'yogun';
export const TEMPOLAR: readonly Tempo[] = ['sakin', 'dengeli', 'yogun'];
export const VARSAYILAN_TEMPO: Tempo = 'dengeli';

export type Mola = 'kahve' | 'tatli' | 'cay_bahcesi' | 'uzun_kahvalti';
export const MOLALAR: readonly Mola[] = ['kahve', 'tatli', 'cay_bahcesi', 'uzun_kahvalti'];
export const VARSAYILAN_MOLALAR: readonly Mola[] = ['kahve', 'cay_bahcesi'];

/** KK3: kanvas `Kur_v52_Soru3` sırası. */
export const OTEL_ETIKETLERI = ['butce_dostu', 'luks', 'kahvalti_dahil', 'sehir_merkezi', 'gol_manzarali', 'aileye_uygun', 'otoparkli', 'butik'] as const;
export type OtelEtiketi = (typeof OTEL_ETIKETLERI)[number];

/** "Göl" geçen ilgi alanı adı (Türkçe küçük harfle; "Göller", "Sapanca Gölü", "GÖL KIYISI"). */
export function golIlgiAlaniVar(alanlar: readonly { ad: string }[]): boolean {
  return alanlar.some((a) => a.ad.normalize('NFC').toLocaleLowerCase('tr').includes('göl'));
}

/** #1573 Ürün kararı: "Göl manzaralı" yalnız ilin bir göl ilgi alanı varsa görünür; diğer etiketler her ilde. */
export function otelEtiketleri(alanlar: readonly { ad: string }[]): OtelEtiketi[] {
  const gol = golIlgiAlaniVar(alanlar);
  return OTEL_ETIKETLERI.filter((x) => x !== 'gol_manzarali' || gol);
}

/** KK3 "nerede kalınacak": ilin merkezi ya da "Otelim var" (sabit seçenekler). */
export type SabitUs = 'merkez' | 'otelim_var';
export const USLER: readonly SabitUs[] = ['merkez', 'otelim_var'];
/** Sabit seçenek ya da ilin önerdiği üssün kimliği (BO plan kuralı `otel_ussu`, `il_plan_kurallari.id`; gezi yaratıcı #1570 okur). */
export type Us = SabitUs | (string & {});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const usGecerli = (x: unknown): x is Us => typeof x === 'string' && ((USLER as readonly string[]).includes(x) || UUID.test(x));

/** Kanvas `Kur_v52_Soru3` ilk satırı ("Tatvan" / "Nemrut ve göl kıyısına yakın · önerimiz"): ilin önerdiği üs. */
export type OnerilenUs = { id: string; ad: string; aciklama: string | null };

const metinAl = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x.trim() : null);

/**
 * `il_otel_usleri_oku` dönüşü ([{id, metin, ayrinti}], sırayla) → üs satırları. `ayrinti.ilce` varsa ad odur, açıklama
 * `ayrinti.aciklama` ya da `metin`; yoksa ad `metin`, açıklama `ayrinti.aciklama`. Bozuk satır ve yinelenen kimlik düşer.
 */
export function onerilenUsler(v: unknown): OnerilenUs[] {
  if (!Array.isArray(v)) return [];
  const gorulen = new Set<string>();
  return v.flatMap((k): OnerilenUs[] => {
    if (!k || typeof k !== 'object' || typeof k.id !== 'string' || !UUID.test(k.id) || gorulen.has(k.id)) return [];
    const metin = metinAl(k.metin);
    const ayrinti = k.ayrinti && typeof k.ayrinti === 'object' && !Array.isArray(k.ayrinti) ? (k.ayrinti as Record<string, unknown>) : {};
    const ilce = metinAl(ayrinti.ilce);
    const aciklama = metinAl(ayrinti.aciklama);
    const ad = ilce ?? metin;
    if (!ad) return [];
    gorulen.add(k.id);
    return [{ id: k.id, ad, aciklama: ilce ? (aciklama ?? (metin !== ilce ? metin : null)) : aciklama }];
  });
}

/** İlin önerdiği üsler (`ilSlug` = `sehirler.slug`). Hata ya da RPC yoksa (#1589 birleşmeden) veri yok, ekran boş listeyle: yalnız merkez ve "Otelim var". */
export function useOnerilenUsler(ilSlug: string | null | undefined) {
  return useQuery({
    queryKey: ['il-otel-usleri', ilSlug],
    enabled: !!ilSlug,
    staleTime: 60 * 60 * 1000,
    retry: false,
    queryFn: async (): Promise<OnerilenUs[]> => {
      // Hata başarı diye önbelleğe girmesin (geçici ağ hatası öneriyi bir saat gizlemesin); ekran `data ?? []` ile boş liste görür.
      const { data, error } = await supabase.rpc('il_otel_usleri_oku', { p_il: ilSlug });
      if (error) throw error;
      return onerilenUsler(data);
    },
  });
}

/**
 * Ekranda seçili görünen (ve kaydedilen) üs. Kullanıcı seçmediyse ilin ilk önerdiği üs (kanvasta seçili "önerimiz"), öneri
 * yoksa merkez. Seçtiği önerilen üs listede artık yoksa merkez.
 */
export function gorunenUs(us: Us, secildi: boolean, usler: readonly OnerilenUs[]): Us {
  if (!secildi) return usler[0]?.id ?? 'merkez';
  if ((USLER as readonly string[]).includes(us) || usler.some((u) => u.id === us)) return us;
  return 'merkez';
}

/** `trips.kur_tercihleri` (migration 20270209100000). */
export type KurTercihleri = {
  il: string;
  ilgi_alanlari: string[];
  tempo: Tempo;
  molalar: Mola[];
  otel: OtelEtiketi[];
  us: Us;
};

export function varsayilanTercihler(il: string): KurTercihleri {
  return { il, ilgi_alanlari: [], tempo: VARSAYILAN_TEMPO, molalar: [...VARSAYILAN_MOLALAR], otel: [], us: 'merkez' };
}

const dizi = <T extends string>(x: unknown, izinli: readonly T[]): T[] =>
  Array.isArray(x) ? [...new Set(x.filter((v): v is T => typeof v === 'string' && (izinli as readonly string[]).includes(v)))] : [];

/** Kayıttan okunan değer → geçerli tercihler (bilinmeyen anahtar düşer; boş ya da bozuksa `null`). Yeniden açınca aynı gelir. */
export function tercihleriOku(v: unknown): KurTercihleri | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.il !== 'string' || !o.il) return null;
  return {
    il: o.il,
    ilgi_alanlari: Array.isArray(o.ilgi_alanlari) ? [...new Set(o.ilgi_alanlari.filter((x): x is string => typeof x === 'string' && x.length > 0))] : [],
    tempo: (TEMPOLAR as readonly unknown[]).includes(o.tempo) ? (o.tempo as Tempo) : VARSAYILAN_TEMPO,
    molalar: dizi(o.molalar, MOLALAR),
    otel: dizi(o.otel, OTEL_ETIKETLERI),
    us: usGecerli(o.us) ? o.us : 'merkez',
  };
}

/** Çoklu seçimde dokunuş: varsa çıkar, yoksa ekle (sıra korunur). */
export function degistir<T>(liste: readonly T[], x: T): T[] {
  return liste.includes(x) ? liste.filter((y) => y !== x) : [...liste, x];
}

// ---------------------------------------------------------------- ilgi alanları (Soru 1)

export type Oncelik = 'mutlaka' | 'tercihen' | 'yer_kalirsa';

export type IlgiYeri = {
  oneri_id: string;
  ad: string;
  kategori: IlKategori | null;
  ilce: string | null;
  oncelik: Oncelik;
  osm?: string | null;
  place_id: string | null;
  primary_type: string | null;
  lat: number | null;
  lng: number | null;
};

export type IlgiAlani = { id: string; ad: string; aciklama: string | null; yerler: IlgiYeri[] };

/** KK1: 2'den az yeri olan ilgi alanı çıkmaz. */
export const ILGI_EN_AZ_YER = 2;

/** RPC dönüşü → Soru 1 seçenekleri (sıra korunur; 2'den az yeri olan ve bozuk satır düşer). */
export function ilgiSecenekleri(v: unknown): IlgiAlani[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((a): IlgiAlani[] => {
    if (!a || typeof a !== 'object' || typeof a.id !== 'string' || typeof a.ad !== 'string' || !a.ad.trim()) return [];
    const yerler: IlgiYeri[] = Array.isArray(a.yerler)
      ? a.yerler.filter((y: unknown): y is IlgiYeri => !!y && typeof y === 'object' && typeof (y as IlgiYeri).oneri_id === 'string' && typeof (y as IlgiYeri).ad === 'string')
      : [];
    if (yerler.length < ILGI_EN_AZ_YER) return [];
    const aciklama = typeof a.aciklama === 'string' && a.aciklama.trim() ? a.aciklama.trim() : null;
    return [{ id: a.id, ad: a.ad.trim(), aciklama, yerler }];
  });
}

/** İlin ilgi alanları (`ilSlug` = `sehirler.slug`). Hata ya da RPC yoksa boş liste (soru boş haliyle açılır). */
export function useIlgiAlanlari(ilSlug: string | null | undefined) {
  return useQuery({
    queryKey: ['il-ilgi-alanlari', ilSlug],
    enabled: !!ilSlug,
    staleTime: 60 * 60 * 1000,
    retry: false,
    queryFn: async (): Promise<IlgiAlani[]> => {
      const { data, error } = await supabase.rpc('il_ilgi_alanlari_oku', { p_il: ilSlug });
      if (error) return [];
      return ilgiSecenekleri(data);
    },
  });
}

/** Seçenek ikonu (kanvastaki ikonlardan; kar tanesi kategoriden çıkarılamaz, ilgi alanı verisinde ikon alanı gelince): ilgi alanının yerlerinde en sık geçen kategoriye göre. */
export type IlgiIkonu = 'harita' | 'yaprak' | 'yildiz' | 'yemek' | 'dag';
const KATEGORI_IKONU: Record<IlKategori, IlgiIkonu> = {
  tarih: 'harita',
  muze: 'harita',
  doga: 'yaprak',
  manzara: 'yaprak',
  yemek: 'yemek',
  tatli_kahve: 'yemek',
  aktivite: 'dag',
  carsi: 'yildiz',
};
export function ilgiIkonu(a: IlgiAlani): IlgiIkonu {
  const sayac = new Map<IlgiIkonu, number>();
  for (const y of a.yerler) {
    const i = y.kategori ? KATEGORI_IKONU[y.kategori] : undefined;
    if (i) sayac.set(i, (sayac.get(i) ?? 0) + 1);
  }
  let en: IlgiIkonu = 'yildiz';
  let n = 0;
  for (const [i, k] of sayac) if (k > n) [en, n] = [i, k];
  return en;
}

/** KK4: "Planımı hazırla" (gezi yaratıcı #1570 gelene kadar) seçilen ilgi alanlarının "Mutlaka" yerleri; aynı yer bir kez. */
export function mutlakaYerleri(alanlar: readonly IlgiAlani[], secilen: readonly string[]): IlgiYeri[] {
  const gorulen = new Set<string>();
  const sonuc: IlgiYeri[] = [];
  for (const a of alanlar) {
    if (!secilen.includes(a.id)) continue;
    for (const y of a.yerler) {
      if (y.oncelik !== 'mutlaka' || gorulen.has(y.oneri_id)) continue;
      gorulen.add(y.oneri_id);
      sonuc.push(y);
    }
  }
  return sonuc;
}

/** İlgi yeri → il listesi satırı (listeye ekleme `ilYeriEklemeMekani` ile aynı yol). */
export function ilgiYeriIlYeri(y: IlgiYeri, sira: number): IlYeri {
  return {
    id: y.oneri_id,
    sira,
    ad: y.ad,
    kategori: (y.kategori ?? 'tarih') as IlYeri['kategori'],
    ilce: y.ilce,
    merkeze_km: null,
    neden: null,
    place_id: y.place_id,
    primary_type: y.primary_type,
    lat: y.lat,
    lng: y.lng,
  };
}

// ---------------------------------------------------------------- tempo ve örnek gün

/** Ürün yorumu: sakin 3–4, dengeli 5–6, yoğun 7+ yer. Örnek günde alt sınır çizilir. */
const TEMPO_KURALI: Record<Tempo, { yer: number; baslangic: number; ziyaret: number; mola: number }> = {
  sakin: { yer: 3, baslangic: 10 * 60, ziyaret: 120, mola: 60 },
  dengeli: { yer: 5, baslangic: 9 * 60 + 30, ziyaret: 90, mola: 45 },
  yogun: { yer: 7, baslangic: 8 * 60 + 30, ziyaret: 60, mola: 30 },
};

export type OrnekGunOgesi = { saat: string; tur: 'yer'; ad: string } | { saat: string; tur: 'mola'; mola: Mola };

const saatMetni = (dk: number) => `${String(Math.floor(dk / 60) % 24).padStart(2, '0')}:${String(dk % 60).padStart(2, '0')}`;

/**
 * Örnek gün kutusu: ilin önerilerinden (seçilen ilgi alanları; seçim yoksa hepsi) "Mutlaka" önce, sırayla tempo kadar yer;
 * molalar araya eşit aralıkla (uzun kahvaltı günün başında). Metin koda gömülmez: yer adları ilin verisinden, mola adları
 * `tr.json`'dan. İl verisi yoksa boş (kutu gizlenir).
 */
export function ornekGun(alanlar: readonly IlgiAlani[], secilen: readonly string[], tempo: Tempo, molalar: readonly Mola[]): OrnekGunOgesi[] {
  const kaynak = secilen.length ? alanlar.filter((a) => secilen.includes(a.id)) : alanlar;
  const sira: Record<Oncelik, number> = { mutlaka: 0, tercihen: 1, yer_kalirsa: 2 };
  const gorulen = new Set<string>();
  const yerler = kaynak
    .flatMap((a) => a.yerler)
    // Kararlı sıralama: aynı öncelikte ilgi alanı ve yer sırası korunur.
    .sort((a, b) => sira[a.oncelik] - sira[b.oncelik])
    .filter((y) => !gorulen.has(y.oneri_id) && !!gorulen.add(y.oneri_id));
  const k = TEMPO_KURALI[tempo];
  const secilenYer = yerler.slice(0, k.yer);
  if (!secilenYer.length) return [];
  const gunIci = MOLALAR.filter((m) => m !== 'uzun_kahvalti' && molalar.includes(m));
  // i. mola (1'den) kaçıncı yerden sonra: yer sayısını eşit böler; en az 1, en çok yer sayısı.
  const molaYeri = gunIci.map((m, i) => ({ m, sonra: Math.min(secilenYer.length, Math.max(1, Math.round(((i + 1) * secilenYer.length) / (gunIci.length + 1)))) }));
  const sonuc: OrnekGunOgesi[] = [];
  let dk = k.baslangic;
  if (molalar.includes('uzun_kahvalti')) {
    sonuc.push({ saat: saatMetni(dk), tur: 'mola', mola: 'uzun_kahvalti' });
    dk += 60;
  }
  secilenYer.forEach((y, i) => {
    sonuc.push({ saat: saatMetni(dk), tur: 'yer', ad: y.ad });
    dk += k.ziyaret;
    for (const x of molaYeri.filter((x) => x.sonra === i + 1)) {
      sonuc.push({ saat: saatMetni(dk), tur: 'mola', mola: x.m });
      dk += k.mola;
    }
  });
  return sonuc;
}

// ---------------------------------------------------------------- kayıt

/** KK4 · ek KK: cevaplar seyahate yazılır (`trips.kur_tercihleri`, üye yazar). */
export function useKurTercihleriKaydet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ seyahatId, tercih }: { seyahatId: string; tercih: KurTercihleri }) => {
      const { error } = await supabase.from('trips').update({ kur_tercihleri: tercih }).eq('id', seyahatId);
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ['seyahat', v.seyahatId] });
    },
  });
}

