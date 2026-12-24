// #737 Parça 2 (UX önerileri kanvası `Yol_v15_Karsilastir` · `Yol_v15_Taslak`, not `nYol15`): "Nasıl gidelim?" — kalkış →
// seyahat şehri çipi (KK2, dokununca değişir), kişi stepper'ı 1–12, Gidiş-dönüş / Tek yön (KK4), seçenek kartları (KK5–KK7: araba
// Routes süresi + yakıt ve köprü/otoyol, BO'daki tren/otobüs/uçak kayıtları; kişi başı ARALIK, "en ucuz" etiketi yok), kartta
// oylar (KK8–KK9, gerçek zamanlı; yalnız tek lider varken o kart lacivert çerçeveli; üst satırda oy vermeyenler), turuncu düğme önde gideni söyler
// (KK11): araba → harcama taslağı (KK12–KK14), diğerleri sohbete "{Tren}le gidiyoruz". Çevrimdışında son değerler + şerit (KK17).
// Google: yalnız route-legs `yol` (şehir çifti başına sunucuda bir Routes isteği, 30 gün) ve kalkış şehri seçerken Autocomplete.
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CevrimdisiSeridi } from '@/components/gezi/CevrimdisiSeridi';
import { TuruncuDugme } from '@/components/gezi/SeyahatV7';
import { SeyahatYukleme } from '@/components/seyahatler/SeyahatYukleme';
import { Ikon } from '@/components/ui/Ikon';
import { BildirimKatmani } from '@/components/ui/KisaBildirim';
import { KalkisSecici } from '@/components/yol/KalkisSecici';
import { TaslakSayfasi, type TaslakKisisi } from '@/components/yol/TaslakSayfasi';
import { KisiStepper, SecenekKarti, SehirCipi, YonSegmenti, type KartOyu } from '@/components/yol/YolParcalari';
import { yonelmeEki } from '@/features/davet/katilim';
import { useUyeler } from '@/features/mekanlar/sorgular';
import { useSeyahatId } from '@/features/seyahatler/baglam';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import {
  aralikMetni,
  arabaAltSatiri,
  ciftBul,
  dugmeMetni,
  farkliSehir,
  gidiyoruzMetni,
  guncellemeMetni,
  KISI_EN_AZ,
  KISI_EN_COK,
  kisiSiniri,
  ondeki,
  oyOzeti,
  sehirAdi,
  sureSatiri,
  vermeyenlerMetni,
  yolListesi,
  type Kalkis,
  type Yon,
  type YolSecenegi,
} from '@/features/yol/hesap';
import { GunlukSinir } from '@/features/yerler/api';
import { yolOlayiYaz } from '@/features/yol/olay';
import {
  useEvSehri,
  useTaslakEkle,
  useYolAyarlari,
  useYolCanli,
  useYolCiftleri,
  useYolMesafesi,
  useYolMesaji,
  useYolOylari,
  useYolOyVer,
  yolHazirMi,
} from '@/features/yol/sorgular';
import { t } from '@/i18n';
import { useCevrimdisi } from '@/lib/baglanti';
import { useOturum } from '@/lib/oturum';
import type { Seyahat, Uye } from '@/lib/tipler';
import { renk, yazi, yolV15 } from '@/theme';

export default function YolEkrani() {
  const id = useSeyahatId();
  const seyahat = useSeyahat(id);
  const uyeler = useUyeler(id);
  if (!id || !seyahat.data || !uyeler.data) return <SeyahatYukleme sorgular={[seyahat, uyeler]} kimlikYok={!id} />;
  return <Yol seyahat={seyahat.data} uyeler={uyeler.data} />;
}

function Yol({ seyahat, uyeler }: { seyahat: Seyahat; uyeler: Uye[] }) {
  const kenar = useSafeAreaInsets();
  const { session, hesapli } = useOturum();
  const benId = session?.user.id ?? null;
  const cevrimdisi = useCevrimdisi();
  const ayarlar = useYolAyarlari();
  const hazir = yolHazirMi(ayarlar);
  const ciftler = useYolCiftleri();
  const ev = useEvSehri();
  const [kalkisOzel, setKalkisOzel] = useState<Kalkis | null>(null);
  // Kalkış yalnız seyahatin şehrinden farklıysa geçerli; yoksa (seçilmedi ya da ev şehri gezinin şehri) çip "Nereden?" der.
  const kalkisAday = kalkisOzel ?? ev.evSehri;
  const kalkis = kalkisAday && farkliSehir(kalkisAday, seyahat) ? kalkisAday : null;
  const varis = sehirAdi(seyahat.city_label);
  const farkli = !!kalkis;
  const mesafe = useYolMesafesi(hazir && farkli ? seyahat.id : undefined, kalkis?.place_id);
  const oylar = useYolOylari(seyahat.id, hazir);
  useYolCanli(seyahat.id, hazir);
  const oyVer = useYolOyVer(seyahat.id);
  const mesaj = useYolMesaji(seyahat.id);
  const taslakEkle = useTaslakEkle(seyahat.id);

  // KK2: geçerli kalkış yoksa ilk açılışta sorulur; çipe dokununca da açılır. Gezinin kendi şehri seçilirse sayfa kapanmaz,
  // içinde kısa bir uyarı çıkar.
  const [seciciAcik, setSeciciAcik] = useState<boolean | null>(null);
  const [kalkisUyari, setKalkisUyari] = useState<string | null>(null);
  const seciciGorunur = seciciAcik ?? (ev.yuklendi && !kalkis);
  const kalkisSec = (k: Kalkis) => {
    if (!farkliSehir(k, seyahat)) {
      setKalkisUyari(t('yol.kalkis.ayniSehir'));
      return;
    }
    setKalkisUyari(null);
    if (!ev.evSehri) ev.kaydet(k);
    setKalkisOzel(k);
    setSeciciAcik(false);
  };
  const seciciKapat = () => {
    setKalkisUyari(null);
    setSeciciAcik(false);
  };

  const [kisiOzel, setKisiOzel] = useState<number | null>(null);
  const kisi = kisiOzel ?? kisiSiniri(uyeler.length || 1);
  const [yon, setYon] = useState<Yon>('gidisDonus');
  // #790 (#795 KK2 ek): ekran açılınca `yol_acildi` bir kez yazılır. Meta yalnız { tur, kisi }: açılışta seçim olmadığından tür ilk
  // kart (araba), kişi stepper'ın varsayılanı (üye sayısı, 1–12).
  const acildiYazildi = useRef(false);
  useEffect(() => {
    if (acildiYazildi.current) return;
    acildiYazildi.current = true;
    void yolOlayiYaz('yol_acildi', seyahat.id, { tur: 'araba', kisi });
    // yalnız ilk açılışta; sonraki stepper değişiklikleri olay yazmaz
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [secili, setSecili] = useState<YolSecenegi | null>(null);
  const [taslakAcik, setTaslakAcik] = useState(false);
  // Taslak sayfası her açılışta varsayılanlarla başlar (KK13).
  const [taslakSayaci, setTaslakSayaci] = useState(0);
  const [bildirim, setBildirim] = useState<string | null>(null);
  // Yeni bildirim öncekinin sayacını iptal eder (ikinci bildirim erken kapanmasın); ekrandan çıkınca sayaç temizlenir.
  const bildirimSayaci = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (bildirimSayaci.current) clearTimeout(bildirimSayaci.current);
  }, []);
  const bildir = (m: string) => {
    if (bildirimSayaci.current) clearTimeout(bildirimSayaci.current);
    setBildirim(m);
    bildirimSayaci.current = setTimeout(() => setBildirim(null), 2500);
  };

  const cift = useMemo(() => (kalkis ? ciftBul(ciftler.data ?? [], kalkis.ad, varis) : null), [ciftler.data, kalkis, varis]);
  const yolVerisi = farkli ? (mesafe.data?.yol ?? null) : null;
  const liste = ayarlar.data && farkli ? yolListesi({ ayarlar: ayarlar.data, cift, mesafe: yolVerisi, kisi, yon }) : null;
  const gorunen = liste?.kartlar.map((k) => k.tur) ?? [];
  const uyeIdleri = uyeler.map((u) => u.user_id);
  const oz = oyOzeti(oylar.data ?? [], uyeIdleri, benId, gorunen);
  const onde = ondeki(oz.lider, secili ?? oz.benimOyum, gorunen);
  const renkIle = new Map(uyeler.map((u, i) => [u.user_id, yolV15.yuzler[i % yolV15.yuzler.length]]));
  const adIle = new Map(uyeler.map((u) => [u.user_id, u.display_name]));
  const kartOylari = (tur: YolSecenegi): KartOyu[] => oz.verenler[tur].map((uid) => ({ ad: adIle.get(uid) ?? '', r: renkIle.get(uid) ?? yolV15.yuzler[0] }));
  const ustSatir = [t('yol.ustSatir'), vermeyenlerMetni(oz.vermeyenler.map((uid) => adIle.get(uid) ?? ''))].filter(Boolean).join(' · ');
  const araba = liste?.kartlar.find((k) => k.tur === 'araba') ?? null;
  const mesafeYok = farkli && !mesafe.isPending && (mesafe.isError || !mesafe.data?.yol);
  // KK17: çevrimdışında son değerler; şeritteki saat en yeni başarılı okumadan.
  const guncellendi = Math.max(ayarlar.dataUpdatedAt, ciftler.dataUpdatedAt, oylar.dataUpdatedAt, mesafe.dataUpdatedAt);

  const geri = () => (router.canGoBack() ? router.back() : router.navigate({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: { id: seyahat.id } }));
  const oyla = (tur: YolSecenegi) => {
    setSecili(tur);
    oyVer.mutate({ secenek: tur, ilkOy: oz.benimOyum === null }, { onError: () => bildir(t('yol.oyVerilemedi')) });
  };
  // Çift gönderim yok: istek sürerken (düğme `mesgul` olmadan önceki aynı karedeki ikinci dokunuş dahil) yeni istek gitmez.
  const gonderiliyor = useRef(false);
  const devam = () => {
    if (!onde) return;
    if (onde === 'araba') {
      // #759 KK6: misafir taslak ekleyemez (sunucu reddeder); sayfa açılmaz, neden söylenir.
      if (!hesapli) {
        bildir(t('yol.taslak.misafir'));
        return;
      }
      setTaslakSayaci((n) => n + 1);
      setTaslakAcik(true);
      return;
    }
    if (gonderiliyor.current || mesaj.isPending) return;
    gonderiliyor.current = true;
    mesaj.mutate(gidiyoruzMetni(onde), {
      onSuccess: () => bildir(t('yol.sohbeteYazildi')),
      onError: () => bildir(t('yol.sohbeteYazilamadi')),
      onSettled: () => {
        gonderiliyor.current = false;
      },
    });
  };
  const taslakKisileri: TaslakKisisi[] = uyeler.map((u) => ({ id: u.user_id, ad: u.display_name, r: renkIle.get(u.user_id) ?? yolV15.yuzler[0] }));

  return (
    <View style={s.ekran}>
      <ScrollView contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
        <View style={[s.ust, { paddingTop: kenar.top + 8 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('yol.geri')} onPress={geri} hitSlop={11}>
            <Ikon ad="geri" boyut={22} renk={renk.metin} kalinlik={2.4} />
          </Pressable>
        </View>
        <Text accessibilityRole="header" style={s.baslik}>
          {t('yol.baslik')}
        </Text>
        {cevrimdisi ? <CevrimdisiSeridi guncellendi={guncellendi} tz={seyahat.tz} style={s.serit} /> : null}

        {!hazir ? (
          ayarlar.isPending ? (
            <ActivityIndicator color={renk.ikincil} style={s.yukleme} />
          ) : (
            <View style={s.hata}>
              <Text style={s.ikincil}>{t('yol.yuklenemedi')}</Text>
              <Pressable accessibilityRole="button" onPress={() => void ayarlar.refetch()} hitSlop={10}>
                <Text style={s.baglanti}>{t('yol.tekrarDene')}</Text>
              </Pressable>
            </View>
          )
        ) : (
          <>
            <View style={s.satir}>
              <SehirCipi metin={t('yol.rota', { kalkis: kalkis?.ad ?? t('yol.nereden'), varis })} onPress={() => setSeciciAcik(true)} />
              <KisiStepper n={kisi} onDegis={(n) => setKisiOzel(kisiSiniri(n))} enAz={KISI_EN_AZ} enCok={KISI_EN_COK} />
            </View>
            <YonSegmenti yon={yon} onYon={setYon} />
            <Text style={s.ustSatir}>{ustSatir}</Text>
            {/* Çevrimdışıyken önbellekte yol yoksa sorgu bekler: sonsuz dönen gösterge yerine yalnız şerit. */}
            {farkli && mesafe.isPending && !cevrimdisi ? <ActivityIndicator color={renk.ikincil} style={s.yukleme} /> : null}
            {liste?.kartlar.map((k) => (
              <SecenekKarti
                key={k.tur}
                tur={k.tur}
                sure={sureSatiri(k)}
                fiyat={aralikMetni(k)}
                alt={k.tur === 'araba' ? arabaAltSatiri(k, kisi) : k.alt}
                oylar={kartOylari(k.tur)}
                benimOyum={oz.benimOyum === k.tur}
                cerceve={oz.lider === k.tur}
                secili={onde === k.tur}
                secilebilir={!oz.lider}
                pasif={cevrimdisi || oyVer.isPending}
                onSec={() => setSecili(k.tur)}
                onOy={() => oyla(k.tur)}
              />
            ))}
            {mesafeYok ? <Text style={s.not}>{t(mesafe.error instanceof GunlukSinir ? 'yol.yolSinir' : 'yol.yolYok')}</Text> : null}
            {liste ? (
              <Text style={s.not}>
                {liste.ucusYok
                  ? t('yol.dipnotUcusYok', { ucus: t('yol.ucusYok', { sehir: yonelmeEki(varis) }), tarih: guncellemeMetni(liste.guncelleme) })
                  : t('yol.dipnot', { tarih: guncellemeMetni(liste.guncelleme) })}
              </Text>
            ) : null}
          </>
        )}
      </ScrollView>

      {hazir && onde ? (
        <View style={[s.alt, { paddingBottom: Math.max(34, kenar.bottom + 12) }]}>
          <TuruncuDugme metin={dugmeMetni(onde)} onPress={devam} mesgul={mesaj.isPending} pasif={cevrimdisi} />
        </View>
      ) : null}

      {bildirim ? (
        <BildirimKatmani style={[s.bildirim, { bottom: Math.max(34, kenar.bottom + 12) + 64 }]} pointerEvents="none">
          <Text style={s.bildirimMetin}>{bildirim}</Text>
        </BildirimKatmani>
      ) : null}

      <KalkisSecici acik={hazir && seciciGorunur} onKapat={seciciKapat} onSec={kalkisSec} uyari={kalkisUyari} onUyariSil={() => setKalkisUyari(null)} />
      <TaslakSayfasi
        key={taslakSayaci}
        acik={taslakAcik}
        onKapat={() => setTaslakAcik(false)}
        araba={araba}
        yon={yon}
        kisiler={taslakKisileri}
        benId={benId}
        arabaVerenler={oz.verenler.araba}
        kisi={kisi}
        mesgul={taslakEkle.isPending}
        pasif={cevrimdisi}
        onEkle={(g) => {
          if (gonderiliyor.current || taslakEkle.isPending) return;
          gonderiliyor.current = true;
          taslakEkle.mutate(
            { ...g, aciklama: t('yol.taslak.aciklama', { kalkis: kalkis?.ad ?? '', varis }).slice(0, 80) },
            {
              onSuccess: () => {
                setTaslakAcik(false);
                bildir(t('yol.taslak.eklendi'));
              },
              onError: () => bildir(t('yol.taslak.eklenemedi')),
              onSettled: () => {
                gonderiliyor.current = false;
              },
            },
          );
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  ust: { paddingHorizontal: 16, paddingBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 8 },
  baslik: { paddingHorizontal: 16, fontFamily: yazi.ekstra, fontSize: 26, letterSpacing: -0.26, color: renk.metin },
  serit: { marginTop: 12, marginHorizontal: 16 },
  satir: { paddingTop: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  ustSatir: { paddingTop: 10, paddingHorizontal: 16, fontFamily: yazi.normal, fontSize: 13, color: yolV15.ikincil },
  not: { paddingTop: 10, paddingHorizontal: 16, fontFamily: yazi.normal, fontSize: 12, color: yolV15.ikincil },
  ikincil: { fontFamily: yazi.normal, fontSize: 14, color: yolV15.ikincil },
  baglanti: { fontFamily: yazi.kalin, fontSize: 14, color: renk.ana },
  hata: { paddingTop: 16, paddingHorizontal: 16, gap: 8 },
  yukleme: { paddingTop: 20 },
  alt: { position: 'absolute', left: 16, right: 16, bottom: 0 },
  bildirim: { position: 'absolute', left: 20, right: 20, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, backgroundColor: renk.metin },
  bildirimMetin: { fontFamily: yazi.yari, fontSize: 14, color: renk.zemin, textAlign: 'center' },
});
