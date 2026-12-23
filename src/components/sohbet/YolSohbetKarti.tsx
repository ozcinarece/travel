// #780 (UX önerileri kanvası `Yol_v15_SohbetKarti`, not `nYol15b`): sohbetteki "Nasıl gidelim?" mesajı oylama kartı ailesinde.
// Üstte araba ikonu ve "YOL OYLAMASI", başlık; oy alan seçenekler oy sırasıyla en çok 3 satır (oran kadar dolgu, liderde `anaAcik`),
// oy yüzleri ve sayı; altta "N/M kişi oy verdi" ya da "Henüz oy yok" ve "Seçeneklere bak". Kart yalnız `yol_oylari`'ndan okur:
// fiyat ve süre yok, Google isteği yok (KK5). Dokunma ve ekran okuyucu etiketi balonda (sohbet.tsx).
import { StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ui/Ikon';
import { YOL_IKONU } from '@/components/yol/YolParcalari';
import type { Kisiler } from '@/features/harcama/metin';
import type { SohbetYolOzeti } from '@/features/yol/hesap';
import { t } from '@/i18n';
import { renk, yazi } from '@/theme';

/**
 * #780 KK4 · #797 KK2: diğer mesajlarla aynı kalıp, "{ad}: Nasıl gidelim? Araba 2 oy, Hızlı tren 1 oy, {saat}". Oy alan bütün
 * seçenekler okunur (ekranda en çok 3 satır olsa da). #797 KK1: oylar okunamadıysa "Oylar yüklenemedi"; henüz okunmadıysa özet yok.
 */
export function yolKartiErisim(oz: SohbetYolOzeti | null, ad: string, saat: string, hata = false): string {
  const ozet = oz
    ? oz.tumu.length
      ? oz.tumu.map((r) => t('yol.sohbetKarti.satirErisim', { ad: t(`yol.ad.${r.tur}`), n: r.verenler.length })).join(', ')
      : t('yol.oyYok')
    : hata
      ? t('yol.sohbetKarti.oylarYuklenemedi')
      : null;
  return ozet ? t('yol.sohbetKarti.erisim', { ad, ozet, saat }) : t('yol.sohbetKarti.erisimOzetsiz', { ad, saat });
}

/**
 * `ozet` null: oylar henüz okunmadı ya da okunamadı — satır ve "Henüz oy yok" çizilmez. #797 KK1: `hata` (okunamadı) ise alt satırın
 * solunda "Oylar yüklenemedi", "Henüz oy yok" ile aynı yer ve stil; kart yine dokununca yol ekranını açar (balonda).
 */
export function YolSohbetKarti({ ozet, k, hata = false }: { ozet: SohbetYolOzeti | null; k: Pick<Kisiler, 'renk'>; hata?: boolean }) {
  return (
    <View style={s.kart} testID="yol-sohbet-karti">
      <View style={s.ust}>
        <Ikon ad="arabaV7p" boyut={14} renk={renk.ikincil} kalinlik={2.4} />
        <Text style={s.etiket}>{t('yol.sohbetKarti.etiket')}</Text>
      </View>
      <Text style={s.baslik}>{t('yol.baslik')}</Text>
      {ozet?.satirlar.map((r) => (
        <View key={r.tur} style={s.satir} testID={`yol-sohbet-satir-${r.tur}`}>
          <View testID={`yol-sohbet-dolgu-${r.tur}`} style={[s.dolgu, { width: `${Math.round(r.oran * 100)}%`, backgroundColor: r.lider ? renk.anaAcik : renk.ayrac }]} />
          <Ikon ad={YOL_IKONU[r.tur]} boyut={16} renk={renk.ana} kalinlik={2.2} />
          <Text style={s.ad} numberOfLines={1}>
            {t(`yol.ad.${r.tur}`)}
          </Text>
          <View style={s.yuzler}>
            {/* En çok 4 yüz: OylamaKarti ile aynı sınır. */}
            {r.verenler.slice(0, 4).map((id, i) => (
              <View key={id} style={[s.yuz, { backgroundColor: k.renk(id) }, i > 0 && { marginLeft: -5 }]} />
            ))}
          </View>
          <Text style={s.sayi}>{r.verenler.length}</Text>
        </View>
      ))}
      <View style={s.alt}>
        <Text style={s.altMetin} testID="yol-sohbet-alt">
          {!ozet ? (hata ? t('yol.sohbetKarti.oylarYuklenemedi') : '') : ozet.oyVeren > 0 ? t('yol.sohbetKarti.oyVerdi', { n: ozet.oyVeren, m: ozet.uye }) : t('yol.oyYok')}
        </Text>
        <Text style={s.bak}>{t('yol.sohbetKarti.bak')}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  kart: { width: 280, padding: 12, borderRadius: 16, backgroundColor: renk.zemin, borderWidth: 1.5, borderColor: renk.ayrac, gap: 8 },
  ust: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  etiket: { fontFamily: yazi.ekstra, fontSize: 11, letterSpacing: 0.66, color: renk.ikincil },
  baslik: { fontFamily: yazi.ekstra, fontSize: 14, lineHeight: 18, color: renk.metin },
  satir: { height: 40, borderRadius: 10, backgroundColor: renk.yuzey, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 8 },
  dolgu: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  ad: { flex: 1, minWidth: 0, fontFamily: yazi.ekstra, fontSize: 13, color: renk.metin },
  yuzler: { flexDirection: 'row' },
  yuz: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: renk.zemin },
  sayi: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.ikincil, minWidth: 10, textAlign: 'right' },
  alt: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  altMetin: { flex: 1, fontFamily: yazi.normal, fontSize: 12, color: renk.ikincil },
  bak: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.ana },
});
