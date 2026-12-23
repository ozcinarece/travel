// #754 Gezilerim v17 (UX önerileri kanvası, satır r35 "Gezilerim v17": `Gezilerim_v17_Secim` · `Gezilerim_v17_SilOnay`, not
// `nSec17`): basılı tutunca çoklu seçim, toplu silme / ayrılma. Saf kurallar (test edilir) ve seçim kancası burada; ekran
// parçaları `components/seyahatler/SecimModu.tsx`'te. Yetki RLS'de (trips_delete = sahip, members_delete = kendi satırın).
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, Platform, type View } from 'react-native';

import { useSeyahattenAyril } from '@/features/davet/sorgular';
import { sahipMi } from '@/features/seyahatler/silme';
import { useSeyahatSil } from '@/features/seyahatler/sorgular';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';
import { erisimOdagi } from '@/lib/erisimOdagi';
import { ayrilmaEkli, bulunmaEkli, dahiBaglaci } from '@/lib/ek';
import { useOturum } from '@/lib/oturum';
import type { SeyahatOzet } from '@/lib/tipler';

/** Onay metninin bir parçası; `kalin` gezi adları (kanvasta kalın). */
export type Parca = { metin: string; kalin?: boolean };

/** KK4: seçimin üç grubu. */
export type SilmeGruplari = {
  /** 1. Sahibi olduğun, tek başına olduğun geziler: kalıcı olarak silinir. */
  tek: SeyahatOzet[];
  /** 2. Sahibi olduğun ortak geziler: herkes için silinir. */
  ortak: SeyahatOzet[];
  /** 3. Sahibi olmadığın geziler: ayrılırsın, diğerleri için durur. */
  ayril: SeyahatOzet[];
};

export function silmeGruplari(secilen: readonly SeyahatOzet[], benId: string | null | undefined): SilmeGruplari {
  const g: SilmeGruplari = { tek: [], ortak: [], ayril: [] };
  for (const sy of secilen) {
    if (!sahipMi(sy.members, benId ?? undefined)) g.ayril.push(sy);
    else if (sy.members.some((m) => m.user_id !== benId)) g.ortak.push(sy);
    else g.tek.push(sy);
  }
  return g;
}

/** "A", "A ve B", "A, B ve C" — her ad ayrı parça (kalın), bağlaçlar düz. */
function adlarParcasi(adlar: readonly Parca[][]): Parca[] {
  const sonuc: Parca[] = [];
  adlar.forEach((ad, i) => {
    if (i > 0) sonuc.push({ metin: i === adlar.length - 1 ? t('gezilerimV17.ve') : ', ' });
    sonuc.push(...ad);
  });
  return sonuc;
}

/** Gezi adı kalın, eki düz: "**Bursa Gezisi**'nde". Ek bulunamazsa (adın sonu harf değil) "gezisinde" gibi yedek kelime. */
function ekliAd(ad: string, ekle: (ad: string) => string | null, yedek: string): Parca[] {
  const ekli = ekle(ad);
  const temiz = ad.trim();
  return [{ metin: temiz, kalin: true }, { metin: ekli ? ekli.slice(temiz.length) : ` ${yedek}` }];
}

/**
 * KK4 · grup 2: gezideki diğer kişiler (ben hariç). Adı görünen en çok iki kişi "Ayşe ve Mert de"; daha fazlası "Ayşe ve 3 kişi
 * daha". #510: adı gizli (boş) üye adıyla yazılmaz, "1 kişi daha" diye sayılır.
 */
export function kisilerMetni(uyeler: SeyahatOzet['members'], benId: string | null | undefined): string {
  const digerleri = uyeler.filter((u) => u.user_id !== benId);
  const adlar = digerleri.map((u) => u.display_name.trim().split(/\s+/)[0]).filter(Boolean);
  const gizli = digerleri.length - adlar.length;
  if (gizli === 0 && adlar.length <= 2) {
    const metin = adlar.length === 2 ? `${adlar[0]}${t('gezilerimV17.ve')}${adlar[1]}` : adlar[0];
    return `${metin} ${dahiBaglaci(adlar[adlar.length - 1])}`;
  }
  if (adlar.length === 0) return t('gezilerimV17.kisiDahaYalniz', { n: digerleri.length });
  return t('gezilerimV17.kisiDaha', { ad: adlar[0], n: digerleri.length - 1 });
}

/** `{ad}` yer tutuculu şablonu parçalara böler; yer tutucunun yerine verilen parçalar girer. */
export function sablonParcala(sablon: string, degerler: Record<string, Parca[]>): Parca[] {
  const sonuc: Parca[] = [];
  let son = 0;
  for (const m of sablon.matchAll(/\{(\w+)\}/g)) {
    if (m.index > son) sonuc.push({ metin: sablon.slice(son, m.index) });
    sonuc.push(...(degerler[m[1]] ?? [{ metin: m[0] }]));
    son = m.index + m[0].length;
  }
  if (son < sablon.length) sonuc.push({ metin: sablon.slice(son) });
  return sonuc;
}

/** KK4: onay sayfasının maddeleri; yalnız boş olmayan gruplar, ortak gezilerde her gezi ayrı madde (kişileri ayrı). */
export function onayMaddeleri(g: SilmeGruplari, benId: string | null | undefined): Parca[][] {
  const maddeler: Parca[][] = [];
  if (g.tek.length > 0) maddeler.push(sablonParcala(t('gezilerimV17.tekSil'), { adlar: adlarParcasi(g.tek.map((sy) => [{ metin: seyahatAdi(sy), kalin: true }])) }));
  for (const sy of g.ortak)
    maddeler.push(
      sablonParcala(t('gezilerimV17.ortakSil'), {
        gezi: ekliAd(seyahatAdi(sy), bulunmaEkli, t('gezilerimV17.bulunmaYedek')),
        kisiler: [{ metin: kisilerMetni(sy.members, benId) }],
      }),
    );
  if (g.ayril.length > 0) {
    const adlar = g.ayril.map((sy, i) => (i === g.ayril.length - 1 ? ekliAd(seyahatAdi(sy), ayrilmaEkli, t('gezilerimV17.ayrilmaYedek')) : [{ metin: seyahatAdi(sy), kalin: true }]));
    maddeler.push(sablonParcala(t('gezilerimV17.ayrilSil'), { geziler: adlarParcasi(adlar) }));
  }
  return maddeler;
}

/** Seçimin tamamı ayrılma mı (sahibi olmadığın geziler)? O zaman onayda ve düğmelerde "sil" denmez (#761 inceleme 2). */
export function yalnizAyrilma(g: SilmeGruplari): boolean {
  return g.ayril.length > 0 && g.tek.length === 0 && g.ortak.length === 0;
}

export type TopluSonuc = { silinen: number; ayrilan: number; hatali: number };

/** Seçimde hem silinecek hem ayrılınacak gezi var mı? */
function karisikMi(g: SilmeGruplari): boolean {
  return g.ayril.length > 0 && g.tek.length + g.ortak.length > 0;
}

/**
 * KK5 · #761 inceleme 2 · #763 KK+1 · KK+2: "3 gezi silindi", "2 geziden ayrıldın", karışıkta "2 gezi silindi, 1 geziden
 * ayrıldın". Hata varsa sonuna yalnız silmede ", 1 silinemedi", yalnız ayrılmada ", 1 ayrılamadı", karışıkta ", 1 işlenemedi".
 * Hiçbiri olmadıysa silme, ayrılma ya da (karışıkta) "Yapılamadı. Tekrar dene."
 */
export function sonucMetni(sonuc: TopluSonuc, g: SilmeGruplari): string {
  const { silinen, ayrilan, hatali } = sonuc;
  if (silinen === 0 && ayrilan === 0) return t(karisikMi(g) ? 'gezilerimV17.yapilamadi' : yalnizAyrilma(g) ? 'davet.grup.ayrilHata' : 'seyahatler.silHata');
  const parcalar: string[] = [];
  if (silinen > 0) parcalar.push(t('gezilerimV17.silindi', { n: silinen }));
  if (ayrilan > 0) parcalar.push(t('gezilerimV17.ayrildin', { n: ayrilan }));
  if (hatali > 0) parcalar.push(t(karisikMi(g) ? 'gezilerimV17.islenemedi' : yalnizAyrilma(g) ? 'gezilerimV17.ayrilamadi' : 'gezilerimV17.silinemedi', { h: hatali }));
  return parcalar.join(', ');
}

/**
 * #794 KK2 · #840 KK3: hata sonrası tek duyuru: sonuç ve kalan seçim `tr.json`'daki şablonla ("{sonuc}. {n} seçildi").
 * Hiçbiri işlenemediyse sonuç zaten tam cümledir ("Silinemedi. Tekrar dene."); o zaman araya ikinci nokta konmaz
 * (`duyuruCumle`). Noktalama koddaki bir regex'le değil, sonucun türünden seçilir.
 */
export function hataDuyurusu(sonuc: TopluSonuc, g: SilmeGruplari, kalanSayi: number, metin = sonucMetni(sonuc, g)): string {
  const hicbiri = sonuc.silinen === 0 && sonuc.ayrilan === 0;
  return t(hicbiri ? 'gezilerimV17.duyuruCumle' : 'gezilerimV17.duyuru', { sonuc: metin, n: kalanSayi });
}

/** KK5: seçilenleri sırayla siler ya da ayrılır; biri hata verirse diğerleri sürer. #763 KK2: düşenlerin kimlikleri de döner. */
export async function topluCalistir(
  g: SilmeGruplari,
  sil: (id: string) => Promise<unknown>,
  ayril: (id: string) => Promise<unknown>,
): Promise<TopluSonuc & { hataliIdler: string[] }> {
  const sonuc = { silinen: 0, ayrilan: 0, hatali: 0, hataliIdler: [] as string[] };
  const isler: readonly (readonly [string, () => Promise<unknown>, 'silinen' | 'ayrilan'])[] = [
    ...g.tek.map((sy) => [sy.id, () => sil(sy.id), 'silinen'] as const),
    ...g.ortak.map((sy) => [sy.id, () => sil(sy.id), 'silinen'] as const),
    ...g.ayril.map((sy) => [sy.id, () => ayril(sy.id), 'ayrilan'] as const),
  ];
  for (const [id, is, tur] of isler) {
    try {
      await is();
      sonuc[tur]++;
    } catch {
      sonuc.hatali++;
      sonuc.hataliIdler.push(id);
    }
  }
  return sonuc;
}

/** KK2: seçim kümesinde bir geziyi açar ya da kapatır; küme boşalırsa mod kapanır (null). */
export function secimDegistir(secili: ReadonlySet<string> | null, id: string): Set<string> | null {
  const yeni = new Set(secili ?? []);
  if (yeni.has(id)) yeni.delete(id);
  else yeni.add(id);
  return yeni.size > 0 ? yeni : null;
}

/** KK2: "Tümünü seç"; hepsi seçiliyken "Seçimi kaldır" → seçim 0 → mod kapanır. */
export function tumunuDegistir(secili: ReadonlySet<string> | null, idler: readonly string[]): Set<string> | null {
  const hepsi = idler.length > 0 && idler.every((id) => secili?.has(id));
  return hepsi || idler.length === 0 ? null : new Set(idler);
}

/**
 * Seçim modu: `liste` ekranda seçilebilen geziler (sırasıyla). Liste değişirse (gezi silindi, ayrıldın) seçim listede kalanlarla
 * sınırlanır. Android geri tuşu modu kapatır; dinleyici yalnız ekran odaktayken kuruludur (başka sekmede geri tuşu yutulmaz).
 */
export function useTopluSecim(liste: readonly SeyahatOzet[], onBildirim: (metin: string) => void) {
  const { session } = useOturum();
  const benId = session?.user.id;
  const qc = useQueryClient();
  const silK = useSeyahatSil();
  const ayrilK = useSeyahattenAyril();
  const [ham, setHam] = useState<Set<string> | null>(null);
  const [onayAcik, setOnayAcik] = useState(false);
  const [calisiyor, setCalisiyor] = useState(false);
  // Onaya basıldığı andaki seçim: silindikçe liste kısalır, ama sayaç, sayfa ve mod iş bitene kadar bu seçimle kalır.
  const [donmus, setDonmus] = useState<SeyahatOzet[] | null>(null);
  // #763 KK1: modu açan (basılı tutulan) gezi; seçim ekranı açılınca bu satır görünür kalır.
  const [ilkId, setIlkId] = useState<string | null>(null);
  const kosuyor = useRef(false);
  // #794 KK3: toplu değişiklik sayacı; "N seçildi" yalnız bu artınca duyurulur (tek satır dokunuşunda değil).
  const [topluSurum, setTopluSurum] = useState(0);

  const idler = useMemo(() => liste.map((sy) => sy.id), [liste]);
  const canli = useMemo(() => (ham ? liste.filter((sy) => ham.has(sy.id)) : []), [ham, liste]);
  const secilen = donmus ?? canli;
  const acik = secilen.length > 0;

  // #840 KK4: ✕, "Seçimi kaldır" ya da Android geri ile moddan çıkınca ekran okuyucu odağı modu açan satıra döner
  // (`useOdakDonusu`). Silme sonrası kapanışta dönülmez (satır gitmiş olabilir; sonuç bildirimi okunur).
  const [donusId, setDonusId] = useState<string | null>(null);
  const donusTamam = useCallback(() => setDonusId(null), []);
  /** `odakDon: false`: başka ekrana geçerken (Tekrar kur) odak gizlenen sekmedeki karta taşınmaz. */
  const kapat = (o?: { odakDon?: boolean }) => {
    if (kosuyor.current) return;
    if (o?.odakDon !== false) setDonusId(ilkId);
    setHam(null);
    setOnayAcik(false);
  };
  const onayKapat = () => {
    if (!kosuyor.current) setOnayAcik(false);
  };

  useFocusEffect(
    useCallback(() => {
      if (!acik) return;
      const abone = BackHandler.addEventListener('hardwareBackPress', () => {
        if (kosuyor.current) return true;
        if (onayAcik) setOnayAcik(false);
        else {
          setDonusId(ilkId);
          setHam(null);
          setOnayAcik(false);
        }
        return true;
      });
      return () => abone.remove();
    }, [acik, onayAcik, ilkId]),
  );

  const gruplar = useMemo(() => silmeGruplari(secilen, benId), [secilen, benId]);
  const maddeler = useMemo(() => onayMaddeleri(gruplar, benId), [gruplar, benId]);
  const kalan = (s: Set<string> | null) => s && new Set([...s].filter((x) => idler.includes(x)));
  /** Silme sürerken seçim değişmez. */
  const seciminDegis = (f: (s: Set<string> | null) => Set<string> | null) => {
    if (!kosuyor.current) setHam((s) => f(kalan(s)));
  };

  const calistir = async () => {
    // Çift dokunuş aynı gezileri ikinci kez silmesin.
    if (kosuyor.current) return;
    kosuyor.current = true;
    const g = gruplar;
    setDonmus(secilen);
    setCalisiyor(true);
    // #763 KK2: bir kısmı ya da hepsi düşerse mod açık kalır, yalnız işlenemeyenler seçili kalır. Beklenmeyen bir hatada da
    // (sonuç yok) seçim olduğu gibi durur; hiçbir gezi sessizce seçimden düşmez.
    let kalanSecim: Set<string> | null = new Set(secilen.map((sy) => sy.id));
    try {
      const sonuc = await topluCalistir(g, (id) => silK.mutateAsync(id), (id) => ayrilK.mutateAsync(id));
      if (sonuc.hatali > 0) void qc.invalidateQueries({ queryKey: ['seyahatler'] });
      kalanSecim = sonuc.hataliIdler.length > 0 ? new Set(sonuc.hataliIdler) : null;
      const metin = sonucMetni(sonuc, g);
      onBildirim(metin);
      // #794 KK2 · KK3: iOS'ta kısmen ya da tamamen düşünce sonuç ve kalan seçim tek duyuruda okunur. İki ayrı duyuru olsaydı
      // ikincisi birincisini keserdi. #840 KK5: duyuru kuyruğa alınır; onay katmanının kapanışı onu kesmez.
      // #840 KK6: Android'de sonuç bildirimi `accessibilityLiveRegion` ile okunur; sayaç artık canlı bölge olmadığı için kalan
      // seçim ayrıca duyurulur.
      if (sonuc.hataliIdler.length > 0) {
        const n = sonuc.hataliIdler.length;
        if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibilityWithOptions(hataDuyurusu(sonuc, g, n, metin), { queue: true });
        else if (Platform.OS === 'android') AccessibilityInfo.announceForAccessibility(t('gezilerimV17.secildi', { n }));
      }
    } finally {
      kosuyor.current = false;
      setCalisiyor(false);
      setDonmus(null);
      setHam(kalanSecim);
      setOnayAcik(false);
    }
  };

  return {
    acik,
    secilen,
    seciliMi: (id: string) => acik && secilen.some((sy) => sy.id === id),
    hepsiSecili: acik && idler.length > 0 && idler.every((id) => secilen.some((sy) => sy.id === id)),
    /** KK1: basılı tutulan gezi seçili gelir. */
    baslat: (id: string) => {
      if (kosuyor.current) return;
      setIlkId(id);
      // Önceki çıkıştan kalan (henüz verilmemiş) odak dönüşü yeni moda taşınmasın.
      setDonusId(null);
      seciminDegis(() => new Set([id]));
    },
    /** #763 KK1: modu açan gezi (seçim ekranı bu satırı görünür tutar). */
    ilkId,
    degistir: (id: string) => seciminDegis((s) => secimDegistir(s, id)),
    tumunu: () => {
      if (kosuyor.current) return;
      // "Seçimi kaldır" modu kapatır: ✕ ile aynı odak dönüşü (#840 KK4).
      if (tumunuDegistir(kalan(ham), idler) === null) setDonusId(ilkId);
      seciminDegis((s) => tumunuDegistir(s, idler));
      setTopluSurum((n) => n + 1);
    },
    /** #794 KK3: Tümünü seç / Seçimi kaldır her basışta artar; seçim ekranı bununla "N seçildi" duyurur. */
    topluSurum,
    kapat,
    /** #840 KK4: odağın döneceği satır (mod ✕ / "Seçimi kaldır" / geri ile kapandıysa); `donusTamam` ile sıfırlanır. */
    donusId,
    donusTamam,
    onayAcik,
    onayAc: () => setOnayAcik(true),
    onayKapat,
    gruplar,
    /** Seçimin tamamı ayrılma: başlık "N geziden ayrılınsın mı?", düğmeler "Ayrıl". */
    yalnizAyril: yalnizAyrilma(gruplar),
    maddeler,
    calisiyor,
    calistir,
  };
}

export type TopluSecim = ReturnType<typeof useTopluSecim>;

/** #840 KK4: liste yeniden çizilip yerine oturunca odak verilir (`HaritaListe` ile aynı bekleme). */
export const ODAK_DONUS_GECIKME = 350;

/**
 * #840 KK4: moddan çıkınca ekran okuyucu odağını modu açan karta taşır. Ekran kartlara `odakRef(sy.id)` verir; mod kapanıp
 * liste yeniden çizilince `donusId`'nin kartı odaklanır. Kart listede yoksa bir şey yapılmaz. Ayrı bir duyuru yok.
 */
export function useOdakDonusu(secim: Pick<TopluSecim, 'acik' | 'donusId' | 'donusTamam'>) {
  const gorunumler = useRef(new Map<string, View>());
  const geriCagrilar = useRef(new Map<string, (v: View | null) => void>());
  const { acik, donusId, donusTamam } = secim;
  useEffect(() => {
    if (acik || !donusId) return;
    const zaman = setTimeout(() => {
      erisimOdagi(gorunumler.current.get(donusId) ?? null);
      donusTamam();
    }, ODAK_DONUS_GECIKME);
    return () => clearTimeout(zaman);
  }, [acik, donusId, donusTamam]);
  /** Kimlik başına sabit ref geri çağrısı (her çizimde yeniden bağlanmaz). */
  return useCallback((id: string) => {
    let cb = geriCagrilar.current.get(id);
    if (!cb) {
      cb = (v: View | null) => {
        if (v) gorunumler.current.set(id, v);
        else gorunumler.current.delete(id);
      };
      geriCagrilar.current.set(id, cb);
    }
    return cb;
  }, []);
}
