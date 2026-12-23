// #230 (kanvas 25e): borçlunun satırında alacaklının IBAN kutusu. A: gri kutuda "{Ad}'ın IBAN'ı" + IBAN, yanında 44 pt "Paylaş"
// (React Native Share; Kopyala telefonun paylaşım penceresinde, yeni paket yok). B: IBAN yoksa "{Ad} IBAN eklemedi" + "Sohbette iste";
// dokununca Sohbet açılır, yazı alanına hazır metin gelir (gönderilmez).
// #779 KK2: B satırında ve hazır metinde yalnız ilk ad ("Mert Yılmaz" → "Mert"); seyahatten ayrılan üyeye "Sohbette iste" yok.
// #821 KK1: A kutusunun etiketi de ilk adla ("Ayşe'nin IBAN'ı", kanvas 25e-A). KK2: ayrılan üyenin IBAN'ı `iban_gorebilir`le hiç
// gelmez; "eklemedi" demek yanlış olabilir, satır "Ayrılan üyenin IBAN'ı görünmüyor" der.
import { router } from 'expo-router';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ui/Ikon';
import { tamlayanEki } from '@/features/davet/katilim';
import { ibanBicimle, paraMetni } from '@/features/harcama/hesap';
import { ilkAd } from '@/features/paylasim/baslik';
import { t } from '@/i18n';
import { renk, yazi } from '@/theme';

/** Sohbette iste'nin hazır metni: "Mert, sana 160 ₺ göndereceğim. IBAN'ını atar mısın?" */
export function ibanIsteMetni(ad: string, tutarKurus: number): string {
  return t('harcama.ibanKutusu.isteMetin', { ad, tutar: paraMetni(tutarKurus) });
}

export function IbanKutusu({
  ad,
  iban,
  tutar,
  seyahatId,
  ayrildi = false,
}: {
  ad: string;
  iban: string | undefined;
  tutar: number;
  seyahatId: string;
  /** Alacaklı seyahatten ayrıldı: IBAN'ı görünmez (`iban_gorebilir`); yalnız "Ayrılan üyenin IBAN'ı görünmüyor" satırı. */
  ayrildi?: boolean;
}) {
  const kisa = ilkAd(ad) ?? ad;
  if (iban) {
    const sahibi = tamlayanEki(kisa);
    return (
      <View style={s.kutu}>
        <View style={s.sol}>
          <Text style={s.etiket}>{t('harcama.ibanKutusu.etiket', { sahibi })}</Text>
          <Text style={s.iban} selectable>
            {ibanBicimle(iban)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('harcama.ibanKutusu.paylasEtiket', { sahibi })}
          onPress={() => void Share.share({ message: iban }).catch(() => {})}
          style={({ pressed }) => [s.dugme, s.paylas, pressed && { opacity: 0.85 }]}
        >
          <Ikon ad="paylasIban" boyut={16} renk={renk.zemin} kalinlik={2.3} />
          <Text style={[s.dugmeMetin, { color: renk.zemin }]}>{t('harcama.ibanKutusu.paylas')}</Text>
        </Pressable>
      </View>
    );
  }
  if (ayrildi) {
    return (
      <View style={s.kutu}>
        <Text style={[s.sol, s.eklemedi]}>{t('harcama.ibanKutusu.ayrilanGorunmuyor')}</Text>
      </View>
    );
  }
  // Bakiyeler (sekmeler) ile aynı yığında: navigate açık Sohbet sekmesine geçer, ikinci bir kopya açmaz.
  const iste = () => router.navigate({ pathname: '/seyahat/[id]/(sekmeler)/sohbet', params: { id: seyahatId, taslak: ibanIsteMetni(kisa, tutar) } });
  return (
    <View style={s.kutu}>
      <Text style={[s.sol, s.eklemedi]}>{t('harcama.ibanKutusu.eklemedi', { ad: kisa })}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('harcama.ibanKutusu.isteEtiket', { sahibi: tamlayanEki(kisa) })}
        onPress={iste}
        style={({ pressed }) => [s.dugme, s.iste, pressed && { opacity: 0.85 }]}
      >
        <Ikon ad="sohbetIste" boyut={16} renk={renk.ana} kalinlik={2.3} />
        <Text style={[s.dugmeMetin, { color: renk.ana }]}>{t('harcama.ibanKutusu.iste')}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  kutu: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingRight: 8, paddingLeft: 12, borderRadius: 12, backgroundColor: renk.haritaZemin },
  sol: { flex: 1, minWidth: 0 },
  etiket: { fontFamily: yazi.ekstra, fontSize: 11, color: renk.ikincil },
  iban: { fontFamily: yazi.yari, fontSize: 14, letterSpacing: 0.28, color: renk.metin },
  eklemedi: { fontFamily: yazi.normal, fontSize: 13, color: renk.ikincil },
  dugme: { height: 44, paddingHorizontal: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  paylas: { backgroundColor: renk.ana },
  iste: { backgroundColor: renk.yuzey },
  dugmeMetin: { fontFamily: yazi.ekstra, fontSize: 13 },
});
