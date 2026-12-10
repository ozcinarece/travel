// #903 KK1: gün bağlamı olmayan ekleme noktaları (Gezilecek yerler, şehir rehberi, sohbet) için "Hangi güne koyalım?" bildirimi —
// Yer ekle'deki (`kesfet.tsx`) davranışın aynısı: yeni eklenen yerden sonra açılır, kutuya dokununca yer o güne eklenir
// (#1322: günün yolunu en az uzatan yere, gezi sırasında sona; "N. güne eklendi" olur ve kapanır), "Geri al" yeri listeden
// çıkarır, 6 sn sonra kapanır, arka arkaya eklemede tek bildirim.
// Hata olursa bildirim kapanır, sonra `onHata` (hata metni bildirimin altında kaybolmasın).
// #927 KK6: Yer ekle (`kesfet.tsx`) de bu hook'u kullanır; kendi atama kuyruğunu ("+" ile güne eklemeyle ortak) `ata` ile verir.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { GuneYerlestirBildirimi } from '@/components/yerler/GuneYerlestirBildirimi';
import { listedekiMekan } from '@/features/gezi/bugunEkle';
import { gunEklemeIndeksi } from '@/features/gunler/eklemeYeri';
import { useDuragaAta, useDuraklar, useGunler } from '@/features/gunler/sorgular';
import { ucNoktalari } from '@/features/konaklama/plan';
import { useKonaklamaSatirlari } from '@/features/konaklama/sorgular';
import { useMekanlar, useMekanSil } from '@/features/mekanlar/sorgular';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import { useGunSureleri } from '@/features/plan/useGunSureleri';
import { yerlestirmeGunleri } from '@/features/yerler/gunBaglami';
import { t } from '@/i18n';
import { konumu } from '@/lib/konum';
import { kacinciGun } from '@/lib/zaman';
import type { Gun } from '@/lib/tipler';

type Yer = { place_id: string; ad: string; lat: number | null; lng: number | null };
/** #927 KK6: ekranın kendi atama yolu (ör. Yer ekle'nin "+" ile ortak kuyruğu); verilmezse hook'un kendi kuyruğu kullanılır. */
type Secenekler = {
  ata?: (placeId: string, ad: string, g: Gun) => Promise<unknown>;
  /** #1267: günlerin süresi bildirim kapalıyken de hesaplansın (sohbetteki mekan kartının gün önerisi). */
  sureHerZaman?: boolean;
};
type Durum = { placeId: string; ad: string; konum: { lat: number; lng: number } | null; sayac: number; eklenenGun: number | null; mesgul: boolean };

export function useGuneYerlestir(seyahatId: string | undefined, onHata: (metin: string) => void, secenekler: Secenekler = {}) {
  const gunler = useGunler(seyahatId);
  const duraklar = useDuraklar(seyahatId);
  const mekanlar = useMekanlar(seyahatId);
  // #1322: günün otelleri (en ucuz ekleme); yalnız satırlar — ad için places-light çağrılmaz.
  const konaklamalar = useKonaklamaSatirlari(seyahatId);
  const seyahat = useSeyahat(seyahatId);
  const ata = useDuragaAta(seyahatId ?? '');
  const mekanSil = useMekanSil(seyahatId ?? '');
  const [durum, setDurum] = useState<Durum | null>(null);
  // #1267 KK2: günün "dolu" sayılması Plan gün kartının süresinden (aynı hesap; istek yok). Bildirim kapalıyken hesaplanmaz
  // (sohbet, mekan kartının gün önerisi için her zaman ister).
  const sureler = useGunSureleri(seyahatId, !!durum || !!secenekler.sureHerZaman);
  const acik = useRef(true);
  useEffect(() => {
    acik.current = true;
    return () => {
      acik.current = false;
    };
  }, []);
  // kesfet `guneAta` gibi (#599 KK6 · #621 KK2): atamalar sıraya girer; her güne son verilen `order_key` tutulur, art arda iki
  // atama aynı anahtarı almaz (durak listesi henüz yenilenmemiş olsa da).
  const kuyruk = useRef<Promise<unknown>>(Promise.resolve());
  const sonVerilen = useRef(new Map<string, string>());

  /** Yeni eklenen yer için bildirimi açar (gezinin günü yoksa açılmaz). */
  const goster = useCallback(
    (y: Yer) => {
      if (!seyahatId || !(gunler.data?.length ?? 0)) return;
      setDurum((o) => ({ placeId: y.place_id, ad: y.ad, konum: konumu(y), sayac: (o?.sayac ?? 0) + 1, eklenenGun: null, mesgul: false }));
    },
    [seyahatId, gunler.data],
  );
  const kapat = useCallback(() => setDurum(null), []);
  const veri = useMemo(
    () => (durum ? yerlestirmeGunleri(gunler.data ?? [], duraklar.data ?? [], mekanlar.data ?? [], durum.konum, sureler) : null),
    [durum, gunler.data, duraklar.data, mekanlar.data, sureler],
  );

  const sec = async (g: Gun) => {
    const b = durum;
    if (!b || !seyahatId || b.mesgul || b.eklenenGun !== null) return;
    setDurum({ ...b, mesgul: true });
    const ayni = (o: Durum | null) => !!o && o.sayac === b.sayac;
    const disAta = secenekler.ata;
    const is = disAta
      ? disAta(b.placeId, b.ad, g)
      : kuyruk.current
          .catch(() => undefined)
          .then(async () => {
            const mekan = await listedekiMekan(seyahatId, b.placeId);
            const guncel = (await duraklar.refetch()).data ?? duraklar.data ?? [];
            const gunDuraklari = guncel.filter((d) => d.day_id === g.id);
            // #1322: günün yolunu en az uzatan yere (otelsiz günde yeni yer ilk durak da olabilir); kuş uçuşu, istek yok.
            const mekanIle = new Map((mekanlar.data ?? []).map((m) => [m.id, m]));
            const k = new Map((konaklamalar.data ?? []).map((x) => [x.id, x]));
            // #579 KK3 · #1339 KK1: seçilen gün bugünse (`trips.tz` ile) günün sonuna; öbür günler en ucuz yere — Yer ekle ile aynı kural.
            const bugun = !!seyahat.data && kacinciGun(seyahat.data) === g.index;
            const ekleIndeksi = gunEklemeIndeksi({ gunDuraklari, mekanIle, yeni: mekan, uclar: ucNoktalari(g, k), bugun });
            const sonuc = await ata.mutateAsync({ mekan, gunId: g.id, mevcut: undefined, gunDuraklari, ekleIndeksi, sonrasi: sonVerilen.current.get(g.id) });
            if (sonuc?.order_key) sonVerilen.current.set(g.id, sonuc.order_key);
          });
    if (!disAta) kuyruk.current = is;
    try {
      await is;
      if (acik.current) setDurum((o) => (ayni(o) ? { ...o!, mesgul: false, eklenenGun: g.index } : o));
    } catch {
      if (!acik.current) return;
      setDurum((o) => (ayni(o) ? null : o));
      onHata(t('kesfet.guneEklenemedi'));
    }
  };
  const geriAl = async () => {
    const b = durum;
    if (!b || !seyahatId || b.mesgul) return;
    setDurum(null);
    try {
      const m = await listedekiMekan(seyahatId, b.placeId);
      await mekanSil.mutateAsync(m.id);
    } catch {
      if (acik.current) onHata(t('guneYerlestir.geriAlinamadi'));
    }
  };

  /** `alt` anında uygulanır; `kayma` (sohbette fotoğraf Geri al bandı) değişince bildirim kayar (#976 KK1). */
  const bildirim = (alt: number, kayma = 0) =>
    durum && veri ? (
      <GuneYerlestirBildirimi
        ad={durum.ad}
        kutular={veri.kutular}
        onerilenId={veri.onerilenId}
        eklenenGun={durum.eklenenGun}
        olay={durum.sayac}
        mesgul={durum.mesgul}
        onSec={(g) => void sec(g)}
        onGeriAl={() => void geriAl()}
        onKapat={kapat}
        alt={alt}
        kayma={kayma}
      />
    ) : null;

  return { acik: !!durum, goster, kapat, bildirim, sureler };
}
