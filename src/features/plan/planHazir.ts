// #667 KK1 (UX önerileri kanvası `Plan_v13_Hazir`): "Planın hazır" davetiye kartının saf hesapları. Gün çubukları Plan genel
// bakışıyla aynı ölçüden (`gunKartiOzeti`: dolgu = günün süresi / 8 saat); boş gün kesik çizgi ve "Boş". Google'a istek yok.
import { t } from '@/i18n';
import { yonelmeEkli } from '@/lib/ek';
import { tarihAraligi } from '@/lib/takvim';
import type { Gun } from '@/lib/tipler';
import { gunRengi } from '@/theme';

import { gunKartiOzeti, saatSayisi } from './genelBakis';

export type HazirCubugu = { id: string; index: number; etiket: string; alt: string; oran: number; renk: string; bos: boolean };

type Tempo = { durakSayisi: number; baslangic: string; bitis: string };

/** Kart çubukları: gün sırasıyla "1. gün", dolgu oranı, "4 durak · 5 sa"; durağı hiç olmayan gün `bos` ("Boş"). */
export function hazirCubuklari(gunler: Pick<Gun, 'id' | 'index'>[], tempolar: Map<string, Tempo>, toplamDurak: (gunId: string) => number): HazirCubugu[] {
  return [...gunler]
    .sort((a, b) => a.index - b.index)
    .map((g) => {
      const o = gunKartiOzeti(g, tempolar.get(g.id), toplamDurak(g.id));
      const alt = o.bos ? t('planV13.hazir.bos') : o.hepsiAtlandi ? t('plan.hepsiAtlandi') : t('planV13.hazir.cubukAlt', { n: o.durak, saat: saatSayisi(o.saat) });
      return { id: g.id, index: g.index, etiket: t('planV13.gunNo', { n: g.index }), alt, oran: o.oran, renk: gunRengi(g.index), bos: o.bos };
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
  const gunler = nolar.length === 1 ? nolar[0] : `${nolar.slice(0, -1).join(', ')} ve ${nolar[nolar.length - 1]}`;
  return t('planV13.hazir.bosGunler', { gunler });
}

/** Ekran okuyucu için çubuk: "1. gün, 4 durak · 5 sa" / "3. gün, Boş". */
export function cubukEtiketi(c: Pick<HazirCubugu, 'etiket' | 'alt'>): string {
  return `${c.etiket}, ${c.alt}`;
}
