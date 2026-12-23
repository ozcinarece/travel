// #310 KK6 (UX önerileri kanvası `Harita_GeziGunu`): gezi günü haritasının alt kartı — saf veri (test edilir).
import { mesafeM } from '@/components/harita/geo';
import type { Konum } from '@/components/harita/tipler';
import { t } from '@/i18n';
import { iyelikEkli } from '@/lib/ek';
import { mesafeMetni } from '@/lib/mesafe';
import { dakikaSaat, kestirimAracSn, kestirimYuruyusSn, yolAracSn, yolYuruyusSn } from '@/schedule/tempo';

import type { DurakDurumu } from '@/schedule/program';

import { sonrakiKart, type DurakKarti } from './durakKarti';

export type GeziKartiVerisi = {
  /** "SIRADAKİ · 14:10–15:00" (buradayken "BURADASIN · …"). */
  etiket: string;
  /**
   * "12 dk yürüme · 850 m": konum varsa konumdan kalan yol (#873 KK3: haritadaki çizgi önbellekteki yolu izliyorsa o yolun kalan
   * uzunluğu, değilse kuş uçuşu kestirimi), yoksa plandaki bacak; bilinmiyorsa null.
   */
  yol: string | null;
  /** Planlanan varışta açık mı (saat bilinmiyorsa null). */
  acik: boolean | null;
  /** "Sonra" satırının devamı: " · 15:20 Hayvanat Bahçesi"; sonraki durak yoksa null. */
  sonra: string | null;
};

/** Kanvastaki saat aralığı boşluksuz: "14:10–15:00". */
export function geziSaatAraligi(k: Pick<DurakKarti, 'varisDk' | 'ayrilisDk'>): string | null {
  return k.varisDk === null || k.ayrilisDk === null ? null : `${dakikaSaat(k.varisDk)}–${dakikaSaat(k.ayrilisDk)}`;
}

/**
 * Kalan yol: konumdan (buradayken yok) ya da plandaki geliş bacağından. Mod geliş bacağının modu (araba / yürüme).
 * #873 KK3: `kalanYolM` (haritadaki konum çizgisinin önbellekteki yürüme yolunu izleyen uzunluğu) verilirse mesafe o, süre o
 * uzunluktan; verilmezse kuş uçuşu kestirimi. Çizgi ile kart aynı yolu anlatır.
 */
export function geziKartiYolu(kart: Pick<DurakKarti, 'konum' | 'gelis' | 'durum'>, konum: Konum | null, kalanYolM: number | null = null): string | null {
  if (kart.durum === 'buradasin') return null;
  const araba = kart.gelis?.mod === 'taksi';
  const anahtar = araba ? 'geziKarti.yolAraba' : 'geziKarti.yolYuruyus';
  if (konum && kart.konum) {
    const yoldan = kalanYolM !== null && Number.isFinite(kalanYolM) && kalanYolM > 0;
    const m = yoldan ? kalanYolM : mesafeM(konum, kart.konum);
    // #1267 KK1: araçta gün programıyla aynı hız (ilk 5 km şehir içi, kalanı şehir dışı).
    const sn = yoldan ? (araba ? yolAracSn(m) : yolYuruyusSn(m)) : araba ? kestirimAracSn(konum, kart.konum) : kestirimYuruyusSn(konum, kart.konum);
    return t(anahtar, { dk: Math.max(1, Math.ceil(sn / 60)), mesafe: mesafeMetni(Math.round(m / 10) * 10) });
  }
  if (kart.gelis) return t(anahtar, { dk: kart.gelis.dk, mesafe: mesafeMetni(Math.round(kart.gelis.m / 10) * 10) });
  return null;
}

export function geziKartiVerisi(kart: DurakKarti, secenek: { kartlar: DurakKarti[]; konum: Konum | null; kalanYolM?: number | null }): GeziKartiVerisi {
  const saat = geziSaatAraligi(kart);
  const ad = t(kart.durum === 'buradasin' ? 'geziKarti.buradasin' : 'geziKarti.siradaki');
  const sonraki = sonrakiKart(secenek.kartlar, kart.durakId);
  return {
    etiket: saat ? t('geziKarti.etiketSaat', { etiket: ad, saat }) : ad,
    yol: geziKartiYolu(kart, secenek.konum, secenek.kalanYolM ?? null),
    acik: kart.acik,
    sonra: sonraki ? (sonraki.varisDk !== null ? t('geziKarti.sonraSaatli', { saat: dakikaSaat(sonraki.varisDk), ad: sonraki.ad }) : t('geziKarti.sonraSaatsiz', { ad: sonraki.ad })) : null,
  };
}

/** Üst hap: "2. gün · 2 / 6 gezildi" (gezilen / atlanmamış durak sayısı). */
export function gunIlerlemesi(gunNo: number, gezilen: number, toplam: number): string {
  return t('geziKarti.gunIlerleme', { n: gunNo, x: gezilen, y: toplam });
}

/**
 * #873 KK5: gün hapının ekran okuyucu etiketi — "2. gün, 6 duraktan 2'si gezildi" (sayının iyelik eki `iyelikEkli`: 1'i, 3'ü,
 * 6'sı). Hiçbiri gezilmediyse "… hiçbiri gezilmedi", hepsi gezildiyse (#886 KK5) "2. gün, 6 durağın hepsi gezildi" (tek
 * duraklı günde "… tek durak gezildi"), durak yoksa yalnız "2. gün".
 */
export function gunIlerlemesiEtiketi(gunNo: number, gezilen: number, toplam: number): string {
  if (toplam <= 0) return t('geziKarti.gunEtiketBos', { n: gunNo });
  if (gezilen <= 0) return t('geziKarti.gunEtiketHicbiri', { n: gunNo, y: toplam });
  if (gezilen >= toplam) return toplam === 1 ? t('geziKarti.gunEtiketTek', { n: gunNo }) : t('geziKarti.gunEtiketHepsi', { n: gunNo, y: toplam });
  return t('geziKarti.gunEtiket', { n: gunNo, y: toplam, x: iyelikEkli(gezilen) });
}

/**
 * #873 KK6: Çıkar'ın Geri al süresinde gizli durak sıradakiyse gezi kartı ve vurgu bir sonraki bekleyen durağa geçer; gizli durak
 * sıradaki değilse (ya da gizli yoksa) sıradaki aynı kalır.
 */
export function gizliyleSiradakiId(satirlar: { durak: { id: string }; durum: DurakDurumu | null }[], siradakiId: string | null, gizliId: string | null): string | null {
  if (!gizliId || siradakiId !== gizliId) return siradakiId;
  const i = satirlar.findIndex((x) => x.durak.id === gizliId);
  return satirlar.slice(i + 1).find((x) => x.durum === 'bekliyor' || x.durum === 'siradaki' || x.durum === 'buradasin')?.durak.id ?? null;
}
