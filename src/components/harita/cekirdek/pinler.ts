// #907 KK1 · KK2 · KK4: pinlerin TEK kaynağı. Ekranlar pin nesnesi yazmaz; bu üreticilerle katmanlarını kurar. Görünüm
// docs/05 (pin sistemi, gün renkleri #310) ve kanvas v24 (r38, Yer ekle) ile aynıdır; bu dosya yeni görsel eklemez.
import { KONUM_RENGI } from '@/components/harita/geo';
import type { HaritaPini, Konum } from '@/components/harita/tipler';
import { gunRengi, renk } from '@/theme';

export { oneriPinleri as yerPinleri, otelPini as yerOtelPini, pinErisimMetni, siraZ } from '@/features/yerler/haritaV24';

/** #42 KK5 / #65 (docs/05 §2): seçili güne ait olmayan durak ve otel pinleri bu opaklıkta (%45). */
export const SOLUK_PIN = 0.45;

/** Durak pininin isteğe bağlı alanları (verilmeyen alan pine hiç yazılmaz). */
type DurakEk = Partial<Pick<HaritaPini, 'etiket' | 'ad' | 'puan' | 'yorumSayisi' | 'secili' | 'opaklik' | 'tamam'>>;

/**
 * Gün durağı (docs/05 §2): gün renginde köşeli kare + sıra numarası (`etiket`); numarasız (`etiket` boş) ve soluk
 * (`opaklik: SOLUK_PIN`) = diğer gün noktası; `tamam` = gezildi (yeşil + tik); `secili` = Mandalina kare (sıradaki / seçili).
 */
export function durakPini(id: string, konum: Konum, gunIndex: number, ek: DurakEk = {}): HaritaPini {
  return { id, tur: 'durak', konum, renk: gunRengi(gunIndex), ...ek };
}

/** Otel (docs/05 §2): Gece yuvarlatılmış kare + beyaz ev. Seçili günün oteli değilse soluk. */
export function otelPini(id: string, konum: Konum, ek: Pick<HaritaPini, 'opaklik'> = {}): HaritaPini {
  return { id, tur: 'otel', konum, renk: renk.ana, ...ek };
}

/** Öneri (docs/05 §2, #532 "Yakında, bugüne ekle"): beyaz daire, lacivert kenar. */
export function oneriPini(id: string, konum: Konum): HaritaPini {
  return { id, tur: 'oneri', konum, renk: renk.zemin, kategoriRenk: renk.ana };
}

/**
 * #758 KK8 (Yer ekle, kanvas v24): gün dairesi — gün renginde 22 pt numaralı daire, önerilerin altında (%90 opak).
 * Ekran okuyucu metni ve başka üyenin eklediği yerin avatarı `ek` ile.
 */
export const GUN_DAIRESI_OPAKLIK = 0.9;
export function gunDairesiPini(id: string, konum: Konum, gunIndex: number, sira: number, ek: Pick<HaritaPini, 'erisim' | 'arkadas'> = {}): HaritaPini {
  return { id, konum, renk: gunRengi(gunIndex), tur: 'gun', etiket: String(sira), opaklik: GUN_DAIRESI_OPAKLIK, ...ek };
}

/** #835 (v24): listedeki yer — isimli hap ya da daire + turuncu tik rozeti, numarasız. Başka üye eklediyse avatar. */
export function listedekiYerPini(id: string, konum: Konum, ad: string, bicim: 'daire' | 'hap', erisim: string, arkadas?: HaritaPini['arkadas']): HaritaPini {
  return { id, konum, renk: renk.ana, tur: bicim, hapRozet: 'tik', hapMetin: ad, erisim, arkadas };
}

/** #758 KK11 (v24): arama sonucu (listede ya da düzende değilse) — rozetsiz isimli hap. */
export function aramaSonucuPini(id: string, konum: Konum, ad: string): HaritaPini {
  return { id, konum, renk: renk.ana, tur: 'hap', hapMetin: ad, erisim: ad };
}

/** Kullanıcının konumu (#310 KK4): Gece nokta + hale. Rengi sabit (`KONUM_RENGI`). */
export function konumPini(id: string, konum: Konum): HaritaPini {
  return { id, tur: 'konum', konum, renk: KONUM_RENGI };
}

// ---------------------------------------------------------------- KK4 pin türü sınırı

/**
 * KK4: ekranda kullanıcının ayırt ettiği pin türleri — gün durağı (kare / gün dairesi), yer (öneri, v24 numaralı daire ve hap,
 * aday, küme), otel (ev) ve konum. Bacak süre hapı (`etiket`) çizginin parçasıdır, pin türü sayılmaz.
 */
export type PinTuru = 'durak' | 'yer' | 'otel' | 'konum';

export const EN_COK_PIN_TURU = 3;

export function pinTuru(p: HaritaPini): PinTuru | null {
  switch (p.tur) {
    case 'etiket':
      return null;
    case 'durak':
    case 'gun':
      return 'durak';
    case 'otel':
      return 'otel';
    case 'konum':
      return 'konum';
    default:
      return p.hapRozet === 'ev' ? 'otel' : 'yer';
  }
}

/** Pinlerde geçen türler (ilk görülme sırasıyla). */
export function pinTurleri(pinler: readonly HaritaPini[]): PinTuru[] {
  const turler: PinTuru[] = [];
  for (const p of pinler) {
    const t = pinTuru(p);
    if (t && !turler.includes(t)) turler.push(t);
  }
  return turler;
}

/** Sınır aşılırsa korunma sırası: önce günün durakları, sonra konum, otel, yer. */
export const PIN_TURU_ONCELIGI: readonly PinTuru[] = ['durak', 'konum', 'otel', 'yer'];

/**
 * KK4: bir ekranda aynı anda en çok üç pin türü. Fazlası varsa öncelikte sonda kalan tür(ler) çizilmez; seçili pin her
 * durumda kalır. Sınır içindeyse aynı dizi döner (yeniden çizim yok).
 */
export function pinTurunuSinirla(pinler: HaritaPini[], seciliId: string | null = null, oncelik: readonly PinTuru[] = PIN_TURU_ONCELIGI): HaritaPini[] {
  const turler = pinTurleri(pinler);
  if (turler.length <= EN_COK_PIN_TURU) return pinler;
  const kalan = new Set(oncelik.filter((t) => turler.includes(t)).slice(0, EN_COK_PIN_TURU));
  return pinler.filter((p) => {
    const t = pinTuru(p);
    return t === null || kalan.has(t) || p.id === seciliId || !!p.secili;
  });
}
