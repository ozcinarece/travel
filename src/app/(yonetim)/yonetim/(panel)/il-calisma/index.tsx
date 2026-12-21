import { Link } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Rozet, SuzgecCipi, yCalisma } from '@/components/yonetim/il/IlCalismaOrtak';
import { Aciklama, YonetimSayfasi } from '@/components/yonetim/Kabuk';
import { useIlCalismaListesi } from '@/features/yonetim/ilCalismaSorgulari';
import { ty } from '@/features/yonetim/metin';
import { yazi } from '@/theme';

type Suzgec = 'yayinda' | 'taslak' | null;

/**
 * #1574 B2a (kanvas UX önerileri r56 `BO_v53_IlListesi`): /yonetim/il-calisma — il listesi olan iller. Bu parçada kanvastaki
 * sütunlardan veri hazır olanlar: İL, YER ("28 + 13 aday"), UYGULAMADA ve Aç. Araştırma, Tanıtım, İlgi alanı ve Hazır gezi
 * sütunları kendi parçalarıyla (B2b, B3, B5) gelir.
 */
export default function IlCalismaListesi() {
  const sorgu = useIlCalismaListesi();
  const [suzgec, setSuzgec] = useState<Suzgec>(null);
  const iller = useMemo(() => sorgu.data ?? [], [sorgu.data]);
  const yayinda = iller.filter((i) => i.yayinda).length;
  const gorunen = iller.filter((i) => !suzgec || (suzgec === 'yayinda') === i.yayinda);

  return (
    <YonetimSayfasi
      baslik={ty('menu.ilCalisma')}
      rozet={sorgu.data ? <Text style={s.ozet}>{ty('ilCalisma.liste.ozet', { n: iller.length, yayinda })}</Text> : undefined}>
      {sorgu.isPending ? <Aciklama>{ty('ilCalisma.yukleniyor')}</Aciklama> : null}
      {sorgu.isError ? <Aciklama>{ty('ilCalisma.yuklenemedi')}</Aciklama> : null}
      {sorgu.data && !iller.length ? <Aciklama>{ty('ilOneri.bos')}</Aciklama> : null}
      {iller.length ? (
        <View style={s.govde}>
          <View style={s.cipler}>
            <SuzgecCipi etiket={ty('ilCalisma.hepsi', { n: iller.length })} secili={!suzgec} onPress={() => setSuzgec(null)} />
            <SuzgecCipi etiket={ty('ilCalisma.liste.yayindaSayi', { n: yayinda })} secili={suzgec === 'yayinda'} onPress={() => setSuzgec('yayinda')} />
            <SuzgecCipi etiket={ty('ilCalisma.liste.taslakSayi', { n: iller.length - yayinda })} secili={suzgec === 'taslak'} onPress={() => setSuzgec('taslak')} />
          </View>
          <View style={s.tablo}>
            <View style={[s.satir, s.baslik]}>
              <Text style={[s.baslikMetin, s.c1]}>{ty('ilCalisma.liste.sutun.il')}</Text>
              <Text style={[s.baslikMetin, s.c2]}>{ty('ilCalisma.liste.sutun.yer')}</Text>
              <Text style={[s.baslikMetin, s.c3]}>{ty('ilCalisma.liste.sutun.uygulamada')}</Text>
              <View style={s.c4} />
            </View>
            {gorunen.map((i) => (
              <View key={i.il_slug} style={[s.satir, s.govdeSatir]}>
                <Text style={[s.il, s.c1]} numberOfLines={1}>
                  {i.il}
                </Text>
                <Text style={[s.metin, s.c2]} numberOfLines={1}>
                  {i.aday ? ty('ilCalisma.liste.yerAdayli', { n: i.oneri, aday: i.aday }) : String(i.oneri)}
                </Text>
                <View style={s.c3}>
                  <Rozet metin={ty(i.yayinda ? 'ilCalisma.yayinda' : 'ilCalisma.taslak')} renk={i.yayinda ? 'yesil' : 'turuncu'} />
                </View>
                <View style={s.c4}>
                  <Link href={`/yonetim/il-calisma/${i.il_slug}` as never} asChild>
                    <Pressable accessibilityRole="link" accessibilityLabel={ty('ilCalisma.liste.acErisim', { il: i.il })} hitSlop={6} style={s.ac}>
                      <Text style={s.acMetin}>{ty('ilCalisma.liste.ac')}</Text>
                    </Pressable>
                  </Link>
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </YonetimSayfasi>
  );
}

const s = StyleSheet.create({
  ozet: { fontFamily: yazi.normal, fontSize: 14, color: yCalisma.ikincil },
  govde: { gap: 14 },
  cipler: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tablo: { borderWidth: 1, borderColor: yCalisma.cizgi, borderRadius: 14, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  satir: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  baslik: { backgroundColor: yCalisma.baslikZemin, paddingVertical: 10 },
  baslikMetin: { fontFamily: yazi.ekstra, fontSize: 12, letterSpacing: 0.4, color: yCalisma.ikincil },
  govdeSatir: { paddingVertical: 11, borderTopWidth: 1, borderTopColor: yCalisma.cizgi },
  c1: { flex: 1.1, minWidth: 0 },
  c2: { flex: 0.9, minWidth: 0 },
  c3: { flex: 1, minWidth: 0 },
  c4: { flex: 1.2, minWidth: 0, alignItems: 'flex-start' },
  il: { fontFamily: yazi.kalin, fontSize: 14, color: yCalisma.metin },
  metin: { fontFamily: yazi.normal, fontSize: 14, color: yCalisma.metin },
  ac: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: yCalisma.cizgi,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
  },
  acMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: yCalisma.metin },
});
