// #835 (UX önerileri kanvası r38 "Harita v24 · ONAYLI": `YerEkle_v24_TumIl`, `YerEkle_v24_BolgeKategori`, not `nHarita24`):
// bölünmüş harita–liste. Yer ekle ve sihirbazın "Neleri görmek istersin?" adımı aynı bileşeni kullanır (KK1, KK8):
// [üst (arama + süzgeç)] → bölge hapları → sabit 300 pt harita → kategori sekmeleri → kaydırılan liste. Liste kayınca harita
// yerinde kalır (harita listenin dışında). Kümeleme, yüzen kart ve çekmece yok. Google / Routes isteği yok: bölgeler, pinler,
// uzaklık ve süre eldeki listeden ve kendi konum verimizden.
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View, type AccessibilityActionEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { kadraj, odakIstegi } from '@/components/harita/cekirdek/kamera';
import { HaritaCekirdegi } from '@/components/harita/HaritaCekirdegi';
import type { HaritaBolgesi, HaritaOdagi, HaritaPini, HaritaSigdirma, Konum } from '@/components/harita/tipler';
import { V18EkleDugmesi, v18EkleEtiketi } from '@/components/kesfet/YerEkleSatiri';
import { KategoriSekmeleri } from '@/components/ortak/KategoriSekmeleri';
import { EklemeDurumSatiri } from '@/components/ui/EklemeDurumSatiri';
import { Sekme, SekmeSatiri } from '@/components/ortak/Sekme';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import type { IlKategori } from '@/features/yonetim/ilOneri';
import { alandakiler, bolgedekiler, bolgeHapSatiri, bolgeleriTuret, gecerliBolge, gorunurPinler, kategoriyeGore, oneriPinleri, pinBicimi, pinYeri, satirAltMetni, type V24Yer } from '@/features/yerler/haritaV24';
import { t } from '@/i18n';
import { yonelmeEkli } from '@/lib/ek';
import { anaV5, renk, yazi } from '@/theme';

/** Kanvas: sabit harita yüksekliği (sürüklenebilir çekmece değil). */
export const HARITA_YUKSEKLIK = 300;
/** Satır ölçüm tahmini (12 + 32/40 + 12 + 1): kaydırma hedefi ölçülmediyse. */
const TAHMINI_SATIR = 66;
/** KK2: bölge / il kadrajının kenar payları (px). */
const KADRAJ_UST = 40;
const KADRAJ_ALT = 16;

export type HaritaListeYeri = V24Yer & { kategoriAdi: string };

type Props = {
  /** Bütün yerler (il listesi `sira` sırasıyla ya da KK10'da Google önerileri); `no` liste numarası. */
  yerler: readonly HaritaListeYeri[];
  /** KK5: dolu kategoriler (Hepsi + bunlar). null: kategori sekmesi yok (KK10'da `sekmeler` verilebilir). */
  kategoriler: readonly IlKategori[] | null;
  /**
   * KK10: il listesi olmayan yerde Google önerilerinin mevcut kümeleri (Keşfet hızlı çipleri, sihirbaz çipleri) aynı altı çizili
   * sekme görünümünde. Seçim dışarıda (mevcut istek yolu); `yerler` zaten seçili sekmenin yerleri.
   */
  sekmeler?: { ogeler: readonly { id: string; baslik: string }[]; secili: string; onSec: (id: string) => void } | null;
  /** KK10: liste yükleniyor (Google önerileri yolda) — boş metin yerine çark. */
  yukleniyor?: boolean;
  /** Boş liste metni (verilirse; ör. öneri hatası). */
  bosMetni?: string | null;
  /** #829 KK1: sekme satırı kaydırma ipucunun ekran anahtarı (oturumda bir kez). */
  ipucuAnahtari: string;
  kategori: IlSekmesi;
  onKategori: (k: IlSekmesi) => void;
  /** KK2: "Tüm {il}" hapındaki il adı; null (KK10: il listesi yok) → yalnız "Bu alanda · N", bölge yok. */
  ilAdi: string | null;
  /** KK6: otel (yoksa seyahat merkezi) — uzaklık / süre ve "Merkez" bölgesi. */
  otel: Konum | null;
  merkez: Konum | null;
  ilkMerkez: Konum;
  ilkZoom: number;
  /** #79 KK1: ekran yeniden kurulunca son bölge (verilirse açılışta sığdırma yok). */
  ilkBolge?: HaritaBolgesi | null;
  onBolgeDegisti?: (b: HaritaBolgesi) => void;
  listede: (placeId: string) => boolean;
  /**
   * Satırın + / ✓ durumu. `etiket`: düğmenin ekran okuyucu metni (verilirse; ör. gün bağlamında "Bugüne ekle", listede olup
   * seçili günde olmayan yerde "{ad}, listende. {n}. güne eklemek için dokun.").
   * #902 KK3: `hata` — ekleme düştüyse satırda kısa hata ve "Tekrar dene" (mevcut `EklemeDurumSatiri` deseni; dokunuş
   * `onDegistir` ile aynı denemeyi yineler).
   */
  ekleDurumu?: (placeId: string, ad: string) => { mesgul: boolean; bekliyor?: boolean; etiket?: string | null; hata?: string | null };
  onDegistir: (y: HaritaListeYeri) => void;
  /** KK6: satırdaki ada dokununca mekan paneli (mevcut). */
  onAc: (y: HaritaListeYeri) => void;
  /** #769: başka üyenin eklediği yer — pinde avatar. */
  ekleyen?: (placeId: string) => { harf: string | null; metin: string } | null | undefined;
  /** Önerilerin dışındaki pinler (otel, gün durakları, listedeki diğer yerler, arama sonucu) — pin biçimine göre. */
  ekPinler?: (bicim: 'daire' | 'hap') => HaritaPini[];
  /** Öneri pini çizilmeyecek yerler (gün dairesiyle çizilen durak, #769: aynı yerde iki pin olmasın). */
  pinsiz?: ReadonlySet<string>;
  /** Ek pine dokunma (öneri pini dışında). */
  onEkPinBas?: (pinId: string) => void;
  /** KK7: verilirse öneriler yerine yalnız bu pinler (Listendekiler) ve liste yerine bu içerik. */
  listendekiler?: { pinler: HaritaPini[]; icerik: ReactNode } | null;
  /** Arama satırı (Yer ekle); sihirbazda yok. */
  ust?: ReactNode;
  /** Dışarıdan kamera isteği (arama sonucu, Listendekiler). */
  odak?: HaritaOdagi;
  sigdir?: HaritaSigdirma;
  /** Dışarıdan vurgu (seçim) — panel açıkken pin vurgulu kalır. */
  seciliPinId?: string | null;
  onHaritaBas?: () => void;
  /** Listenin altı (sihirbazda alt çubuğun payı). */
  listeAltPay?: number;
  testID?: string;
};

export function HaritaListe(p: Props) {
  const { yerler, kategori, ilAdi } = p;
  const [bolge, setBolge] = useState<HaritaBolgesi | null>(p.ilkBolge ?? null);
  const [seciliBolgeHam, setSeciliBolge] = useState<string>('tum');
  // KK3: elle kaydırma / yakınlaştırma — seçili bölge kalkar, liste görünen alana iner.
  // #846 KK4: son görünümden (`ilkBolge`) seçili bir yerle geri açılışta kamera korunur (#79 KK1; seçili pin kalabalıkta
  // kaybolmasın) — hap durumu görünümle tutarlı olsun diye "Bu alanda · N" seçili açılır.
  const seciliyleDonus = !!p.ilkBolge && !!p.seciliPinId;
  const [elle, setElle] = useState(!ilAdi || seciliyleDonus);
  const [vurgu, setVurgu] = useState<string | null>(null);
  const [odak, setOdak] = useState<HaritaOdagi | undefined>();
  // KK2: açılışta "Tüm {il}" — harita bir kez bütün yerlere sığar. #846 KK4: son görünümden (`ilkBolge`, #79 KK1) seçimsiz geri
  // açılışta da: hap "Tüm {il}" seçili açıldığı için harita seçili hapa sığar (kamera son görünümden başlar, oradan sığar).
  // #854 KK2: il adı yokken (Keşfet ve sihirbaz önerileri) ilk çizimde gelen `sigdir` de uygulanır — öneriler önbellekten
  // gelince Keşfet sığdırmayı ilk çizimde verir; aşağıdaki "önceki değer" deseni onu değişmemiş sayıp atlıyordu.
  const [sigdirme, setSigdirme] = useState<HaritaSigdirma | undefined>(() => {
    if (seciliyleDonus) return undefined;
    if (!ilAdi) return p.sigdir;
    const noktalar = kategoriyeGore(yerler, kategori).flatMap((y) => (typeof y.lat === 'number' && typeof y.lng === 'number' ? [{ lat: y.lat, lng: y.lng }] : []));
    return kadraj(noktalar, KADRAJ_UST, KADRAJ_ALT);
  });
  const liste = useRef<FlatList<HaritaListeYeri>>(null);
  // Dışarıdan gelen kamera istekleri ("önceki render" deseni) iç isteklerle aynı sayaçta.
  const [disOdak, setDisOdak] = useState(p.odak);
  if (disOdak !== p.odak) {
    setDisOdak(p.odak);
    if (p.odak) setOdak((o) => ({ ...p.odak!, sayac: Math.max(o?.sayac ?? 0, p.odak!.sayac) + 1 }));
  }
  const [disSigdir, setDisSigdir] = useState(p.sigdir);
  if (disSigdir !== p.sigdir) {
    setDisSigdir(p.sigdir);
    if (p.sigdir) setSigdirme(p.sigdir);
  }

  const bolgeler = useMemo(() => (ilAdi ? bolgeleriTuret(yerler, p.otel ?? p.merkez) : []), [yerler, ilAdi, p.otel, p.merkez]);
  const gecenler = useMemo(() => kategoriyeGore(yerler, kategori), [yerler, kategori]);
  const alanda = useMemo(() => alandakiler(gecenler, bolge), [gecenler, bolge]);
  const haplar = useMemo(() => bolgeHapSatiri({ bolgeler, gecenler, ilAdi, elle, alanSayisi: alanda.length }), [bolgeler, gecenler, ilAdi, elle, alanda.length]);
  // KK2 · KK5: seçili bölgenin sayısı kategori yüzünden 0 olduysa (hap yok) seçim "Tüm {il}".
  const seciliBolge = gecerliBolge(seciliBolgeHam, haplar);
  const satirlar = useMemo(() => (elle ? alanda : bolgedekiler(gecenler, bolgeler, seciliBolge)), [elle, alanda, gecenler, bolgeler, seciliBolge]);
  // KK4: biçim eşiği çevresinde (±3 km) korunur — işaretçiler sınırda gidip gelmesin.
  const [alanBicimi, setAlanBicimi] = useState<'daire' | 'hap'>(() => pinBicimi(false, p.ilkBolge ?? null));
  const bicim = !elle && seciliBolge === 'tum' ? 'daire' : alanBicimi;

  const sigdirAt = useCallback((noktalar: Konum[]) => {
    const k = kadraj(noktalar, KADRAJ_UST, KADRAJ_ALT);
    if (k) setSigdirme(k);
  }, []);

  const hapBas = (id: string, noktalar: Konum[]) => {
    if (id === 'alan') return;
    setElle(false);
    setSeciliBolge(id);
    sigdirAt(noktalar);
  };

  const seciliId = p.seciliPinId ?? (vurgu ? `o:${vurgu}` : null);
  const tumPinler = useMemo((): HaritaPini[] => {
    if (p.listendekiler) return p.listendekiler.pinler;
    const pinli = p.pinsiz && p.pinsiz.size > 0 ? gecenler.filter((y) => !p.pinsiz!.has(y.place_id)) : gecenler;
    return [...(p.ekPinler?.(bicim) ?? []), ...oneriPinleri(pinli, bicim, p.listede, p.ekleyen)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.listendekiler, p.ekPinler, p.pinsiz, bicim, gecenler, p.listede, p.ekleyen]);
  // Başarım: görünen alanın dışındaki pinler (yarım ekran payla) çizilmez; seçili pin hep çizilir.
  const pinler = useMemo(() => gorunurPinler(tumPinler, bolge, new Set(seciliId ? [seciliId] : [])), [tumPinler, bolge, seciliId]);

  // KK6: satıra dokununca pin vurgulanır ve görünen alanda değilse harita ona kayar (zoom aynı).
  const bolgeRef = useRef(bolge);
  useEffect(() => {
    bolgeRef.current = bolge;
  }, [bolge]);
  const ilkZoom = p.ilkZoom;
  const satirBas = useCallback(
    (y: HaritaListeYeri) => {
      setVurgu(y.place_id);
      if (typeof y.lat !== 'number' || typeof y.lng !== 'number') return;
      const b = bolgeRef.current;
      const ic = !!b && alandakiler([y], b).length > 0;
      if (!ic) setOdak((o) => odakIstegi(o, { lat: y.lat!, lng: y.lng! }, b?.zoom ?? ilkZoom, { yalnizKaydir: !!b }));
    },
    [ilkZoom],
  );
  // KK6: pine dokununca liste o satıra kayar, satır vurgulanır. Satır seçili bölgede değilse (komşu bölgenin pini) önce
  // "Tüm {il}"e geçilir; kaydırma liste yenilenince yapılır.
  const bekleyenKaydirma = useRef<string | null>(null);
  const [kaydirSayac, setKaydirSayac] = useState(0);
  const pinBas = (pinId: string) => {
    const id = pinYeri(pinId);
    const y = id ? yerler.find((x) => x.place_id === id) : undefined;
    if (!id || !y) {
      p.onEkPinBas?.(pinId);
      return;
    }
    setVurgu(id);
    if (!satirlar.some((x) => x.place_id === id) && !elle) setSeciliBolge('tum');
    bekleyenKaydirma.current = id;
    setKaydirSayac((n) => n + 1);
  };
  useEffect(() => {
    const id = bekleyenKaydirma.current;
    if (!id) return;
    const i = satirlar.findIndex((x) => x.place_id === id);
    if (i < 0) return;
    bekleyenKaydirma.current = null;
    liste.current?.scrollToIndex({ index: i, animated: true, viewPosition: 0 });
  }, [kaydirSayac, satirlar]);
  // Satır henüz ölçülmediyse tahmini konuma kaydırılır, ardından bir kez yeniden denenir.
  const kaydirilamadi = useCallback((e: { index: number }) => {
    liste.current?.scrollToOffset({ offset: e.index * TAHMINI_SATIR, animated: true });
    setTimeout(() => liste.current?.scrollToIndex({ index: e.index, animated: true, viewPosition: 0 }), 150);
  }, []);

  // Satır başına alt metin (uzaklık + tempo kestirimi) yalnız yerler / otel / merkez değişince.
  const altMetinler = useMemo(() => new Map(yerler.map((y) => [y.place_id, satirAltMetni(y.kategoriAdi || null, y, p.otel, p.merkez)] as const)), [yerler, p.otel, p.merkez]);
  // Satır geri çağrıları sabit (memo'lu satırlar yeniden çizilmesin); en son prop'lar ref'ten okunur.
  const cagrilar = useRef({ onAc: p.onAc, onDegistir: p.onDegistir });
  useEffect(() => {
    cagrilar.current = { onAc: p.onAc, onDegistir: p.onDegistir };
  });
  const satirAc = useCallback((y: HaritaListeYeri) => cagrilar.current.onAc(y), []);
  const satirDegistir = useCallback((y: HaritaListeYeri) => cagrilar.current.onDegistir(y), []);
  const { listede, ekleDurumu } = p;
  const renderItem = useCallback(
    ({ item }: { item: HaritaListeYeri }) => {
      const d = ekleDurumu?.(item.place_id, item.ad);
      return (
        <YerSatiri24
          yer={item}
          alt={altMetinler.get(item.place_id) ?? ''}
          listede={listede(item.place_id)}
          mesgul={d?.mesgul ?? false}
          bekliyor={d?.bekliyor ?? false}
          ekleEtiketi={d?.etiket ?? null}
          hata={d?.hata ?? null}
          vurgulu={vurgu === item.place_id}
          onPress={satirBas}
          onAc={satirAc}
          onDegistir={satirDegistir}
        />
      );
    },
    [altMetinler, listede, ekleDurumu, vurgu, satirBas, satirAc, satirDegistir],
  );

  // #846 KK1: "Tüm Bolu'ya dön" — ünlü uyumlu yönelme eki; ek kurulamazsa (harfle bitmeyen ad) eksiz metin.
  const ilEkli = ilAdi ? yonelmeEkli(ilAdi) : null;
  const bos = p.bosMetni ?? (elle ? (ilEkli ? t('kesfet.v24.bosAlan', { ilEkli }) : t('kesfet.v24.bosAlanEksiz')) : t('kesfet.v24.bosListe'));

  return (
    <View style={s.kap} testID={p.testID}>
      {p.ust}
      {/* #846 KK3: "Yalnız listemdekiler" modunda bölge hapları gizli (öneri sayılarını gösterirdi). */}
      {/* KK2 · KK3 (kanvas): 34 pt hap, köşe 17, 14 px; seçili Lacivert dolgu, beyaz 800; diğerleri #F6F7FA, 700; aralık 8. */}
      {p.listendekiler ? null : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={t('kesfet.v18.bolgeler')} style={s.hapKaydir} contentContainerStyle={s.hapSatir} keyboardShouldPersistTaps="handled">
          {haplar.map((h) => {
            const secili = h.id === 'alan' ? elle : !elle && h.id === seciliBolge;
            // "Bu alanda · N" yalnız bilgi (dokununca bir şey olmaz): düğme rolü ve seçim durumu okunmaz.
            if (h.id === 'alan')
              return (
                <View key={h.id} testID="bolge-alan" accessible accessibilityLabel={h.metin} style={[s.hap, secili && s.hapSecili]}>
                  <Text style={[s.hapMetin, secili && s.hapMetinSecili]} numberOfLines={1}>
                    {h.metin}
                  </Text>
                </View>
              );
            return (
              <Pressable
                key={h.id}
                testID={`bolge-${h.id}`}
                accessibilityRole="button"
                accessibilityState={{ selected: secili }}
                hitSlop={{ top: 5, bottom: 5 }}
                onPress={() => hapBas(h.id, h.noktalar)}
                style={({ pressed }) => [s.hap, secili && s.hapSecili, pressed && { opacity: 0.85 }]}>
                <Text style={[s.hapMetin, secili && s.hapMetinSecili]} numberOfLines={1}>
                  {h.metin}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      <View style={s.harita} accessibilityLabel={t('kesfet.v24.harita')}>
        <HaritaCekirdegi
          merkez={p.ilkMerkez}
          zoom={p.ilkZoom}
          ilkBolge={p.ilkBolge}
          // #907: öneri, otel ve gün daireleri katmanı (ekran `ekPinler` ile otel / gün katmanını seçer). Gün çizgisi yok:
          // Yer ekle'de seçili günün çizgisinin kanvas karşılığı henüz yok (#920, tasarım bekliyor).
          katmanlar={[{ ad: 'yerEkle', pinler }]}
          seciliId={seciliId}
          odak={odak}
          sigdir={sigdirme}
          onPinBas={pinBas}
          onHaritaBas={() => {
            setVurgu(null);
            p.onHaritaBas?.();
          }}
          onElle={() => setElle(true)}
          haritaYuksekligi={HARITA_YUKSEKLIK}
          onBolgeDegisti={(b) => {
            setBolge(b);
            setAlanBicimi((o) => pinBicimi(false, b, o));
            p.onBolgeDegisti?.(b);
          }}
        />
      </View>
      {p.listendekiler ? (
        p.listendekiler.icerik
      ) : (
        <>
          {p.kategoriler ? (
            <KategoriSekmeleri ipucuAnahtari={p.ipucuAnahtari} kategoriler={p.kategoriler} secili={kategori} onSec={p.onKategori} olcu={V24_SEKME} />
          ) : p.sekmeler ? (
            // KK10: `KategoriSekmeleri` ile aynı satır ve ölçü (15 px, aralık 20, alt çizgi 2,5).
            <SekmeSatiri aralik={V24_SEKME.aralik} etiket={t('ilOneri.kategoriEtiketi')} ipucuAnahtari={p.ipucuAnahtari} keyboardShouldPersistTaps="handled">
              {p.sekmeler.ogeler.map((o) => (
                <Sekme key={o.id} baslik={o.baslik} boyut={V24_SEKME.boyut} cizgi={V24_SEKME.cizgi} secili={p.sekmeler!.secili === o.id} onPress={() => p.sekmeler!.onSec(o.id)} />
              ))}
            </SekmeSatiri>
          ) : null}
          <FlatList
            ref={liste}
            data={satirlar}
            extraData={renderItem}
            keyExtractor={(y) => y.place_id}
            style={s.liste}
            contentContainerStyle={{ paddingBottom: p.listeAltPay ?? 0 }}
            onScrollToIndexFailed={kaydirilamadi}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={p.yukleniyor ? <ActivityIndicator color={renk.ana} style={s.cark} /> : <Text style={s.bos}>{bos}</Text>}
            renderItem={renderItem}
          />
        </>
      )}
    </View>
  );
}

/** Kanvas: sekmeler 15 px, aralık 20, alt çizgi 2,5. */
const V24_SEKME = { boyut: 15, aralik: 20, cizgi: 2.5 };

/**
 * KK6 · KK9 (kanvas `YerEkle_v24_TumIl`): satır — 32 pt numara dairesi (2 pt Lacivert kenar, 14/800; ekli: Mandalina dolgu +
 * 15 pt Gece tik), ad 16/800, "kategori · otele X km · ~Y dk" 13 #5B6178, sağda "+ Ekle" / "✓ Eklendi"; 12/16 dolgu, altında
 * 1 pt #E4E7EE çizgi. Fotoğraf yok. Satıra dokunma pini vurgular; ada dokunma mekan panelini açar.
 */
export const YerSatiri24 = memo(function YerSatiri24({
  yer,
  alt,
  listede,
  mesgul,
  bekliyor,
  ekleEtiketi,
  hata,
  vurgulu,
  onPress: onPressYer,
  onAc: onAcYer,
  onDegistir: onDegistirYer,
}: {
  yer: HaritaListeYeri;
  alt: string;
  listede: boolean;
  mesgul: boolean;
  bekliyor: boolean;
  ekleEtiketi?: string | null;
  /** #902 KK3: ekleme hatası (kısa metin); varken satırda "Tekrar dene". */
  hata?: string | null;
  vurgulu: boolean;
  onPress: (y: HaritaListeYeri) => void;
  onAc: (y: HaritaListeYeri) => void;
  onDegistir: (y: HaritaListeYeri) => void;
}) {
  const onPress = () => onPressYer(yer);
  const onAc = () => onAcYer(yer);
  const onDegistir = () => onDegistirYer(yer);
  const ekle = { listede, mesgul, bekliyor, onPress: onDegistir };
  const eylemler = [
    { name: 'ac', label: t('kesfet.v24.adAc', { ad: yer.ad }) },
    ...(ekle.mesgul ? [] : [{ name: 'ekle', label: listede ? (ekle.bekliyor ? t('ilOneri.eylemGuneTekrar') : t('ilOneri.eylemCikar')) : hata ? t('ekleme.tekrarDene') : t('ilOneri.eylemEkle') }]),
  ];
  const eylem = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'ac') onAc();
    if (e.nativeEvent.actionName === 'ekle') onDegistir();
  };
  return (
    <Pressable
      testID={`satir-${yer.place_id}`}
      accessibilityRole="button"
      accessibilityLabel={[t(listede ? 'kesfet.v24.pinListede' : 'kesfet.v24.pinNumara', { n: yer.no, ad: yer.ad }), alt, hata].filter(Boolean).join(', ')}
      accessibilityHint={t('kesfet.v24.satirVurgu')}
      accessibilityState={{ selected: vurgulu }}
      accessibilityActions={eylemler}
      onAccessibilityAction={eylem}
      onPress={onPress}
      style={({ pressed }) => [s.satir, vurgulu && s.satirVurgu, pressed && { opacity: 0.85 }]}>
      {listede ? (
        <View style={[s.no, s.noEkli]}>
          <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={renk.metin} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M5 12.5l4.5 4.5L19 7.5" />
          </Svg>
        </View>
      ) : (
        <View style={[s.no, s.noKenar]}>
          <Text style={s.noMetin}>{yer.no}</Text>
        </View>
      )}
      <View style={s.metin}>
        <Text testID={`ad-${yer.place_id}`} onPress={onAc} style={s.ad} numberOfLines={1} suppressHighlighting>
          {yer.ad}
        </Text>
        {alt ? (
          <Text style={s.alt} numberOfLines={1}>
            {alt}
          </Text>
        ) : null}
        {/* #902 KK3: kanvasta satır hatası çizimi yok; uygulamanın mevcut hata satırı (#388 `EklemeDurumSatiri`: 12 uyarı
            rengi + "Tekrar dene" 12/800 Lacivert) kullanılır. */}
        {hata && !listede ? <EklemeDurumSatiri durum={{ metin: hata, tur: 'hata', tekrar: onDegistir }} pasif={mesgul} /> : null}
      </View>
      <V18EkleDugmesi ekle={ekle} etiket={ekleEtiketi ?? v18EkleEtiketi(yer.ad, ekle)} />
    </Pressable>
  );
});

const s = StyleSheet.create({
  kap: { flex: 1, backgroundColor: renk.zemin },
  hapKaydir: { flexGrow: 0, flexShrink: 0 },
  hapSatir: { paddingHorizontal: 16, paddingTop: 10, gap: 8 },
  hap: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: anaV5.satirZemin, justifyContent: 'center' },
  hapSecili: { backgroundColor: renk.ana },
  hapMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
  hapMetinSecili: { fontFamily: yazi.ekstra, color: renk.zemin },
  harita: { marginTop: 12, height: HARITA_YUKSEKLIK, overflow: 'hidden', backgroundColor: renk.haritaZemin },
  liste: { flex: 1 },
  cark: { paddingVertical: 24 },
  bos: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil, textAlign: 'center', paddingVertical: 24, paddingHorizontal: 16 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  satirVurgu: { backgroundColor: anaV5.satirZemin },
  no: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  noKenar: { borderWidth: 2, borderColor: renk.ana },
  noEkli: { backgroundColor: renk.vurgu },
  noMetin: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.ana },
  metin: { flex: 1, minWidth: 0, gap: 2 },
  ad: { fontFamily: yazi.ekstra, fontSize: 16, color: renk.metin },
  alt: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
});
