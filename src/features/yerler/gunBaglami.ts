// #579 (UX önerileri kanvası `Dalga1_BuguneEkle`): Yer ekle'nin gün bağlamı. Gezi günlerinde (seyahat saat dilimine göre, `trips.tz`)
// sekme bugün seçili açılır; arama ve çiplerin altındaki beyaz hap "2. gün · Çarşamba'ya ekleniyor" der, "Değiştir" Hangi güne?
// çekmecesini açar. "+" yeri seçili günün sonuna ekler; bildirim "{ad} bugüne eklendi" (başka günse "{ad} Cuma'ya eklendi").
import type { Konum } from '@/components/harita/tipler';
import type { GunSecenegi } from '@/features/listem/listem';
import { t } from '@/i18n';
import { yonelmeEkli } from '@/lib/ek';
import { konumu } from '@/lib/konum';
import { GUNLER, haftaGunu } from '@/lib/takvim';
import type { Durak, Gun, Mekan } from '@/lib/tipler';
import type { KartSuresi } from '@/features/plan/genelBakis';
import { dengeliGun, planliDk, type OneriGunu } from '@/schedule/tempo';
import { kacinciGun } from '@/lib/zaman';

/** #903 KK1: "Hangi güne koyalım?" bildirimi dokunulmazsa 6 sn sonra kapanır (yer listede kalır). */
export const YERLESTIR_BILDIRIMI_MS = 6000;
/** #903 KK1 · #927 KK2: güne konunca "2. güne eklendi" bu kadar görünür, sonra kapanır. */
export const YERLESTIRILDI_MS = 2500;

export type YerlestirmeKutusu = { gun: Gun; durakSayisi: number };

/**
 * #903 KK1 · KK2 (UX önerileri kanvası `YerEkle_v31_GuneYerlestir`): gün bağlamı olmadan eklenen yer için gün kutuları
 * (gün sırasıyla; atlanmayan durak sayısı) ve dengeli öneri (`dengeliGun`). #1267 KK2: günün süresi Plan gün kartıyla aynı
 * (`sureler`); verilmezse ortak `planliDk` (istek yok).
 */
export function yerlestirmeGunleri(
  gunler: Gun[],
  duraklar: Pick<Durak, 'day_id' | 'place_ref' | 'order_key' | 'minutes' | 'skipped'>[],
  mekanlar: Pick<Mekan, 'id' | 'lat' | 'lng'>[],
  konum: Konum | null,
  sureler?: ReadonlyMap<string, Pick<KartSuresi, 'sureDk'>>,
): { kutular: YerlestirmeKutusu[]; onerilenId: string | null } {
  const g = gunVerisi(gunler, duraklar, mekanlar, sureler);
  return { kutular: g.kutular, onerilenId: dengeliGun(konum, g.oneriGunleri) };
}

/**
 * Gün kutuları ve `dengeliGun` girdisi (yerden bağımsız; bir kez kurulup her yer için kullanılabilir). #1267 KK2: `sureler`
 * (gün kimliği → Plan gün kartının süresi, dk; `useGunSureleri`) verilirse günün doluluğu odur: Plan'da "4,5 / 8 sa" görünen gün
 * öneride de 4,5 saat sayılır. Süresi olmayan gün (seyahat verisi henüz yok) eski kestirimle (`planliDk`).
 */
function gunVerisi(
  gunler: Gun[],
  duraklar: Pick<Durak, 'day_id' | 'place_ref' | 'order_key' | 'minutes' | 'skipped'>[],
  mekanlar: Pick<Mekan, 'id' | 'lat' | 'lng'>[],
  sureler?: ReadonlyMap<string, Pick<KartSuresi, 'sureDk'>>,
) {
  const sirali = [...gunler].sort((a, b) => a.index - b.index);
  const mekanIle = new Map(mekanlar.map((m) => [m.id, m]));
  const gunDuraklari = sirali.map((g) => duraklar.filter((d) => d.day_id === g.id && !d.skipped).sort((a, b) => (a.order_key < b.order_key ? -1 : a.order_key > b.order_key ? 1 : 0)));
  const oneriGunleri = sirali.map((g, i): OneriGunu => {
    const gd = gunDuraklari[i].map((d) => ({ dakika: d.minutes, konum: konumu(mekanIle.get(d.place_ref) ?? null) }));
    return { id: g.id, index: g.index, duraklar: gd.flatMap((d) => (d.konum ? [d.konum] : [])), durakSayisi: gd.length, planliDk: gd.length === 0 ? 0 : (sureler?.get(g.id)?.sureDk ?? planliDk(gd)) };
  });
  return { kutular: sirali.map((g, i) => ({ gun: g, durakSayisi: gunDuraklari[i].length })), oneriGunleri };
}

/** Önerilen gün: sırası, en yakın konumlu durağa dakika (yoksa null) ve atlanmayan durak sayısı (konumsuzlar dahil). */
export type GunOnerisi = { gunIndex: number; dk: number | null; durakSayisi: number };

/**
 * #927 KK4: sohbetteki mekan kartının gün önerisi "Hangi güne koyalım?" bildirimiyle aynı günü söyler (`dengeliGun`, ortak
 * `yerlestirmeGunleri`). `dk`: önerilen günün en yakın konumlu durağına kuş uçuşu yürüyüş kestirimi; günde konumlu durak yoksa
 * null. Önerilecek gün yoksa (gün yok ya da hepsi dolu) null.
 */
export function onerilenGun(
  gunler: Gun[],
  duraklar: Pick<Durak, 'day_id' | 'place_ref' | 'order_key' | 'minutes' | 'skipped'>[],
  mekanlar: Pick<Mekan, 'id' | 'lat' | 'lng'>[],
  konum: Konum,
  yuruyusSn: (a: Konum, b: Konum) => number,
  sureler?: ReadonlyMap<string, Pick<KartSuresi, 'sureDk'>>,
): GunOnerisi | null {
  return gunOnerici(gunler, duraklar, mekanlar, yuruyusSn, sureler)(konum);
}

/** `onerilenGun`'un gün verisi bir kez kurulmuş hali (ekranda `useMemo` ile; her kart ve her çizimde yeniden kurulmaz). */
export function gunOnerici(
  gunler: Gun[],
  duraklar: Pick<Durak, 'day_id' | 'place_ref' | 'order_key' | 'minutes' | 'skipped'>[],
  mekanlar: Pick<Mekan, 'id' | 'lat' | 'lng'>[],
  yuruyusSn: (a: Konum, b: Konum) => number,
  sureler?: ReadonlyMap<string, Pick<KartSuresi, 'sureDk'>>,
): (konum: Konum) => GunOnerisi | null {
  const { oneriGunleri } = gunVerisi(gunler, duraklar, mekanlar, sureler);
  return (konum) => {
    const gunId = dengeliGun(konum, oneriGunleri);
    const gun = oneriGunleri.find((g) => g.id === gunId);
    if (!gun) return null;
    let dk: number | null = null;
    for (const k of gun.duraklar) {
      const bu = Math.max(1, Math.round(yuruyusSn(konum, k) / 60));
      if (dk === null || bu < dk) dk = bu;
    }
    return { gunIndex: gun.index, dk, durakSayisi: gun.durakSayisi };
  };
}

/**
 * #961 KK1: sohbetteki mekan kartının gün ipucu. Önerilen günde konumlu durak varsa "2. güne 12 dk", günde hiç durak yoksa
 * "2. gün boş"; önerilecek gün yoksa null (ipucu yazılmaz). #976 KK2: günde yalnız konumsuz durak varsa gün boş değildir,
 * dakika da yoktur: ipucu yazılmaz.
 */
export function gunIpucuMetni(oneri: GunOnerisi | null): string | null {
  if (!oneri) return null;
  if (oneri.dk !== null) return t('sohbet.mekan.gune', { n: oneri.gunIndex, dk: oneri.dk });
  return oneri.durakSayisi === 0 ? t('sohbet.mekan.guneBos', { n: oneri.gunIndex }) : null;
}

/** Bildirim süresi (KK3: 4 sn). */
export const GUN_BILDIRIMI_MS = 4000;

type Tarihli = { start_date: string | null; end_date: string | null; tz: string };

/** KK1: gezi günündeyse bugünün gün sırası (seyahat saat dilimiyle, cihaz saatiyle değil); değilse null. */
export function bugununGunSirasi(seyahat: Tarihli, an: Date): number | null {
  return kacinciGun(seyahat, an);
}

/**
 * KK1: Yer ekle'de etkin gün. Açıkça seçilen gün (Plan'dan gelen `gun` ya da "Değiştir") önce; yoksa gezi günlerinde bugün.
 */
export function etkinGunSirasi(secilen: number | null, bugunSirasi: number | null): number | null {
  return secilen ?? bugunSirasi;
}

/** Gün adının yönelme hali ("Çarşamba'ya", "Pazar'a"); tarihsiz günde null. */
export function gunYonelme(g: Pick<Gun, 'date'>): string | null {
  if (!g.date) return null;
  return yonelmeEkli(GUNLER[haftaGunu(g.date)]);
}

/** KK2: hap metni — "2. gün · Çarşamba'ya ekleniyor"; tarihsiz günde "2. güne ekleniyor". */
export function gunHapiMetni(g: Pick<Gun, 'index' | 'date'>): string {
  const gun = gunYonelme(g);
  return gun ? t('kesfet.gunHapi', { n: g.index, gun }) : t('kesfet.gunHapiTarihsiz', { n: g.index });
}

/** KK3: bildirim — bugünse "{ad} bugüne eklendi", başka günse "{ad} Cuma'ya eklendi" (tarihsizse "{ad} 4. güne eklendi"). */
export function gunEklendiMetni(ad: string, g: Pick<Gun, 'index' | 'date'>, bugunSirasi: number | null): string {
  if (g.index === bugunSirasi) return t('kesfet.bugunEklendi', { ad });
  const gun = gunYonelme(g);
  return gun ? t('kesfet.gunEklendi', { ad, gun }) : t('kesfet.guneEklendi', { ad, n: g.index });
}

/** KK3: gün bağlamında "+" düğmesinin ekran okuyucu etiketi — "Bugüne ekle" / "Cuma'ya ekle" / "4. güne ekle". */
export function gunEkleEtiketi(g: Pick<Gun, 'index' | 'date'>, bugunSirasi: number | null): string {
  if (g.index === bugunSirasi) return t('kesfet.bugunEkle');
  const gun = gunYonelme(g);
  return gun ? t('kesfet.gunEkle', { gun }) : t('kesfet.guneEkle', { n: g.index });
}

/**
 * KK2: "Değiştir"in açtığı Hangi güne? çekmecesi için gün seçenekleri (belirli bir yer yok: mesafe ve öneri yok). Satır alt metni
 * çekmecenin kendi kuralıyla ("2 durak", "Boş gün", "Geçti") yazılır.
 */
export function baglamGunSecenekleri(gunler: Gun[], duraklar: Pick<Durak, 'day_id' | 'skipped'>[]): GunSecenegi[] {
  const sirali = [...gunler].sort((a, b) => a.index - b.index);
  const sonIndex = sirali.length ? sirali[sirali.length - 1].index : 0;
  return sirali.map((g) => ({
    gun: g,
    durakSayisi: duraklar.filter((d) => d.day_id === g.id && !d.skipped).length,
    enYakinM: null,
    yakindaki: 0,
    bitisDk: null,
    yeniBitisDk: 0,
    ekleIndeksi: 0,
    onerilen: false,
    sonGun: g.index === sonIndex && sirali.length > 1,
  }));
}
