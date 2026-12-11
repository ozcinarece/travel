// #276 2b · KK4 (kanvas 29c, 1. kart; #290 KK1 borçlu hali 29g · A): gezi bitti, açık borç var → "Harcamaları kapat". Ürün cevabı (17 Kas) 4: "Hatırlat" yok,
// yalnız tam genişlikte "Bakiyeler" (44). Kişi kişi tutarlar mevcut bakiye hesabından (`harcamaOzeti`).
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/Avatar';
import type { AcikBorc } from '@/features/anasayfa/serit';
import { paraMetni } from '@/features/harcama/hesap';
import { kisiTutarMetni } from '@/features/harcama/metin';
import { t } from '@/i18n';
import { kisiYonelmeEkli } from '@/lib/ek';
import { baslikStili, renk, yazi } from '@/theme';

type Props = { sehir: string; borc: AcikBorc; onBakiyeler: () => void };

/** Yüzlerde en çok bu kadar kişi (kanvas 29c: iki üst üste kare). */
const EN_COK_YUZ = 2;
/** #290 KK1 (29g · A): borçlu satırında en çok bu kadar ad; fazlası "+N kişi". */
const EN_COK_AD = 2;

/** "Ayşe" → "’ye", "Mert" → "’e", "Kemal" → "’e"; kişi kuralı `lib/ek.ts` `kisiYonelmeEkli`'den (#1387 KK2). Karar verilemezse ek yok. */
export function yonelmeEki(ad: string): string {
  const temiz = ad.trim();
  const ekli = kisiYonelmeEkli(temiz);
  return ekli ? ekli.slice(temiz.length).replace("'", '’') : '';
}

/**
 * #1431 KK1: kişi satırında kalın addan sonraki kısım, harcama satırıyla aynı kalıptan (`kisiTutarMetni`): "’ye 250 ₺" (borçlu),
 * " 250 ₺" (alacaklı); ek kurulamayan adda ("Ayşe 2") ad tutara yapışmasın diye " · 250 ₺".
 */
export function kisiKuyrugu(ad: string, tutar: string, yonelme: boolean): string {
  const temiz = ad.trim();
  return kisiTutarMetni(temiz, tutar, yonelme).slice(temiz.length).replace("'", '’');
}

export function HarcamaKapatKarti({ sehir, borc, onBakiyeler }: Props) {
  // 29c: "Sana borçlular" (alacaklı); 29g · A: "Borcun" (borçlu). Tutar sütunu ve kişi satırı karşı taraf varken görünür.
  const alacakli = borc.benimNet > 0 && borc.karsilar.length > 0;
  const borclu = borc.benimNet < 0 && borc.karsilar.length > 0;
  const yuzler = borc.karsilar.slice(0, EN_COK_YUZ);
  const adlar = borc.karsilar.slice(0, EN_COK_AD);
  const fazla = borc.karsilar.length - adlar.length;
  return (
    <View style={s.kart}>
      <View style={s.ust}>
        <View style={s.basliklar}>
          <Text style={s.etiket}>{t('serit.bittiEtiket', { sehir: sehir.toLocaleUpperCase('tr') })}</Text>
          <Text accessibilityRole="header" style={s.baslik}>
            {t('serit.harcamaKapat')}
          </Text>
        </View>
        {alacakli || borclu ? (
          <View style={s.tutarKap}>
            <Text style={s.etiket}>{alacakli ? t('serit.sanaBorclular') : t('serit.borcun')}</Text>
            <Text style={[s.tutar, borclu && s.tutarBorc]}>{paraMetni(borc.benimNet, 'TRY', true)}</Text>
          </View>
        ) : null}
      </View>
      {alacakli || borclu ? (
        <View style={s.kisiSatir}>
          <View style={s.yuzler}>
            {yuzler.map((k, i) => (
              <View key={k.id} style={[s.yuz, i > 0 && s.yuzUst]}>
                <Avatar ad={borc.kisiler.ad(k.id)} url={borc.kisiler.foto(k.id)} boyut={28} arkaPlan={i === 0 ? renk.ana : renk.anaAcik} />
              </View>
            ))}
          </View>
          {alacakli ? (
            <Text style={s.kisiMetin}>
              {borc.karsilar.map((k, i) => (
                <Text key={k.id}>
                  {i > 0 ? ' · ' : ''}
                  <Text style={s.kalin}>{borc.kisiler.ad(k.id).trim()}</Text>
                  {kisiKuyrugu(borc.kisiler.ad(k.id), paraMetni(k.tutar), false)}
                </Text>
              ))}{' '}
              <Text style={s.soluk}>{t('serit.odenmedi')}</Text>
            </Text>
          ) : (
            // 29g · A: "**Ayşe**’ye 250 ₺ henüz ödenmedi"; birden çok alacaklıda en çok 2 ad, sonra "+N kişi".
            <Text style={s.kisiMetin}>
              {adlar.map((k, i) => {
                const ad = borc.kisiler.ad(k.id);
                return (
                  <Text key={k.id}>
                    {i > 0 ? ' · ' : ''}
                    <Text style={s.kalin}>{ad.trim()}</Text>
                    {kisiKuyrugu(ad, paraMetni(Math.abs(k.tutar)), true)}
                  </Text>
                );
              })}
              {fazla > 0 ? ` ${t('serit.dahaKisi', { n: fazla })}` : ''} <Text style={s.soluk}>{t('serit.odenmedi')}</Text>
            </Text>
          )}
        </View>
      ) : null}
      <Pressable accessibilityRole="button" onPress={onBakiyeler} style={({ pressed }) => [s.dugme, pressed && s.basili]}>
        <Text style={s.dugmeMetin}>{t('serit.bakiyeler')}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  kart: { marginHorizontal: 20, padding: 14, borderRadius: 20, borderWidth: 1.5, borderColor: renk.ayrac, gap: 10 },
  ust: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  basliklar: { flex: 1, gap: 2 },
  etiket: { fontFamily: yazi.ekstra, fontSize: 12, letterSpacing: 0.48, color: renk.ikincil },
  baslik: { ...baslikStili(18), color: renk.metin },
  tutarKap: { alignItems: 'flex-end', flexShrink: 0 },
  tutar: { ...baslikStili(20), color: renk.basariMetin },
  tutarBorc: { color: renk.uyari },
  kisiSatir: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  yuzler: { flexDirection: 'row', flexShrink: 0 },
  // 32'lik kare = 28'lik yüz + 2 px beyaz kenar; sonrakiler 8 px üst üste.
  yuz: { borderWidth: 2, borderColor: renk.zemin, borderRadius: 10 },
  yuzUst: { marginLeft: -8 },
  kisiMetin: { flex: 1, fontFamily: yazi.normal, fontSize: 13, lineHeight: 18, color: renk.metin },
  kalin: { fontFamily: yazi.ekstra },
  soluk: { color: renk.ikincil },
  dugme: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: renk.ana, alignItems: 'center', justifyContent: 'center' },
  dugmeMetin: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.zemin },
  basili: { opacity: 0.85 },
});
