// #1267 KK2 · KK3: Plan gün kartının süresi ("4,5 / 8 sa") Gezi sekmesinin gün kartlarına ve gün bağlamı olmayan ekleme
// noktalarına (Güne yerleştir bildirimi, sohbetteki mekan kartının gün önerisi) da aynı hesaptan: her günün programı (`gunKartSureleri`), Plan'ın bacak kaynağı (yürüyüş matrisi +
// rota önbelleğindeki bütün günlerin bacakları, elle seçilen modlar) ve oturum önbelleğindeki açılış saatleri. Yeni istek yok:
// matris ve route-legs istenmez (`ag: false`, seçili gün yok), otel adları (places-light) istenmez.
import { useMemo } from 'react';

import { useKonaklamaSatirlari } from '@/features/konaklama/sorgular';
import { useDuraklar, useGunler } from '@/features/gunler/sorgular';
import { useMekanlar } from '@/features/mekanlar/sorgular';
import { useSimdi } from '@/features/program/useProgram';
import { useProgramVerisi } from '@/features/program/useProgramVerisi';
import { useBacakModlari } from '@/features/program/sorgular';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import { hafifOnbellek, useSaatOnbellegi } from '@/features/yerler/api';
import type { Mekan, Seyahat } from '@/lib/tipler';
import type { Periyot } from '@/schedule/acilis';

import { gunKartSureleri, type KartSuresi } from './genelBakis';

/** Gün programının açılış saatleri — oturum önbelleğinden (istek yok; Plan'ın harita kapalıyken kullandığı kaynak). */
export function onbellekSaatleri(mekanlar: readonly Pick<Mekan, 'place_id'>[]): Record<string, { periyotlar?: Periyot[] | null }> {
  const r: Record<string, { periyotlar?: Periyot[] | null }> = {};
  for (const m of mekanlar) {
    const p = hafifOnbellek.oku(m.place_id, ['saat'])?.periyotlar;
    if (p) r[m.place_id] = { periyotlar: p };
  }
  return r;
}

const BOS: never[] = [];

/**
 * Gün kimliği → Plan gün kartının süresi (`gunKartSureleri(...).canli`). Seyahat ya da gün verisi henüz yoksa boş. `etkin`
 * false iken (ör. Güne yerleştir bildirimi kapalı) hesaplanmaz, boş döner.
 */
export function useGunSureleri(seyahatId: string | undefined, etkin = true): ReadonlyMap<string, KartSuresi> {
  const seyahat = useSeyahat(seyahatId).data;
  const gunler = useGunler(seyahatId).data ?? BOS;
  const duraklar = useDuraklar(seyahatId).data ?? BOS;
  const mekanlar = useMekanlar(seyahatId).data ?? BOS;
  // Kapalıyken (Keşfet, Gezilecek yerler, Şehir rehberi) konaklama ve bacak modu sorguları istek atmaz.
  const konaklamalar = useKonaklamaSatirlari(seyahatId, etkin).data ?? BOS;
  const modlar = useBacakModlari(seyahatId, etkin).data;
  const yedek = useMemo(() => ({ id: seyahatId ?? '', day_start: null, day_end: null }) as unknown as Seyahat, [seyahatId]);
  const verisi = useProgramVerisi({ seyahat: seyahat ?? yedek, gunler, duraklar, mekanlar, seciliGun: undefined, konaklamalar, modlar, ag: false });
  const an = useSimdi(etkin);
  const saatSurumu = useSaatOnbellegi();
  return useMemo(() => {
    if (!seyahat || !etkin) return new Map<string, KartSuresi>();
    return gunKartSureleri({ seyahat, gunler, duraklar, mekanlar, yuruyus: verisi.kartYuruyus, an, gunUclari: verisi.gunUclari, saatler: onbellekSaatleri(mekanlar) }).canli;
    // `saatSurumu`: oturum önbelleğine açılış saati girince yeniden kurulur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etkin, seyahat, gunler, duraklar, mekanlar, verisi.kartYuruyus, verisi.gunUclari, an, saatSurumu]);
}
