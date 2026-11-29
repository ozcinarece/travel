// #242 (kanvas 23d · Konum izni): A · izin sorulmadı, B · reddedildi (Bugün kartının altında), C · Plan'daki uyarı.
// Satır: köşe 14, iç boşluk 8 / 8 / 8 / 12, aralık 10; 18 pt ikon (çizgi 2,3); metin 13 (satır 1,3) Lacivert; sağda 44 pt düğme
// (köşe 12, yatay 12, 13/800). Gezi (A · B): Buz zemin, mavi iğne, Gece düğme beyaz yazı (B'de 16 pt beyaz dişli). Plan (C): #FFF6E6
// zemin, #B4531A bilgi dairesi, beyaz düğme Gece yazı.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ui/Ikon';
import type { KonumIzni } from '@/features/konum/useKonum';
import { t } from '@/i18n';
import { konumIzni as kr, renk, yazi } from '@/theme';

/** Gezi modundaki satır: yalnız `sorulmadi` ve `reddedildi`de görünür (KK3: izin verilince kaybolur). */
export function KonumIzniSatiri({ izin, onIzinVer, onAyarlar }: { izin: KonumIzni; onIzinVer: () => void; onAyarlar: () => void }) {
  if (izin !== 'sorulmadi' && izin !== 'reddedildi') return null;
  const reddedildi = izin === 'reddedildi';
  const dugme = t(reddedildi ? 'konumIzni.ayarlariAc' : 'konumIzni.izinVer');
  return (
    <View style={[s.satir, { backgroundColor: renk.yuzey }]}>
      <Ikon ad="konumIzin" boyut={18} renk={kr.ikon} kalinlik={2.3} />
      <Text style={s.metin}>{t(reddedildi ? 'konumIzni.kapali' : 'konumIzni.sorulmadi')}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={dugme}
        onPress={reddedildi ? onAyarlar : onIzinVer}
        style={({ pressed }) => [s.dugme, { backgroundColor: renk.ana }, pressed && { opacity: 0.8 }]}>
        {reddedildi ? <Ikon ad="ayarDisli" boyut={16} renk={renk.zemin} kalinlik={2.3} /> : null}
        <Text style={[s.dugmeMetin, { color: renk.zemin }]}>{dugme}</Text>
      </Pressable>
    </View>
  );
}

/** KK4 (23d-C): Plan'daki reddedilmiş uyarısı ve "Ayarları aç". */
export function KonumIzniUyarisi({ onAyarlar }: { onAyarlar: () => void }) {
  const dugme = t('konumIzni.ayarlariAc');
  return (
    <View style={[s.satir, { backgroundColor: kr.planZemin }]}>
      <Ikon ad="bilgi" boyut={18} renk={kr.planIkon} kalinlik={2.3} />
      <Text style={s.metin}>{t('program.konumIzni')}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={dugme}
        onPress={onAyarlar}
        style={({ pressed }) => [s.dugme, { backgroundColor: renk.zemin }, pressed && { opacity: 0.8 }]}>
        <Text style={[s.dugmeMetin, { color: renk.ana }]}>{dugme}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  satir: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 12, paddingRight: 8, borderRadius: 14 },
  metin: { flex: 1, fontFamily: yazi.normal, fontSize: 13, lineHeight: 17, color: renk.metin },
  dugme: { height: 44, paddingHorizontal: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  dugmeMetin: { fontFamily: yazi.ekstra, fontSize: 13 },
});
