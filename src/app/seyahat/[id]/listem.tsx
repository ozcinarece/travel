import { Foto } from '@/components/ui/Foto';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GrupPenceresi } from '@/components/davet/GrupPenceresi';
import { KategoriIkonu } from '@/components/gezi/GeziParcalari';
import { GeriHapi } from '@/components/harita/HaritaEkrani';
import { GeriAlBandi } from '@/components/listem/GeriAlBandi';
import { GuneEkleSayfasi } from '@/components/listem/GuneEkleSayfasi';
import { KaydirilirSatir } from '@/components/listem/KaydirilirSatir';
import { SigmayanlarSayfasi } from '@/components/listem/SigmayanlarSayfasi';
import { MekanPaneli } from '@/components/mekan/MekanPaneli';
import { SecimMenusu } from '@/components/program/SecimMenusu';
import { SeyahatYukleme } from '@/components/seyahatler/SeyahatYukleme';
import { Avatar } from '@/components/ui/Avatar';
import { useKapanisTutucu } from '@/components/ui/HareketliModal';
import { Ikon } from '@/components/ui/Ikon';
import { SegmentSecici } from '@/components/ui/SegmentSecici';
import { useDurakIlYerleri, useSeyahatIlYerleri } from '@/features/gezi/bilinenMekanlar';
import { geriYaDaGezi } from '@/features/gezi/gezinti';
import { gunEklemeIndeksi } from '@/features/gunler/eklemeYeri';
import { useDuragaAta, useDuraklar, useDurakKaldir, useGunler } from '@/features/gunler/sorgular';
import type { GunUcNoktalari, Konaklama } from '@/features/konaklama/plan';
import { useKonaklamalar } from '@/features/konaklama/sorgular';
import { durakTuru } from '@/features/icerik/ilOnerileri';
import { bugunDurumu, gunProgramlari, gunSecenekleri, listemGruplari, type GunSecenegi, type ListemSatiri, type ListemSiralama } from '@/features/listem/listem';
import { dagitimSecenekleri, type DagitimHesabi, type DagitimSecenegi } from '@/features/listem/sigmayanlar';
import { useGunlereDagit, useOylar, useOyVer } from '@/features/listem/sorgular';
import { useGeriAlinabilirSil } from '@/features/mekanlar/geriAlinabilirSil';
import { useMekanGuncelle, useMekanlar, useUyeler } from '@/features/mekanlar/sorgular';
import { useDurakGuncelle } from '@/features/program/sorgular';
import { useGunProgrami, useSimdi } from '@/features/program/useProgram';
import { useProgramVerisi } from '@/features/program/useProgramVerisi';
import { useSeyahatId } from '@/features/seyahatler/baglam';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { useHafifYerler } from '@/features/yerler/api';
import { t } from '@/i18n';
import { GUNLER, haftaGunu } from '@/lib/takvim';
import { kacinciGun } from '@/lib/zaman';
import { sureMetni } from '@/lib/kategori';
import { useOturum } from '@/lib/oturum';
import type { Durak, Gun, Mekan, Seyahat } from '@/lib/tipler';
import { dakikaSaat } from '@/schedule/tempo';
import { yolTarifiHedefi } from '@/lib/konum';
import { baslikStili, bosluk, gunRengi, kose, renk, yazi } from '@/theme';
import { gezidekilerEtiketi } from '@/features/davet/gezidekiler';

/** Gün başlığı: "Cuma"; tarihsiz günde "1. gün" (#396 çekmecesinden; #667 KK1 ile çekmece kalktı). */
function gunAdi(g: { index: number; date: string | null }): string {
  return g.date ? GUNLER[haftaGunu(g.date)] : t('planV13.gunNo', { n: g.index });
}

type Segment = 'tumu' | 'gunlerde' | 'atanmamis';

export default function ListemEkrani() {
  const id = useSeyahatId();
  const seyahat = useSeyahat(id);
  const gunler = useGunler(id);
  const duraklar = useDuraklar(id);
  const mekanlar = useMekanlar(id);
  const konaklamalar = useKonaklamalar(id);
  if (!id || !seyahat.data || !gunler.data || !duraklar.data || !mekanlar.data || !konaklamalar.data) {
    return <SeyahatYukleme sorgular={[seyahat, gunler, duraklar, mekanlar, konaklamalar]} kimlikYok={!id} />;
  }
  return <Listem key={id} seyahat={seyahat.data} gunler={gunler.data} duraklar={duraklar.data} mekanlar={mekanlar.data} konaklamalar={konaklamalar.data} />;
}

/**
 * #141 (kanvas 13 · 13b · 16): Listem — "Tümü · Günlerde · Atanmamış"; üstte açık turuncu "Güne atanmamış · N" kutusu (her
 * satırda Güne ekle, kutuda Günlere dağıt = #139 dağıtımı); sonra günlere göre gruplar (gün rengi, saat, "Ayşe ekledi").
 * 👍 oy (kendi oyun dolu Gece), "Sırala: En çok oy". Satırı sola kaydır → Çıkar → 5 sn Geri al. Herkes düzenler; güvence
 * Grup penceresindeki Son değişiklikler · Geri al.
 */
function Listem({ seyahat, gunler, duraklar, mekanlar, konaklamalar }: { seyahat: Seyahat; gunler: Gun[]; duraklar: Durak[]; mekanlar: Mekan[]; konaklamalar: Konaklama[] }) {
  const kenar = useSafeAreaInsets();
  const { session } = useOturum();
  const ben = session?.user.id ?? null;
  const uyeler = useUyeler(seyahat.id);
  const oylar = useOylar(seyahat.id);
  const oyVer = useOyVer(seyahat.id);
  const ata = useDuragaAta(seyahat.id);
  const kaldir = useDurakKaldir(seyahat.id);
  const durakGuncelle = useDurakGuncelle(seyahat.id);
  const mekanGuncelle = useMekanGuncelle(seyahat.id);
  const dagit = useGunlereDagit(seyahat.id);
  // #200 KK3: sığmayan mekan varsa yazmadan önce seçenek penceresi.
  const [sigmayan, setSigmayan] = useState<DagitimHesabi | null>(null);
  // #921: sayfa kapanırken solarak gitsin diye son hesap tutulur.
  const sigmayanSayfasi = useKapanisTutucu(sigmayan);
  // #144: Seyahatler'deki "N mekan güne atanmadı" çipi Atanmamış segmentiyle açar.
  // #532 KK4: bir günün içinden açılırsa (`gun` = gün sırası) Güne ekle o günü en üstte gösterir.
  const { segment: segmentParam, gun: gunParam } = useLocalSearchParams<{ segment?: string; gun?: string }>();
  const baglamGunId = gunParam ? (gunler.find((g) => String(g.index) === gunParam)?.id ?? null) : null;
  const [segment, setSegment] = useState<Segment>(segmentParam === 'atanmamis' ? 'atanmamis' : 'tumu');
  const [siralama, setSiralama] = useState<ListemSiralama>('plan');
  const [siralamaMenu, setSiralamaMenu] = useState(false);
  const [grupAcik, setGrupAcik] = useState(false);
  const [guneEkleId, setGuneEkleId] = useState<string | null>(null);
  const [panelId, setPanelId] = useState<string | null>(null);
  const [bildirim, setBildirim] = useState<string | null>(null);

  // KK4 → #387: Çıkar → satır gizlenir, 5 sn "Geri al"; süre dolunca (ekrandan çıkınca ya da arka planda) silinir. Ortak kanca.
  const { bekleyen, cikar, geriAl } = useGeriAlinabilirSil(seyahat.id, () => setBildirim(t('listem.hata')));
  useEffect(() => {
    if (!bildirim) return;
    const z = setTimeout(() => setBildirim(null), 3500);
    return () => clearTimeout(z);
  }, [bildirim]);

  // #172 KK2: ad, tip, açılış saatleri ve satır fotoğrafı tek istekte (saatli + foto); puan panelin yedeği (KK3).
  const yerler = useHafifYerler(
    mekanlar.map((m) => m.place_id),
    { puan: true, saatler: true, foto: true },
  );
  const verisi = useProgramVerisi({ seyahat, gunler, duraklar, mekanlar, seciliGun: undefined, konaklamalar });
  // #1273 KK2 · KK3: durak türü için il listesi (seyahatin ili, yoksa diğer iller; kendi veritabanımız, Google'a istek yok).
  const mekanYerleri = useMemo(() => mekanlar.map((m) => m.place_id), [mekanlar]);
  const ilHaritasi = useDurakIlYerleri(useSeyahatIlYerleri(seyahat), mekanYerleri);
  const mekanIle = useMemo(() => new Map(mekanlar.map((m) => [m.id, m])), [mekanlar]);
  const durakIle = useMemo(() => new Map(duraklar.map((d) => [d.place_ref, d])), [duraklar]);
  const programlar = useMemo(
    () => gunProgramlari({ seyahat, gunler, duraklar, mekanIle, gunUclari: verisi.gunUclari, yuruyus: verisi.yuruyus, saatler: yerler.data }),
    [seyahat, gunler, duraklar, mekanIle, verisi.gunUclari, verisi.yuruyus, yerler.data],
  );
  const gizli = bekleyen?.mekanId;
  const gruplar = useMemo(
    () =>
      listemGruplari({
        mekanlar: gizli ? mekanlar.filter((m) => m.id !== gizli) : mekanlar,
        duraklar: gizli ? duraklar.filter((d) => d.place_ref !== gizli) : duraklar,
        gunler,
        oylar: oylar.data ?? [],
        benId: ben,
        siralama,
      }),
    [mekanlar, duraklar, gunler, oylar.data, ben, siralama, gizli],
  );

  const adi = (m: Mekan) => yerler.data?.[m.place_id]?.ad ?? '…';
  // #1273 KK2: il listesinden eklenen yerde listedeki kategori ("Doğa"); tipi boş olduğu için "Mekan" yazıyordu.
  const kategori = (m: Mekan) => durakTuru(yerler.data?.[m.place_id]?.primary_type ?? m.primary_type, ilHaritasi.get(m.place_id)?.kategori);
  const ekleyen = (m: Mekan) => (!m.added_by ? null : m.added_by === ben ? t('listem.sen') : uyeler.data?.find((u) => u.user_id === m.added_by) ? t('listem.ekledi', { ad: uyeler.data.find((u) => u.user_id === m.added_by)!.display_name }) : null);
  const ilkAd = (gunId: string) => {
    const ilk = duraklar
      .filter((d) => d.day_id === gunId && !d.skipped)
      .sort((a, b) => (a.order_key < b.order_key ? -1 : 1))[0];
    const m = ilk ? mekanIle.get(ilk.place_ref) : undefined;
    return m ? adi(m) : null;
  };
  const varisSaati = (d: Durak) => {
    const x = programlar.get(d.day_id)?.satirlar.find((y) => y.durak.id === d.id);
    return x && !d.skipped ? dakikaSaat(x.varisDk) : null;
  };

  // KK5: Güne ekle alt sayfası — seçenekler yalnız açıkken hesaplanır.
  const guneEkleMekan = guneEkleId ? mekanIle.get(guneEkleId) : undefined;
  // #553 KK3: "Hangi güne?"de bugünün alt satırı (gezilen durak, akşam boş mu); istek yok, eldeki programdan.
  const bugunIndex = kacinciGun(seyahat);
  const bugunGun = bugunIndex !== null ? gunler.find((g) => g.index === bugunIndex) : undefined;
  const an = useSimdi(!!guneEkleMekan && !!bugunGun);
  const bugunUclar = useMemo(() => (bugunGun ? verisi.gunUclari.get(bugunGun.id) : undefined) ?? BOS_UCLAR, [bugunGun, verisi.gunUclari]);
  const bugunProg = useGunProgrami({ seyahat, gun: guneEkleMekan ? bugunGun : undefined, duraklar, mekanlar, yuruyus: verisi.yuruyus, an, uclar: bugunUclar, saatler: yerler.data });
  const bugun = useMemo(() => (bugunProg?.bugun ? bugunDurumu(bugunProg.canli, bugunProg.simdiDk) : null), [bugunProg]);
  const secenekler = useMemo(
    () => (guneEkleMekan ? gunSecenekleri({ seyahat, mekan: guneEkleMekan, gunler, duraklar, mekanIle, gunUclari: verisi.gunUclari, yuruyus: verisi.yuruyus, saatler: yerler.data, bugunIndex }) : []),
    [guneEkleMekan, seyahat, gunler, duraklar, mekanIle, verisi.gunUclari, verisi.yuruyus, yerler.data, bugunIndex],
  );
  const guneEkle = async (o: GunSecenegi) => {
    if (!guneEkleMekan) return;
    const m = guneEkleMekan;
    try {
      const gunDuraklari = duraklar.filter((d) => d.day_id === o.gun.id && d.place_ref !== m.id);
      await ata.mutateAsync({
        mekan: m,
        gunId: o.gun.id,
        mevcut: durakIle.get(m.id),
        gunDuraklari,
        // T7 · #1322: en ucuz yere (otomatik günde de; otelsiz günde §5.1 ilk durağı başlangıç sayar); seçilen gün bugünse sona
        // (#579 KK3 · #1339 KK1).
        ekleIndeksi: gunEklemeIndeksi({ gunDuraklari, mekanIle, yeni: m, uclar: verisi.gunUclari.get(o.gun.id), yuruyus: verisi.yuruyus, bugun: bugunIndex === o.gun.index }),
      });
      setGuneEkleId(null);
      setBildirim(t('listem.guneEkle.eklendi', { ad: adi(m), gun: o.gun.index }));
    } catch {
      setBildirim(t('listem.hata'));
    }
  };
  // #200 KK3–KK5: gün kapasitesi günün penceresi (gün saatleri, yoksa seyahatinki). Hepsi sığıyorsa doğrudan yazılır; sığmayan
  // varsa pencere açılır. Yazım tek işlemde ve geçmişte tek kayıt ("Geri al" hepsini döndürür).
  const dagitimiYaz = async (secenek: DagitimSecenegi) => {
    try {
      await dagit.mutateAsync({ secenek, mekanlar, duraklar });
      setSigmayan(null);
      setBildirim(secenek.kalan.length > 0 ? t('listem.dagitildiKalan', { n: secenek.dagitilan, k: secenek.kalan.length }) : t('listem.dagitildi', { n: secenek.dagitilan }));
    } catch {
      setBildirim(t('listem.hata'));
    }
  };
  const gunlereDagit = () => {
    const hesap = dagitimSecenekleri({ mekanlar, gunler, duraklar, gunBasi: seyahat.day_start, gunSonu: seyahat.day_end });
    if (hesap.taban.hepsi) return dagitimiYaz(hesap.taban);
    setSigmayan(hesap);
  };

  const satirOgesi = (x: ListemSatiri, atanmamis: boolean) => {
    const m = x.mekan;
    const ad = adi(m);
    const saat = x.durak ? (x.durak.skipped ? t('listem.atlandi') : varisSaati(x.durak)) : null;
    const alt = [atanmamis || !saat ? t('listem.satirAtanmamis', { kategori: kategori(m), sure: sureMetni(x.durak?.minutes ?? m.default_minutes) }) : t('listem.satirGunde', { kategori: kategori(m), saat }), ekleyen(m)]
      .filter(Boolean)
      .join(' · ');
    const foto = yerler.data?.[m.place_id]?.foto_uri ?? null;
    const icerik = (
      <View style={[s.satir, atanmamis && s.satirKutuda]}>
        <Pressable accessibilityRole="button" onPress={() => setPanelId(m.id)} style={s.satirIc}>
          <View style={s.foto}>{foto ? <Foto source={{ uri: foto }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <KategoriIkonu tip={m.primary_type} boyut={22} />}</View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[s.ad, x.durak?.skipped && s.cizili]} numberOfLines={1}>
              {ad}
            </Text>
            <Text style={s.alt} numberOfLines={1}>
              {alt}
            </Text>
          </View>
        </Pressable>
        {atanmamis ? (
          <Pressable accessibilityRole="button" onPress={() => setGuneEkleId(m.id)} style={({ pressed }) => [s.guneEkle, pressed && { opacity: 0.85 }]}>
            <Text style={s.guneEkleMetin}>{t('listem.guneEkleDugme')}</Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: x.benimOyum }}
            accessibilityLabel={x.benimOyum ? t('listem.oyGeriAl', { n: x.oy }) : t('listem.oyVer', { n: x.oy })}
            onPress={() => oyVer.mutate({ mekan: m.id, ver: !x.benimOyum })}
            style={({ pressed }) => [s.oy, x.benimOyum && s.oyBenim, pressed && { opacity: 0.85 }]}>
            <Ikon ad="begen" boyut={16} renk={x.benimOyum ? renk.zemin : renk.ana} kalinlik={2.4} />
            <Text style={[s.oyMetin, x.benimOyum && { color: renk.zemin }]}>{x.oy}</Text>
          </Pressable>
        )}
      </View>
    );
    return (
      <KaydirilirSatir key={m.id} etiket={ad} onCikar={() => cikar(m, ad)}>
        {icerik}
      </KaydirilirSatir>
    );
  };

  const { atanmamis, sayi } = gruplar;
  const panelMekan = panelId ? mekanIle.get(panelId) : undefined;
  const panelDurak = panelMekan ? durakIle.get(panelMekan.id) : undefined;

  return (
    <View style={s.ekran}>
      <ScrollView contentContainerStyle={[s.icerik, { paddingTop: kenar.top + 12 }]}>
        <View style={s.ustSatir}>
          <GeriHapi baslik={seyahatAdi(seyahat)} onPress={() => geriYaDaGezi(seyahat.id)} duz />
          <Pressable accessibilityRole="button" accessibilityLabel={gezidekilerEtiketi(uyeler.data?.length)} onPress={() => setGrupAcik(true)} hitSlop={8} style={s.yuzler}>
            {(uyeler.data ?? []).slice(0, 2).map((u, i) => (
              <View key={u.user_id} style={[s.yuzCerceve, i > 0 && { marginLeft: -8 }]}>
                <Avatar ad={u.display_name} boyut={28} arkaPlan={[renk.vurgu, renk.ana][i % 2]} />
              </View>
            ))}
            {(uyeler.data?.length ?? 0) > 2 ? (
              <View style={[s.yuzCerceve, s.dahaYuz]}>
                <Text style={s.dahaYuzMetin}>{`+${(uyeler.data?.length ?? 0) - 2}`}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>
        <View style={s.baslikSatir}>
          <Text accessibilityRole="header" style={s.baslik}>
            {t('listem.baslik')}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => setSiralamaMenu(true)} style={s.sirala}>
            <Text style={s.siralaMetin}>{t('listem.sirala', { ne: t(siralama === 'oy' ? 'listem.siralaOy' : 'listem.siralaPlan') })}</Text>
            <Ikon ad="asagi" boyut={14} renk={renk.ana} kalinlik={2.6} />
          </Pressable>
        </View>
        <SegmentSecici
          secenekler={[
            { deger: 'tumu', etiket: t('listem.tumu', { n: sayi.tumu }) },
            { deger: 'gunlerde', etiket: t('listem.gunlerde', { n: sayi.gunlerde }) },
            { deger: 'atanmamis', etiket: t('listem.atanmamisSeg', { n: sayi.atanmamis }) },
          ]}
          deger={segment}
          onDeger={setSegment}
        />

        {sayi.tumu === 0 ? (
          <View style={s.bos}>
            <Text style={s.bosBaslik}>{t('listem.bos')}</Text>
            <Text style={s.bosAlt}>{t('listem.bosAlt')}</Text>
            <Pressable accessibilityRole="button" onPress={() => router.navigate({ pathname: '/seyahat/[id]/(sekmeler)/kesfet', params: { id: seyahat.id } })} style={s.bosDugme}>
              <Text style={s.bosDugmeMetin}>{t('listem.bosDugme')}</Text>
            </Pressable>
          </View>
        ) : null}

        {segment !== 'gunlerde' && atanmamis.length > 0 ? (
          <View style={s.atanmamisKutu}>
            <View style={s.atanmamisUst}>
              <Text style={s.atanmamisBaslik}>{t('listem.atanmamis', { n: atanmamis.length })}</Text>
              <Pressable accessibilityRole="button" disabled={dagit.isPending} onPress={gunlereDagit} style={({ pressed }) => [s.dagit, pressed && { opacity: 0.85 }]}>
                {dagit.isPending ? <ActivityIndicator size="small" color={renk.zemin} /> : <Text style={s.dagitMetin}>{t('listem.dagit')}</Text>}
              </Pressable>
            </View>
            {atanmamis.map((x) => satirOgesi(x, true))}
          </View>
        ) : null}

        {segment !== 'atanmamis'
          ? gruplar.gunler.map((g) => {
              const rengi = gunRengi(g.gun.index);
              const ilk = ilkAd(g.gun.id);
              return (
                <View key={g.gun.id} style={{ gap: 8 }}>
                  <View style={s.gunBaslik}>
                    <View style={[s.gunKare, { backgroundColor: rengi }]}>
                      <Text style={[s.gunKareMetin, { color: renk.zemin }]}>{g.gun.index}</Text>
                    </View>
                    <Text style={s.gunAd} numberOfLines={1}>
                      {ilk ? t('listem.gunBaslik', { gun: gunAdi(g.gun), ad: ilk }) : gunAdi(g.gun)}
                    </Text>
                    <Text style={s.gunSayi}>{t('listem.mekanSayisi', { n: g.satirlar.length })}</Text>
                  </View>
                  {g.satirlar.length === 0 ? <Text style={s.gunBos}>{t('listem.gunBos')}</Text> : g.satirlar.map((x) => satirOgesi(x, false))}
                </View>
              );
            })
          : null}
      </ScrollView>

      {bekleyen ? <GeriAlBandi metin={bekleyen.metin} olay={bekleyen} onGeriAl={geriAl} /> : bildirim ? <GeriAlBandi metin={bildirim} /> : null}

      {panelMekan ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <MekanPaneli
            placeId={panelMekan.place_id}
            tz={seyahat.tz}
            hafif={yerler.data?.[panelMekan.place_id]}
            ekleyenAd={ekleyen(panelMekan) ?? undefined}
            dakika={panelDurak?.minutes ?? panelMekan.default_minutes}
            onSure={(fark) => {
              const simdi = panelDurak?.minutes ?? panelMekan.default_minutes;
              const yeni = Math.min(480, Math.max(15, simdi + fark));
              if (yeni === simdi) return;
              if (panelDurak) durakGuncelle.mutate({ id: panelDurak.id, minutes: yeni });
              else mekanGuncelle.mutate({ id: panelMekan.id, default_minutes: yeni });
            }}
            baglam="program"
            icinde={!!panelDurak}
            mesgul={ata.isPending || kaldir.isPending}
            onCta={() => {
              if (panelDurak) kaldir.mutate(panelDurak.id);
              else {
                setPanelId(null);
                setGuneEkleId(panelMekan.id);
              }
            }}
            onYolTarifi={() =>
              Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${yolTarifiHedefi(panelMekan, yerler.data?.[panelMekan.place_id]?.ad ?? '')}&destination_place_id=${encodeURIComponent(panelMekan.place_id)}&travelmode=walking`)
            }
            onKapat={() => setPanelId(null)}
          />
        </View>
      ) : null}

      {sigmayanSayfasi.son ? (
        <SigmayanlarSayfasi
          key={sigmayanSayfasi.anahtar}
          acik={sigmayanSayfasi.acik}
          hesap={sigmayanSayfasi.son}
          gunler={gunler}
          mekanAdi={(mid) => {
            const m = mekanlar.find((x) => x.id === mid);
            const ad = m ? adi(m) : null;
            return ad && ad !== '…' ? ad : null;
          }}
          mesgul={dagit.isPending}
          onDagit={(x) => void dagitimiYaz(x)}
          onKapat={() => setSigmayan(null)}
        />
      ) : null}
      <GuneEkleSayfasi
        acik={!!guneEkleMekan}
        ad={guneEkleMekan ? adi(guneEkleMekan) : ''}
        foto={guneEkleMekan ? (yerler.data?.[guneEkleMekan.place_id]?.foto_uri ?? null) : null}
        dakika={guneEkleMekan?.default_minutes ?? 0}
        secenekler={secenekler}
        bugunIndex={bugunIndex}
        bugun={bugun}
        mesgul={ata.isPending}
        baglamGunId={baglamGunId}
        onSec={guneEkle}
        onKapat={() => setGuneEkleId(null)}
      />
      <SecimMenusu
        acik={siralamaMenu}
        baslik={t('listem.sirala', { ne: '' }).replace(/:\s*$/, '')}
        secenekler={[
          // #898 KK7: seçili sıralama ekran okuyucuya "seçili".
          { etiket: t('listem.siralaPlan'), secili: siralama === 'plan', onPress: () => setSiralama('plan') },
          { etiket: t('listem.siralaOy'), secili: siralama === 'oy', onPress: () => setSiralama('oy') },
        ]}
        onKapat={() => setSiralamaMenu(false)}
      />
      <GrupPenceresi acik={grupAcik} onKapat={() => setGrupAcik(false)} seyahat={seyahat} uyeler={uyeler.data ?? []} mekanlar={mekanlar} />
    </View>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  icerik: { paddingHorizontal: bosluk.kenar, paddingBottom: 96, gap: 12 },
  ustSatir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  yuzler: { flexDirection: 'row', alignItems: 'center' },
  yuzCerceve: { borderWidth: 2, borderColor: renk.zemin, borderRadius: 11 },
  dahaYuz: { width: 32, height: 32, borderRadius: 10, marginLeft: -8, backgroundColor: renk.anaAcik, alignItems: 'center', justifyContent: 'center' },
  dahaYuzMetin: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.ana },
  baslikSatir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  baslik: { ...baslikStili(28), color: renk.metin },
  sirala: { height: 32, paddingHorizontal: 10, borderRadius: 10, backgroundColor: renk.yuzey, flexDirection: 'row', alignItems: 'center', gap: 4 },
  siralaMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana },
  atanmamisKutu: { padding: 12, borderRadius: 20, backgroundColor: '#fff6e6', gap: 10, marginTop: 4 },
  atanmamisUst: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  atanmamisBaslik: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.metin },
  dagit: { height: 30, minWidth: 96, paddingHorizontal: 10, borderRadius: 9, backgroundColor: renk.ana, alignItems: 'center', justifyContent: 'center' },
  dagitMetin: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.zemin },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, backgroundColor: renk.zemin },
  satirKutuda: { padding: 8, borderRadius: 14 },
  satirIc: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  foto: { width: 46, height: 46, borderRadius: kose.alan, overflow: 'hidden', backgroundColor: renk.yuzey },
  ad: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.metin },
  cizili: { textDecorationLine: 'line-through', color: renk.soluk },
  alt: { fontFamily: yazi.normal, fontSize: 12, color: renk.ikincil },
  guneEkle: { height: 34, paddingHorizontal: 10, borderRadius: 10, backgroundColor: renk.vurgu, justifyContent: 'center' },
  guneEkleMetin: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.metin },
  oy: { height: 34, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1.5, borderColor: renk.ayrac, backgroundColor: renk.zemin, flexDirection: 'row', alignItems: 'center', gap: 5 },
  oyBenim: { backgroundColor: renk.ana, borderColor: renk.ana },
  oyMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana },
  gunBaslik: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 6 },
  gunKare: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  gunKareMetin: { fontFamily: yazi.ekstra, fontSize: 12 },
  gunAd: { flex: 1, fontFamily: yazi.ekstra, fontSize: 14, color: renk.metin },
  gunSayi: { fontFamily: yazi.normal, fontSize: 12, color: renk.ikincil },
  gunBos: { fontFamily: yazi.normal, fontSize: 13, color: renk.soluk, paddingVertical: 4 },
  bos: { paddingVertical: 32, gap: 8, alignItems: 'flex-start' },
  bosBaslik: { ...baslikStili(20), color: renk.metin },
  bosAlt: { fontFamily: yazi.normal, fontSize: 14, lineHeight: 20, color: renk.ikincil },
  bosDugme: { marginTop: 6, height: 44, paddingHorizontal: 16, borderRadius: kose.dugme, backgroundColor: renk.ana, justifyContent: 'center' },
  bosDugmeMetin: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.zemin },
});

const BOS_UCLAR: GunUcNoktalari = { baslangic: null, bitis: null };
