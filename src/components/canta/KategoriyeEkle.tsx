// #932 Çanta v36 (UX önerileri kanvası r46 `Canta_v36_ProfilGruplu` · `Canta_v36_KategoriyeEkle` · `Canta_v36_GeziArti`, not
// `nCanta36`; renkler ve ikonlar r40 not `nCanta29`, #900): kategoriye doğrudan ekleme — Profil › Çantam ve gezide Benim çantam
// ortak parçaları.
// - Renkli kategori bandı: kategori zemini; ikon 15 (çizgi 2,2) + Türkçe büyük harf ad 12/800 (aralık 0,05 em) + sayı 12/700,
//   kategori renginde; sağda 28 pt beyaz yuvarlak artı (gölge 0 1 2 Lacivert %12, + 15 pt çizgi 2,8 kategori renginde; dokunma
//   alanı 44).
// - Satır içi kutu: bandın hemen altında, beyaz; 40 pt yazı kutusu (köşe 10, kategori renginde 2 pt çerçeve) ve turuncu "Ekle"
//   (40 pt, köşe 10, 14/800 Lacivert). Profilde altında "Hangi gezilerde?" (12 `#5B6178`) ve 28 pt haplar (seçili Gece zemin beyaz,
//   değilse 1 pt `#D5DAE5` çerçeve), "+ Tür".
// - Yeni satır 1,5 sn açık yeşil zemin + "Eklendi" (12/700 yeşil); aynı ad o kategoride varsa eklenmez, mevcut satır vurgulanır.
// Google ya da AI isteği yok; eşya adları loglara yazılmaz.
import { useFocusEffect } from 'expo-router';
import { type RefObject, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Dimensions,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type TextStyle,
} from 'react-native';

import { Ikon, type IkonAdi } from '@/components/ui/Ikon';
import {
  AD_EN_COK,
  ETIKETLER,
  etiketAdi,
  etiketKisaAdi,
  grupAnahtari,
  kaydirmaHedefi,
  trBuyuk,
  vurguAnahtari,
  type KategoriSecimi,
} from '@/features/canta/canta';
import { t } from '@/i18n';
import { erisimOdagi } from '@/lib/erisimOdagi';
import { cantaKategori, cantaV20, cantaV36, renk, yazi } from '@/theme';
import { SURE, hareketiAzaltMi, listeDegisimiHazirla } from '@/ui/hareket';

/** KK8: yeni satırın açık yeşil zemini ve "Eklendi" bu süre görünür; KK10 "zaten var" vurgusu da. */
export const VURGU_SURE = 1500;
const DEGISTIRICI_TUSLAR = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock']);
/** #967: bilerek bırakılan odağın `onBlur` olayını beklemek için üst sınır (ms). */
export const YENIDEN_ODAK_SURE = 300;
/** #978 KK3: `zamanlayicilar`'da yeniden odak zamanlayıcısının anahtarı (vurgu anahtarlarıyla çakışmaz: onlar `kategori|ad`). */
const YENIDEN_ODAK_ANAHTARI = '#yeniden-odak';

/** #900 KK4: kanvasta çizili kategori ikonları; diğer kategorilerde bantta ikon yok. */
const KATEGORI_IKONU: Partial<Record<string, IkonAdi>> = {
  elektronik: 'kElektronik',
  belgeler: 'kBelgeler',
  kisisel_bakim: 'kKisiselBakim',
  kiyafet: 'kKiyafet',
  kamp_ekipmani: 'kKamp',
  saglik: 'kSaglik',
  plaj: 'kPlaj',
};

type KategoriAlani = { kategori: string | null; kategori_id: string | null };

/** Kategori rengi (zemin, yazı); kullanıcının kategorileri ve bilinmeyenler "Diğer" grisi. */
export function kategoriRengi(k: KategoriAlani): { zemin: string; yazi: string } {
  return (k.kategori ? cantaKategori[k.kategori] : undefined) ?? cantaKategori.diger;
}

/** KK13: artının ekran okuyucu etiketi — "Kamp ekipmanına eşya ekle"; kullanıcının kategorisinde "{ad} kategorisine eşya ekle". */
export function kategoriyeEkleEtiketi(k: KategoriAlani, baslik: string): string {
  return k.kategori ? t(`canta.v36.kategoriyeEkle.${k.kategori}`) : t('canta.v36.kategoriyeEkleOzel', { kategori: baslik });
}

/**
 * KK1 · KK5: renkli kategori bandı; `onArti` verilirse sağda artı. Ekran okuyucu başlığı ve sayıyı tek etiketle okur (`etiket`:
 * "Kamp ekipmanı, 4 eşya" ya da gezide "Kamp ekipmanı, 4 eşyadan 2 tanesi hazır"); görünen sayı ayrıca okunmaz.
 */
export function RenkliKategoriBandi({ k, baslik, sayi, etiket, onArti }: { k: KategoriAlani; baslik: string; sayi: string; etiket: string; onArti?: () => void }) {
  const r = kategoriRengi(k);
  const ikon = k.kategori ? KATEGORI_IKONU[k.kategori] : undefined;
  return (
    <View style={[s.bant, { backgroundColor: r.zemin }]} testID={`bant-${grupAnahtari(k)}`}>
      {ikon ? <Ikon ad={ikon} boyut={15} renk={r.yazi} kalinlik={2.2} /> : null}
      <Text accessibilityRole="header" accessibilityLabel={etiket} style={[s.bantBaslik, { color: r.yazi }]} numberOfLines={1}>
        {trBuyuk(baslik)}
      </Text>
      <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[s.bantSayi, { color: r.yazi }]}>
        {sayi}
      </Text>
      {onArti ? (
        <Pressable accessibilityRole="button" accessibilityLabel={kategoriyeEkleEtiketi(k, baslik)} onPress={onArti} hitSlop={8} style={({ pressed }) => [s.arti, pressed && { opacity: 0.8 }]}>
          <Ikon ad="arti" boyut={15} renk={r.yazi} kalinlik={2.8} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** KK7: "Hangi gezilerde?" hapı — 28 pt, köşe 14, 13/700; seçili Gece zemin beyaz yazı, değilse 1 pt `#D5DAE5` çerçeve. */
function KutuHapi({ metin, etiket, secili, rol, onPress }: { metin: string; etiket?: string; secili?: boolean; rol: 'checkbox' | 'button'; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole={rol}
      accessibilityLabel={etiket ?? metin}
      accessibilityState={rol === 'checkbox' ? { checked: !!secili } : undefined}
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8 }}
      style={[s.hap, secili ? s.hapSecili : s.hapBos]}>
      <Text style={[s.hapMetin, secili && { color: renk.zemin }]} numberOfLines={1}>
        {metin}
      </Text>
    </Pressable>
  );
}

type KutuProps = {
  k: KategoriAlani;
  baslik: string;
  kutu: RefObject<TextInput | null>;
  ad: string;
  onAd: (x: string) => void;
  onEkle: () => void;
  /** #986: yerelden gerçek odak geldi. */
  onFocus?: () => void;
  onBlur: () => void;
  mesgul: boolean;
  /** Profil: "Hangi gezilerde?" hapları. Gezide yok (KK11). */
  turler?: string[];
  onTurler?: (x: string[]) => void;
  onTurEkle?: () => void;
  onLayout?: (e: LayoutChangeEvent) => void;
  /** KK10 · KK17: aynı adlı eşya varken kutunun altında kısa uyarı. */
  uyari?: string | null;
};

/** KK6 · KK7: bandın altındaki satır içi kutu. */
/**
 * Web: tarayıcının odak halkası (`outline-style: auto`, genişlikten bağımsız çizilir) kanvastaki 2 pt kategori rengi çerçevenin
 * üstüne biner; kapatılır, çerçeve görünür. RN tipleri `none`'ı tanımaz (yalnız web'de anlamlı).
 */
const webOdakCizgisiYok = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

export function SatirIciKutu({ k, baslik, kutu, ad, onAd, onEkle, onFocus, onBlur, mesgul, turler, onTurler, onTurEkle, onLayout, uyari }: KutuProps) {
  const r = kategoriRengi(k);
  return (
    <View style={s.kutuAlani} onLayout={onLayout} testID="satir-ici-kutu">
      <View style={s.kutuSatiri}>
        <TextInput
          ref={kutu}
          value={ad}
          onChangeText={onAd}
          maxLength={AD_EN_COK}
          accessibilityLabel={t('canta.v36.kutuEtiketi', { kategori: baslik })}
          // KK6: klavye tuşu "Ekle" (Android etiketi; iOS'ta özel etiket yok, "Bitti").
          returnKeyType="done"
          returnKeyLabel={t('canta.listem.ekle')}
          submitBehavior="submit"
          onSubmitEditing={onEkle}
          onFocus={onFocus}
          onBlur={onBlur}
          selectionColor={r.yazi}
          cursorColor={r.yazi}
          style={[s.kutu, { borderColor: r.yazi }, webOdakCizgisiYok]}
          testID="satir-ici-yazi"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('canta.listem.ekle')}
          accessibilityState={{ busy: mesgul }}
          onPress={onEkle}
          // 40 pt düğme, dokunma alanı 44.
          hitSlop={{ top: 2, bottom: 2 }}
          style={({ pressed }) => [s.ekle, pressed && { opacity: 0.85 }]}
          testID="satir-ici-ekle">
          {/* #951 KK4: istek sürerken de "Ekle" yazar (art arda eklemede düğme yanıp sönmez); meşgul hali yalnız ekran okuyucuda. */}
          <Text style={s.ekleMetin}>{t('canta.listem.ekle')}</Text>
        </Pressable>
      </View>
      {uyari ? (
        <Text style={s.uyari} testID="satir-ici-uyari">
          {uyari}
        </Text>
      ) : null}
      {turler && onTurler ? (
        <View style={s.turSatiri}>
          <Text style={s.turSoru}>{t('canta.esya.hangiGeziler')}</Text>
          {ETIKETLER.filter((e) => turler.includes(e)).map((e) => (
            <KutuHapi key={e} rol="checkbox" secili metin={etiketKisaAdi(e)} etiket={etiketAdi(e)} onPress={() => onTurler(turler.filter((x) => x !== e))} />
          ))}
          <KutuHapi rol="checkbox" secili={turler.length === 0} metin={t('canta.herGezi')} onPress={() => onTurler([])} />
          {onTurEkle ? <KutuHapi rol="button" metin={t('canta.v36.turEkle')} onPress={onTurEkle} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Satırın sağındaki gezi türü etiketi: 22 pt, yatay 7, köşe 6, 1 pt `#D5DAE5`; `#5B6178` 11/700. */
export function TurEtiketi({ metin }: { metin: string }) {
  return (
    <View style={s.etiket}>
      <Text style={s.etiketMetin} numberOfLines={1}>
        {metin}
      </Text>
    </View>
  );
}

/** KK8: "Eklendi" (12/700 yeşil). */
export function EklendiYazisi() {
  return <Text style={s.eklendi}>{t('canta.v36.eklendi')}</Text>;
}

/**
 * KK8: yeni eklenen satırın zemini (açık yeşil, kanvas). KK10: "zaten var" vurgusu başarı yeşilini kullanmaz; nötr, seçili satır
 * zemini (`#F6F7FA`). Bu halin görünümü kanvasta çizili değil (tasarım bekliyor).
 */
export const vurguStili = StyleSheet.create({ zemin: { backgroundColor: cantaV36.eklendiZemin }, var: { backgroundColor: cantaV20.hapZemin } });

/** Satırın vurgu zemini. */
export function vurguZemini(vurgu: Vurgu | undefined) {
  return vurgu === 'eklendi' ? vurguStili.zemin : vurgu === 'var' ? vurguStili.var : undefined;
}

const temizle = (x: string) => x.trim().replace(/\s+/g, ' ');

type Acik = { k: KategoriSecimi; anahtar: string; n: number };
export type Vurgu = 'eklendi' | 'var';

type Secenekler = {
  /** Eşyayı o kategoriye ekler; düşerse ret. */
  ekle: (ad: string, k: KategoriSecimi, turler: string[]) => Promise<void>;
  /** KK10: aynı adlı öğe bu kategoride varsa listedeki adı (#978 KK5: uyarı listedeki yazımla geçer); yoksa `undefined`. */
  mevcut: (ad: string, k: KategoriSecimi) => string | undefined;
  /** Liste yüklenmediyse eklenmez. */
  hazir: boolean;
  /** KK7: kutu açılınca "Hangi gezilerde?" ön seçimi (profil). */
  onSecim?: (k: KategoriSecimi) => string[];
  /** Eklenemedi: ekran bantta "Kaydedilemedi" + "Tekrar dene" gösterir; `tekrar` başarısız istekteki değerlerle yeniden dener. */
  onHata: (tekrar: () => void) => void;
  /** Ön seçimi belirleyen değer (profilde süzgeç): değişince, haplar elle değiştirilmediyse ön seçim yeniden uygulanır. */
  secimAnahtari?: string;
  /** KK10: aynı adlı satır bulununca (ekran onu görünür alana kaydırır). */
  onVar?: (anahtar: string) => void;
  /** #959 KK1: "zaten var" metni (satır kategori bandında değil "Üstlendiğin ortak eşyalar"daysa ekran başka metin verir). */
  varMetni?: (ad: string, k: KategoriSecimi) => string;
};

/**
 * KK5–KK10 · KK13 · KK16–KK17: satır içi kutunun durumu. Aynı anda tek kutu açık (başka bandın artısı kutuyu oraya taşır).
 * Ekle (düğme ya da klavye) ekler; kutu açık ve boş kalır, odak kutuda kalır. İstek sürerken yazılan ad sıraya alınır, istek
 * bitince gönderilir. Kullanıcı istek sürerken klavyeyi kapattıysa (kutu odağı kaybetti) yanıt gelince klavye yeniden açılmaz
 * (sıradaki ad gönderilirken de). Kutu boşken Ekle, dışarı dokunma (odak gider) ya da Android geri kutuyu kapatır.
 */
export function useKategoriyeEkle({ ekle, mevcut, hazir, onSecim, onHata, secimAnahtari, onVar, varMetni }: Secenekler) {
  const kutu = useRef<TextInput>(null);
  const [acik, setAcik] = useState<Acik | null>(null);
  const acikRef = useRef<Acik | null>(null);
  const sayac = useRef(0);
  const [ad, setAd] = useState('');
  const adRef = useRef('');
  const [turler, setTurlerDurumu] = useState<string[]>([]);
  const turlerRef = useRef<string[]>([]);
  // Haplar elle değiştirildi mi (süzgeç değişince ön seçim yeniden uygulanmaz).
  const turlerElle = useRef(false);
  const [uyari, setUyari] = useState<{ ad: string; anahtar: string; metin: string } | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const mesgulRef = useRef(false);
  const [sirada, setSirada] = useState(false);
  const odakKaybedildi = useRef(false);
  const [turAcik, setTurAcikDurumu] = useState(false);
  const turAcikRef = useRef(false);
  const [vurgular, setVurgular] = useState<Record<string, Vurgu>>({});
  const [yeniler, setYeniler] = useState<string[]>([]);
  const zamanlayicilar = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  // #951 KK2 (web): işaretçi basılıyken giden odağın bekleyen kapanışı (aşağıda `odakGitti`).
  const isaretciBasili = useRef(false);
  const bekleyenKapanis = useRef<(() => void) | null>(null);

  // #967 KK1: odağı yeniden verirken bilerek bırakılan odağın `onBlur`'u kutuyu kapatmasın.
  // Değer, odağı bırakılan kutunun açılış numarası (başka kutunun gerçek odak kaybını yutmasın).
  const yenidenOdak = useRef<number | null>(null);
  // #967: kutu açılırken klavye açıktı (kutu başka banda taşındı): odak beklemeden verilir, klavye kapanıp açılmaz.
  const hemenOdak = useRef(false);
  // #967: kutu açıldı, yerelde odak kutu yerleşince verilecek (aynı artıya bu arada basılırsa ikinci kez verilmez).
  const odakBekliyor = useRef(false);
  // #986 KK2: yerelden gelen `onFocus` ile kutunun gerçekten odak aldığı açılış numarası (`isFocused()` yalnız JS'e bakar; kutu
  // yerleşmeden verilen odak JS'te "odakta" görünür ama klavye açılmaz). `onBlur` ile sıfırlanır.
  const yerelOdak = useRef<number | null>(null);

  /**
   * #967 KK1: kutuya odak verir ve klavyeyi açar. RN `focus()` JS tarafı kutuyu zaten odakta sanıyorsa hiçbir şey yapmaz
   * (`TextInputState.focusTextInput`); Android'de klavye geri tuşuyla kapanınca kutu odakta kalır. Yerelde klavye kapalıysa
   * önce odak bırakılır, sonra yeniden verilir.
   */
  const odakla = () => {
    const k = kutu.current;
    if (!k) return;
    if (Platform.OS !== 'web' && k.isFocused() && !Keyboard.isVisible()) {
      const n = acikRef.current?.n ?? null;
      yenidenOdak.current = n;
      k.blur();
      // #978 KK3: diğer zamanlayıcılar gibi unmount'ta temizlenir.
      const z = zamanlayicilar.current;
      const eski = z.get(YENIDEN_ODAK_ANAHTARI);
      if (eski) clearTimeout(eski);
      z.set(
        YENIDEN_ODAK_ANAHTARI,
        setTimeout(() => {
          z.delete(YENIDEN_ODAK_ANAHTARI);
          if (yenidenOdak.current === n) yenidenOdak.current = null;
        }, YENIDEN_ODAK_SURE),
      );
    }
    k.focus();
  };

  const adYaz = (x: string) => {
    adRef.current = x;
    setAd(x);
    setUyari(null);
  };
  const turleriKur = (x: string[]) => {
    turlerRef.current = x;
    setTurlerDurumu(x);
  };
  /** Kullanıcının hap seçimi. */
  const setTurler = (x: string[]) => {
    turlerElle.current = true;
    turleriKur(x);
    // #951 KK2 (web): kutunun içindeki hapa basmak kutuyu kapatmaz; odak kutuya döner (yerelde odak zaten kutuda kalır).
    if (bekleyenKapanis.current) {
      bekleyenKapanis.current = null;
      kutu.current?.focus();
    }
  };
  const vurgula = (anahtar: string, tur: Vurgu) => {
    setVurgular((v) => ({ ...v, [anahtar]: tur }));
    const z = zamanlayicilar.current;
    const eski = z.get(anahtar);
    if (eski) clearTimeout(eski);
    z.set(
      anahtar,
      setTimeout(() => {
        z.delete(anahtar);
        setVurgular((v) => {
          const { [anahtar]: _, ...kalan } = v;
          return kalan;
        });
      }, VURGU_SURE),
    );
  };
  useEffect(() => {
    const z = zamanlayicilar.current;
    return () => z.forEach((x) => clearTimeout(x));
  }, []);

  const kapat = () => {
    if (!acikRef.current) return;
    listeDegisimiHazirla();
    acikRef.current = null;
    setAcik(null);
    adYaz('');
    setSirada(false);
    // Bu açılışta eklenenler kutu kapanınca normal sıralarına (ve süzgece) döner.
    setYeniler([]);
    Keyboard.dismiss();
  };
  const ac = (k: KategoriSecimi) => {
    // Kutu zaten bu kategoride açıksa yazılan silinmez; yalnız odak kutuya döner.
    if (acikRef.current?.anahtar === grupAnahtari(k)) {
      odakKaybedildi.current = false;
      // Açılış odağı hâlâ bekleniyorsa onu efekt verir (ekran okuyucu odağıyla birlikte).
      if (odakBekliyor.current) return;
      // #986 KK2: iOS'ta odaktaki kutunun klavyesi yalnız donanım klavyesi takılıyken kapalıdır (`Keyboard.isVisible()` hep
      // `false`); orada `odakla` boşuna bırakıp yeniden verirdi. Odak kutuda kalır, yalnız ekran okuyucu odağı taşınır.
      // Android'de geri tuşu klavyeyi kapatıp odağı kutuda bırakır; orada `odakla` klavyeyi yeniden açar (#967).
      // Yalnız yerelden odak geldiyse: JS'te kalmış (kutu yerleşmeden verilmiş) odak `odakla` ile yine kurtarılır.
      const odakGercek = yerelOdak.current === acikRef.current.n && !!kutu.current?.isFocused();
      if (!(Platform.OS === 'ios' && odakGercek)) odakla();
      if (Platform.OS !== 'web') erisimOdagi(kutu.current as unknown as View | null);
      return;
    }
    hemenOdak.current = Keyboard.isVisible() || TextInput.State.currentlyFocusedInput() != null;
    listeDegisimiHazirla();
    sayac.current += 1;
    const yeni = { k, anahtar: grupAnahtari(k), n: sayac.current };
    acikRef.current = yeni;
    setAcik(yeni);
    adYaz('');
    turlerElle.current = false;
    turleriKur(onSecim?.(k) ?? []);
    odakKaybedildi.current = false;
    setSirada(false);
  };
  // KK6 · KK13: kutu açılınca (ya da taşınınca) odak kutuya gelir, klavye açılır; ekran okuyucu odağı da kutuya gider.
  // #967 KK1: yerelde odak, kutu yerleştikten sonra verilir: liste değişimi animasyonu (`SURE.liste`) bitince, bir kare sonra.
  // Kutu daha pencereye yerleşmeden verilen odak klavyeyi açmaz ama JS onu odakta sayar, sonraki `focus()` da boşa gider.
  // Web'de hemen (mobil tarayıcı klavyeyi yalnız dokunuşun içinde verilen odakta açar). Klavye açıkken kutu başka banda
  // taşındıysa da hemen (eski kutu kalkarken klavye kapanıp yeniden açılmasın, liste zıplamasın).
  const acikN = acik?.n;
  useEffect(() => {
    if (acikN === undefined) return;
    const ver = (bekledi: boolean) => {
      odakBekliyor.current = false;
      if (acikRef.current?.n !== acikN) return;
      // #978 KK1: beklerken kullanıcı kutuya kendisi dokunduysa odak ve klavye zaten onda; `odakla` bırakıp yeniden vermesin
      // (Android'de `keyboardDidShow` geç gelir, klavye kapanıp açılırdı). Bekleme yolunda açılışta odakta kutu yoktu (yoksa
      // `hemenOdak`), yani şimdi odaktaysa onu kullanıcı verdi.
      if (!bekledi || !kutu.current?.isFocused()) odakla();
      // Web'de `findNodeHandle` yok; orada odak (focus) ekran okuyucuyu da taşır.
      if (Platform.OS !== 'web') erisimOdagi(kutu.current as unknown as View | null);
    };
    if (Platform.OS === 'web' || hemenOdak.current) {
      ver(false);
      return;
    }
    odakBekliyor.current = true;
    let kare: number | null = null;
    const z = setTimeout(
      () => {
        kare = requestAnimationFrame(() => ver(true));
      },
      hareketiAzaltMi() ? 0 : SURE.liste,
    );
    return () => {
      odakBekliyor.current = false;
      clearTimeout(z);
      if (kare !== null) cancelAnimationFrame(kare);
    };
  }, [acikN]);

  // KK7: kutu açıkken süzgeç değişirse, haplar elle değiştirilmediyse ön seçim yeniden uygulanır.
  const onSecimOlay = useEffectEvent(() => {
    const a = acikRef.current;
    if (a && onSecim && !turlerElle.current) turleriKur(onSecim(a.k));
  });
  useEffect(() => {
    onSecimOlay();
  }, [secimAnahtari]);

  // #978 KK5: `ad` listedeki satırın adı (yazılan değil); eşleşme büyük-küçük harf duyarsız, anahtar ikisinde aynı.
  const varVurgusu = (ad: string, k: KategoriSecimi) => {
    const anahtar = vurguAnahtari({ ad, ...k });
    const metin = varMetni?.(ad, k) ?? t('canta.v36.zatenVar', { ad });
    vurgula(anahtar, 'var');
    setUyari({ ad, anahtar, metin });
    onVar?.(anahtar);
    AccessibilityInfo.announceForAccessibility(metin);
  };
  const yolla = () => {
    const a = acikRef.current;
    const temiz = temizle(adRef.current);
    if (!a || !temiz) return;
    degerlerleYolla(temiz, a.k, turlerRef.current);
  };
  /**
   * İsteği verilen değerlerle gönderir. "Tekrar dene" başarısız istekteki ad, kategori ve türlerle yeniden dener; kutunun o anki
   * halinden okumaz (kutu kapanmış, başka banda taşınmış ya da başka ad yazılmış olabilir).
   */
  const degerlerleYolla = (temiz: string, k: KategoriSecimi, tur: string[]) => {
    mesgulRef.current = true;
    setMesgul(true);
    ekle(temiz, k, tur)
      .then(
        () => {
          const anahtar = vurguAnahtari({ ad: temiz, ...k });
          listeDegisimiHazirla();
          setYeniler((y) => [...y, anahtar]);
          vurgula(anahtar, 'eklendi');
          // KK13: "Kamp ocağı eklendi".
          AccessibilityInfo.announceForAccessibility(t('canta.v36.eklendiDuyuru', { ad: temiz }));
          // Kutuda hâlâ gönderilen ad duruyorsa (aynı kategoride) boşalır; başka bir ad yazıldıysa dokunulmaz.
          if (acikRef.current?.anahtar === grupAnahtari(k) && temizle(adRef.current) === temiz) adYaz('');
        },
        () => {
          setSirada(false);
          onHata(() => degerlerleYolla(temiz, k, tur));
        },
      )
      .finally(() => {
        mesgulRef.current = false;
        setMesgul(false);
        // KK16: kullanıcı klavyeyi kapattıysa odak geri verilmez.
        if (!odakKaybedildi.current && acikRef.current) kutu.current?.focus();
      });
  };
  /** KK8 · KK9 · KK10 · KK17: Ekle düğmesi ve klavyenin Ekle tuşu. */
  function gonder() {
    const a = acikRef.current;
    if (!a) return;
    const temiz = temizle(adRef.current);
    if (!temiz) {
      kapat();
      return;
    }
    if (!hazir) return;
    odakKaybedildi.current = false;
    const listedeki = mevcut(temiz, a.k);
    if (listedeki !== undefined) {
      varVurgusu(listedeki, a.k);
      return;
    }
    if (mesgulRef.current) {
      setSirada(true);
      return;
    }
    yolla();
  }
  // Sıradaki ad: istek bitince gönderilir (odak durumu değişmez, KK16).
  const siradakiniGonder = useEffectEvent(() => {
    setSirada(false);
    const a = acikRef.current;
    const temiz = temizle(adRef.current);
    if (!a || !temiz) return;
    const listedeki = mevcut(temiz, a.k);
    if (listedeki !== undefined) {
      varVurgusu(listedeki, a.k);
      return;
    }
    yolla();
  });
  useEffect(() => {
    if (!sirada || mesgul) return;
    // İstek bittikten sonraki ilk turda (sorgu yenilendi; aynı ad kontrolü güncel listeyle).
    const z = setTimeout(() => siradakiniGonder(), 0);
    return () => clearTimeout(z);
  }, [sirada, mesgul]);

  /**
   * #951 KK2 (web): işaretçiyle yapılan bir dokunuş kutunun odağını alırsa (başka bandın artısı, bir hap) kutu hemen kapanmaz;
   * kapanış dokunulan öğenin tıklaması (click) işlendikten sonra denenir. Yoksa kutu tıklamadan önce kapanır, bantlar yer
   * değiştirir ve tıklama başka öğeye düşer. Dokunuş `pointerdown`'dan tıklamaya kadar sürer: farede odak `pointerdown`'dan sonra,
   * dokunmatikte `pointerup`'tan sonra gider; tıklama gelmezse `pointerup`'tan 500 ms sonra biter. Klavyeyle (Tab) odak giderse
   * kapanış hemen. #959 KK2: bırakma hiç gelmeyen bir dokunuştan (ör. kaydırma çubuğu) sonra basılı hal tuşa basılınca düşer;
   * bekleyen kapanış o anda çalışır, Tab'la giden odak da kutuyu hemen kapatır.
   */
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const belge = document;
    let zaman: ReturnType<typeof setTimeout> | null = null;
    const sustur = () => {
      if (zaman) clearTimeout(zaman);
      zaman = null;
    };
    const bitir = () => {
      zaman = null;
      isaretciBasili.current = false;
      const f = bekleyenKapanis.current;
      bekleyenKapanis.current = null;
      f?.();
    };
    const bas = () => {
      sustur();
      isaretciBasili.current = true;
    };
    const birak = () => {
      sustur();
      zaman = setTimeout(bitir, 500);
    };
    // Değiştirici tuşlar ve otomatik tekrar sayılmaz (Shift basılıyken tıklama #951 KK2'deki gibi çalışsın).
    const tus = (e: { key?: string; repeat?: boolean }) => {
      if (e.repeat || DEGISTIRICI_TUSLAR.has(e.key ?? '')) return;
      if (!isaretciBasili.current && !bekleyenKapanis.current) return;
      sustur();
      bitir();
    };
    // Belgedeki (kabarcık) tıklama dinleyicisi hedefin tıklamasından sonra çalışır; kapanış ondan sonraki turda.
    const tikla = () => {
      sustur();
      zaman = setTimeout(bitir, 0);
    };
    belge.addEventListener('pointerdown', bas, true);
    belge.addEventListener('pointerup', birak, true);
    belge.addEventListener('pointercancel', birak, true);
    belge.addEventListener('click', tikla);
    belge.addEventListener('keydown', tus, true);
    return () => {
      sustur();
      bekleyenKapanis.current = null;
      belge.removeEventListener('pointerdown', bas, true);
      belge.removeEventListener('pointerup', birak, true);
      belge.removeEventListener('pointercancel', birak, true);
      belge.removeEventListener('click', tikla);
      belge.removeEventListener('keydown', tus, true);
    };
  }, []);

  /** KK9: dışarı dokunma (odak gider) kutu boşken kutuyu kapatır; "+ Tür" seçicisi açıkken kapanmaz. */
  /** #986 KK2: kutu yerelden gerçekten odak aldı. */
  const odakGeldi = (n: number) => {
    yerelOdak.current = n;
  };
  const odakGitti = (n: number) => {
    if (yerelOdak.current === n) yerelOdak.current = null;
    if (acikRef.current?.n !== n) return;
    // #967: `odakla` odağı bilerek bırakıp hemen geri verdi; kutu kapanmaz.
    if (yenidenOdak.current === n) {
      yenidenOdak.current = null;
      return;
    }
    odakKaybedildi.current = true;
    const dene = () => {
      // Bu arada kutu taşındı, kapandı ya da odak kutuya döndüyse dokunulmaz.
      if (acikRef.current?.n !== n || kutu.current?.isFocused()) return;
      if (!temizle(adRef.current) && !mesgulRef.current && !turAcikRef.current) kapat();
    };
    if (isaretciBasili.current) bekleyenKapanis.current = dene;
    else dene();
  };

  // KK9: Android geri kutuyu kapatır. Dinleyici yalnız ekran odaktayken ve kutu açıkken kayıtlı (başka ekran ya da gizli kutu
  // geri tuşunu yutmasın).
  const geriTusu = useEffectEvent(() => {
    kapat();
    return true;
  });
  const acikVar = !!acik;
  const [odakta, setOdakta] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setOdakta(true);
      return () => setOdakta(false);
    }, []),
  );
  useEffect(() => {
    if (!acikVar || !odakta) return;
    const abone = BackHandler.addEventListener('hardwareBackPress', () => geriTusu());
    return () => abone.remove();
  }, [acikVar, odakta]);

  const turSeciciAc = () => {
    turAcikRef.current = true;
    setTurAcikDurumu(true);
  };
  const turSeciciKapat = () => {
    turAcikRef.current = false;
    setTurAcikDurumu(false);
    if (acikRef.current) odakla();
  };

  return {
    kutu,
    acik,
    ac,
    kapat,
    ad,
    adYaz,
    turler,
    setTurler,
    gonder,
    mesgul,
    odakGeldi,
    odakGitti,
    uyari,
    vurgular,
    yeniler,
    turAcik,
    turSeciciAc,
    turSeciciKapat,
  };
}

/**
 * KK3 · KK9: açık kutunun bandı kalkarsa (süzgeç değişti, son eşya çıktı ya da ortağa geçti) kutu kapanır. `gorunenler`: ekranda
 * çizili bantların anahtarları. (Profilde bantlar `yeniler`e bağlı olduğundan `useKategoriyeEkle`'den sonra çağrılır.)
 */
export function useBandKorumasi(ekleme: { acik: { anahtar: string } | null; kapat: () => void }, gorunenler: readonly string[]) {
  const anahtar = ekleme.acik?.anahtar;
  const yok = !!anahtar && !gorunenler.includes(anahtar);
  const kapat = ekleme.kapat;
  useEffect(() => {
    if (yok) kapat();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnız bant kaybolunca
  }, [yok]);
}

/**
 * Klavyenin bu görünümün altını ne kadar örttüğü (pt; kapalıyken 0). Örtüşme = max(0, kökün penceredeki alt kenarı − klavyenin
 * üst kenarı). Kök klavye açıkken yeniden yerleşirse (Android adjustResize) `onLayout` ile yeniden ölçülür. Ölçülemezse pencerenin
 * altı sayılır. Yeni native paket yok (RN `Keyboard`). (#893 KK5'te `EsyaListem`'de yazıldı; #932'de iki ekran paylaşır.)
 */
export function useKlavyeOrtusmesi(kok: RefObject<View | null>): { ortusme: number; yerlesti: () => void } {
  const [klavyeUst, setKlavyeUst] = useState<number | null>(null);
  const [kokAlt, setKokAlt] = useState<number | null>(null);
  const olc = useCallback(() => {
    let olculdu = false;
    kok.current?.measureInWindow((_x, y, _w, h) => {
      if (!h) return;
      olculdu = true;
      setKokAlt(y + h);
    });
    if (!olculdu) setKokAlt(Dimensions.get('window').height);
  }, [kok]);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const ac = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      setKlavyeUst(e.endCoordinates.screenY);
      olc();
    });
    const kapa = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKlavyeUst(null));
    return () => {
      ac.remove();
      kapa.remove();
    };
  }, [olc]);
  const acikMi = klavyeUst !== null;
  const yerlesti = useCallback(() => {
    if (acikMi) olc();
  }, [acikMi, olc]);
  const ortusme = acikMi && kokAlt !== null ? Math.max(0, Math.round(kokAlt - klavyeUst)) : 0;
  return { ortusme, yerlesti };
}

/**
 * KK6: liste, açık kutu klavyenin (ya da alttaki alanın) üstünde kalacak şekilde kayar. Grupların içerikteki yeri ve kutunun
 * grup içindeki yeri `onLayout`'tan; kutu açılınca, taşınınca ve örtü (klavye) değişince hesaplanır (`kaydirmaHedefi`).
 */
export function useKutuKaydirma(acikAnahtar: string | null, ortu: number) {
  const kaydirma = useRef<ScrollView>(null);
  const ofset = useRef(0);
  const gorunum = useRef(0);
  const gruplar = useRef(new Map<string, number>());
  const [kutuYeri, setKutuYeri] = useState<{ y: number; h: number } | null>(null);
  const satirlar = useRef(new Map<string, { grup: string; y: number; h: number }>());
  const ortuRef = useRef(ortu);
  useEffect(() => {
    ortuRef.current = ortu;
  }, [ortu]);
  useEffect(() => {
    if (!acikAnahtar || !kutuYeri || !gorunum.current) return;
    const g = gruplar.current.get(acikAnahtar);
    if (g === undefined) return;
    const hedef = kaydirmaHedefi({ kutuUst: g + kutuYeri.y, kutuAlt: g + kutuYeri.y + kutuYeri.h, ofset: ofset.current, gorunum: gorunum.current, ortu });
    if (hedef !== null) kaydirma.current?.scrollTo({ y: hedef, animated: !hareketiAzaltMi() });
  }, [acikAnahtar, kutuYeri, ortu]);
  return {
    kaydirma,
    kaydirmaOlaylari: {
      onLayout: (e: LayoutChangeEvent) => {
        gorunum.current = e.nativeEvent.layout.height;
      },
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        ofset.current = e.nativeEvent.contentOffset.y;
      },
      scrollEventThrottle: 16,
    },
    grupYerlesti: (anahtar: string) => (e: LayoutChangeEvent) => {
      gruplar.current.set(anahtar, e.nativeEvent.layout.y);
    },
    kutuYerlesti: (e: LayoutChangeEvent) => setKutuYeri({ y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height }),
    /** Satırın grup içindeki yeri (KK10: "zaten var" satırına kaydırma). */
    satirYerlesti: (grup: string, satir: string) => (e: LayoutChangeEvent) => {
      satirlar.current.set(satir, { grup, y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height });
    },
    /** KK10: mevcut satır görünür alanda değilse oraya kayar. */
    satiraKaydir: (satir: string) => {
      const r = satirlar.current.get(satir);
      const g = r ? gruplar.current.get(r.grup) : undefined;
      if (!r || g === undefined || !gorunum.current) return;
      const hedef = kaydirmaHedefi({ kutuUst: g + r.y, kutuAlt: g + r.y + r.h, ofset: ofset.current, gorunum: gorunum.current, ortu: ortuRef.current });
      if (hedef !== null) kaydirma.current?.scrollTo({ y: hedef, animated: !hareketiAzaltMi() });
    },
  };
}

const s = StyleSheet.create({
  bant: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 6, paddingBottom: 6, paddingLeft: 16, paddingRight: 12 },
  bantBaslik: { flex: 1, fontFamily: yazi.ekstra, fontSize: 12, letterSpacing: 0.6 },
  bantSayi: { fontFamily: yazi.kalin, fontSize: 12, paddingRight: 4 },
  arti: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: renk.zemin,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    shadowColor: cantaV36.golge,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 1,
  },
  kutuAlani: { paddingTop: 8, paddingBottom: 10, paddingLeft: 16, paddingRight: 12, gap: 8, backgroundColor: renk.zemin, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi },
  kutuSatiri: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kutu: { flex: 1, height: 40, borderRadius: 10, borderWidth: 2, paddingHorizontal: 10, paddingVertical: 0, fontFamily: yazi.normal, fontSize: 15, color: renk.metin, backgroundColor: renk.zemin },
  ekle: { height: 40, minWidth: 60, paddingHorizontal: 14, borderRadius: 10, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' },
  ekleMetin: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.metin },
  turSatiri: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  turSoru: { fontFamily: yazi.normal, fontSize: 12, color: cantaV20.ikincil, paddingRight: 2 },
  hap: { height: 28, paddingHorizontal: 11, borderRadius: 14, justifyContent: 'center' },
  hapSecili: { backgroundColor: renk.ana },
  hapBos: { borderWidth: 1, borderColor: cantaV36.etiketKenar },
  hapMetin: { fontFamily: yazi.kalin, fontSize: 13, color: renk.metin },
  etiket: { height: 22, paddingHorizontal: 7, borderRadius: 6, borderWidth: 1, borderColor: cantaV36.etiketKenar, justifyContent: 'center' },
  etiketMetin: { fontFamily: yazi.kalin, fontSize: 11, color: cantaV20.ikincil },
  eklendi: { fontFamily: yazi.kalin, fontSize: 12, color: cantaV36.eklendi },
  uyari: { fontFamily: yazi.normal, fontSize: 12, color: cantaV20.ikincil },
});
