// #737 KK1: seyahat sayfasındaki "Nasıl gidelim?" girişi. Görünür: yol ayarları okunabiliyorsa (migration canlıda; tablo yoksa
// ya da okuma hata verdiyse gizli) ve kalkış şehri (üyenin ev şehri) seyahatin şehrinden farklıysa. Ev şehri henüz yoksa da
// görünür: ekran ilk açılışta sorar (KK2).
import type { Seyahat } from '@/lib/tipler';

import { farkliSehir, sehirAdi, type Kalkis } from './hesap';
import { useEvSehri, useYolHazir } from './sorgular';

export type YolGirisi = { gorunur: boolean; kalkis: Kalkis | null; varis: string };

export function yolGirisi(p: { hazir: boolean; evYuklendi: boolean; evSehri: Kalkis | null; seyahat: Pick<Seyahat, 'city_place_id' | 'city_label'> }): YolGirisi {
  const varis = sehirAdi(p.seyahat.city_label);
  return { gorunur: p.hazir && p.evYuklendi && farkliSehir(p.evSehri, p.seyahat), kalkis: p.evSehri, varis };
}

export function useYolGirisi(seyahat: Pick<Seyahat, 'city_place_id' | 'city_label'>): YolGirisi {
  const hazir = useYolHazir();
  const { evSehri, yuklendi } = useEvSehri();
  return yolGirisi({ hazir, evYuklendi: yuklendi, evSehri, seyahat });
}
