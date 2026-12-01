// #578 Profil v12 (UX önerileri kanvası "Profil v12 · ONAYLI": `Profil_v12_Arkadas`, `Profil_v12_Kendi` ve not kartı).
// #869 Parça 1 → Profil v28 (kanvas r39 `Profil_v28_Ozet` · `Profil_v28_Cantam` · `Profil_v28_Geziler`, not `nProf28`; not
// görselin önüne geçer): üstte geri oku ve kendi profilinde "Düzenle"; yuvarlak yüz, ad, "N yol arkadaşı"; altında alt çizgili
// sekmeler Özet · Çantam (N) · Geziler (N) (KK1; arkadaşta Çantam yok; son seçilen sekme hatırlanır). Özet (KK2): "N / 81 il"
// harita kartı, sağ üstte görünürlük seçici (mevcut harita gizliliği), altında Tümü / Gittiğin (N) / Hedef (N) süzgeci;
// gitmek istenen il çipleri ve kesik çerçeveli "+ Ekle"; rozetler 2×2 kompakt ızgara (ilk 4, kazanılanlar önce), "N kazanıldı" 5 rozetten. Geziler (KK3):
// v12'nin "Gezilerin" satırları (zaman çizelgesi Parça 3'te). Çantam: eşya listesi (tablo Parça 2'de). Arkadaşta altta sabit
// turuncu "{Ad} ile gezi planla" (#578 KK7).
// Gezi oluşturma (#574): il rehberli bir şehirse `sehir` ("Nasıl bir gezi?" şehir kutusu dolu), değilse `metin` (sihirbazın
// Nereye adımında aranmış); `il` ve `arkadas` (yol arkadaşı seçili) parametreleri de geçer. Google'a istek yok.
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { EsyaListem } from '@/components/canta/EsyaListem';
import { PaylasimCekmecesi } from '@/components/paylasim/PaylasimCekmecesi';
import { SecimMenusu } from '@/components/program/SecimMenusu';
import { SeyahatKapagi } from '@/components/seyahatler/SeyahatKapagi';
import { Avatar } from '@/components/ui/Avatar';
import { Buton } from '@/components/ui/Buton';
import { KisaBildirim, useKisaBildirim } from '@/components/ui/KisaBildirim';
import { useArkadaslarim } from '@/features/arkadaslar/sorgular';
import { useEsyalar } from '@/features/canta/sorgular';
import { useSehirler } from '@/features/icerik/sorgular';
import { ilkAd } from '@/features/paylasim/baslik';
import {
  GIZLILIK_SECENEKLERI,
  gorunenGizlilik,
  ilAdi,
  istekSirasi,
  ozetRozetleri,
  useIstekDegistir,
  useProfilOzeti,
  type ProfilGezisi,
  type ProfilOzeti,
  type RozetAdi,
} from '@/features/profil/profilV12';
import { ARKADAS_SEKMELERI, PROFIL_SEKMELERI, useProfilSekmesi, type ProfilSekmesi } from '@/features/profil/sonSekme';
import { useProfilGuncelle } from '@/features/profil/sorgular';
import { yeniGirisNo } from '@/features/sihirbaz/girisler';
import { gunFarki } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';
import { useCevrimdisi } from '@/lib/baglanti';
import { useOturum } from '@/lib/oturum';
import { ayAdi, parcala } from '@/lib/takvim';
import type { Sehir } from '@/lib/tipler';
import { yerelTarih } from '@/lib/zaman';
import { anaV5, minDokunma, renk, seyahatV7, yazi } from '@/theme';

import { IlSecici } from './IlSecici';
import { TurkiyeHaritasi } from './TurkiyeHaritasi';

/** Kanvastaki renkler (`Profil_v12_*`). */
export const profilRenk = {
  metin: '#0E1430',
  ikincil: '#5B6178',
  lacivert: '#152A6B',
  turuncu: '#FF7A1A',
  kart: '#F6F7FA',
  istekZemin: '#C9D2F2',
  beyaz: '#FFFFFF',
  /** Arkadaşın yüzü (kanvasta Deniz). */
  arkadasZemin: '#E3F4EC',
  arkadasHarf: '#0E7A52',
} as const;

/** Gezideki kişi yüzleri: [zemin, harf] (kanvas: E turuncu, M açık mavi, A lacivert). Sunucu kişiye bağlı sabit sırayı (`renk`) verir. */
const YUZLER: readonly (readonly [string, string])[] = [
  [profilRenk.turuncu, profilRenk.metin],
  [profilRenk.istekZemin, profilRenk.lacivert],
  [profilRenk.lacivert, profilRenk.beyaz],
];

type GeziGirisi = { plaka?: number; arkadas?: string };

/** #869 KK2: haritanın altındaki süzgeç. */
export type HaritaSuzgeci = 'tumu' | 'gidilen' | 'hedef';

/** #869 KK2: süzgece göre haritada boyanan iller. "Gittiğin" yalnız turuncular, "Hedef" yalnız gitmek istenenler. */
export function haritaIlleri(suzgec: HaritaSuzgeci, gidilen: number[], istek: number[]): { gidilen: number[]; istek: number[] } {
  if (suzgec === 'gidilen') return { gidilen, istek: [] };
  if (suzgec === 'hedef') return { gidilen: [], istek };
  return { gidilen, istek };
}

/**
 * KK4 · KK7: gezi oluşturma (#574 "Nasıl bir gezi?"): il rehberli bir şehirse seçili (`sehir`), değilse sihirbazın Nereye
 * adımında aranmış (`metin`) gelir; `il` ve `arkadas` (yol arkadaşı seçili, #574 KK-ek1) parametreleri de geçer.
 */
export function geziOlusturParametreleri(sehirler: Sehir[] | undefined, { plaka, arkadas }: GeziGirisi): Record<string, string> {
  const p: Record<string, string> = { n: yeniGirisNo() };
  if (plaka) {
    const ad = ilAdi(plaka);
    const sehir = sehirler?.find((s) => s.ad.toLocaleLowerCase('tr') === ad.toLocaleLowerCase('tr'));
    if (sehir) p.sehir = sehir.id;
    else p.metin = ad;
    p.il = String(plaka);
  }
  if (arkadas) p.arkadas = arkadas;
  return p;
}

/** Gezi satırının alt metni: geçmişte ay ("Kasım"), yaklaşanda "N gün kaldı", sürende "Bugün · N. gün" (seyahat saat dilimi). */
export function geziAltMetni(g: ProfilGezisi, an: Date = new Date()): string {
  if (g.bitti) return ayAdi(g.start_date, g.tz, parcala(yerelTarih(an, g.tz)).yil);
  const bugun = yerelTarih(an, g.tz);
  if (bugun < g.start_date) return t('profilV12.geziler.kaldi', { n: gunFarki(bugun, g.start_date) });
  return t('profilV12.geziler.bugun', { n: gunFarki(g.start_date, bugun) + 1 });
}

export function ProfilV12({ kisi }: { kisi: string }) {
  const ozet = useProfilOzeti(kisi);
  const kenar = useSafeAreaInsets();
  // Hata ya da çevrimdışıyken de kendi profilinde "Düzenle" (Ayarlar, Çıkış, Hesabı sil) kalır.
  const { session } = useOturum();
  const kendiMi = !!session && session.user.id === kisi;
  if (ozet.isPending) {
    return (
      <View style={[s.ekran, s.orta]}>
        <ActivityIndicator color={profilRenk.lacivert} accessibilityLabel={t('profilV12.yukleniyor')} />
      </View>
    );
  }
  if (ozet.isError || !ozet.data) {
    return (
      <View style={[s.ekran, { paddingTop: kenar.top + 8 }]}>
        <UstSatir kendi={kendiMi} />
        <View style={s.hata}>
          <Text style={s.hataMetin}>{ozet.isError ? t('profilV12.hata') : t('profilV12.yok')}</Text>
          {ozet.isError ? <Buton baslik={t('profilV12.tekrarDene')} tur="ikincil" onPress={() => void ozet.refetch()} yukleniyor={ozet.isFetching} /> : null}
        </View>
      </View>
    );
  }
  return <ProfilIcerigi o={ozet.data} />;
}

// #624 KK4: yığında önceki ekran varsa ona; yoksa (bağlantıyla ya da yeniden başlatmayla doğrudan profilde açılış) Keşfet'e.
// #633 KK1: kendi profilinde alt menü yok. Ana ekran çubuğu yoksa kanvastaki 40; varsa son kart çubuğun 16 üstünde biter.
export const kendiAltBosluk = (altKenar: number) => Math.max(40, altKenar + 16);

export const profilGeri = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

function UstSatir({ kendi }: { kendi: boolean }) {
  return (
    <View style={s.ust}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('profilV12.geri')} onPress={profilGeri} hitSlop={11} testID="profil-geri">
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={profilRenk.metin} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M15 5l-7 7 7 7" />
        </Svg>
      </Pressable>
      {kendi ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/ayarlar')} hitSlop={12} testID="profil-duzenle">
          <Text style={s.duzenle}>{t('profilV12.duzenle')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** #869 KK1: alt çizgili, eşit genişlikte sekmeler; seçili Gece yazı ve 2 px Gece alt çizgi, altında 1 px ince çizgi. */
function SekmeCubugu({ sekmeler, secili, onSec, baslik }: { sekmeler: readonly ProfilSekmesi[]; secili: ProfilSekmesi; onSec: (s: ProfilSekmesi) => void; baslik: (s: ProfilSekmesi) => string }) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={t('profilV12.sekmeler.etiket')} style={s.sekmeler}>
      {sekmeler.map((k) => {
        const se = k === secili;
        return (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: se }} onPress={() => onSec(k)} style={[s.sekme, se && s.sekmeSecili]} testID={`profil-sekme-${k}`}>
            <Text style={[s.sekmeMetin, se && s.sekmeMetinSecili]} numberOfLines={1}>
              {baslik(k)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ProfilIcerigi({ o }: { o: ProfilOzeti }) {
  const kenar = useSafeAreaInsets();
  const sehirler = useSehirler();
  const istekDegistir = useIstekDegistir(o.id);
  const profilGuncelle = useProfilGuncelle();
  const cevrimdisi = useCevrimdisi();
  // KK1: Çantam (N) yalnız kendi profilinde; sayı eşya listesinden (Çantam sekmesiyle aynı önbellek).
  const esyalar = useEsyalar(o.kendi);
  const sekmeDurumu = useProfilSekmesi(o.kendi ? o.id : null);
  // Gezi yoksa Geziler sekmesi yok (boş hal tasarım bekliyor). Arkadaş haritasını kapattıysa (`me`) sunucu gezileri boş
  // döner: tek sekme kalır ve v12'deki gibi yalnız başlık (ve "{Ad} ile gezi planla") görünür, sekme satırı ve gövde yok.
  const sekmeler = (o.kendi ? PROFIL_SEKMELERI : ARKADAS_SEKMELERI).filter((k) => k !== 'geziler' || o.geziler.length > 0);
  const sekme = sekmeler.includes(sekmeDurumu.sekme) ? sekmeDurumu.sekme : 'ozet';
  const gizliProfil = !o.kendi && !o.harita_acik;
  const [gizlilikAcik, setGizlilikAcik] = useState(false);
  const [secimAcik, setSecimAcik] = useState(false);
  const [paylasilan, setPaylasilan] = useState<ProfilGezisi | null>(null);
  // #602 KK2: gizlilik ya da il değişikliği kaydedilemezse kullanıcı bunu görsün (il seçimi iyimser, geri alınır).
  // Yalnız kendi profilinde çağrılır; orada alttaki sabit "… ile gezi planla" yok.
  const bildirim = useKisaBildirim();
  const kaydedilemedi = () => bildirim.goster(t('profilV12.kaydedilemedi'));
  const ilKaydedilemedi = () => {
    setSecimAcik(false);
    kaydedilemedi();
  };
  // #614 madde 11: misafire uygulama içi davet gidemez; profil sahibi misafirse "… ile gezi planla" yok. Bilgi ortak seyahat
  // listesinden (`arkadaslarim`, "Kimlerle?" ile aynı süzgeç; çoğunlukla önbellekte). Liste gelene kadar düğme yok (misafirde
  // görünüp kaybolmasın); liste okunamazsa düğme kalır.
  const arkadaslar = useArkadaslarim(!o.kendi);
  const planlaGorunur = !o.kendi && (arkadaslar.isError || (!!arkadaslar.data && !arkadaslar.data.some((a) => a.user_id === o.id && a.misafir)));

  const ad = ilkAd(o.ad) ?? o.ad;
  // KK1: "şehir · N yol arkadaşı"; profilde şehir alanı yok (rapor: ürün sorusu), yalnız yol arkadaşı sayısı.
  const altMetin = o.yol_arkadasi === null ? null : t('profilV12.yolArkadasi', { n: o.yol_arkadasi });

  const geziOlustur = (giris: GeziGirisi) => router.push({ pathname: '/(tabs)/yeni', params: geziOlusturParametreleri(sehirler.data, giris) });
  // Profil özeti önbelleğini `useProfilGuncelle` geçersiz kılar (Ayarlar'dan değişince de).
  // Görünen değer zaten seçiliyse yazılmaz (eski `everyone` kaydı olduğu gibi kalır, #602 KK5).
  const gizlilikSec = (g: 'friends' | 'me') => {
    if (o.gizlilik && gorunenGizlilik(o.gizlilik) === g) return;
    profilGuncelle.mutate({ map_visibility: g }, { onError: kaydedilemedi });
  };
  const altBosluk = !planlaGorunur ? kendiAltBosluk(kenar.bottom) : 52 + 12 + Math.max(30, kenar.bottom) + 16;
  const sekmeBasligi = (k: ProfilSekmesi) =>
    k === 'ozet'
      ? t('profilV12.sekmeler.ozet')
      : k === 'cantam'
        ? esyalar.data
          ? t('profilV12.sekmeler.cantamSayi', { n: esyalar.data.length })
          : t('profilV12.sekmeler.cantam')
        : t('profilV12.sekmeler.gezilerSayi', { n: o.geziler.length });

  return (
    <View style={s.ekran}>
      <View style={{ paddingTop: kenar.top + 8 }}>
        <UstSatir kendi={o.kendi} />
        <View style={s.kimlik}>
          <Avatar
            ad={o.ad}
            url={o.foto}
            boyut={64}
            yuvarlak
            harfBoyutu={24}
            arkaPlan={o.kendi ? profilRenk.turuncu : profilRenk.arkadasZemin}
            harfRengi={o.kendi ? profilRenk.metin : profilRenk.arkadasHarf}
          />
          <View style={s.kimlikMetin}>
            <Text accessibilityRole="header" style={s.ad} numberOfLines={1}>
              {o.ad}
            </Text>
            {altMetin ? (
              <Text style={s.kimlikAlt} numberOfLines={1}>
                {altMetin}
              </Text>
            ) : null}
          </View>
        </View>
        {sekmeler.length > 1 ? <SekmeCubugu sekmeler={sekmeler} secili={sekme} onSec={sekmeDurumu.sec} baslik={sekmeBasligi} /> : null}
      </View>

      {/* Cihazdaki son sekme okunurken gövde boş (önce Özet görünüp atlamasın). */}
      {!sekmeDurumu.hazir || gizliProfil ? (
        <View style={s.govde} />
      ) : sekme === 'cantam' ? (
        <View style={s.govde} testID="profil-cantam">
          <EsyaListem gomulu />
        </View>
      ) : sekme === 'geziler' ? (
        <ScrollView style={s.govde} contentContainerStyle={{ paddingTop: 8, paddingBottom: altBosluk }} testID="profil-geziler">
          {o.harita_acik
            ? o.geziler.map((g) => (
                <GeziSatiri
                  key={g.id}
                  g={g}
                  kendi={o.kendi}
                  onAc={() => router.push({ pathname: '/seyahat/[id]', params: { id: g.id } })}
                  onPaylas={() => setPaylasilan(g)}
                  onRotayiAl={() => router.navigate({ pathname: '/(tabs)/yeni', params: { tekrar: g.id, n: yeniGirisNo() } })}
                />
              ))
            : null}
        </ScrollView>
      ) : (
        <OzetSekmesi o={o} altBosluk={altBosluk} onGizlilik={() => setGizlilikAcik(true)} onIstekEkle={() => setSecimAcik(true)} onIstek={(plaka) => geziOlustur({ plaka, arkadas: o.kendi ? undefined : o.id })} />
      )}

      {!planlaGorunur || sekme === 'cantam' ? null : (
        <View style={[s.altSabit, { paddingBottom: Math.max(30, kenar.bottom) }]} pointerEvents="box-none">
          <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" pointerEvents="none">
            <Defs>
              <LinearGradient id="profilAltGecis" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={profilRenk.beyaz} stopOpacity={0} />
                <Stop offset="0.3" stopColor={profilRenk.beyaz} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#profilAltGecis)" />
          </Svg>
          <Pressable
            accessibilityRole="button"
            onPress={() => geziOlustur({ arkadas: o.id })}
            style={({ pressed }) => [s.planla, pressed && { opacity: 0.9 }]}
            testID="profil-planla">
            <Text style={s.planlaMetin}>{t('profilV12.planla', { ad })}</Text>
          </Pressable>
        </View>
      )}

      {o.kendi ? (
        <>
          <SecimMenusu
            acik={gizlilikAcik}
            baslik={t('profil.gizlilikSec')}
            secenekler={GIZLILIK_SECENEKLERI.map((g) => ({
              etiket: `${t(`profilV12.gizlilikSecenek.${g}`)}${o.gizlilik && gorunenGizlilik(o.gizlilik) === g ? ` ${t('profilV12.secili')}` : ''}`,
              onPress: () => gizlilikSec(g),
            }))}
            onKapat={() => setGizlilikAcik(false)}
          />
          <IlSecici
            acik={secimAcik}
            onKapat={() => setSecimAcik(false)}
            secili={o.istek}
            // İl seçici bir Modal; bildirim altında kalmasın diye hata olunca pencere kapanır (#602 KK2).
            onDegistir={(plaka, ekle) => istekDegistir.mutate({ plaka, ekle }, { onError: ilKaydedilemedi })}
          />
          {paylasilan ? (
            <PaylasimCekmecesi
              acik
              onKapat={() => setPaylasilan(null)}
              seyahat={{ id: paylasilan.id, city_label: paylasilan.sehir, name: paylasilan.ad }}
              benimAdim={o.ad}
              gunSayisi={paylasilan.gun_sayisi}
              durakSayisi={paylasilan.durak_sayisi}
              kisiSayisi={paylasilan.kisi_sayisi}
              kisiKip="gezdi"
              onArkadasEkle={() => {
                const id = paylasilan.id;
                setPaylasilan(null);
                router.push({ pathname: '/seyahat/[id]', params: { id } });
              }}
              cevrimdisi={cevrimdisi}
            />
          ) : null}
        </>
      ) : null}
      <KisaBildirim metin={bildirim.metin} alt={Math.max(24, kenar.bottom + 8)} />
    </View>
  );
}

/** #869 KK2 (`Profil_v28_Ozet`): harita kartı, gitmek istenen yerler, rozetler. */
function OzetSekmesi({
  o,
  altBosluk,
  onGizlilik,
  onIstekEkle,
  onIstek,
}: {
  o: ProfilOzeti;
  altBosluk: number;
  onGizlilik: () => void;
  onIstekEkle: () => void;
  onIstek: (plaka: number) => void;
}) {
  const { width } = useWindowDimensions();
  const [suzgec, setSuzgec] = useState<HaritaSuzgeci>('tumu');
  const gidilen = o.gidilen ?? [];
  const harita = haritaIlleri(suzgec, gidilen, o.istek);
  const istekler = istekSirasi(o.istek, o.benim_istek);
  // #876 (`nProf28`): 2×2 ızgara, ilk 4 rozet (kazanılanlar önce); "N kazanıldı" 5 rozetin tümünden.
  const { gorunen: rozetler, kazanilan } = ozetRozetleri(o.rozetler, o.kendi);
  // 2 sütun: 16 kenar, 8 aralık.
  const rozetGenislik = Math.floor((width - 40) / 2);
  const secim = o.gizlilik ? gorunenGizlilik(o.gizlilik) : null;
  const suzgecler: { k: HaritaSuzgeci; metin: string }[] = [
    { k: 'tumu', metin: t('profilV12.suzgec.tumu') },
    { k: 'gidilen', metin: t(o.kendi ? 'profilV12.suzgec.gittigin' : 'profilV12.suzgec.gittigi', { n: gidilen.length }) },
    { k: 'hedef', metin: t('profilV12.suzgec.hedef', { n: o.istek.length }) },
  ];

  return (
    <ScrollView style={s.govde} contentContainerStyle={{ paddingTop: 16, paddingBottom: altBosluk }} testID="profil-ozet">
      {o.harita_acik ? (
        <View style={s.haritaKart} testID="profil-harita">
          <View style={s.haritaUst}>
            <View style={s.sayiSatiri}>
              <Text style={s.sayi}>{gidilen.length}</Text>
              <Text style={s.sayiAlt}>{t('profilV12.haritaSayi')}</Text>
            </View>
            {o.kendi && secim ? (
              // KK2: mevcut harita gizliliği ("Haritanı kimler görsün?" menüsü); eski "… görüyor · Değiştir" satırının yerinde.
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('profilV12.gorunurluk.etiket', { secim: t(`profilV12.gorunurluk.${secim}`) })}
                onPress={onGizlilik}
                hitSlop={{ top: 7, bottom: 7 }}
                style={({ pressed }) => [s.gorunurluk, pressed && { opacity: 0.8 }]}
                testID="profil-gizlilik">
                {secim === 'friends' ? (
                  <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={profilRenk.lacivert} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <Circle cx={9} cy={8} r={3.5} />
                    <Circle cx={17} cy={9} r={2.8} />
                    <Path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5M15 14.6c2.6.2 4.6 2 5.5 5.4" />
                  </Svg>
                ) : null}
                <Text style={s.gorunurlukMetin}>{t(`profilV12.gorunurluk.${secim}`)}</Text>
                <Svg width={9} height={9} viewBox="0 0 10 10">
                  <Path d="M1.5 3.2h7L5 7.3z" fill={profilRenk.lacivert} />
                </Svg>
              </Pressable>
            ) : null}
          </View>
          <TurkiyeHaritasi
            genislik={width - 48}
            gidilen={harita.gidilen}
            istek={harita.istek}
            etiket={t('profilV12.haritaEtiket', { gidilen: harita.gidilen.length, istek: harita.istek.filter((p) => !harita.gidilen.includes(p)).length })}
          />
          <View style={s.suzgecler} accessibilityRole="radiogroup" accessibilityLabel={t('profilV12.suzgec.etiket')} testID="harita-suzgecleri">
            {suzgecler.map(({ k, metin }) => {
              const se = k === suzgec;
              return (
                <Pressable
                  key={k}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: se }}
                  onPress={() => setSuzgec(k)}
                  hitSlop={{ top: 7, bottom: 7 }}
                  style={[s.suzgec, se ? s.suzgecSecili : s.suzgecBos]}
                  testID={`harita-suzgec-${k}`}>
                  <Text style={[s.suzgecMetin, se && s.suzgecMetinSecili]}>{metin}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* #600: arkadaş haritasını "yalnız ben"e çektiyse istekler, rozetler ve yol arkadaşı sayısı da gizli (sunucu boş döner). */}
      {o.kendi || (o.harita_acik && istekler.length > 0) ? (
        <>
          <Bolum baslik={t(o.kendi ? 'profilV12.istek.baslikKendi' : 'profilV12.istek.baslik')} />
          <View style={s.cipler}>
            {istekler.map(({ plaka, ortak }) => (
              <Pressable
                key={plaka}
                accessibilityRole="button"
                accessibilityLabel={t(ortak ? 'profilV12.istek.cipOrtakEtiket' : 'profilV12.istek.cipEtiket', { il: ilAdi(plaka) })}
                onPress={() => onIstek(plaka)}
                hitSlop={{ top: 5, bottom: 5 }}
                style={({ pressed }) => [s.cip, ortak ? s.cipOrtak : s.cipBos, pressed && { opacity: 0.8 }]}
                testID={`istek-${plaka}`}>
                <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={ortak ? profilRenk.beyaz : profilRenk.lacivert} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z" />
                  <Circle cx={12} cy={10} r={2.5} />
                </Svg>
                <Text style={[s.cipMetin, { color: ortak ? profilRenk.beyaz : profilRenk.lacivert }]}>{ilAdi(plaka)}</Text>
                {ortak ? <Text style={s.ikiniz}>{t('profilV12.istek.ikinizDe')}</Text> : null}
              </Pressable>
            ))}
            {/* KK2: "+ Ekle" kesik çerçeveli çip olarak her zaman en sonda. */}
            {o.kendi ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('profilV12.istek.ekleEtiket')}
                onPress={onIstekEkle}
                hitSlop={{ top: 5, bottom: 5 }}
                style={({ pressed }) => [s.cip, s.cipEkle, pressed && { opacity: 0.8 }]}
                testID="istek-ekle-cip">
                <Text style={[s.cipMetin, { color: profilRenk.lacivert }]}>{t('profilV12.istek.ekle')}</Text>
              </Pressable>
            ) : null}
          </View>
        </>
      ) : null}

      {(o.kendi || o.harita_acik) && rozetler.length > 0 ? (
        <>
          <Bolum baslik={t(o.kendi ? 'profilV12.rozet.baslikKendi' : 'profilV12.rozet.baslik')} sag={t('profilV12.rozet.kazanildi', { n: kazanilan })} />
          <View style={s.rozetler}>
            {rozetler.map((r) => (
              <View
                key={r.ad}
                accessible
                accessibilityLabel={`${t(`profilV12.rozet.${r.ad}`)}, ${r.alt}`}
                style={[s.rozet, { width: rozetGenislik }, !r.kazanildi && s.soluk]}
                testID={`rozet-${r.ad}${r.kazanildi ? '' : '-yok'}`}>
                <View style={s.rozetKutu}>
                  <RozetIkonu ad={r.ad} />
                </View>
                <View style={s.rozetMetin}>
                  <Text style={s.rozetAd} numberOfLines={1}>
                    {t(`profilV12.rozet.${r.ad}`)}
                  </Text>
                  <Text style={s.rozetAlt} numberOfLines={1}>
                    {r.alt}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

function Bolum({ baslik, sag }: { baslik: string; sag?: string }) {
  return (
    <View style={s.bolum}>
      <Text accessibilityRole="header" style={s.bolumBaslik}>
        {baslik}
      </Text>
      {sag ? <Text style={s.bolumSag}>{sag}</Text> : null}
    </View>
  );
}

function GeziSatiri({ g, kendi, onAc, onPaylas, onRotayiAl }: { g: ProfilGezisi; kendi: boolean; onAc: () => void; onPaylas: () => void; onRotayiAl: () => void }) {
  const baslik = t('profilV12.geziler.satir', { sehir: g.sehir, n: g.gun_sayisi });
  // Kendi gezin: yaklaşan/süren "Aç", geçmiş "Paylaş". Arkadaşın gezisi: "Rotayı al" yalnız izleyen de o gezideyse (planını
  // okuyabildiği gezi; başkasının gezisini kopyalamak tasarım bekliyor).
  // #602 KK3: düğme etiketinde gezinin şehri de geçer ("Mardin gezisini aç").
  const eylem: { metin: string; etiket: string; onPress: () => void } | null = kendi
    ? g.bitti
      ? { metin: t('profilV12.geziler.paylas'), etiket: t('profilV12.geziler.paylasEtiket', { sehir: g.sehir }), onPress: onPaylas }
      : { metin: t('profilV12.geziler.ac'), etiket: t('profilV12.geziler.acEtiket', { sehir: g.sehir }), onPress: onAc }
    : g.uyesiyim
      ? { metin: t('profilV12.geziler.rotayiAl'), etiket: t('profilV12.geziler.rotayiAlEtiket', { sehir: g.sehir }), onPress: onRotayiAl }
      : null;
  const icerik: ReactNode = (
    <>
      <SeyahatKapagi kimlik={g.id} genislik={64} yukseklik={64} kose={14} />
      <View style={s.geziMetin}>
        <Text style={s.geziBaslik} numberOfLines={1}>
          {baslik}
        </Text>
        <View style={s.geziAltSatir}>
          {g.kisiler.length > 0 ? (
            <View style={s.yuzler}>
              {g.kisiler.slice(0, 3).map((k, i) => (
                <View key={i} style={[s.yuz, i > 0 && { marginLeft: -6 }]}>
                  <Avatar ad={k.harf} url={k.foto} boyut={22} yuvarlak harfBoyutu={10} arkaPlan={YUZLER[k.renk % YUZLER.length][0]} harfRengi={YUZLER[k.renk % YUZLER.length][1]} />
                </View>
              ))}
            </View>
          ) : null}
          <Text style={s.geziAlt}>{geziAltMetni(g)}</Text>
        </View>
      </View>
    </>
  );
  return (
    <View style={s.geziSatir} testID={`gezi-${g.id}`}>
      {kendi ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${baslik}, ${geziAltMetni(g)}`} onPress={onAc} style={s.geziSol}>
          {icerik}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={`${baslik}, ${geziAltMetni(g)}`} style={s.geziSol}>
          {icerik}
        </View>
      )}
      {eylem ? (
        <Pressable accessibilityRole="button" accessibilityLabel={eylem.etiket} onPress={eylem.onPress} hitSlop={{ left: 12, right: 12 }} style={s.dokunmaSatir}>
          <Text style={s.geziEylem}>{eylem.metin}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const IKON = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: profilRenk.lacivert, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function RozetIkonu({ ad }: { ad: RozetAdi }) {
  switch (ad) {
    case 'lezzet':
      return (
        <Svg {...IKON}>
          <Path d="M7 3v8M5 3v4a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 0-3 2-3 5s1 4 3 4v9" />
        </Svg>
      );
    case 'doga':
      return (
        <Svg {...IKON}>
          <Path d="M3 20l6-10 4 6 3-4 5 8z" />
        </Svg>
      );
    case 'kultur':
      return (
        <Svg {...IKON}>
          <Path d="M4 20h16M6 20V10M10 20V10M14 20V10M18 20V10M3 10l9-6 9 6z" />
        </Svg>
      );
    case 'ekip':
      return (
        <Svg {...IKON}>
          <Circle cx={9} cy={8} r={3.5} />
          <Circle cx={17} cy={9} r={2.8} />
          <Path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5M15 14.6c2.6.2 4.6 2 5.5 5.4" />
        </Svg>
      );
    case 'planci':
      return (
        <Svg {...IKON}>
          <Rect x={4} y={5} width={16} height={15} rx={2} />
          <Path d="M4 10h16M9 3v4M15 3v4M8 14h3" />
        </Svg>
      );
  }
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: profilRenk.beyaz },
  orta: { alignItems: 'center', justifyContent: 'center' },
  govde: { flex: 1 },
  hata: { paddingHorizontal: 16, paddingTop: 24, gap: 12, alignItems: 'flex-start' },
  hataMetin: { fontFamily: yazi.normal, fontSize: 15, lineHeight: 21, color: profilRenk.metin },
  ust: { paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 22 },
  duzenle: { fontFamily: yazi.kalin, fontSize: 15, color: profilRenk.lacivert },
  kimlik: { paddingTop: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  kimlikMetin: { flex: 1, minWidth: 0, gap: 3 },
  ad: { fontFamily: yazi.ekstra, fontSize: 22, letterSpacing: -0.22, color: profilRenk.metin },
  kimlikAlt: { fontFamily: yazi.normal, fontSize: 14, color: profilRenk.ikincil },
  // KK1: eşit genişlikte sekmeler; seçili 700 Gece + 2 px Gece alt çizgi, değilse 500 ikincil; satırın altında 1 px çizgi.
  sekmeler: { marginTop: 18, flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  sekme: { flex: 1, height: minDokunma, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  sekmeSecili: { borderBottomColor: renk.ana },
  sekmeMetin: { fontFamily: yazi.orta, fontSize: 15, color: anaV5.ikincil },
  sekmeMetinSecili: { fontFamily: yazi.kalin, color: renk.ana },
  haritaKart: { marginHorizontal: 16, borderRadius: 18, backgroundColor: profilRenk.kart, paddingTop: 14, paddingHorizontal: 8, paddingBottom: 12 },
  haritaUst: { paddingHorizontal: 8, paddingBottom: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sayiSatiri: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  sayi: { fontFamily: yazi.ekstra, fontSize: 26, color: profilRenk.metin },
  sayiAlt: { fontFamily: yazi.normal, fontSize: 15, color: profilRenk.ikincil },
  gorunurluk: { height: 30, paddingHorizontal: 11, borderRadius: 15, borderWidth: 1, borderColor: anaV5.cizgi, backgroundColor: profilRenk.beyaz, flexDirection: 'row', alignItems: 'center', gap: 6 },
  gorunurlukMetin: { fontFamily: yazi.kalin, fontSize: 13, color: profilRenk.lacivert },
  suzgecler: { marginTop: 8, marginHorizontal: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: anaV5.cizgi, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  suzgec: { height: 30, paddingHorizontal: 12, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  suzgecSecili: { backgroundColor: renk.ana },
  suzgecBos: { backgroundColor: profilRenk.beyaz, borderWidth: 1, borderColor: anaV5.cizgi },
  suzgecMetin: { fontFamily: yazi.orta, fontSize: 13, color: profilRenk.ikincil },
  suzgecMetinSecili: { fontFamily: yazi.kalin, color: profilRenk.beyaz },
  bolum: { paddingTop: 22, paddingHorizontal: 16, paddingBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  bolumBaslik: { fontFamily: yazi.ekstra, fontSize: 16, color: profilRenk.metin },
  bolumSag: { fontFamily: yazi.normal, fontSize: 13, color: profilRenk.ikincil },
  dokunmaSatir: { minHeight: 44, justifyContent: 'center' },
  cipler: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 },
  cip: { height: 34, paddingHorizontal: 12, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 6 },
  cipOrtak: { backgroundColor: profilRenk.lacivert },
  cipBos: { borderWidth: 1, borderColor: anaV5.inceKenar, backgroundColor: profilRenk.beyaz },
  cipEkle: { borderWidth: 1, borderStyle: 'dashed', borderColor: seyahatV7.kesikKenar },
  cipMetin: { fontFamily: yazi.kalin, fontSize: 13 },
  ikiniz: { fontFamily: yazi.ekstra, fontSize: 11, color: profilRenk.turuncu },
  rozetler: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 },
  rozet: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: profilRenk.kart },
  soluk: { opacity: 0.38 },
  rozetKutu: { width: 36, height: 36, borderRadius: 10, backgroundColor: profilRenk.beyaz, alignItems: 'center', justifyContent: 'center' },
  rozetMetin: { flex: 1, minWidth: 0, gap: 2 },
  rozetAd: { fontFamily: yazi.kalin, fontSize: 14, color: profilRenk.metin },
  rozetAlt: { fontFamily: yazi.normal, fontSize: 12, color: profilRenk.ikincil },
  geziSatir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 16 },
  geziSol: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  geziMetin: { flex: 1, minWidth: 0, gap: 4 },
  geziBaslik: { fontFamily: yazi.kalin, fontSize: 16, color: profilRenk.metin },
  geziAltSatir: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  yuzler: { flexDirection: 'row' },
  yuz: { width: 25, height: 25, borderRadius: 12.5, borderWidth: 1.5, borderColor: profilRenk.beyaz, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  geziAlt: { fontFamily: yazi.normal, fontSize: 13, color: profilRenk.ikincil },
  geziEylem: { fontFamily: yazi.kalin, fontSize: 14, color: profilRenk.lacivert },
  altSabit: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 12, paddingHorizontal: 16 },
  planla: { height: 52, borderRadius: 26, backgroundColor: profilRenk.turuncu, alignItems: 'center', justifyContent: 'center' },
  planlaMetin: { fontFamily: yazi.kalin, fontSize: 16, color: profilRenk.metin },
});
