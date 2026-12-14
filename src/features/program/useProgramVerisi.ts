// #39: Program sekmesinin iki görünümünün (Harita / Çizelge) paylaştığı veri — tek yürüyüş matrisi, seçili günün gerçek
// rota bacakları (#33), gün bazlı tempo (§5.3) ve gün kartları için tempo etiketleri.
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import type { Konum } from '@/components/harita/tipler';
import { gunUclari as gununOtelleri, ucNoktalari, type GunUclari, type GunUcNoktalari, type Konaklama } from '@/features/konaklama/plan';
import { konumu, konumVar } from '@/lib/konum';
import type { Durak, Gun, Mekan, Seyahat } from '@/lib/tipler';
import type { YuruyusKaynagi } from '@/schedule/program';
import { kestirimYuruyusSn, tempoHesapla, type BacakKaynagi, type TempoEtiketi, type TempoSonucu } from '@/schedule/tempo';

import { bacakKaynagi, bacakListesi, matrisNoktalari, useRotaBacaklari, useYuruyusMatrisi, type BacakModlari, type MatrisNoktasi, type RotaHaritasi, type RotaVerisi } from './sorgular';

/** Postgres time "09:00:00" → "09:00". */
const saat = (tm: string | null | undefined, varsayilan: string) => (tm ? tm.slice(0, 5) : varsayilan);

export type ProgramVerisi = {
  /** #56: seçili günün başlangıç oteli (yoksa null). */
  otel: Konum | null;
  /** #56: seçili günün başlangıç / bitiş noktaları (anahtar + konum). */
  seciliUclar: GunUcNoktalari;
  /** #318 inceleme 3: seçili günün otelleri, konum süzgeci olmadan (liste satırları; koordinatı boşalmış otel de). */
  seciliOteller: GunUclari;
  /** #56: her günün başlangıç / bitiş noktaları. */
  gunUclari: Map<string, GunUcNoktalari>;
  /** Yürüyüş matrisi + gerçek bacaklar (anahtar: place_id | stay:<id>). */
  yuruyus: YuruyusKaynagi;
  /**
   * #1254: Plan gün kartlarının bacak kaynağı — yürüyüş matrisi + rota önbelleğindeki BÜTÜN günlerin bacakları (yalnız seçili
   * gün değil). Bu oturumda istemci önbelleğine düşmüş route-legs / walk_cache cevapları ve ekranda görülen her gün birikir;
   * seçili gün değişince önceki günün gerçek yolu kaybolmaz. Yeni istek yok.
   */
  kartYuruyus: YuruyusKaynagi;
  matrisYukleniyor: boolean;
  matrisHata: boolean;
  /** #246 KK2: matris hatası günlük sınırdan (429). */
  matrisSiniri: boolean;
  rotalar: RotaHaritasi;
  rotaYukleniyor: boolean;
  rotaHata: boolean;
  /** #904 KK3: seçili günün gerçek yolu bu ekranda istendi (route-legs); değilse yalnız önbellek. */
  rotaIstendi: boolean;
  /** #101 KK4: seçici açık bacağın araba yolu yükleniyor. */
  aracYukleniyor: boolean;
  /** Konum tabanlı bacak kaynağı (tempo için). */
  bacak: BacakKaynagi;
  /** Gün kimliği → tempo (elle sıralı günde mevcut sıra, değilse §5.1). */
  tempolar: Map<string, TempoSonucu>;
  /** Gün kimliği → kart etiketi; boş günde 'bos'. */
  etiketler: Map<string, TempoEtiketi | 'bos'>;
  /** Seçili günün sıralı mekanları (atlananlar hariç). */
  seciliSira: Mekan[];
  /** başlangıç oteli → seçili sıra → bitiş oteli (route-legs noktaları). */
  seciliNoktalar: MatrisNoktasi[];
};

export function useProgramVerisi(secenek: {
  seyahat: Seyahat;
  gunler: Gun[];
  duraklar: Durak[];
  mekanlar: Mekan[];
  seciliGun: Gun | undefined;
  /** #56: seyahatin otelleri (stays). */
  konaklamalar: Konaklama[];
  /** #101: bacak çifti → elle seçim (yürüme / araba). */
  modlar?: BacakModlari;
  /** #101 KK4: seçici açık bacak — araba yolu yalnız o an istenir (maliyet). */
  aracBacagi?: { from: MatrisNoktasi; to: MatrisNoktasi } | null;
  /**
   * #181 KK13: false → route-matrix istenmez; yalnız önbellekteki (Plan sekmesi açıldıysa) yürüyüşler, yoksa kuş uçuşu
   * kestirimi. route-legs `rotaAg` verilmediyse bunu izler. Gezi sayfası `ag: false` verir ama #904 KK2 ile bugünün gerçek yolunu
   * `rotaAg` ile ister (yalnız 'gezi' halinde ve gün bitmemişken, #926 KK3); sunucu yalnız eksik bacakları Google'a sorar.
   */
  ag?: boolean;
  /**
   * #904 KK2: seçili günün gerçek yolu (route-legs) istensin mi — verilmezse `ag`. Gün haritası olan ekranlar (Plan gün detayı,
   * gezi modu) yalnız bunu açar: yürüyüş matrisi (route-matrix) kapalı kalır; sunucu yalnız eksik bacakları Google'a sorar.
   */
  rotaAg?: boolean;
  /**
   * #1542: seçili günün rotası hangi sırayla istensin. `'bekle'`: sıra henüz belli değil (otomatik sıralı gün, yürüyüş matrisi
   * gelmedi) — route-legs gitmez, yalnız istemci önbelleği okunur. Durak kimlikleri: yazılmakta olan hedef sıra — rota bu sırayla
   * istenir (önbellek yeni sırayı alınca anahtar aynı kalır, ikinci istek gitmez); o arada rota "yükleniyor" sayılır. Verilmezse
   * günün mevcut sırası.
   */
  rotaSirasi?: 'bekle' | string[];
}): ProgramVerisi {
  const { seyahat, gunler, duraklar, mekanlar, seciliGun, konaklamalar, modlar, aracBacagi, ag = true } = secenek;
  const rotaAg = secenek.rotaAg ?? ag;
  // #56: her günün başlangıç / bitiş oteli (days.start_stay_id / end_stay_id).
  const gunUclari = useMemo(() => {
    const k = new Map(konaklamalar.map((x) => [x.id, x]));
    return new Map(gunler.map((g) => [g.id, ucNoktalari(g, k)]));
  }, [gunler, konaklamalar]);
  const seciliUclar = useMemo(() => (seciliGun ? (gunUclari.get(seciliGun.id) ?? BOS_UCLAR) : BOS_UCLAR), [seciliGun, gunUclari]);
  const seciliOteller = useMemo(() => gununOtelleri(seciliGun, new Map(konaklamalar.map((x) => [x.id, x]))), [seciliGun, konaklamalar]);
  const otel = useMemo(() => (seciliUclar.baslangic ? { lat: seciliUclar.baslangic.lat, lng: seciliUclar.baslangic.lng } : null), [seciliUclar]);
  const mekanIle = useMemo(() => new Map(mekanlar.map((m) => [m.id, m])), [mekanlar]);

  // Tek matris: günlerin otelleri + atanmış duraklar (≤ 25 nokta); gelene kadar kestirim "~".
  const oteller = useMemo(() => {
    const n: { key: string; lat: number; lng: number }[] = [];
    for (const u of gunUclari.values()) for (const o of [u.baslangic, u.bitis]) if (o && !n.some((x) => x.key === o.key)) n.push(o);
    return n.slice(0, 4);
  }, [gunUclari]);
  const atanmisMekanlar = useMemo(() => {
    const atanan = new Set(duraklar.filter((d) => !d.skipped).map((d) => d.place_ref));
    return mekanlar.filter((m) => atanan.has(m.id)).slice(0, 25 - oteller.length);
  }, [duraklar, mekanlar, oteller.length]);
  const matris = useYuruyusMatrisi(seyahat.id, matrisNoktalari(oteller, atanmisMekanlar), ag);

  const konumKey = useMemo(() => {
    const k = new Map<string, string>();
    for (const o of oteller) k.set(`${o.lat},${o.lng}`, o.key);
    for (const m of mekanlar) if (konumVar(m)) k.set(`${m.lat},${m.lng}`, m.place_id);
    return k;
  }, [mekanlar, oteller]);

  // #51: tek sıra kaynağı order_key — liste, pin numaraları ve rota bacakları aynı sırayı kullanır. Otomatik günde
  // order_key zaten §5.1 sırasına yazılır (Program ekranı); ayrı bir yeniden sıralama haritayı listeden ayırıyordu.
  const seciliSira = useMemo(() => {
    if (!seciliGun) return [] as Mekan[];
    return duraklar
      .filter((d) => d.day_id === seciliGun.id && !d.skipped)
      .sort((a, b) => (a.order_key < b.order_key ? -1 : 1))
      .map((d) => mekanIle.get(d.place_ref))
      .filter((m): m is Mekan => !!m);
  }, [seciliGun, duraklar, mekanIle]);
  const seciliNoktalar = useMemo(() => siraNoktalari(seciliSira, seciliUclar), [seciliSira, seciliUclar]);
  // #1542: yazılmakta olan hedef sıra (durak kimlikleri) → rotanın mekan sırası; aynı durak kümesi değilse mevcut sıra.
  const hedefSira = secenek.rotaSirasi;
  const rotaSira = useMemo(() => {
    if (!Array.isArray(hedefSira) || !seciliGun) return seciliSira;
    const durakIle = new Map(duraklar.map((d) => [d.id, d]));
    const sira = hedefSira
      .map((id) => durakIle.get(id))
      .filter((d): d is Durak => !!d && d.day_id === seciliGun.id && !d.skipped)
      .map((d) => mekanIle.get(d.place_ref))
      .filter((m): m is Mekan => !!m);
    const kimlikler = (l: Mekan[]) => l.map((m) => m.id);
    if (sira.length !== seciliSira.length || [...kimlikler(sira)].sort().join() !== [...kimlikler(seciliSira)].sort().join()) return seciliSira;
    return kimlikler(sira).join() === kimlikler(seciliSira).join() ? seciliSira : sira;
  }, [hedefSira, seciliGun, duraklar, mekanIle, seciliSira]);
  const rotaNoktalari = useMemo(() => (rotaSira === seciliSira ? seciliNoktalar : siraNoktalari(rotaSira, seciliUclar)), [rotaSira, seciliSira, seciliNoktalar, seciliUclar]);
  const rota = useRotaBacaklari(seyahat.id, bacakListesi(rotaNoktalari), false, rotaAg, rotaAg && hedefSira === 'bekle');
  // #1542 KK2: rota hedef sırayla gelmiş olsa da ekrandaki sıra henüz eski — yeni sıra yazılana kadar süreler "hesaplanıyor…" kalır.
  const rotaYukleniyor = rota.yukleniyor || (rotaAg && rotaSira !== seciliSira);
  // #101 KK4: seçici açıkken o bacağın araba yolu (ayrı tek-bacak isteği; sunucu önbelleğe yazar).
  const arac = useRotaBacaklari(seyahat.id, aracBacagi ? [aracBacagi] : [], true, ag);
  const rotalar = useMemo((): RotaHaritasi => {
    const birlesik: RotaHaritasi = { ...rota.rotalar };
    for (const [k, r] of Object.entries(arac.rotalar)) birlesik[k] = { ...birlesik[k], ...r };
    return birlesik;
  }, [rota.rotalar, arac.rotalar]);

  const yuruyus = useMemo(() => bacakKaynagi(matris.yuruyus, rotalar, modlar), [matris.yuruyus, rotalar, modlar]);
  const kartRotalari = useBirikmisRotalar(seyahat.id, rotalar);
  const kartYuruyus = useMemo(() => bacakKaynagi(matris.yuruyus, kartRotalari, modlar), [matris.yuruyus, kartRotalari, modlar]);
  const bacak: BacakKaynagi = useMemo(
    () => (a, b) => {
      const c = yuruyus(konumKey.get(`${a.lat},${a.lng}`) ?? '', konumKey.get(`${b.lat},${b.lng}`) ?? '');
      return c ? { yuruyusSn: c.sn, taksiSn: c.taksi?.sn ?? null, kestirim: false, secim: c.secim ?? null } : { yuruyusSn: kestirimYuruyusSn(a, b), taksiSn: null, kestirim: true };
    },
    [yuruyus, konumKey],
  );

  // KK5: her gün için tempo. Gün başlangıcı/bitişi: days.* yoksa trips.day_*. Elle sıralanmış günde mevcut sıra.
  const tempolar = useMemo(() => {
    const sonuc = new Map<string, TempoSonucu>();
    for (const g of gunler) {
      const gunDuraklari = duraklar
        .filter((d) => d.day_id === g.id && !d.skipped)
        .sort((a, b) => (a.order_key < b.order_key ? -1 : 1))
        .map((d) => ({ durak: d, mekan: mekanIle.get(d.place_ref) }))
        .filter((x): x is { durak: Durak; mekan: Mekan } => !!x.mekan);
      const u = gunUclari.get(g.id);
      sonuc.set(
        g.id,
        tempoHesapla({
          duraklar: gunDuraklari.map(({ durak, mekan }) => ({ id: mekan.id, konum: konumu(mekan), dakika: durak.minutes })),
          otel: u?.baslangic ? { lat: u.baslangic.lat, lng: u.baslangic.lng } : null,
          bitisOtel: u?.bitis ? { lat: u.bitis.lat, lng: u.bitis.lng } : null,
          baslangic: saat(g.start_time, saat(seyahat.day_start, '09:00')),
          bitis: saat(g.end_time, saat(seyahat.day_end, '20:00')),
          bacak,
          // #51: sıra hep order_key (otomatik günde order_key §5.1 sırasına yazılır).
          sira: gunDuraklari.map(({ mekan }) => mekan.id),
        }),
      );
    }
    return sonuc;
  }, [gunler, duraklar, mekanIle, gunUclari, seyahat.day_start, seyahat.day_end, bacak]);

  const etiketler = useMemo(() => {
    const e = new Map<string, TempoEtiketi | 'bos'>();
    for (const g of gunler) {
      const tp = tempolar.get(g.id);
      e.set(g.id, tp && tp.durakSayisi > 0 ? tp.etiket : 'bos');
    }
    return e;
  }, [gunler, tempolar]);

  return {
    otel,
    seciliUclar,
    seciliOteller,
    gunUclari,
    yuruyus,
    kartYuruyus,
    matrisYukleniyor: matris.yukleniyor,
    matrisHata: matris.hata,
    matrisSiniri: matris.sinir,
    rotalar,
    rotaYukleniyor,
    rotaHata: rota.hata,
    rotaIstendi: rotaAg,
    aracYukleniyor: !!aracBacagi && arac.yukleniyor,
    bacak,
    tempolar,
    etiketler,
    seciliSira,
    seciliNoktalar,
  };
}

const BOS_UCLAR: GunUcNoktalari = { baslangic: null, bitis: null };

/** Başlangıç oteli → sıralı mekanlar → bitiş oteli (route-legs noktaları). */
function siraNoktalari(sira: Mekan[], uclar: GunUcNoktalari): MatrisNoktasi[] {
  // #318: koordinatı boşalmış mekan rota bacağına girmez. #329 KK3: onu atlayan bacak (önceki ve sonraki konumlu nokta
  // arası) gerçek yol değildir — sonraki nokta `kopuk` işaretlenir (rota istenmez, haritada kesik çizgi, hap yok).
  const n: MatrisNoktasi[] = [];
  let kopuk = false;
  for (const m of sira) {
    if (!konumVar(m)) {
      kopuk = true;
      continue;
    }
    n.push({ key: m.place_id, lat: m.lat, lng: m.lng, ...(kopuk ? { kopuk: true } : {}) });
    kopuk = false;
  }
  if (n.length === 0) return n;
  const { baslangic: b, bitis: s } = uclar;
  return [...(b ? [{ key: b.key, lat: b.lat, lng: b.lng }] : []), ...n, ...(s ? [{ key: s.key, lat: s.lat, lng: s.lng, ...(kopuk ? { kopuk: true } : {}) }] : [])];
}

/**
 * #1254: istemci önbelleğindeki (react-query) rota cevaplarının birleşimi — route-legs (`['rota', id, …]`, araç dahil) ve
 * walk_cache okuması (`['rota-onbellek', id, …]`). Yalnız önbellek okunur; istek yok.
 */
export function onbellektekiRotalar(qc: Pick<QueryClient, 'getQueriesData'>, seyahatId: string): RotaHaritasi {
  const harita: RotaHaritasi = {};
  for (const [, v] of qc.getQueriesData<RotaHaritasi>({ queryKey: ['rota-onbellek', seyahatId] })) Object.assign(harita, v ?? {});
  for (const [, v] of qc.getQueriesData<RotaVerisi>({ queryKey: ['rota', seyahatId] })) Object.assign(harita, v?.harita ?? {});
  return harita;
}

/**
 * #1254: seçili günün rotaları + daha önce görülen (ya da önbellekte duran) bütün bacaklar. Seçili günün güncel cevabı en
 * üstte (sıra değişince ya da yeniden alınınca eski değer onu ezmez).
 */
function useBirikmisRotalar(seyahatId: string, rotalar: RotaHaritasi): RotaHaritasi {
  const qc = useQueryClient();
  const [birikmis, setBirikmis] = useState(() => ({ id: seyahatId, son: rotalar, harita: { ...onbellektekiRotalar(qc, seyahatId), ...rotalar } }));
  // Girdi değişince birikime eklenir (render sırasında durum ayarı; efekt + ikinci çizim yok).
  if (birikmis.id !== seyahatId || birikmis.son !== rotalar) {
    const taban = birikmis.id === seyahatId ? birikmis.harita : onbellektekiRotalar(qc, seyahatId);
    const yeni = { id: seyahatId, son: rotalar, harita: { ...taban, ...rotalar } };
    setBirikmis(yeni);
    return yeni.harita;
  }
  return birikmis.harita;
}
