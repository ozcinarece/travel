import { StyleSheet, Text, View } from 'react-native';

import { MetinKutusu } from '@/components/yonetim/Form';
import { yRenk } from '@/components/yonetim/tema';
import {
  ARASTIRMA_ADIMLARI,
  ARASTIRMA_ODAKLARI,
  ODAK_NOTU_EN_COK,
  adimHalleri,
  adimIlerlemesi,
  arastirmaGorunumu,
  arastirmaZamani,
  type AdimHali,
  type ArastirmaIstegi,
  type ArastirmaOdagi,
} from '@/features/yonetim/ilArastirma';
import { ty } from '@/features/yonetim/metin';
import { yazi } from '@/theme';

import { IlDugme, SuzgecCipi, yCalisma } from './IlCalismaOrtak';

type Props = {
  istek: ArastirmaIstegi | null;
  odak: ArastirmaOdagi[];
  not: string;
  onOdak: (o: ArastirmaOdagi) => void;
  onNot: (n: string) => void;
  /** "Tekrar dene" (hata hâli); başlat/yenile başlıktaki düğmede. */
  onTekrar: () => void;
  mesgul: boolean;
  hata: boolean;
  /** Başlat yeni istek açmadı (ilde açık ya da bugün biten araştırma vardı); odak eklenmedi. */
  mevcut?: boolean;
  /** #1574 B3b (#1592): bu ay 10 il araştırıldı; yeni il gelecek ay. */
  tavan?: boolean;
};

/** Adım dairesi: biten ✓ #E6F4EA/#137333, şu anki #FF7A1A + #0E1430 numara (Ürün #1581 kontrast), sıradaki #F1F3F6/#5B6178. */
const DAIRE: Record<AdimHali, { zemin: string; metin: string }> = {
  bitti: yCalisma.rozet.yesil,
  simdi: { zemin: yCalisma.vurgu, metin: yCalisma.metin },
  sirada: { zemin: yCalisma.notr, metin: yCalisma.ikincil },
  hata: { zemin: yCalisma.rozet.turuncu.zemin, metin: yCalisma.rozet.turuncu.metin },
};

/**
 * #1574 B3a (kanvas UX önerileri r56 `BO_v53_Arastirma`, not `nBO53`): İl çalışma alanı › Araştırma. Izgara 1.25fr / 1fr, 18 aralık.
 * Sol kart (14 köşe, 14/16 boşluk, 1 px #E4E7EE): 13 px 800 üst satır, 6 adım (26 px daire, 15 px 800 başlık, 13 px gri açıklama,
 * 10 px dikey boşluk, alt çizgi). Sağda üç kart: "Bu araştırma ne yapar" (14 px, 1.55), "Maliyet ve süre" (14 px, değerler kalın),
 * "Odak" (dört çip + 13 px gri not). Başlat / yenile başlıktaki düğmede (sayfa); istek açıkken odak kilitlidir.
 */
export function IlArastirma({ istek, odak, not, onOdak, onNot, onTekrar, mesgul, hata, mevcut, tavan }: Props) {
  const gorunum = arastirmaGorunumu(istek);
  const haller = adimHalleri(istek);
  const kilitli = gorunum.tur === 'bekliyor' || gorunum.tur === 'calisiyor';
  const kartBaslik = !istek
    ? ty('ilCalisma.arastirma.kartBaslik.yok')
    : istek.durum === 'istendi'
      ? ty('ilCalisma.arastirma.kartBaslik.istendi', { zaman: arastirmaZamani(istek.istendi_at) })
      : istek.durum === 'calisiyor'
        ? ty('ilCalisma.arastirma.kartBaslik.calisiyor', { zaman: arastirmaZamani(istek.baslandi_at ?? istek.istendi_at) })
        : ty(`ilCalisma.arastirma.kartBaslik.${istek.durum}`, { zaman: arastirmaZamani(istek.bitti_at ?? istek.istendi_at) });

  return (
    <View style={s.izgara}>
      <View style={[s.kart, s.sol]}>
        <Text style={s.kartEtiket}>{kartBaslik.toLocaleUpperCase('tr-TR')}</Text>
        {ARASTIRMA_ADIMLARI.map((a, i) => {
          const no = i + 1;
          const hal = haller[i];
          const baslik = ty(`ilCalisma.arastirma.adim.${a}.baslik`);
          const ilerleme = adimIlerlemesi(istek, no);
          const ek =
            ilerleme ? ty('ilCalisma.arastirma.ilerlemeEki', ilerleme)
            : a === 'adaylar' && hal === 'bitti' && istek?.aday_sayisi != null ? ty('ilCalisma.arastirma.adayEki', { n: istek.aday_sayisi })
            : '';
          return (
            <View
              key={a}
              style={s.adim}
              accessible
              accessibilityLabel={`${ty(`ilCalisma.arastirma.adimErisim.${hal}`, { no, baslik })}${ek}`}>
              <View style={[s.daire, { backgroundColor: DAIRE[hal].zemin }]}>
                <Text style={[s.daireMetin, { color: DAIRE[hal].metin }]}>{hal === 'bitti' ? '✓' : String(no)}</Text>
              </View>
              <View style={s.adimMetin}>
                <Text style={s.adimBaslik}>{baslik}</Text>
                <Text style={s.adimAciklama}>
                  {ty(`ilCalisma.arastirma.adim.${a}.aciklama`)}
                  {ek}
                </Text>
              </View>
            </View>
          );
        })}
        {gorunum.tur === 'bekliyor' ? <Text style={s.not}>{ty('ilCalisma.arastirma.bekliyor')}</Text> : null}
        {gorunum.tur === 'bugun' ? <Text style={s.not}>{ty('ilCalisma.arastirma.bugun')}</Text> : null}
        {gorunum.tur === 'hata' ? (
          <View style={s.hataSatir}>
            <Text style={s.hata} accessibilityRole="alert">
              {ty(`ilCalisma.arastirma.hata.${gorunum.kod}`)}
            </Text>
            <IlDugme baslik={ty('ilCalisma.arastirma.tekrar')} yukleniyor={mesgul} onPress={onTekrar} />
          </View>
        ) : null}
        {hata ? (
          <Text style={s.hata} accessibilityRole="alert">
            {ty(tavan ? 'ilCalisma.arastirma.tavan' : 'ilCalisma.arastirma.baslatilamadi')}
          </Text>
        ) : null}
        {mevcut ? <Text style={s.not}>{ty('ilCalisma.arastirma.mevcut')}</Text> : null}
      </View>
      <View style={s.sag}>
        <View style={s.kart}>
          <Text style={s.kartEtiket}>{ty('ilCalisma.arastirma.neYapar.baslik').toLocaleUpperCase('tr-TR')}</Text>
          <Text style={s.govde}>
            {ty('ilCalisma.arastirma.neYapar.on')}
            <Text style={s.kalin}>{ty('ilCalisma.arastirma.neYapar.kalin')}</Text>
            {ty('ilCalisma.arastirma.neYapar.son')}
          </Text>
        </View>
        <View style={s.kart}>
          <Text style={s.kartEtiket}>{ty('ilCalisma.arastirma.maliyet.baslik').toLocaleUpperCase('tr-TR')}</Text>
          <View style={s.maliyet}>
            {(['kimlik', 'konum', 'ai', 'sure'] as const).map((k) => (
              <View key={k} style={s.maliyetSatir}>
                <Text style={[s.govdeSatir, s.maliyetAd]}>{ty(`ilCalisma.arastirma.maliyet.${k}`)}</Text>
                <Text style={[s.govdeSatir, s.kalin]}>{ty(`ilCalisma.arastirma.maliyet.${k}Tutar`)}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={s.kart}>
          <Text style={s.kartEtiket}>{ty('ilCalisma.arastirma.odak.baslik').toLocaleUpperCase('tr-TR')}</Text>
          {kilitli && istek ? (
            <>
              {/* İstek açıkken dört çip de durur (kanvas), seçilenler seçili görünümde; basılmaz. */}
              <View style={s.cipler} accessibilityLabel={ty('ilCalisma.arastirma.odak.kilitli')}>
                {ARASTIRMA_ODAKLARI.map((o) => {
                  const secili = istek.odak.includes(o);
                  return (
                    <View key={o} style={[s.cip, { backgroundColor: secili ? yCalisma.metin : yCalisma.notr }]} accessibilityState={{ selected: secili }}>
                      <Text numberOfLines={1} style={[s.cipMetin, { color: secili ? '#FFFFFF' : yCalisma.metin }]}>
                        {ty(`ilCalisma.arastirma.odak.${o}`)}
                      </Text>
                    </View>
                  );
                })}
              </View>
              <Text style={s.not}>{istek.odak_notu ? ty('ilCalisma.arastirma.odak.yazilanNot', { not: istek.odak_notu }) : ty('ilCalisma.arastirma.odak.not')}</Text>
            </>
          ) : (
            <>
              <View style={s.cipler}>
                {ARASTIRMA_ODAKLARI.map((o) => (
                  <SuzgecCipi key={o} etiket={ty(`ilCalisma.arastirma.odak.${o}`)} secili={odak.includes(o)} onPress={() => onOdak(o)} />
                ))}
              </View>
              <Text style={s.not}>{ty('ilCalisma.arastirma.odak.not')}</Text>
              <MetinKutusu
                value={not}
                onChangeText={onNot}
                maxLength={ODAK_NOTU_EN_COK}
                multiline
                placeholder={ty('ilCalisma.arastirma.odak.notYerTutucu')}
                accessibilityLabel={ty('ilCalisma.arastirma.odak.notErisim')}
                style={s.notKutusu}
              />
            </>
          )}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  izgara: { flexDirection: 'row', alignItems: 'flex-start', gap: 18 },
  sol: { flex: 1.25, minWidth: 0 },
  sag: { flex: 1, minWidth: 0, gap: 14 },
  kart: { borderWidth: 1, borderColor: yCalisma.cizgi, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16 },
  kartEtiket: { fontFamily: yazi.ekstra, fontSize: 13, letterSpacing: 0.4, color: yCalisma.ikincil, marginBottom: 10 },
  adim: { flexDirection: 'row', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: yCalisma.cizgi },
  daire: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  daireMetin: { fontFamily: yazi.ekstra, fontSize: 13 },
  adimMetin: { flex: 1, minWidth: 0 },
  adimBaslik: { fontFamily: yazi.ekstra, fontSize: 15, color: yCalisma.metin },
  adimAciklama: { fontFamily: yazi.normal, fontSize: 13, color: yCalisma.ikincil, marginTop: 2 },
  govde: { fontFamily: yazi.normal, fontSize: 14, lineHeight: 21.7, color: yCalisma.metin },
  govdeSatir: { fontFamily: yazi.normal, fontSize: 14, color: yCalisma.metin },
  kalin: { fontFamily: yazi.ekstra },
  maliyet: { gap: 6 },
  maliyetSatir: { flexDirection: 'row', gap: 12 },
  cip: { height: 24, paddingHorizontal: 9, borderRadius: 12, justifyContent: 'center' },
  cipMetin: { fontFamily: yazi.ekstra, fontSize: 12 },
  maliyetAd: { flex: 1 },
  cipler: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  not: { fontFamily: yazi.normal, fontSize: 13, color: yCalisma.ikincil, marginTop: 8 },
  notKutusu: { marginTop: 8, minHeight: 64 },
  hataSatir: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 10 },
  hata: { fontFamily: yazi.kalin, fontSize: 13, color: yRenk.hata },
});
