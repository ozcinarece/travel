import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DavetlerBolumu } from '@/components/davet/DavetlerBolumu';
import { EkranBasligi } from '@/components/EkranBasligi';
import { GeriAlBandi } from '@/components/listem/GeriAlBandi';
import { SeyahatlerimListesi } from '@/components/seyahatler/SeyahatlerimListesi';
import { KisaBildirim, useKisaBildirim } from '@/components/ui/KisaBildirim';
import { useDavetEylemleri } from '@/features/davet/uygulamaIci';
import { biten, siniflandir } from '@/features/seyahatler/siniflandir';
import { useSeyahatler } from '@/features/seyahatler/sorgular';
import { t } from '@/i18n';
import { renk } from '@/theme';

/**
 * #687 KK2 · KK5 · KK8: Gezilerim v14'ün "Tümü (N)" ve "Tüm davetler" bağlantıları. Kanvasta bu ekranların çizimi yok
 * (tasarım bekliyor): eski liste düzeni korunur — geçmişte #405 satırları (uzun basınca "Tekrar kur" menüsü), davetlerde #573
 * DAVETLER kutuları. Başlık ve geri düğmesi mevcut `EkranBasligi`.
 */
export default function GezilerimTumuEkrani() {
  const { bolum } = useLocalSearchParams<{ bolum?: string }>();
  const bildirim = useKisaBildirim();
  const davet = useDavetEylemleri(bildirim.goster);
  const seyahatler = useSeyahatler();
  const gecmis = useMemo(() => biten(siniflandir(seyahatler.data ?? [])), [seyahatler.data]);
  const davetler = bolum === 'davetler';
  return (
    <SafeAreaView style={s.ekran} edges={['top']}>
      <EkranBasligi baslik={t(davetler ? 'gezilerimV14.davetlerBaslik' : 'gezilerimV14.gecmis')} geri={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/(menu)/seyahatler'))} />
      <ScrollView contentContainerStyle={s.icerik}>
        {davetler ? (
          <DavetlerBolumu davetler={davet.davetler} onHayir={davet.reddet} onKatil={davet.katil} katilan={davet.katilan} />
        ) : seyahatler.data ? (
          <SeyahatlerimListesi yaklasan={[]} gecmis={gecmis} onBildirim={bildirim.goster} />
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
