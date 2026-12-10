// #1332 KK3 (KK9b ile ortak): gri kipe (bölge ya da kategori seçili: zeminin Google yer etiketleri kapalı, Google yerleri gri pin)
// giriş ve çıkış #921'in kısa solmasıyla (`SURE.sekme`, 150 ms); "Hareketi azalt" açıkken anında.
// - Giriş: zemin hemen kapanır, gri pinler 0'dan solarak gelir.
// - Çıkış: gri pinler (son yerleşimleriyle) solarak gider, zemin solma bitince açılır — aynı yer hiçbir an iki kez görünmez.
// Solma işaretçinin opaklığıyla (`opaklik` → Marker `opacity` / web işaret kabı); işaretçi imzasına girmez, bitmap yeniden
// yakalanmaz (#965). Yerleşim yeniden hesaplanmaz: opaklık yerleşimden sonra verilir.
import { useEffect, useMemo, useState } from 'react';

import type { HaritaPini } from '@/components/harita/tipler';
import { v40GoogleIsaretleri } from '@/features/yerler/haritaV40';
import { hareketiAzaltMi, SURE } from '@/ui/hareketTemel';

/** Solma kaç adımda (her adım `SURE.sekme / GRI_SOLMA_ADIM` ms). Harita ekranı her adımda bir kez yeniden çizilir. */
export const GRI_SOLMA_ADIM = 3;
export const GRI_SOLMA_MS = SURE.sekme;

type Yon = 'giris' | 'cikis';
type Gecis = { yon: Yon; adim: number; eski: readonly HaritaPini[] };

/** Solmanın `adim`'ındaki opaklık (0 … GRI_SOLMA_ADIM − 1): giriş 0 → 1, çıkış 1 → 0 (son adımda 0, sonra kalkar). */
export function griSolmaOpakligi(yon: Yon, adim: number): number {
  const t = yon === 'giris' ? adim / GRI_SOLMA_ADIM : 1 - (adim + 1) / GRI_SOLMA_ADIM;
  return Math.round(Math.min(1, Math.max(0, t)) * 1000) / 1000;
}

const ayniDizi = (a: readonly HaritaPini[], b: readonly HaritaPini[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * `acik`: gri kip (`v40GriKip`). `yerlesim`: `v40Yerlesim` çıktısı (gri pinler dahil). Döner: zemin kapalı mı (`zeminKapali`;
 * çıkış solması bitene kadar kapalı kalır) ve haritaya gidecek pinler (solma sürerken gri işaretlerin opaklığıyla; çıkışta son gri
 * işaretler eklenir).
 */
export function useGriGecisi(acik: boolean, yerlesim: readonly HaritaPini[]): { zeminKapali: boolean; pinler: readonly HaritaPini[] } {
  const gri = useMemo(() => v40GoogleIsaretleri(yerlesim), [yerlesim]);
  const [son, setSon] = useState<readonly HaritaPini[]>(gri);
  const [onceki, setOnceki] = useState(acik);
  const [gecis, setGecis] = useState<Gecis | null>(null);
  // "Önceki render" deseni: kip değiştiği çizimde geçiş kurulur (bir kare bile solmasız gri pin ya da açık zemin görünmez).
  if (onceki !== acik) {
    setOnceki(acik);
    setGecis(hareketiAzaltMi() ? null : { yon: acik ? 'giris' : 'cikis', adim: 0, eski: acik ? [] : son });
  } else if (acik && !ayniDizi(son, gri)) {
    setSon(gri);
  }
  useEffect(() => {
    if (!gecis) return;
    const z = setTimeout(() => setGecis((g) => (!g || g.adim + 1 >= GRI_SOLMA_ADIM ? null : { ...g, adim: g.adim + 1 })), GRI_SOLMA_MS / GRI_SOLMA_ADIM);
    return () => clearTimeout(z);
  }, [gecis]);
  const pinler = useMemo(() => {
    if (!gecis) return yerlesim;
    const opaklik = griSolmaOpakligi(gecis.yon, gecis.adim);
    if (gecis.yon === 'cikis') return [...yerlesim, ...gecis.eski.map((p) => ({ ...p, opaklik }))];
    const griIdleri = new Set(gri.map((p) => p.id));
    return yerlesim.map((p) => (griIdleri.has(p.id) ? { ...p, opaklik } : p));
  }, [gecis, yerlesim, gri]);
  return { zeminKapali: acik || gecis?.yon === 'cikis', pinler };
}
