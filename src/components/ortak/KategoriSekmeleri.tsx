// #401 KK5–KK6 (`Ekran07cIlOnerileri`): il listesinin kategori satırı — v5 altı çizili sekme (Ana sayfa ve Şehir rehberiyle
// aynı: seçili 700 ve Mürekkep alt çizgi, diğerleri 500 gri), 15 px, 22 aralık; yatayda kayar, dokunma alanı 44 px.
// Sıra: Hepsi + yalnız dolu kategoriler (BO `SUZGEC_SIRASI`). Sihirbaz (başlığın altında sabit), Yer ekle çekmecesi ve
// Şehir rehberi › Gezilecek yerler (#401 KK6) aynı bileşeni kullanır.
import { ScrollView, StyleSheet, View } from 'react-native';

import { Sekme } from '@/components/ortak/Sekme';
import { kategoriAdi, type IlSekmesi } from '@/features/icerik/ilOnerileri';
import type { IlKategori } from '@/features/yonetim/ilOneri';
import { t } from '@/i18n';
import { anaV5 } from '@/theme';

type Props = {
  kategoriler: readonly IlKategori[];
  secili: IlSekmesi;
  onSec: (k: IlSekmesi) => void;
  /** #758 KK6 (Yer ekle v18, kanvas `YerEkle_v18_Acilis`): yazı boyutu, aralık ve alt çizgi; verilmezse 15 px / 22 / 2. */
  olcu?: { boyut: number; aralik: number; cizgi: number };
};

export function KategoriSekmeleri({ kategoriler, secili, onSec, olcu }: Props) {
  const boyut = olcu?.boyut ?? 15;
  return (
    <View style={s.kap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[s.satir, olcu && { gap: olcu.aralik }]} accessibilityRole="tablist" accessibilityLabel={t('ilOneri.kategoriEtiketi')} keyboardShouldPersistTaps="handled">
        <Sekme baslik={t('ilOneri.hepsi')} boyut={boyut} cizgi={olcu?.cizgi} secili={secili === null} onPress={() => onSec(null)} />
        {kategoriler.map((k) => (
          <Sekme key={k} baslik={kategoriAdi(k)} boyut={boyut} cizgi={olcu?.cizgi} secili={secili === k} onPress={() => onSec(k)} />
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  kap: { borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  satir: { paddingHorizontal: 16, gap: 22 },
});
