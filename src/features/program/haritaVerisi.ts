// #42: Program tek ekran haritasının pin ve çizgi verisi (saf fonksiyonlar).
// #907: pin, çizgi ve kamera kuralları tek harita çekirdeğinde (`@/components/harita/cekirdek`); burada yalnız Program verisi
// çekirdeğin girdisine çevrilir.
import { CIZGI_OPAKLIK, GECILEN_RENK, gunCizgisi, konumCizgisi as konumCizgisiCekirdek, rotaNoktalari, tahminiCizgiVar, UC_PAYI_M } from '@/components/harita/cekirdek/cizgiler';
import { gunDuragiPini, konumPini, otelPini, SOLUK } from '@/components/harita/cekirdek/pinler';
import { DURAK_PIN_ALT_TASMA, GUN_SIGDIRMA_UST, mesafeM } from '@/components/harita/geo';
import type { HaritaCizgisi, HaritaPini, HaritaSigdirma, Konum } from '@/components/harita/tipler';
import { gorunenAd } from '@/features/gezi/gorunenAd';
import type { GunUcNoktalari } from '@/features/konaklama/plan';
import type { HafifYer } from '@/features/yerler/api';
import { konumu } from '@/lib/konum';
import type { Durak, Gun, Mekan } from '@/lib/tipler';
import { bacakModu, type BacakKaynagi, type TempoSonucu } from '@/schedule/tempo';

import { bacakListesi, type MatrisNoktasi, type RotaHaritasi } from './sorgular';

/** #42 KK5 / #65 (docs/05 §2): seçili güne ait olmayan pinler ve atanmamış öneri pinleri bu opaklıkta (%45). */
export const SOLUK_PIN = SOLUK;
/** #42 KK7: geçilen rota parçası. #140 KK5 (kanvas 12): gri (`GECILEN_RENK`), hapsız. */
export const SOLUK_BACAK = CIZGI_OPAKLIK;
export { GECILEN_RENK, rotaNoktalari, UC_PAYI_M };
export { SAPMA_ORANI, SAPMA_PAYI_M } from '@/components/harita/cekirdek/cizgiler';

/** #1321: gün sığdırmasında en alttaki işaretçinin altıyla alt sayfanın üst kenarı arasında kalan boşluk (px). */
export const GUN_SIGDIRMA_BOSLUK = 8;
/** #1321: gün sığdırmasının alt payı — en büyük durak pininin konumun altına taşan kısmı + boşluk (eskisi düz 24'tü). */
export const GUN_SIGDIRMA_ALT = DURAK_PIN_ALT_TASMA + GUN_SIGDIRMA_BOSLUK;
/** #1321: üst pay başlık alanının altından (#1373 KK3: tanımı `geo.ts`'te, Gezi sayfası üst haritasıyla tek kaynak). */
export { GUN_SIGDIRMA_UST };

/**
 * #55 §A5 · #1321: Plan gün haritasının sığdırması — otel + günün durakları. Üstte başlık + `GUN_SIGDIRMA_UST`, altta
 * `GUN_SIGDIRMA_ALT`; alt sayfanın yüksekliği harita kabuğunda (`altBosluk`) eklenir. Paylar noktaya değil işaretçinin kenarına
 * göre: nokta payın içinde kalsa da adı ve puanı konumun altına taşan pin sayfanın arkasında kalmasın. Nokta yoksa sığdırma yok.
 */
export function gunSigdirmasi(noktalar: Konum[], ustYukseklik: number): HaritaSigdirma | undefined {
  return noktalar.length ? { noktalar, ust: ustYukseklik + GUN_SIGDIRMA_UST, alt: GUN_SIGDIRMA_ALT } : undefined;
}

export function programPinleri(secenek: {
  /** #56: her günün başlangıç / bitiş oteli. */
  gunUclari: Map<string, GunUcNoktalari>;
  mekanlar: Mekan[];
  duraklar: Durak[];
  gunler: Gun[];
  tempolar: Map<string, TempoSonucu>;
  adlar: Record<string, HafifYer> | undefined;
  /**
   * #1437: bizim içeriğimizdeki ad (il listesi, rehber; `useBilinenMekanlar().icerikAdi`). Verilirse pinin altındaki ad önce
   * buradan — alt sayfadaki liste (#1256) ile aynı kaynak; yoksa Google adı (`adlar`).
   */
  icerikAdi?: (placeId: string) => string | null;
  seciliGunId: string | undefined;
  /** Pin paneli açık olan mekan (places.id). */
  seciliMekanId: string | null;
  /**
   * #310 KK1: gezi günü sıradaki (ya da buradasın) durağın mekanı — kart açık olsun olmasın seçili durak görünümünde (Mandalina
   * kare, numara, adı hiç gizlenmez). Gezi günü dışında null.
   */
  siradakiMekanId?: string | null;
  /** Tamamlanan durakların mekan kimlikleri (yalnız bugün). */
  tamamlananMekanIds: Set<string>;
  /** Kullanıcı konumu (yalnız seyahat gününde). */
  konum: Konum | null;
}): HaritaPini[] {
  const { gunUclari, mekanlar, duraklar, gunler, tempolar, adlar, icerikAdi, seciliGunId, seciliMekanId, siradakiMekanId = null, tamamlananMekanIds, konum } = secenek;
  const durakIle = new Map(duraklar.map((d) => [d.place_ref, d]));
  const gunIndex = new Map(gunler.map((g) => [g.id, g.index]));
  // #30: pin numarası = gün içi sıra (§5.1 ya da elle); rota çizgisiyle okunur.
  const gunSiralari = new Map<string, number>();
  for (const g of gunler) tempolar.get(g.id)?.sira.forEach((mekanId, i) => gunSiralari.set(mekanId, i + 1));

  const pinler: HaritaPini[] = [];
  pinler.push(...otelPinleri(gunler, gunUclari, seciliGunId));
  for (const m of mekanlar) {
    const d = durakIle.get(m.id);
    const idx = d ? gunIndex.get(d.day_id) : undefined;
    const hafif = adlar?.[m.place_id];
    const seciliGunde = !!d && d.day_id === seciliGunId;
    const secili = m.id === seciliMekanId || (seciliGunde && m.id === siradakiMekanId);
    // #318: Google koordinatı boşalmış mekan haritada pin olmaz (listede kalır); numarası diğerlerinde aynı kalır.
    const mekanKonumu = konumu(m);
    if (!mekanKonumu) continue;
    // #140 KK4: güne atanmamış mekanlar Program haritasında yok (Listem'de).
    if (!idx) continue;
    // #61 §5: numara yalnız seçili günün pinlerinde (diğer günler numarasız küçük, yarı saydam nokta; rota yok).
    const sira = seciliGunde ? gunSiralari.get(m.id) : undefined;
    pinler.push(
      gunDuragiPini({
        id: `m:${m.id}`,
        konum: mekanKonumu,
        gunNo: idx,
        sira,
        // #1437: listeyle aynı ad (bizim içeriğimiz önce, sonra Google adı).
        ad: gorunenAd(icerikAdi?.(m.place_id), hafif?.ad),
        puan: hafif?.puan ?? null,
        yorumSayisi: hafif?.puan_sayisi ?? null,
        secili,
        // KK5: seçili günün pinleri tam renk; diğer günler soluk (seçili pin hariç).
        opaklik: seciliGunde || secili ? 1 : SOLUK_PIN,
        tamam: seciliGunde && tamamlananMekanIds.has(m.id),
      }),
    );
  }
  // #310 KK4: konum noktası Gece.
  if (konum) pinler.push(konumPini('konum', konum));
  return pinler;
}

/**
 * #56 §6: her otel tek pin (aynı otel birden çok günde kullanılsa da). Seçili günün başlangıç / bitiş otelleri tam
 * renk, diğer günlerinkiler soluk.
 */
export function otelPinleri(gunler: Gun[], gunUclari: Map<string, GunUcNoktalari>, seciliGunId: string | undefined): HaritaPini[] {
  const oteller = new Map<string, { konum: Konum; secili: boolean }>();
  for (const g of gunler) {
    const u = gunUclari.get(g.id);
    for (const n of [u?.baslangic, u?.bitis]) {
      if (!n) continue;
      const onceki = oteller.get(n.key);
      const secili = g.id === seciliGunId || !!onceki?.secili;
      oteller.set(n.key, { konum: { lat: n.lat, lng: n.lng }, secili });
    }
  }
  return [...oteller].map(([key, o]) => otelPini(`otel:${key}`, o.konum, { soluk: !o.secili }));
}

export function programCizgileri(secenek: {
  gunler: Gun[];
  tempolar: Map<string, TempoSonucu>;
  seciliGunId: string | undefined;
  seciliNoktalar: MatrisNoktasi[];
  rotalar: RotaHaritasi;
  bacak: BacakKaynagi;
  /** #42 KK7: seçili günde geçilen bacak sayısı (otel→1 dahil); bu kadar bacak soluk çizilir. */
  gecilenBacak: number;
}): HaritaCizgisi[] {
  const { gunler, tempolar, seciliGunId, seciliNoktalar, rotalar, bacak, gecilenBacak } = secenek;
  return gunler.flatMap((g): HaritaCizgisi[] => {
    const tp = tempolar.get(g.id);
    if (!tp || tp.sira.length === 0) return [];
    // #77: çizgi kimliği her günde BACAK bazlı ve rota gelsin gelmesin aynı (`rota:<gün>:<from>><to>`): gün seçimi ya da rota
    // gelişi işaretçiyi kaldırıp yeniden kurmak yerine aynı Polyline'ın özelliklerini günceller (Android'de kaldırılan çizgi
    // hayalet kalabiliyordu). Anahtarlar seçili günün matris anahtarlarıyla aynı (mekan: place_id, otel: stay anahtarı).
    const kimlikler = new Map<string, number>();
    const kimlik = (fromKey: string, toKey: string) => {
      const cift = `${fromKey}>${toKey}`;
      const tekrar = kimlikler.get(cift) ?? 0;
      kimlikler.set(cift, tekrar + 1);
      return `rota:${g.id}:${cift}${tekrar ? `#${tekrar}` : ''}`;
    };
    // #91 A (docs/05 v1.8 §3): yalnız seçili günün rotası çizilir. Diğer günler için HİÇBİR çizgi üretilmez — ne düz,
    // ne %32 ince, ne kuş uçuşu; durakları soluk nokta olarak kalır (programPinleri). Boş gün planlarken ekran temiz.
    if (g.id !== seciliGunId) return [];
    // #33: seçili gün bacak bacak gerçek yol; #65: araba bacağı yürümeyle aynı düz çizgi (ok yok); rota gelene kadar kuş
    // uçuşu ince kesikli. #95 (docs/05 v1.9 §4): HER bacakta süre hapı — yürüme `yuru` (siyah), araba `araba` (rota tonu);
    // geçilen bacakta hap yok. (#59 §C'nin "yürüyüş süresi haritada yok" kuralı 12 Eki'de kalktı.)
    // #51: kimlik bacağın uçlarından (from>to) ve kaynağından türer — sıra değişince eski çizgi/etiket yeniden
    // kullanılmaz (Android Polyline/Marker eski koordinatta kalıyordu); aynı çift iki kez geçerse sıra no ayırır.
    return bacakListesi(seciliNoktalar, true).flatMap((b, i): HaritaCizgisi[] => {
      const gecildi = i < gecilenBacak;
      const cift = `${b.from.key}>${b.to.key}`;
      const id = kimlik(b.from.key, b.to.key);
      // #329 KK3 (kanvas 24b-A notu: "Haritada 1 ve 3 görünür, 2 görünmez"): arada konumsuz durak var — yol bilinmiyor; çizgi
      // ve hap yok, rota istenmez. Geçilen bacak sayımı (`i`) korunur.
      if (b.kopuk) return [];
      const r = rotalar[cift];
      const a = { lat: b.from.lat, lng: b.from.lng };
      const z = { lat: b.to.lat, lng: b.to.lng };
      // #101: mod elle seçimden ya da 40 dk kuralından (bacak kaynağı `secim` taşır). Rota geldiyse süreler rotadan (yürüme
      // `seconds`, araba `drive_seconds`); elle seçim yoksa sunucunun otomatik önerisi (mode DRIVE = 40 dk üstü) geçerli.
      const k = bacak(a, z);
      // #1025 KK5: rotasız bacak (seconds -1) yalnız araba yolu taşır; yürüme süresi bacak kaynağından (matris ya da kestirim).
      const yuruBilinmez = !!r && r.seconds < 0;
      const m = bacakModu(
        a,
        z,
        r
          ? {
              yuruyusSn: yuruBilinmez ? k.yuruyusSn : r.seconds,
              taksiSn: r.drive_seconds ?? null,
              kestirim: yuruBilinmez && (k.secim ?? null) !== 'araba' ? k.kestirim : false,
              secim: k.secim ?? (r.mode === 'DRIVE' && r.drive_seconds ? 'araba' : null),
            }
          : k,
      );
      const dk = Math.max(1, Math.round(m.sn / 60));
      // #907 KK3: çizgi tek kuraldan (`gunCizgisi`): yürüme `polyline`, araba `drive_polyline` (#904); yol yoksa kuş uçuşu
      // tahmini. Eski satırlarda (migration öncesi: mode DRIVE, `drive_polyline` yok) `polyline` araba yoludur → yürüme yolu yok.
      const eskiAraba = !!r && r.mode === 'DRIVE' && !r.drive_polyline;
      return [
        gunCizgisi({
          id,
          a,
          z,
          gunNo: g.index,
          mod: m.mod === 'taksi' ? 'araba' : 'yuru',
          rota: r ? { yuruYolu: eskiAraba ? null : r.polyline || null, arabaYolu: r.drive_polyline || null } : null,
          gecildi,
          // #95: her bacakta süre hapı (yürüme `yuru`, araba `araba`); kestirimde "~".
          sure: `${r && !m.kestirim ? '' : '~'}${dk} dk`,
        }),
      ];
    });
  });
}

/** #310 KK2: konum durağa bu kadar yakınsa (buradasın yarıçapının altı) çizgi çizilmez. */
export const KONUM_CIZGI_EN_AZ_M = 30;

/**
 * #310 KK2 (kanvas `Harita_GeziGunu`): gezi gününde kullanıcının konumundan sıradaki durağa Mandalina kesik çizgi. Yol
 * önbellekteki yürüme rotasından (`walk_cache`, sıradaki durağa gelen bacak): kullanıcı o yolun 120 m (`UC_PAYI_M`)
 * yakınındaysa çizgi yolun en yakın noktasından durağa yolu izler; değilse, rota yoksa ya da yol kullanılamazsa
 * (`rotaNoktalari` düz çizgiye düştüyse) kuş uçuşu düz çizgi. Yeni Routes isteği yapılmaz.
 */
export function konumCizgisi(secenek: {
  konum: Konum | null;
  /** Sıradaki durağın matris anahtarı (place_id) ve konumu. */
  hedef: { key: string; konum: Konum | null } | null;
  seciliNoktalar: MatrisNoktasi[];
  rotalar: RotaHaritasi;
}): HaritaCizgisi | null {
  return konumCizgisiYolu(konumYolu(secenek));
}

/** #873 KK3: konumdan sıradaki durağa çizilen yol — `yoldan`: önbellekteki yürüme yolunu izliyor (değilse kuş uçuşu düz çizgi). */
export type KonumYolu = { noktalar: Konum[]; yoldan: boolean };

/** `konumYolu`'ndan haritadaki Mandalina kesik çizgi. */
export function konumCizgisiYolu(yol: KonumYolu | null): HaritaCizgisi | null {
  return yol ? konumCizgisiCekirdek(yol.noktalar) : null;
}

/**
 * #310 KK2 · #873 KK3: çizginin noktaları (kural `konumCizgisi`'nin açıklamasında). Kart da aynı yolu kullanır: `yoldan` ise
 * kalan mesafe bu noktaların uzunluğu (`yolUzunluguM`), değilse kuş uçuşu kestirimi.
 */
export function konumYolu(secenek: {
  konum: Konum | null;
  hedef: { key: string; konum: Konum | null } | null;
  seciliNoktalar: MatrisNoktasi[];
  rotalar: RotaHaritasi;
}): KonumYolu | null {
  const { konum, hedef, seciliNoktalar, rotalar } = secenek;
  if (!konum || !hedef?.konum) return null;
  const z = hedef.konum;
  if (mesafeM(konum, z) < KONUM_CIZGI_EN_AZ_M) return null;
  const duz: KonumYolu = { noktalar: [konum, z], yoldan: false };
  const bacak = bacakListesi(seciliNoktalar, true).find((b) => b.to.key === hedef.key && !b.kopuk);
  const r = bacak ? rotalar[`${bacak.from.key}>${bacak.to.key}`] : undefined;
  // Eski satırlarda (mode DRIVE, araba yolu yok) `polyline` araba yoludur: yürüme yolu yok.
  const yol = r && !(r.mode === 'DRIVE' && !r.drive_polyline) ? r.polyline : null;
  if (!bacak || !yol) return duz;
  const noktalar = rotaNoktalari(yol, { lat: bacak.from.lat, lng: bacak.from.lng }, z);
  if (noktalar.length < 3) return duz;
  let enYakin = 0;
  let enYakinM = Infinity;
  noktalar.forEach((n, i) => {
    const m = mesafeM(konum, n);
    if (m < enYakinM) {
      enYakinM = m;
      enYakin = i;
    }
  });
  if (enYakinM > UC_PAYI_M) return duz;
  const kalan = noktalar.slice(enYakin);
  return kalan.length >= 2 ? { noktalar: [konum, ...kalan], yoldan: true } : duz;
}

/** #873 KK3: çoklu çizginin uzunluğu (metre). */
export function yolUzunluguM(noktalar: Konum[]): number {
  let m = 0;
  for (let i = 1; i < noktalar.length; i++) m += mesafeM(noktalar[i - 1], noktalar[i]);
  return m;
}

/**
 * #904 KK3: gün çizgilerinden en az biri gerçek yol yerine kuş uçuşu tahmini mi (rota istendi ve yüklenmesi bitti; hata
 * verdiyse walk_cache'ten gelenler gerçek yol sayılır)? Gün başlığında bir kez "Yol çizgisi alınamadı; tahmini gösteriliyor" notu bundan çıkar; sessiz düşüş yok.
 * Rota hiç istenmediyse (ağ kapalı ekran) not yok.
 */
export function yolCizgisiAlinamadi(secenek: { istendi: boolean; yukleniyor: boolean; cizgiler: HaritaCizgisi[] }): boolean {
  // Hata tek başına not değildir: yenileme hatasında eski gerçek yol (ya da walk_cache) çiziliyorsa not yok.
  return tahminiCizgiVar(secenek);
}
