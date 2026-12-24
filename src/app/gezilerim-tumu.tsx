import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { DavetlerBolumu } from '@/components/davet/DavetlerBolumu';
import { EkranBasligi } from '@/components/EkranBasligi';
import { GeriAlBandi } from '@/components/listem/GeriAlBandi';
import { SecimEkrani, secimBildirimAlti } from '@/components/seyahatler/SecimModu';
import { seyahatKapagi } from '@/features/anasayfa/v9';
import { useSehirKapaklari } from '@/features/icerik/sehirKapaklari';
import { SeyahatlerimListesi } from '@/components/seyahatler/SeyahatlerimListesi';
import { KisaBildirim, useBantVarkenBeklet, useKisaBildirim } from '@/components/ui/KisaBildirim';
import { useDavetEylemleri, useDavetlerim } from '@/features/davet/uygulamaIci';
import { biten, siniflandir } from '@/features/seyahatler/siniflandir';
import { useSeyahatEylemleri } from '@/features/seyahatler/eylemler';
import { useKaydirmaYeri } from '@/features/seyahatler/kaydirmaYeri';
import { useSeyahatler } from '@/features/seyahatler/sorgular';
import { useOdakDonusu, useTopluSecim } from '@/features/seyahatler/topluSecim';
import { t } from '@/i18n';
import { renk } from '@/theme';

/**
 * #687 KK2 · KK5 · KK8: Gezilerim v14'ün "Tümü (N)" ve "Tüm davetler" bağlantıları. Kanvasta bu ekranların çizimi yok
 * (tasarım bekliyor): eski liste düzeni korunur — geçmişte #405 satırları ("Tekrar kur" ekran okuyucu eyleminde), davetlerde #573
 * DAVETLER kutuları. #754 (Gezilerim v17): geçmişte satıra basılı tutunca çoklu seçim (`SecimEkrani`), toplu silme / ayrılma. Başlık ve geri düğmesi mevcut `EkranBasligi`; ekran başlığı "Geçmiş" olduğundan listenin GEÇMİŞ bölüm başlığı
 * çizilmez. Davetlerde kutu boşalınca (hepsi yanıtlandı, Geri al süresi de bitti) Gezilerim'e dönülür.
 */
export default function GezilerimTumuEkrani() {
  const { bolum } = useLocalSearchParams<{ bolum?: string }>();
  const bildirim = useKisaBildirim();
  const davet = useDavetEylemleri(bildirim.goster);
  const seyahatler = useSeyahatler();
  // #895 KK2: seçim modunda da şehrin BO kapağı.
  const sehirKapaklari = useSehirKapaklari();
  const gecmis = useMemo(() => biten(siniflandir(seyahatler.data ?? [])), [seyahatler.data]);
  const davetler = bolum === 'davetler';
  const geri = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/(menu)/seyahatler'));
  const kutu = useDavetlerim();
  const kutuBos = davetler && kutu.data !== undefined && davet.davetler.length === 0 && !davet.bekleyen;
  useEffect(() => {
    if (kutuBos) geri();
  }, [kutuBos]);
  const { tekrarKur } = useSeyahatEylemleri(bildirim.goster);
  const secilebilir = useMemo(() => (davetler ? [] : gecmis), [davetler, gecmis]);
  const gecmisIdler = useMemo(() => new Set(gecmis.map((sy) => sy.id)), [gecmis]);
  const secim = useTopluSecim(secilebilir, bildirim.goster);
  // #607 KK5: "Geri al" bandı çizildiği sürece (seçim modunda bant yok) gelen bildirim bant kapanınca gösterilir.
  useBantVarkenBeklet(bildirim.askida, !!davet.bekleyen && !secim.acik);
  const kaydirma = useKaydirmaYeri(secim.acik);
  // #840 KK4: ✕ / "Seçimi kaldır" ile moddan çıkınca ekran okuyucu odağı modu açan karta döner.
  const odakRef = useOdakDonusu(secim);
  const alan = useSafeAreaInsets();
  if (secim.acik)
    return (
      <SafeAreaView style={s.ekran} edges={['top']}>
        <SecimEkrani secim={secim} liste={secilebilir} kapak={(sy) => seyahatKapagi(sy, sehirKapaklari.data)} tekrarKurulur={gecmisIdler} onTekrarKur={tekrarKur} />
        {/* #763 KK2: hata sonrası mod açık kaldığında sonuç bildirimi alt çubuğun üstünde görünür. */}
        <KisaBildirim metin={bildirim.metin} alt={secimBildirimAlti(alan.bottom)} />
      </SafeAreaView>
    );
  return (
    <SafeAreaView style={s.ekran} edges={['top']}>
      <EkranBasligi baslik={t(davetler ? 'gezilerimV14.davetlerBaslik' : 'gezilerimV14.gecmis')} geri={geri} />
      <ScrollView {...kaydirma} contentContainerStyle={s.icerik}>
        {davetler ? (
          <DavetlerBolumu davetler={davet.davetler} onHayir={davet.reddet} onKatil={davet.katil} katilan={davet.katilan} />
        ) : seyahatler.data ? (
          <SeyahatlerimListesi yaklasan={[]} gecmis={gecmis} onBildirim={bildirim.goster} gecmisBasligi={false} bosMetin={t('gezilerimV14.gecmisBos')} onUzunBas={(sy) => secim.baslat(sy.id)} odakRef={odakRef} />
        ) : (
          <ActivityIndicator color={renk.ana} style={s.yukleniyor} accessibilityLabel={t('seyahatlerim.yukleniyor')} />
        )}
      </ScrollView>
      {davet.bekleyen ? <GeriAlBandi metin={t('davet.kutu.geriCevirdin')} olay={davet.bekleyen} onGeriAl={davet.geriAl} /> : <KisaBildirim metin={bildirim.metin} />}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  icerik: { paddingHorizontal: 16, paddingBottom: 24 },
  yukleniyor: { marginTop: 24 },
});
