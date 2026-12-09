// 3.7 / 3.1 / 3.8 ortak: bir günün programı (plan + canlı) ve mini-çubuk (§5.4).
import { useEffect, useMemo, useState } from 'react';

import type { GunUcNoktalari } from '@/features/konaklama/plan';
import type { Konum } from '@/components/harita/tipler';
import { haftaGunu } from '@/lib/takvim';
import type { Durak, Gun, Mekan, Seyahat } from '@/lib/tipler';
import { konumu } from '@/lib/konum';
import { yerelSaatDk, yerelTarih } from '@/lib/zaman';
import { googleGunu, type Periyot } from '@/schedule/acilis';
import { miniCubuk, type MiniCubuk } from '@/schedule/kaydir';
import { gezilmediMi, programHesapla, type Program, type ProgramDuragi, type YuruyusKaynagi } from '@/schedule/program';

/** Postgres time "09:00:00" → "09:00". */
export const saatKisa = (tm: string | null | undefined, varsayilan: string) => (tm ? tm.slice(0, 5) : varsayilan);

/** Dakikada bir yenilenen "şu an" (seyahat dilimi için Date). */
export function useSimdi(aktif: boolean): Date {
  const [an, setAn] = useState(() => new Date());
  useEffect(() => {
    if (!aktif) return;
    const z = setInterval(() => setAn(new Date()), 60_000);
    return () => clearInterval(z);
  }, [aktif]);
  return an;
}

export function gunDuraklari(gun: Gun, duraklar: Durak[]): Durak[] {
  return duraklar.filter((d) => d.day_id === gun.id).sort((a, b) => (a.order_key < b.order_key ? -1 : a.order_key > b.order_key ? 1 : 0));
}

export type GunProgrami = {
  gun: Gun;
  bugun: boolean;
  simdiDk: number | null;
  /** Tamamlanma işaretleri olmadan (plan bitişi). */
  plan: Program;
  /** Tamamlanmalarla (KK7, #43) ve otomatik tamamlanmayla (KK8). */
  canli: Program;
  cubuk: MiniCubuk | null;
  /** #56: günün başlangıç oteli (yoksa null). */
  otel: Konum | null;
  /** #56: günün bitiş oteli (taşınma günü farklı; yoksa null). */
  bitisOtel: Konum | null;
};

export type GunProgramiSecenegi = {
  seyahat: Seyahat | undefined;
  gun: Gun | undefined;
  duraklar: Durak[];
  mekanlar: Mekan[];
  yuruyus: YuruyusKaynagi;
  an: Date;
  /** Konumla: kullanıcının 60 m içinde olduğu durağın kimliği (#43 KK4). */
  buradaId?: string | null;
  /** #56: günün başlangıç/bitiş oteli (stays). */
  uclar: GunUcNoktalari;
  /** #140 KK1: saatli hafif yerler (place_id → periyotlar); varsa açılışı bekleyen durakta sebepli boşluk. */
  saatler?: Record<string, { periyotlar?: Periyot[] | null }>;
};

/**
 * Bir günün programı (kancasız). #1254: Plan sekmesinin gün kartı da gün ekranının üst satırıyla ("09:00 – 13:31") aynı hesabı
 * buradan alır; aynı gün için iki ekranda iki ayrı saat çıkmaz.
 */
export function gunProgramiHesapla(secenek: GunProgramiSecenegi): GunProgrami | null {
  const { seyahat, gun, duraklar, mekanlar, yuruyus, an, buradaId, uclar, saatler } = secenek;
  if (!seyahat || !gun) return null;
  const otel = uclar.baslangic ? { lat: uclar.baslangic.lat, lng: uclar.baslangic.lng } : null;
  const bitisOtel = uclar.bitis ? { lat: uclar.bitis.lat, lng: uclar.bitis.lng } : null;
  const uc = {
    otel,
    bitisOtel,
    otelKey: uclar.baslangic?.key,
    bitisKey: uclar.bitis?.key,
    acilis: saatler ? (key: string) => saatler[key]?.periyotlar : undefined,
    haftaGunu: gun.date ? googleGunu(haftaGunu(gun.date)) : null,
  };
  const bugun = !!gun.date && gun.date === yerelTarih(an, seyahat.tz);
  const simdiDk = bugun ? yerelSaatDk(an, seyahat.tz) : null;
  const mekanIle = new Map(mekanlar.map((m) => [m.id, m]));
  const yap = (tamamlanmayla: boolean): ProgramDuragi[] =>
    gunDuraklari(gun, duraklar)
      .map((d) => ({ d, m: mekanIle.get(d.place_ref) }))
      .filter((x): x is { d: Durak; m: Mekan } => !!x.m)
      .map(({ d, m }) => ({
        id: d.id,
        key: m.place_id,
        konum: konumu(m),
        dakika: d.minutes,
        tamamlandiDk: tamamlanmayla && d.completed_at ? yerelSaatDk(new Date(d.completed_at), seyahat.tz) : null,
        skipped: d.skipped,
        gezilmedi: tamamlanmayla && gezilmediMi(d),
      }));
  const baslangic = saatKisa(gun.start_time, saatKisa(seyahat.day_start, '09:00'));
  const plan = programHesapla({ baslangic, duraklar: yap(false), ...uc, yuruyus, simdiDk: null });
  const canli = programHesapla({ baslangic, duraklar: yap(true), ...uc, yuruyus, simdiDk, buradaId: buradaId ?? null });
  const cubuk = simdiDk !== null ? miniCubuk(plan, canli, simdiDk, buradaId ?? null) : null;
  return { gun, bugun, simdiDk, plan, canli, cubuk, otel, bitisOtel };
}

export function useGunProgrami(secenek: GunProgramiSecenegi): GunProgrami | null {
  const { seyahat, gun, duraklar, mekanlar, yuruyus, an, buradaId, uclar, saatler } = secenek;
  return useMemo(
    () => gunProgramiHesapla({ seyahat, gun, duraklar, mekanlar, yuruyus, an, buradaId, uclar, saatler }),
    [seyahat, gun, duraklar, mekanlar, yuruyus, an, buradaId, uclar, saatler],
  );
}
