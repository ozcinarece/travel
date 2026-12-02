// #920 (UX önerileri kanvası r44 "Harita v33 · ONAYLI": `Harita_v33_Buyuk`, `Harita_v33_Yarim`, `Harita_v33_Secili`, not
// `nHarita33`): tam ekran harita + üç yükseklikli alt sayfanın saf kuralları — yükseklikler, bırakınca hangi yüksekliğe
// oturulacağı (en yakın / fırlatma), başlığa dokunma, Android geri tuşu, klavye, ekran okuyucu metni, sayfa başlığı ve yer
// kartının alt metni. Sayfanın sürükleme işleyicileri UI iş parçacığında çalıştığı için yükseklik kuralları `worklet`tir (KK10).
// Google / Routes isteği yok: hepsi eldeki yer listesinden ve kendi konum verimizden.
import { mesafeM } from '@/components/harita/geo';
import type { Konum } from '@/components/harita/tipler';
import { t } from '@/i18n';
import { bulunmaEkli } from '@/lib/ek';
import { bacakModu, kestirimYuruyusSn } from '@/schedule/tempo';

import { satirAltMetni } from './haritaV24';

/** KK2: alt sayfanın üç yüksekliği — kısa (varsayılan: başlık + sekmeler), yarım (liste satırları), tam (yalnız liste). */
export type SayfaHali33 = 'kisa' | 'yarim' | 'tam';

/** Görünür yükseklikler (pt, haritanın altından yukarı). */
export type Yukseklikler33 = Record<SayfaHali33, number>;

export const HALLER33: readonly SayfaHali33[] = ['kisa', 'yarim', 'tam'];

/**
 * Kanvas `Harita_v33_Yarim`: sayfa 844 pt ekranda alt menünün (84) üstünde 410'dan başlar → 350 / 760 ≈ %46 (yarım yükseklik
 * haritanın kullanılabilir alanına oranla).
 */
export const YARIM_ORAN = 0.46;

/** KK3: parmak bu hızdan (pt/sn) hızlı bırakılırsa "fırlatma" sayılır: en yakın değil, o yöndeki bir sonraki yükseklik. */
export const FIRLATMA_HIZI = 700;

/** KK5: yer kartı bu kadar (pt) aşağı çekilip bırakılınca ya da aşağı fırlatılınca kapanır; az çekilirse yerine oturur. */
export const KART_KAPATMA_YOLU = 56;

/**
 * KK2: yükseklikler. `alan`: haritanın (ve sayfanın) kullanılabilir yüksekliği; `kisa`: ölçülen başlık + sekmeler yüksekliği;
 * `ustPay`: tam yükseklikte üstte görünür kalan alan (KK2: "üstte arama kalır" — yüzen arama satırının altı). Yarım her zaman
 * kısa ile tam arasında kalır (küçük ekranda üç yükseklik birbirine binmez).
 */
export function yukseklikler33(o: { alan: number; kisa: number; ustPay: number }): Yukseklikler33 {
  'worklet';
  const kisa = Math.max(0, Math.round(o.kisa));
  const tam = Math.max(kisa + 2, Math.round(o.alan - o.ustPay));
  const yarim = Math.min(tam - 1, Math.max(kisa + 1, Math.round(o.alan * YARIM_ORAN)));
  return { kisa, yarim, tam };
}

/** Sürüklenen sayfa kısa ile tam arasında kalır (hedefi geçip geri sekme yok, KK3). */
export function sinirla33(gorunur: number, y: Yukseklikler33): number {
  'worklet';
  return Math.min(y.tam, Math.max(y.kisa, gorunur));
}

/**
 * KK3: parmak bırakılınca oturulacak yükseklik. `gorunur`: bırakılan andaki görünür yükseklik; `hiz`: pt/sn, yukarı (sayfa
 * büyüyor) pozitif. Yavaş bırakışta en yakın yükseklik; hızlı fırlatmada o yöndeki bir sonraki yükseklik (yukarı: şimdikinden
 * büyük ilk yükseklik, aşağı: şimdikinden küçük ilk yükseklik; uçta olduğu yerde kalır).
 */
export function oturmaHali33(gorunur: number, hiz: number, y: Yukseklikler33): SayfaHali33 {
  'worklet';
  if (hiz >= FIRLATMA_HIZI) {
    if (gorunur < y.yarim) return 'yarim';
    return 'tam';
  }
  if (hiz <= -FIRLATMA_HIZI) {
    if (gorunur > y.yarim) return 'yarim';
    return 'kisa';
  }
  const dk = Math.abs(gorunur - y.kisa);
  const dy = Math.abs(gorunur - y.yarim);
  const dt = Math.abs(gorunur - y.tam);
  if (dk <= dy && dk <= dt) return 'kisa';
  return dy <= dt ? 'yarim' : 'tam';
}

/** KK5: yer kartı bırakılınca kapanır mı (aşağı yol pt, hız pt/sn — aşağı pozitif). */
export function kartKapanirMi(asagiYol: number, asagiHiz: number): boolean {
  'worklet';
  return asagiYol >= KART_KAPATMA_YOLU || asagiHiz >= FIRLATMA_HIZI;
}

/**
 * #964 KK5: yer kartı yukarı bu kadar (pt) çekilirse büyük yer sayfası açılır (kart yerine oturur); çekiş bu yolun en çok
 * `KART_ACMA_ESNEME` katı kadar görünür (kart ekrandan kaçmaz).
 */
export const KART_ACMA_YOLU = 56;
export const KART_ACMA_ESNEME = 1.5;

/** #964 KK5: yer kartı bırakılınca büyük sayfa açılır mı (yukarı yol pt, hız pt/sn — yukarı pozitif). */
export function kartAcilirMi(yukariYol: number, yukariHiz: number): boolean {
  'worklet';
  return yukariYol >= KART_ACMA_YOLU || yukariHiz >= FIRLATMA_HIZI;
}

/** Sayfa halinin sırası (UI iş parçacığında paylaşılan değer olarak taşınır). */
export function halSirasi(h: SayfaHali33): number {
  'worklet';
  return h === 'kisa' ? 0 : h === 'yarim' ? 1 : 2;
}

/**
 * KK3: başlığa (tutamak + başlık) dokunma — kısa → yarım → tam; tamken yarıma iner (tam yükseklikte başlık tutamağı
 * "küçült" der, KK9).
 */
export function basliktaDokun(h: SayfaHali33): SayfaHali33 {
  return h === 'kisa' ? 'yarim' : h === 'yarim' ? 'tam' : 'yarim';
}

/** KK9: ekran okuyucunun artır / azalt eylemi (iOS'ta yukarı / aşağı kaydırma) — bir yükseklik büyüt ya da küçült. */
export function komsuHal(h: SayfaHali33, yon: 1 | -1): SayfaHali33 {
  const i = Math.min(2, Math.max(0, halSirasi(h) + yon));
  return HALLER33[i];
}

/**
 * KK5: Android geri tuşu. Yer kartı açıksa kart kapanır (sayfa önceki yüksekliğine döner); sayfa yarım ya da tamsa kısaya
 * iner; kısa ve kartsızken tuş ekrana kalır (null: olağan geri).
 */
export function geriTusu33(o: { kartAcik: boolean; hal: SayfaHali33 }): 'kartiKapat' | 'kisalt' | null {
  if (o.kartAcik) return 'kartiKapat';
  if (o.hal !== 'kisa') return 'kisalt';
  return null;
}

/** KK8: klavye açılınca (arama) sayfa kısaya iner — arama sonuçları ve harita görünür kalsın. */
export function klavyeAcilincaHal(_h: SayfaHali33): SayfaHali33 {
  return 'kisa';
}

/**
 * KK9: tutamağın ekran okuyucu metni — sayfa başlığı + "liste" ("Merkezde 8 yer, liste"; başlıksızken "Liste") + değer ("yarım açık") + ipucu ("Açmak için iki kez dokun"). Tamken dokunuş
 * sayfayı küçültür, ipucu da öyle söyler.
 */
export function tutamakErisimi(h: SayfaHali33, baslik: string | null = null): { etiket: string; deger: string; ipucu: string } {
  return {
    etiket: baslik ? t('kesfet.v33.tutamakBaslikli', { baslik }) : t('kesfet.v33.tutamak'),
    deger: t(`kesfet.v33.hal.${h}`),
    ipucu: t(h === 'tam' ? 'kesfet.v33.kucultIpucu' : 'kesfet.v33.acIpucu'),
  };
}

/**
 * KK2 (kanvas `Harita_v33_Buyuk`): sayfa başlığı — "Merkezde 8 yer", "Gölcük'te 4 yer", "Bolu'da 23 yer"; elle gezinmede ya da
 * il listesi yokken "Bu alanda 8 yer". Ek kurulamayan adda (harfle bitmeyen) "{ad} · 8 yer".
 */
export function sayfaBasligi(o: { bolgeAdi: string | null; merkez: boolean; sayi: number }): string {
  const n = o.sayi;
  if (!o.bolgeAdi) return t('kesfet.v33.baslikAlan', { n });
  if (o.merkez) return t('kesfet.v33.baslikMerkez', { n });
  const ekli = bulunmaEkli(o.bolgeAdi);
  return ekli ? t('kesfet.v33.baslik', { yer: ekli, n }) : t('kesfet.v33.baslikEksiz', { yer: o.bolgeAdi, n });
}

/**
 * KK5 (kanvas `Harita_v33_Secili`): yer kartının alt metni — satırınki ("Çarşı · otele 1 km · ~4 dk") ve sonunda ulaşım
 * biçimi ("yürüyüş" ya da uzun bacakta "araba", satırın süresiyle aynı tahmin modeli). Otel ya da konum yoksa satırla aynı.
 */
export function kartAltMetni(kategori: string | null, yer: { lat: number | null; lng: number | null }, otel: Konum | null, merkez: Konum | null): string {
  const satir = satirAltMetni(kategori, yer, otel, merkez);
  if (!otel || typeof yer.lat !== 'number' || typeof yer.lng !== 'number') return satir;
  const hedef = { lat: yer.lat, lng: yer.lng };
  if (mesafeM(otel, hedef) <= 0) return satir;
  const { mod } = bacakModu(otel, hedef, { yuruyusSn: kestirimYuruyusSn(otel, hedef), taksiSn: null, kestirim: true });
  return `${satir} ${t(mod === 'yuruyus' ? 'kesfet.v33.yuruyus' : 'kesfet.v33.araba')}`;
}
