// #667 KK1 (UX önerileri kanvası `Plan_v13_Hazir`): "Planın hazır" davetiye kartının saf hesapları. Gün çubukları Plan genel
// bakışıyla aynı ölçüden (`gunKartiOzeti`: dolgu = günün süresi / 8 saat); boş gün kesik çizgi ve "Boş". Google'a istek yok.
import { t } from '@/i18n';
import { yonelmeEkli } from '@/lib/ek';
import { tarihAraligi } from '@/lib/takvim';
import type { Gun } from '@/lib/tipler';
import { gunRengi } from '@/theme';

import { GUN_KAPASITE_SA, gunKartiOzeti, saatSayisi, type KartGirdisi } from './gunKarti';

export type HazirCubugu = {
  id: string;
  index: number;
  etiket: string;
  alt: string;
  oran: number;
  renk: string;
  bos: boolean;
  /** KK2: kartın sayıları (web davet sayfası ve önizleme görseli aynı çubuğu bunlardan kurar). */
  durak: number;
  saat: number;
  hepsiAtlandi: boolean;
};

type Tempo = KartGirdisi;

/** Kart çubukları: gün sırasıyla "1. gün", dolgu oranı, "4 durak · 5 sa"; durağı hiç olmayan gün `bos` ("Boş"). */
export function hazirCubuklari(gunler: Pick<Gun, 'id' | 'index'>[], tempolar: Map<string, Tempo>, toplamDurak: (gunId: string) => number): HazirCubugu[] {
  return [...gunler]
    .sort((a, b) => a.index - b.index)
    .map((g) => {
      const o = gunKartiOzeti(g, tempolar.get(g.id), toplamDurak(g.id));
      const alt = o.bos ? t('planV13.hazir.bos') : o.hepsiAtlandi ? t('plan.hepsiAtlandi') : t('planV13.hazir.cubukAlt', { n: o.durak, saat: saatSayisi(o.saat) });
      return { id: g.id, index: g.index, etiket: t('planV13.gunNo', { n: g.index }), alt, oran: o.oran, renk: gunRengi(g.index), bos: o.bos, durak: o.durak, saat: o.saat, hepsiAtlandi: o.hepsiAtlandi };
    });
}

/**
 * #1267 KK5: "Planın hazır" ekranındaki çubuklar Plan gün kartıyla aynı kaynaktan (`ekran`: Plan kartının süreleri, açılış
 * saatleri dahil); sunucuya yazılan davetiye satırları ayrı ve saatsiz (`davetiye`; üyeden üyeye değişen oturum önbelleğine bağlı
 * olmasın, #1254 öz-inceleme 2).
 */
export function planHazirCubuklari(p: {
  gunler: Pick<Gun, 'id' | 'index'>[];
  ekran: Map<string, Tempo>;
  davetiye: Map<string, Tempo>;
  toplamDurak: (gunId: string) => number;
}): { cubuklar: HazirCubugu[]; davetiye: DavetiyeKartGunu[] } {
  return { cubuklar: hazirCubuklari(p.gunler, p.ekran, p.toplamDurak), davetiye: davetiyeKartGunleri(hazirCubuklari(p.gunler, p.davetiye, p.toplamDurak)) };
}

/** Çubuğun görünen kısmı sayılardan: "Boş" · "Hepsi atlandı" · "4 durak · 5 sa". */
function cubukKur(p: { index: number; durak: number; saat: number; oran: number; bos: boolean; hepsiAtlandi: boolean }): HazirCubugu {
  const alt = p.bos ? t('planV13.hazir.bos') : p.hepsiAtlandi ? t('plan.hepsiAtlandi') : t('planV13.hazir.cubukAlt', { n: p.durak, saat: saatSayisi(p.saat) });
  return { id: `gun-${p.index}`, index: p.index, etiket: t('planV13.gunNo', { n: p.index }), alt, oran: p.oran, renk: gunRengi(p.index), bos: p.bos, durak: p.durak, saat: p.saat, hepsiAtlandi: p.hepsiAtlandi };
}

/** KK2: `davetiye_karti_yaz`'a giden satırlar — yalnız sayılar (ad, saat, konum yok). */
export type DavetiyeKartGunu = { index: number; durak: number; saat: number; oran: number; hepsi_atlandi: boolean };

export function davetiyeKartGunleri(cubuklar: HazirCubugu[]): DavetiyeKartGunu[] {
  return cubuklar.map((c) => ({ index: c.index, durak: c.durak, saat: c.saat, oran: Math.round(c.oran * 1000) / 1000, hepsi_atlandi: c.hepsiAtlandi }));
}

/** `davet_ozeti`'nin gün satırı (#137 + KK2 yedeği: atlanmamış durak ve süre toplamı). */
export type OzetGunu = { index: number; durak: number; etkin?: number; dakika?: number };

/**
 * KK2: linki açan kişideki kartın çubukları. Her gün, uygulamanın Plan sekmesinde hesaplayıp yazdığı kart satırından
 * (`kart`; tempo hesabı, yürüyüş ve araç dahil) gelir. Kart yoksa ya da o günün atlanmamış durak sayısı kartla tutmuyorsa
 * (kart eski) yedek: durakların süre toplamı (yol süresi yok), yarım saate yuvarlı. Durağı hiç olmayan gün her zaman boş.
 */
export function ozetCubuklari(gunler: OzetGunu[], kart: DavetiyeKartGunu[] | null | undefined): HazirCubugu[] {
  const kartta = new Map((kart ?? []).map((k) => [k.index, k]));
  return [...gunler]
    .sort((a, b) => a.index - b.index)
    .map((g) => {
      if (g.durak === 0) return cubukKur({ index: g.index, durak: 0, saat: 0, oran: 0, bos: true, hepsiAtlandi: false });
      const etkin = g.etkin ?? g.durak;
      const k = kartta.get(g.index);
      if (k && k.durak === etkin && k.hepsi_atlandi === (etkin === 0)) {
        return cubukKur({ index: g.index, durak: k.durak, saat: k.saat, oran: Math.min(1, Math.max(0, k.oran)), bos: false, hepsiAtlandi: k.hepsi_atlandi });
      }
      if (etkin === 0) return cubukKur({ index: g.index, durak: 0, saat: 0, oran: 0, bos: false, hepsiAtlandi: true });
      const saat = Math.round((g.dakika ?? 0) / 30) / 2;
      return cubukKur({ index: g.index, durak: etkin, saat, oran: Math.min(1, saat / GUN_KAPASITE_SA), bos: false, hepsiAtlandi: false });
    });
}

/** "7–9 Ocak · 3 gün"; tarihsiz seyahatte "3 gün". */
export function hazirTarihSatiri(seyahat: { start_date: string | null; end_date: string | null }, gunSayisi: number): string {
  const gun = t('planV13.hazir.gunSayisi', { n: gunSayisi });
  return seyahat.start_date && seyahat.end_date ? `${tarihAraligi(seyahat.start_date, seyahat.end_date)} · ${gun}` : gun;
}

/** "Ece seni İzmir'e çağırıyor"; şehrin eki kurulamazsa (ad boş ya da harfle bitmiyor) "Ece seni çağırıyor". */
export function cagiriyorMetni(ad: string, sehir: string): string {
  const sehire = sehir.trim() ? yonelmeEkli(sehir) : null;
  return sehire ? t('planV13.hazir.cagiriyor', { ad, sehire }) : t('planV13.hazir.cagiriyorSehirsiz', { ad });
}

/** Boş gün varsa "3. günü birlikte dolduralım"; birden çoksa "3. ve 4. günü …", "2., 3. ve 4. günü …"; yoksa null. */
export function bosGunMetni(cubuklar: Pick<HazirCubugu, 'index' | 'bos'>[]): string | null {
  const nolar = cubuklar.filter((c) => c.bos).map((c) => `${c.index}.`);
  if (nolar.length === 0) return null;
  // #689 KK1: ayıraç ve bağlaç tr.json'da.
  const gunler = nolar.length === 1 ? nolar[0] : `${nolar.slice(0, -1).join(t('planV13.hazir.gunAyiraci'))}${t('planV13.hazir.gunBaglaci')}${nolar[nolar.length - 1]}`;
  return t('planV13.hazir.bosGunler', { gunler });
}

/** Ekran okuyucu için çubuk: "1. gün, 4 durak · 5 sa" / "3. gün, Boş". */
export function cubukEtiketi(c: Pick<HazirCubugu, 'etiket' | 'alt'>): string {
  return `${c.etiket}, ${c.alt}`;
}
