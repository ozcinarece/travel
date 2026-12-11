// #800 KK5 (UX önerileri kanvası `Canta_v20_Aktar`): "Listemden doldur" (#806 KK+T2) — gezinin adı, "Bu gezi ne tür?" hapları
// (#806 KK2: dokunuşta gezinin türüne yazılır, geri çıkınca kaybolmaz), türe uyan eşyalar (etiket kesişimi + her gezi) kategoriye göre işaretli;
// satır altında eşleşen etiketler. Çantada olan tekrar listelenmez. "N eşyayı çantama ekle", "Boş başla".
// Parça 2: ortak listede başkasının getirdiği aynı adlı eşya işaretsiz gelir, altında "Ortak listede · {ad} getiriyor"; benim
// getirdiğim ortak eşya zaten çantamda sayılır.
// #806 KK+T3 (kanvas r38 `Canta_v20_Haller` 3a · 3b): eklenecek eşya yoksa gri kutu ("Eklenecek eşya yok", duruma göre "Listendeki
// her şey çantanda." ya da "Eşya listen boş.", "Eşya listeme git") ve alttaki düğme "Çantaya geç". Hata alttaki koyu bantta.
// #822 KK2: listede eşya var ama seçilen türlere uyan yoksa aynı kutuda "Bu türlere uyan eşya yok."; tür hapları görünür kalır.
// #817 KK8 (kanvas r40 `Canta_v21_Doldur`): 3c — türlere uyan yoksa kutuda yalnız "Bu türlere uyan eşya yok." (15) ve "Eşya listeme
// git"; 3d — hiç tür seçili değilse kutu yok, "Bu gezi ne tür?"ün altında 13 `#5B6178` "En az bir tür seç", "Çantaya geç" pasif.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ETIKETLER, etiketAdi, hapSirasi, kategoriGruplari, uyanEsyalar, type CantaMaddesi, type Etiket, type Esya, type OzelKategori, type UyanEsya } from '@/features/canta/canta';
import { t } from '@/i18n';
import { useOlayDuyurusu, webCanliBolge } from '@/lib/duyuru';
import { cantaV20, renk, yazi } from '@/theme';

import { AltAlan, cantaStil, GeriDugmesi, GrupBasligi, Hap, OnayDairesi, TuruncuDugme, useBantBoslugu } from './CantaParcalari';

const BOS: CantaMaddesi[] = [];
// #1159 KK6: react-native-web'de basış (`onPressIn`) varsayılan 50 ms gecikir; o arada liste gelip düğme kalkarsa dokunuş hiç
// başlamamış sayılırdı. `delayPressIn` RN tiplerinde yok (native'de basış zaten gecikmesiz), web onu okur.
// #1355 KK5: yalnız web'de verilir (native View'a bilinmeyen prop gitmez); tip atlatması yok.
const WEB_GECIKMESIZ_BASIS: { delayPressIn?: number } = Platform.OS === 'web' ? { delayPressIn: 0 } : {};
/** #1355 KK2: liste geldiğinde eşyalar ekleniyorsa (`mesgul`) saklanan dokunuş en çok bu kadar bekler, sonra düşer (ms). */
export const BOS_BASLA_BEKLEME_MS = 2000;

type Props = {
  geziAdi: string;
  /** Eşya listesi (yüklenmediyse null: gösterge). */
  esyalar: Esya[] | null;
  /** Eşya listesi okunamadı: "Eşya listen açılamadı." ve "Tekrar dene" (`onTekrar`). */
  esyaHatasi?: boolean;
  onTekrar?: () => void;
  ozelKategoriler: OzelKategori[];
  maddeler: CantaMaddesi[];
  /** Parça 2: gezinin ortak listesi ve ben (aynı adlı ortak eşya); `kisiAdi`: getirenin adı. */
  ortak?: CantaMaddesi[];
  benId?: string;
  kisiAdi?: (id: string) => string;
  /** Gezinin kayıtlı türü (açılıştaki değer; sayfa kendi seçimini tutar). */
  turler: string[];
  mesgul: boolean;
  /** Alttaki koyu bant (hata; `CantaBandi`). */
  bant?: ReactNode;
  onGeri: () => void;
  /** #806 KK2: tür hapına dokununca seçim hemen yazılır. */
  onTurDegistir: (turler: string[]) => void;
  /** Boş haldeki "Eşya listeme git". */
  onListemeGit: () => void;
  onEkle: (esyalar: UyanEsya[], turler: string[]) => void;
  onBosBasla: (turler: string[]) => void;
};

export function ListedenDoldur({ geziAdi, esyalar, esyaHatasi, onTekrar, ozelKategoriler, maddeler, ortak = BOS, benId, kisiAdi, turler, mesgul, bant, onGeri, onTurDegistir, onListemeGit, onEkle, onBosBasla }: Props) {
  const kenar = useSafeAreaInsets();
  const [secilenTurler, setSecilenTurler] = useState<string[]>(turler);
  // İşareti varsayılandan değiştirilen eşyalar. Varsayılan: uyanlar işaretli; ortak listede başkasının getirdiği işaretsiz.
  const [degisen, setDegisen] = useState<Set<string>>(() => new Set());
  const isaretliMi = (e: UyanEsya) => !e.ortakGetiren !== degisen.has(e.id);
  // Hap sırası liste gelince bir kez kurulur (dokunuşta zıplamaz): kayıtlı türler önde, sonra eşya listesinde en çok geçenler
  // (kanvas: Kamp, Araba yolculuğu ✓, Doğa yürüyüşü, Şehir).
  const [sira, setSira] = useState<Etiket[] | null>(() => (esyalar ? hapSirasi(turler, esyalar) : null));
  if (sira === null && esyalar) setSira(hapSirasi(turler, esyalar));
  const haplar = sira ?? hapSirasi(turler);

  const uyanlar = useMemo(() => uyanEsyalar(esyalar ?? [], secilenTurler, maddeler, ortak, benId), [esyalar, secilenTurler, maddeler, ortak, benId]);
  const gruplar = kategoriGruplari(uyanlar, ozelKategoriler);
  const secili = uyanlar.filter(isaretliMi);
  const turSirali = ETIKETLER.filter((e) => secilenTurler.includes(e));

  const turDegistir = (e: string) => {
    const yeni = secilenTurler.includes(e) ? secilenTurler.filter((y) => y !== e) : [...secilenTurler, e];
    setSecilenTurler(yeni);
    // #1367 KK1: tür değişince düşen dokunuş satırı kalkar; yalnız yeni bir düşen dokunuşta yeniden çıkar ve yeniden duyurulur.
    setDustu(false);
    onTurDegistir(ETIKETLER.filter((x) => yeni.includes(x)));
  };
  const bos = esyalar !== null && uyanlar.length === 0;
  // #817 KK8 (3d): hiç tür seçili değilse kutu da liste de yok (türsüz "her gezi" eşyaları dahil); "En az bir tür seç" ipucu ve
  // pasif "Çantaya geç". Eşya listesi boşken (3b) ya da her şey çantadayken (3a) de aynı.
  const turSecilmedi = esyalar !== null && secilenTurler.length === 0;
  const altBos = bos || turSecilmedi;
  // #822 KK2: "Listendeki her şey çantanda." yalnız listedeki her eşya (türüne bakmadan) çantadayken; listede eşya var ama seçilen
  // türlere uyan yoksa "Bu türlere uyan eşya yok." — tür hapları üstte görünür kalır, oradan değiştirilir.
  // #822 KK3: hata bandı görünürken son satırlar bandın altında kalmasın (bugünkü taban 170; dolu halde alt alanın alt boşluğu 26).
  const { altBosluk, olcum } = useBantBoslugu(bant, { taban: 170, alt: altBos ? 34 : 26 });
  const hepsiCantada = useMemo(() => bos && uyanEsyalar(esyalar ?? [], ETIKETLER, maddeler, ortak, benId).length === 0, [bos, esyalar, maddeler, ortak, benId]);
  // #817 KK8 (3c): listede çantaya girmemiş eşya var ama hiçbiri seçilen türlere uymuyor.
  const tureUyanYok = bos && esyalar !== null && esyalar.length > 0 && !hepsiCantada;
  // #1159 KK6: liste yüklenirken "Boş başla"nın altı dolu haldeki gibi; liste boş gelince düğmenin yeri "Çantaya geç"e döner ve
  // dokunuşun ortasında düğme kalkarsa (basıldı, bırakılmadan liste geldi) dokunuş kaybolurdu. Yüklenirken başlayan dokunuş
  // saklanır; liste gelince düğme kalktıysa "Boş başla" olarak uygulanır. Düğme yerinde kalırsa (liste dolu) dokunuş her zamanki
  // gibi biter: bırakışta `onPress`, vazgeçişte hiçbir şey. Görünüm aynı.
  const yukleniyor = esyalar === null;
  const bosBaslaBekliyor = useRef(false);
  useEffect(() => {
    if (yukleniyor || !bosBaslaBekliyor.current) return;
    // #1355 KK2: liste dolu (düğme yerinde): saklanan dokunuşa gerek yok, bırakış her zamanki gibi `onPress`le uygulanır. Burada
    // düşmezse sonradan alt boşalınca (tür değişimi) geç geçiş olurdu.
    if (!altBos) {
      bosBaslaBekliyor.current = false;
      return;
    }
    // #1355 KK1 (#817 KK8 3d): hiç tür seçili değilse "Çantaya geç" pasif; bekleyen dokunuş da uygulanmaz, düşer.
    if (turSecilmedi) {
      bosBaslaBekliyor.current = false;
      return;
    }
    // Düğmenin `disabled`'ı gibi: eşyalar eklenirken (`mesgul`) uygulanmaz, bekler (KK2: en çok `BOS_BASLA_BEKLEME_MS`).
    if (mesgul) return;
    bosBaslaBekliyor.current = false;
    onBosBasla(turSirali);
  }, [yukleniyor, altBos, mesgul, turSecilmedi, onBosBasla, turSirali]);
  // #1355 KK2: `mesgul` uzun sürerse saklanan dokunuş düşer (kullanıcı yeniden basar); geç gelen bir geçiş olmaz. Süre,
  // bekleme başladığında bir kez kurulur (yeniden çizimler uzatmaz).
  const mesguldeBekliyor = !yukleniyor && altBos && mesgul;
  // #1361 KK1: düşen dokunuş sessiz kalmaz; alttaki düğmenin üstünde tek bilgi satırı (ipucu biçimi) ve bir kez duyuru. Satır
  // kullanıcı yeniden basınca ya da alt dolunca kalkar.
  const [dustu, setDustu] = useState(false);
  useEffect(() => {
    if (!mesguldeBekliyor || !bosBaslaBekliyor.current) return;
    const saat = setTimeout(() => {
      bosBaslaBekliyor.current = false;
      setDustu(true);
    }, BOS_BASLA_BEKLEME_MS);
    return () => clearTimeout(saat);
  }, [mesguldeBekliyor]);
  // Alt dolunca bayrak kalkar (sonraki boş altta eski satır geri gelmesin). Tür seçili değilken "En az bir tür seç" geçerli; satır yok.
  if (dustu && !altBos) setDustu(false);
  const dustuMetni = dustu && altBos && !turSecilmedi ? t('canta.doldur.gecisDustu') : null;
  useOlayDuyurusu(dustuMetni);
  const bosBasla = () => {
    bosBaslaBekliyor.current = false;
    setDustu(false);
    onBosBasla(turSirali);
  };
  const isaretDegistir = (id: string) =>
    setDegisen((x) => {
      const y = new Set(x);
      if (y.has(id)) y.delete(id);
      else y.add(id);
      return y;
    });

  return (
    <View style={cantaStil.ekran}>
      <ScrollView contentContainerStyle={{ paddingBottom: altBosluk }} showsVerticalScrollIndicator={false}>
        <View style={[s.ust, { paddingTop: kenar.top + 8 }]}>
          <GeriDugmesi onPress={onGeri} />
          <Text style={s.gezi} numberOfLines={1}>
            {geziAdi}
          </Text>
          <Text accessibilityRole="header" style={s.baslik}>
            {t('canta.doldur.baslik')}
          </Text>
        </View>
        <Text style={[s.soru, turSecilmedi && s.soruIpuculu]}>{t('canta.doldur.geziTuru')}</Text>
        {turSecilmedi ? (
          <Text accessibilityRole="text" accessibilityLiveRegion="polite" style={s.ipucu}>
            {t('canta.doldur.enAzBirTur')}
          </Text>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.haplar}>
          {haplar.map((e) => (
            <Hap key={e} rol="checkbox" tikli metin={etiketAdi(e)} secili={secilenTurler.includes(e)} onPress={() => turDegistir(e)} />
          ))}
        </ScrollView>

        {esyalar === null && esyaHatasi ? (
          <View style={s.hataKutu}>
            <Text style={cantaStil.ikincil}>{t('canta.listem.yuklenemedi')}</Text>
            <Pressable accessibilityRole="button" onPress={onTekrar} hitSlop={10}>
              <Text style={cantaStil.baglanti}>{t('canta.listem.tekrarDene')}</Text>
            </Pressable>
          </View>
        ) : esyalar === null ? (
          <ActivityIndicator color={cantaV20.ikincil} style={{ paddingTop: 24 }} />
        ) : turSecilmedi ? null : bos ? (
          <View style={s.bosKutu}>
            {tureUyanYok ? (
              <Text style={s.bosMetinTur}>{t('canta.doldur.bosTureUyanYok')}</Text>
            ) : (
              <>
                <Text accessibilityRole="header" style={s.bosBaslik}>
                  {t('canta.doldur.bosBaslik')}
                </Text>
                <Text style={s.bosMetin}>{esyalar.length === 0 ? t('canta.doldur.bosListe') : t('canta.doldur.bosHepsiCantada')}</Text>
              </>
            )}
            <Pressable accessibilityRole="link" onPress={onListemeGit} style={s.bosBaglanti}>
              <Text style={s.bosBaglantiMetin}>{t('canta.doldur.listemeGit')}</Text>
            </Pressable>
          </View>
        ) : (
          gruplar.map((g) => (
            <View key={g.anahtar}>
              <GrupBasligi baslik={g.baslik} sayi={t('canta.doldur.grupSayi', { n: g.ogeler.filter(isaretliMi).length, m: g.ogeler.length })} ustBosluk={16} />
              {g.ogeler.map((e) => {
                const isaretli = isaretliMi(e);
                const alt = e.ortakGetiren
                  ? t('canta.doldur.ortaktaGetiriyor', { ad: kisiAdi?.(e.ortakGetiren) ?? t('canta.ortak.birUye') })
                  : e.eslesen.map(etiketAdi).join(', ');
                return (
                  <Pressable
                    key={e.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isaretli }}
                    accessibilityLabel={alt ? `${e.ad}, ${alt}` : e.ad}
                    onPress={() => isaretDegistir(e.id)}
                    style={s.satir}>
                    <OnayDairesi isaretli={isaretli} />
                    <View style={s.satirMetin}>
                      {/* Ortakta başkasının getirdiği eşya: ad ikincil renkte (kanvas `Canta_v20_Aktar`). */}
                      <Text style={[s.ad, e.ortakGetiren ? s.adOrtakta : null]}>{e.ad}</Text>
                      {alt ? <Text style={s.alt}>{alt}</Text> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))
        )}
      </ScrollView>

      {altBos ? (
        <AltAlan bant={bant} olcum={olcum}>
          {dustuMetni ? (
            <Text style={s.dustu} {...webCanliBolge}>
              {dustuMetni}
            </Text>
          ) : null}
          {/* #1361 KK2: eşyalar eklenirken (`mesgul`) "Boş başla" gibi basılamaz. #1367 KK2: bu bekleme görünür; "Ekle" düğmesi
              gibi mevcut yükleniyor hali (ekran okuyucu "meşgul"). Tür seçili değilken pasif kalır, yükleniyor hali yok. */}
          <TuruncuDugme metin={t('canta.doldur.cantayaGec')} onPress={bosBasla} pasif={turSecilmedi} mesgul={mesgul && !turSecilmedi} />
        </AltAlan>
      ) : (
        <AltAlan alt={26} bant={bant} olcum={olcum}>
          <View style={s.altIc}>
            <View style={s.dugme}>
              <TuruncuDugme metin={t('canta.doldur.ekle', { n: secili.length })} onPress={() => onEkle(secili, turSirali)} pasif={secili.length === 0} mesgul={mesgul} />
            </View>
            <Pressable
              accessibilityRole="button"
              {...WEB_GECIKMESIZ_BASIS}
              onPressIn={() => {
                if (yukleniyor) bosBaslaBekliyor.current = true;
              }}
              // Düğme yerindeyken bırakış ya da vazgeçiş: bekleyen dokunuş düşer (bırakışta `onPress` zaten uygular).
              onPressOut={() => {
                bosBaslaBekliyor.current = false;
              }}
              onPress={bosBasla}
              disabled={mesgul}
              style={s.bos}>
              <Text style={cantaStil.baglanti}>{t('canta.doldur.bosBasla')}</Text>
            </Pressable>
          </View>
        </AltAlan>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  ust: { paddingHorizontal: 16, gap: 4 },
  gezi: { paddingTop: 10, fontFamily: yazi.kalin, fontSize: 13, color: cantaV20.ikincil },
  baslik: { fontFamily: yazi.ekstra, fontSize: 24, color: renk.metin },
  soru: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 8, fontFamily: yazi.ekstra, fontSize: 15, color: renk.metin },
  // #817 KK8 3d: başlığın alt boşluğu 2, ipucu 13 `#5B6178` (yan 16, alt 8).
  soruIpuculu: { paddingBottom: 2 },
  ipucu: { paddingHorizontal: 16, paddingBottom: 8, fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil },
  // #1361 KK1: aynı ipucu biçimi (13 `#5B6178`); alt alanın kendi yan boşluğu var, düğmeyle arası 8.
  dustu: { paddingBottom: 8, fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil },
  haplar: { gap: 8, paddingHorizontal: 16 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi },
  satirMetin: { flex: 1 },
  ad: { fontFamily: yazi.normal, fontSize: 16, color: renk.metin },
  adOrtakta: { color: cantaV20.ikincil },
  alt: { fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil },
  hataKutu: { paddingTop: 16, paddingHorizontal: 16, gap: 8 },
  // Kanvas: dış 24/16, iç 20 16 8, köşe 16, `#F6F7FA`, aralık 6; başlık 17/800, metin 14 (satır 1,4), bağlantı 15/700 Gece, 44 pt.
  bosKutu: { marginTop: 24, marginHorizontal: 16, paddingTop: 20, paddingHorizontal: 16, paddingBottom: 8, borderRadius: 16, backgroundColor: cantaV20.hapZemin, alignItems: 'flex-start', gap: 6 },
  bosBaslik: { fontFamily: yazi.ekstra, fontSize: 17, color: renk.metin },
  bosMetin: { fontFamily: yazi.normal, fontSize: 14, lineHeight: 19.6, color: cantaV20.ikincil },
  // #817 KK8 3c: kutuda yalnız metin 15 (satır 1,4).
  bosMetinTur: { fontFamily: yazi.normal, fontSize: 15, lineHeight: 21, color: cantaV20.ikincil },
  bosBaglanti: { minHeight: 44, justifyContent: 'center' },
  bosBaglantiMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.ana },
  altIc: { alignItems: 'center', gap: 10 },
  dugme: { alignSelf: 'stretch' },
  // "Boş başla" 14/700 Gece; dokunma alanı 44 (kanvasta yalnız yazı).
  bos: { minHeight: 44, marginVertical: -13, justifyContent: 'center', paddingHorizontal: 16 },
});
