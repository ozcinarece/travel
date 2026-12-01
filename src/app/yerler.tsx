import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EkranBasligi } from '@/components/EkranBasligi';
import { YerKarosu } from '@/components/icerik/YerKarosu';
import { GeriAlBandi } from '@/components/listem/GeriAlBandi';
import { SecimMenusu } from '@/components/program/SecimMenusu';
import { Cip } from '@/components/ui/Cip';
import { useIcerikCanli } from '@/features/icerik/fotolar';
import { useSehirler, useTumYerler } from '@/features/icerik/sorgular';
import { hedefSeyahatler, useYereEkle } from '@/features/icerik/yerEkle';
import { useGeriAlinabilirSil } from '@/features/mekanlar/geriAlinabilirSil';
import { useMekanlar } from '@/features/mekanlar/sorgular';
import { useSeyahatler } from '@/features/seyahatler/sorgular';
import { yeniGirisNo } from '@/features/sihirbaz/girisler';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';
import { bosluk, renk, yazi } from '@/theme';

/** #97 A KK5 "Tümü": yerler listesi (şehre göre), 2 sütun mozaik, "+" yaklaşan seyahate. */
export default function YerlerEkrani() {
  const { sehir } = useLocalSearchParams<{ sehir?: string }>();
  const [sehirId, setSehirId] = useState<string | null>(sehir ?? null);
  const sehirler = useSehirler();
  const yerler = useTumYerler();
  const seyahatler = useSeyahatler();
  const hedefler = useMemo(() => hedefSeyahatler(seyahatler.data), [seyahatler.data]);
  const hedef = hedefler[0] ?? null;
  const hedefMekanlar = useMekanlar(hedef?.id);
  const [mesgulId, setMesgulId] = useState<string | null>(null);
  // `sure` (ms) dolunca bildirim kalkar; `null`: kalıcı (ekleme hatası, bugünkü gibi).
  const [bildirim, setBildirimDurumu] = useState<{ metin: string; sure: number | null } | null>(null);
  const setBildirim = (metin: string | null, sure: number | null = null) => setBildirimDurumu(metin ? { metin, sure } : null);
  // #387: ✓ ile çıkarılan mekan 5 sn "Geri al" bandında bekler; o sürede listede sayılmaz.
  // #387 inceleme 2: silme hatası bandı da 3,5 sn sonra kalkar.
  const geriAlinabilir = useGeriAlinabilirSil(hedef?.id, () => setBildirim(t('listem.hata'), 3500));
  // #403 KK-ek3: süre zamanlayıcısı etkide; ekran kapanınca temizlenir. Süre, bildirim "Geri al" bandının arkasından çıkıp
  // görününce başlar (KK-ek2 ile aynı: bant açıkken düşen silme hatası kaybolmaz).
  const bildirimSuresi = !geriAlinabilir.bekleyen && bildirim?.sure ? bildirim : null;
  useEffect(() => {
    if (!bildirimSuresi?.sure) return;
    const z = setTimeout(() => setBildirimDurumu((b) => (b === bildirimSuresi ? null : b)), bildirimSuresi.sure);
    return () => clearTimeout(z);
  }, [bildirimSuresi]);
  const cikanId = geriAlinabilir.bekleyen?.mekanId;
  const hedefIdleri = useMemo(() => new Set((hedefMekanlar.data ?? []).filter((m) => m.id !== cikanId).map((m) => m.place_id)), [hedefMekanlar.data, cikanId]);
  const liste = useMemo(() => (yerler.data ?? []).filter((y) => !sehirId || y.sehir_id === sehirId), [yerler.data, sehirId]);
  const canli = useIcerikCanli(liste, (y) => (y as (typeof liste)[number]).sehirler?.ad ?? '');
  const ekle = useYereEkle();
  const [secimYeri, setSecimYeri] = useState<(typeof liste)[number] | null>(null);

  const yereEkle = async (y: (typeof liste)[number], seyahatId: string) => {
    const c = canli.data?.get(y.id);
    if (!c?.place_id) return setBildirim(t('anasayfa.ekleHata'));
    setMesgulId(y.id);
    try {
      // #172 KK7: tip ve konum DB satırından.
      await ekle.mutateAsync({ seyahatId, yerId: y.id, place_id: c.place_id, primary_type: y.kategori, lat: y.lat, lng: y.lng });
      const sy = hedefler.find((x) => x.id === seyahatId);
      setBildirim(t('anasayfa.eklendi', { seyahat: sy ? seyahatAdi(sy) : '' }), 2500);
    } catch {
      setBildirim(t('anasayfa.ekleHata'));
    } finally {
      setMesgulId(null);
    }
  };
  // ✓'ye dokununca listeden çıkar (hedef seyahatin listesi). #387 KK1: hemen silinmez; 5 sn "Geri al" bandı.
  const cikar = (y: (typeof liste)[number]) => {
    const pid = canli.data?.get(y.id)?.place_id;
    const m = pid ? hedefMekanlar.data?.find((x) => x.place_id === pid && x.id !== cikanId) : undefined;
    if (!m) return;
    geriAlinabilir.cikar(m, y.ad);
  };
  const artiBas = (y: (typeof liste)[number]) => {
    // #387: bant açıkken aynı mekana + basılırsa çıkarma geri alınır (silinmemişti).
    const pid = canli.data?.get(y.id)?.place_id;
    if (pid && geriAlinabilir.bekleyen?.placeId === pid) return geriAlinabilir.geriAl();
    // #614 madde 3: yeni gezi girişi temiz açılır (`n`).
    if (hedefler.length === 0) return router.navigate({ pathname: '/(tabs)/yeni', params: { n: yeniGirisNo() } });
    if (hedefler.length === 1) return yereEkle(y, hedefler[0].id);
    setSecimYeri(y);
  };
  return (
    <SafeAreaView style={s.ekran} edges={['top']}>
      <EkranBasligi baslik={t('yerler.listeBaslik')} geri={() => router.back()} />
      <ScrollView contentContainerStyle={s.icerik}>
        <View style={s.cipler}>
          <Cip baslik={t('gezi.hepsi')} secili={!sehirId} onPress={() => setSehirId(null)} />
          {(sehirler.data ?? []).map((x) => (
            <Cip key={x.id} baslik={x.ad} secili={sehirId === x.id} onPress={() => setSehirId(x.id)} />
          ))}
        </View>
        <View style={s.mozaik}>
          {[0, 1].map((sutun) => (
            <View key={sutun} style={s.sutun}>
              {liste
                .filter((_, i) => i % 2 === sutun)
                .map((y, i) => {
                  const c = canli.data?.get(y.id);
                  return (
                    <YerKarosu
                      key={y.id}
                      ad={y.ad}
                      sehir={y.sehirler?.ad ?? null}
                      kategori={y.kategori}
                      fotoUri={c?.foto_uri ?? null}
                      // #172 KK9: kendi içerik kartımız — puan gösterilmez.
                      puan={null}
                      yorum={null}
                      yukseklik={(i + sutun) % 2 === 0 ? 190 : 150}
                      listede={!!c?.place_id && hedefIdleri.has(c.place_id)}
                      mesgul={mesgulId === y.id}
                      onEkle={() => artiBas(y)}
                      onCikar={() => cikar(y)}
                      onAc={() => {
                        if (hedef && c?.place_id) router.push({ pathname: '/seyahat/[id]/(sekmeler)/kesfet', params: { id: hedef.id, mekan: c.place_id } });
                      }}
                    />
                  );
                })}
            </View>
          ))}
        </View>
        {!yerler.isPending && liste.length === 0 ? <Text style={s.bos}>{t('yerler.bos')}</Text> : null}
      </ScrollView>
      {geriAlinabilir.bekleyen ? (
        <GeriAlBandi metin={geriAlinabilir.bekleyen.metin} olay={geriAlinabilir.bekleyen} onGeriAl={geriAlinabilir.geriAl} />
      ) : bildirim ? (
        // #403 KK-ek1: öteki ekranlardaki bilgi bandı; ekran okuyucu iki platformda da duyurur.
        <GeriAlBandi metin={bildirim.metin} olay={bildirim} />
      ) : null}
      <SecimMenusu acik={!!secimYeri} baslik={t('anasayfa.hangiSeyahat')} secenekler={hedefler.map((sy) => ({ etiket: seyahatAdi(sy), onPress: () => secimYeri && yereEkle(secimYeri, sy.id) }))} onKapat={() => setSecimYeri(null)} />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  icerik: { paddingHorizontal: bosluk.kenar, paddingTop: 8, paddingBottom: 24, gap: 12 },
  cipler: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  mozaik: { flexDirection: 'row', gap: 10 },
  sutun: { flex: 1, gap: 10 },
  bos: { fontFamily: yazi.normal, fontSize: 13, color: renk.ikincil, paddingVertical: 12 },
});
