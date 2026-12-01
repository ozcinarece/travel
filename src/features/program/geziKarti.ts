// #310 KK6 (UX önerileri kanvası `Harita_GeziGunu`): gezi günü haritasının alt kartı — saf veri (test edilir).
import { mesafeM } from '@/components/harita/geo';
import type { Konum } from '@/components/harita/tipler';
import { t } from '@/i18n';
import { mesafeMetni } from '@/lib/mesafe';
import { dakikaSaat, kestirimTaksiSn, kestirimYuruyusSn } from '@/schedule/tempo';

import { sonrakiKart, type DurakKarti } from './durakKarti';

export type GeziKartiVerisi = {
  /** "SIRADAKİ · 14:10–15:00" (buradayken "BURADASIN · …"). */
  etiket: string;
  /** "12 dk yürüme · 850 m": konum varsa konumdan kalan yol (kuş uçuşu kestirimi), yoksa plandaki bacak; bilinmiyorsa null. */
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

/** Kalan yol: konumdan (buradayken yok) ya da plandaki geliş bacağından. Mod geliş bacağının modu (araba / yürüme). */
export function geziKartiYolu(kart: Pick<DurakKarti, 'konum' | 'gelis' | 'durum'>, konum: Konum | null): string | null {
  if (kart.durum === 'buradasin') return null;
  const araba = kart.gelis?.mod === 'taksi';
  const anahtar = araba ? 'geziKarti.yolAraba' : 'geziKarti.yolYuruyus';
  if (konum && kart.konum) {
    const m = mesafeM(konum, kart.konum);
    const sn = araba ? kestirimTaksiSn(konum, kart.konum) : kestirimYuruyusSn(konum, kart.konum);
    return t(anahtar, { dk: Math.max(1, Math.ceil(sn / 60)), mesafe: mesafeMetni(Math.round(m / 10) * 10) });
  }
  if (kart.gelis) return t(anahtar, { dk: kart.gelis.dk, mesafe: mesafeMetni(Math.round(kart.gelis.m / 10) * 10) });
  return null;
}

export function geziKartiVerisi(kart: DurakKarti, secenek: { kartlar: DurakKarti[]; konum: Konum | null }): GeziKartiVerisi {
  const saat = geziSaatAraligi(kart);
  const ad = t(kart.durum === 'buradasin' ? 'geziKarti.buradasin' : 'geziKarti.siradaki');
  const sonraki = sonrakiKart(secenek.kartlar, kart.durakId);
  return {
    etiket: saat ? t('geziKarti.etiketSaat', { etiket: ad, saat }) : ad,
    yol: geziKartiYolu(kart, secenek.konum),
    acik: kart.acik,
    sonra: sonraki ? (sonraki.varisDk !== null ? t('geziKarti.sonraSaatli', { saat: dakikaSaat(sonraki.varisDk), ad: sonraki.ad }) : t('geziKarti.sonraSaatsiz', { ad: sonraki.ad })) : null,
  };
}

/** Üst hap: "2. gün · 2 / 6 gezildi" (gezilen / atlanmamış durak sayısı). */
export function gunIlerlemesi(gunNo: number, gezilen: number, toplam: number): string {
  return t('geziKarti.gunIlerleme', { n: gunNo, x: gezilen, y: toplam });
}
