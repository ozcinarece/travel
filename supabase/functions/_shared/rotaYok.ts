// #926 KK1: route-legs önbellek kararı ve negatif önbelleği. Google bir bacak için yürüyüş rotası döndürmezse (`rotaBacagi` →
// null) bacak walk_cache'te "rota yok" diye işaretlenir (`rota_yok_at`, RPC `walk_cache_rota_yok`) ve ROTA_YOK_GUN boyunca
// Google'a yeniden sorulmaz; istemcide çizgi tahmini kalır. Saklanan yalnız bacak anahtarı ve bayrak (PRD §7); var olan satırın
// seconds / meters / fetched_at'i korunur. Saf yardımcılar burada (Jest de sınar); akış route-legs'te.
// #1025 KK5: bayrak yalnız yürüyüşü kapatır; araba seçili bacakta araba yolu yine alınır (`rotaYokArabaSorulacak`).
// #1046 KK1: gerçek yolun (polyline, drive_*) yaşı `yol_fetched_at`; `fetched_at` yalnız seconds / meters'ın yaşıdır (route-matrix
// onu tazeler, yola dokunmaz). Damgasız yol (#1046 öncesi satır) eski sayılır: yeniden sorulur, gece temizliği boşaltır.

/** Gerçek yol (polyline) önbelleğinin ömrü (gün; Google Routes koşulu). */
export const ONBELLEK_GUN = 30;
/** "Rota yok" bayrağının ömrü (gün); sonra bacak Google'a yeniden sorulur. */
export const ROTA_YOK_GUN = 7;
const GUN_MS = 86_400_000;

export type OnbellekSatiri = {
  from_key: string;
  to_key: string;
  seconds: number;
  meters: number;
  mode: string | null;
  polyline: string | null;
  drive_seconds: number | null;
  drive_meters: number | null;
  drive_polyline: string | null;
  fetched_at: string;
  /** #1046: polyline / drive_* ne zaman Google'dan geldi (null = bilinmiyor, eski sayılır). */
  yol_fetched_at: string | null;
  rota_yok_at: string | null;
};

const yeniMi = (zaman: string | null | undefined, simdi: number, gun: number) => {
  const t = zaman ? Date.parse(zaman) : NaN;
  return Number.isFinite(t) && simdi - t < gun * GUN_MS;
};

/**
 * walk_cache okuması için PostgREST `or` süzgeci: ≤ 30 günlük gerçek yol ya da ≤ 7 günlük "rota yok" bayrağı. Kesin karar
 * `sorulacaklar`da.
 */
export function onbellekSuzgeci(simdi: number): string {
  const yol = new Date(simdi - ONBELLEK_GUN * GUN_MS).toISOString();
  const bayrak = new Date(simdi - ROTA_YOK_GUN * GUN_MS).toISOString();
  return `and(polyline.not.is.null,yol_fetched_at.gte."${yol}"),rota_yok_at.gte."${bayrak}"`;
}

/**
 * İstenen bacaklar (`from>to`) + walk_cache satırları → bilinen gerçek yollar, "rota yok" bacakları ve yürüyüşü Google'a
 * sorulacak bacaklar. Taze gerçek yol bayrağa üstündür (ör. "Seyahatime al" sonradan yol getirdiyse).
 */
export function sorulacaklar<S extends OnbellekSatiri>(
  ciftler: string[],
  satirlar: S[],
  simdi: number,
): { bilinen: Map<string, S>; rotaYok: Set<string>; rotaYokSatirlari: Map<string, S>; sor: string[] } {
  const bilinen = new Map<string, S>();
  const bayrakli = new Map<string, S>();
  for (const s of satirlar) {
    const cift = `${s.from_key}>${s.to_key}`;
    if (s.polyline && yeniMi(s.yol_fetched_at, simdi, ONBELLEK_GUN)) bilinen.set(cift, s);
    else if (yeniMi(s.rota_yok_at, simdi, ROTA_YOK_GUN)) bayrakli.set(cift, s);
  }
  const rotaYokSatirlari = new Map([...bayrakli].filter(([c]) => !bilinen.has(c)));
  const rotaYok = new Set(rotaYokSatirlari.keys());
  const sor = ciftler.filter((c, i) => ciftler.indexOf(c) === i && !bilinen.has(c) && !rotaYok.has(c));
  return { bilinen, rotaYok, rotaYokSatirlari, sor };
}

/**
 * #1025 KK5: "rota yok" bayrağı yalnız yürüyüş isteğini kapatır. Araba seçili (`bacak_modlari`) bayraklı bacakta araba yolu
 * bayraktan bağımsız alınır; bayraklı satırın `drive_*` sütunları o yolun önbelleğidir (bayrakla yaşar: bayrak tazelenince ya
 * da gece temizliğinde 7 günü geçince boşalır). Önbellekte araba yolu varsa Google'a gidilmez.
 */
export function rotaYokArabaSorulacak(satir: Pick<OnbellekSatiri, 'drive_polyline'> | undefined, arabaSecili: boolean): boolean {
  return arabaSecili && !satir?.drive_polyline;
}

/** `walk_cache_rota_yok` RPC argümanı: yalnız anahtarlar. */
export function rotaYokArgumani(ciftler: string[]): { from_key: string; to_key: string }[] {
  return ciftler.map((c) => {
    const i = c.indexOf('>');
    return { from_key: c.slice(0, i), to_key: c.slice(i + 1) };
  });
}

/**
 * #1321: kuş uçuşu bu mesafeyi (m) aşan bacağın yürüyüşü kesin 40 dk'yı aşar — yürüme yolu kuş uçuşundan kısa olamaz; 5 km
 * 6 km/sa'te bile 50 dk. Böyle bir bacağın araba yolu zaten istenecektir (`TAKSI_ESIGI_SN`); yürüyüşün cevabı beklenmeden
 * onunla aynı anda istenir. Google'a giden istek sayısı değişmez, bekleme bir tur kısalır.
 */
export const KESIN_ARABA_KUS_UCUSU_M = 5000;

/** İki nokta arası kuş uçuşu (m, haversine). */
export function kusUcusuM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = (x: number) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat);
  const dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** #1321: yürüyüşü kesin 40 dk'nın üstünde olan (araba yolu kesin gerekecek) bacak. */
export function arabaKesin(a: { lat: number; lng: number }, b: { lat: number; lng: number }): boolean {
  return kusUcusuM(a, b) > KESIN_ARABA_KUS_UCUSU_M;
}

/** route-legs PRD §5.1 (#33): bu süreyi aşan yürüyüş bacağının araba yolu da alınır. */
export const TAKSI_ESIGI_SN = 40 * 60;

export type PlanBacagi = { cift: string; from: { lat: number; lng: number }; to: { lat: number; lng: number } };

export type RotaIstekPlani = {
  /** #246 KK2: önceden, tek seferde sayılan Google isteği (eksik yürüyüş + gerekeceği belli araba yolu). */
  onceden: number;
  /** #1321: yürüyüşle aynı anda istenecek, AYRICA sayılacak araba yolları (yürüyüşü kuş uçuşuyla kesin 40 dk üstü). */
  kesinAraba: string[];
  /** Araba yolu `onceden` içinde sayıldı (istendi ya da seçili). */
  onceSayildi: (cift: string) => boolean;
};

/**
 * route-legs istek planı (saf; Jest sınar). Hangi istek önceden sayılır, hangi araba yolu yürüyüşle aynı anda istenir:
 * - rota yok bacak: yalnız araba seçili ve araba yolu önbellekte yoksa 1 (#1025 KK5);
 * - bilinmeyen bacak: yürüyüş 1, araba istendi ya da seçiliyse +1 (yürüyüşle aynı anda);
 * - bilinen bacak: araba gerekip önbellekte yoksa 1;
 * - #1321: bilinmeyen, araba yolu önceden sayılmamış ve `arabaKesin` bacak `kesinAraba`ya girer (ayrı sayılır; sığarsa
 *   yürüyüşle aynı anda, sığmazsa eskisi gibi yürüyüşten sonra).
 */
export function rotaIstekPlani<S extends OnbellekSatiri>(
  bacaklar: PlanBacagi[],
  o: { bilinen: Map<string, S>; rotaYokSatirlari: Map<string, S>; arabaSecili: Set<string>; aracIstendi: boolean },
): RotaIstekPlani {
  const onceSayildi = (cift: string) => o.aracIstendi || o.arabaSecili.has(cift);
  let onceden = 0;
  const kesinAraba: string[] = [];
  for (const b of bacaklar) {
    if (o.rotaYokSatirlari.has(b.cift)) {
      if (rotaYokArabaSorulacak(o.rotaYokSatirlari.get(b.cift), o.arabaSecili.has(b.cift))) onceden += 1;
      continue;
    }
    const s = o.bilinen.get(b.cift);
    if (!s) {
      onceden += 1 + (onceSayildi(b.cift) ? 1 : 0);
      if (!onceSayildi(b.cift) && arabaKesin(b.from, b.to)) kesinAraba.push(b.cift);
    } else if ((s.seconds > TAKSI_ESIGI_SN || onceSayildi(b.cift)) && !s.drive_polyline) onceden += 1;
  }
  return { onceden, kesinAraba, onceSayildi };
}

/** #1321: bu bacağın araba yolu yürüyüşle aynı anda istenir mi (`paralel`: `kesinAraba` sayımı sığdı). */
export function arabaHemenMi(plan: RotaIstekPlani, cift: string, paralel: boolean): boolean {
  return plan.onceSayildi(cift) || (paralel && plan.kesinAraba.includes(cift));
}

export type YolParcasi = { seconds: number; meters: number; polyline: string };
export type YeniYolSatiri = {
  from_key: string;
  to_key: string;
  seconds: number;
  meters: number;
  mode: 'WALK' | 'DRIVE';
  polyline: string;
  drive_seconds: number | null;
  drive_meters: number | null;
  drive_polyline: string | null;
};

/**
 * Google'dan yeni gelen yürüyüşün walk_cache satırı (saf; Jest sınar). `mode` otomatik öneridir: 40 dk üstü araba.
 * #1330 KK1: yürüyüşle aynı anda alınan araba yolu (`arac`) yürüyüş 40 dk'nın altında dönse de satıra yazılır — istek zaten
 * sayıldı ve ücretlendi; bacakta sonra araba seçilirse Google'a yeniden gidilmez. `arac` yoksa (istenmedi ya da yol yok) drive_* boş.
 */
export function yeniYuruyusSatiri(from_key: string, to_key: string, yuruyus: YolParcasi, arac: YolParcasi | null | undefined): YeniYolSatiri {
  return {
    from_key,
    to_key,
    seconds: yuruyus.seconds,
    meters: yuruyus.meters,
    mode: yuruyus.seconds > TAKSI_ESIGI_SN ? 'DRIVE' : 'WALK',
    polyline: yuruyus.polyline,
    drive_seconds: arac ? arac.seconds : null,
    drive_meters: arac ? arac.meters : null,
    drive_polyline: arac ? arac.polyline : null,
  };
}

/** Bir bacağın yolunu Google'a soran işlev (route-legs'te `rotaBacagi(from, to, mod)`; Jest'te sahte). */
export type YolIste = (mod: 'WALK' | 'DRIVE') => Promise<YolParcasi | null>;

/**
 * #1348 KK1: önbellekte olmayan bacağın yürüyüşü (route-legs akışı; Google çağrısı `iste` ile verilir, Jest sınar).
 * - #1321: `arabaHemen` ise araba yolu yürüyüşle aynı anda istenir.
 * - #1330 KK1: aynı anda gelen araba yolu yürüyüş ≤ 40 dk olsa da satıra yazılır (`yeniYuruyusSatiri`); ikinci araba isteği yok.
 * - Araba yolu aynı anda istenmediyse ve gerekiyorsa (`aracGerekli`) yürüyüşten sonra, `arabaSayildi` (önceden sayıldı ya da
 *   günlük sınıra sığdı) ise istenir.
 * Yürüyüş yolu yoksa `satir: null` döner; aynı anda istenen araba yolu (`arac`; `undefined` = istenmedi) "rota yok" akışına kalır.
 */
export async function yeniBacakYolu(o: {
  from_key: string;
  to_key: string;
  iste: YolIste;
  arabaHemen: boolean;
  aracGerekli: (yuruyusSn: number) => boolean;
  arabaSayildi: () => Promise<boolean>;
}): Promise<{ satir: YeniYolSatiri } | { satir: null; arac: YolParcasi | null | undefined }> {
  const [yuruyus, arac] = await Promise.all([o.iste('WALK'), o.arabaHemen ? o.iste('DRIVE') : Promise.resolve(undefined)]);
  if (!yuruyus) return { satir: null, arac };
  const satir = yeniYuruyusSatiri(o.from_key, o.to_key, yuruyus, arac);
  // Araba yolu aynı anda istendiyse (gelse de gelmese de) yeniden istenmez.
  if (arac !== undefined || satir.drive_polyline || !o.aracGerekli(satir.seconds)) return { satir };
  const sonra = (await o.arabaSayildi()) ? await o.iste('DRIVE') : null;
  return { satir: sonra ? { ...satir, drive_seconds: sonra.seconds, drive_meters: sonra.meters, drive_polyline: sonra.polyline } : satir };
}
