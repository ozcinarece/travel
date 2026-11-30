// #737 KK12–KK14 (UX önerileri kanvası `Yol_v15_Taslak`): "Arabayla devam et" → "Yolu harcamaya ekleyelim mi?". Üstte büyük
// kişi başı, altında "Araba · gidiş-dönüş toplam ~X ₺ · N kişiye bölünür"; "Arabada kimler var?" (isimli yüzler, çoklu seçim,
// varsayılan herkes), "Kim sürüyor?" (tek seçim, varsayılan arabaya oy verenlerden ilki), yakıt ve köprü/otoyol satırları;
// "Taslağı ekle" → harcama_taslak_ekle (ödeyen = sürücü, arabadakilere eşit). Tutar yalnız arabadakilere bölünür.
// #790 KK1–KK2: sayfa "Nasıl gidelim?" stepper'ındaki sayıyla açılır (`kisi`): ilk N üye seçili, önce arabaya oy verenler.
// Sürücü listesinin açılır hali kanvasta yok (tasarım bekliyor): "Mert ›"e dokununca arabadakiler aynı satır biçimiyle dizilir.
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { TuruncuDugme } from '@/components/gezi/SeyahatV7';
import { AltPencere } from '@/components/ui/AltPencere';
import { Ikon } from '@/components/ui/Ikon';
import { taslakHesabi, taslakVarsayilanSecili, varsayilanSurucu, yaklasik, type Yon, type YolKarti } from '@/features/yol/hesap';
import { t } from '@/i18n';
import { renk, yazi, yolV15 } from '@/theme';

import type { YuzRengi } from './YolParcalari';

export type TaslakKisisi = { id: string; ad: string; r: YuzRengi };

type Props = {
  acik: boolean;
  onKapat: () => void;
  araba: YolKarti | null;
  yon: Yon;
  kisiler: TaslakKisisi[];
  benId: string | null;
  /** Arabaya oy verenler (oy sırasıyla). */
  arabaVerenler: string[];
  /** #790: "Nasıl gidelim?" stepper'ındaki kişi sayısı; kartın kişi başı da buna göre. */
  kisi: number;
  mesgul: boolean;
  pasif?: boolean;
  onEkle: (g: { tl_kurus: number; odeyen: string; kisiler: string[] }) => void;
};

export function TaslakSayfasi({ acik, onKapat, araba, yon, kisiler, benId, arabaVerenler, kisi, mesgul, pasif, onEkle }: Props) {
  const herkes = useMemo(() => kisiler.map((k) => k.id), [kisiler]);
  // KK13 varsayılanları: stepper'daki kadar kişi arabada (#790), sürücü arabaya oy verenlerden ilki. Sayfa her açılışta yeniden
  // kurulur (çağıran `key`).
  const [ilkSecim] = useState(() => taslakVarsayilanSecili(herkes, arabaVerenler, kisi, benId));
  const [secili, setSecili] = useState<string[]>(ilkSecim);
  const [surucu, setSurucu] = useState<string | null>(() => varsayilanSurucu(arabaVerenler, ilkSecim));
  const [surucuListesi, setSurucuListesi] = useState(false);
  const arabadakiler = herkes.filter((id) => secili.includes(id));
  const gecerliSurucu = surucu && arabadakiler.includes(surucu) ? surucu : varsayilanSurucu(arabaVerenler, arabadakiler);
  const hesap = araba ? taslakHesabi(araba, arabadakiler.length) : null;
  const adi = (id: string | null) => (id === benId ? t('yol.taslak.sen') : (kisiler.find((k) => k.id === id)?.ad ?? ''));

  const degistir = (id: string) => setSecili((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const ekle = () => {
    if (!hesap || !gecerliSurucu || arabadakiler.length === 0 || hesap.toplamKurus <= 0) return;
    onEkle({ tl_kurus: hesap.toplamKurus, odeyen: gecerliSurucu, kisiler: arabadakiler });
  };

  return (
    <AltPencere acik={acik} onKapat={onKapat} kapatEtiketi={t('yol.taslak.kapat')} kaydirilir gorunus="durak" kilitli={mesgul}>
      <Text accessibilityRole="header" style={s.baslik}>
        {t('yol.taslak.baslik')}
      </Text>
      <Text style={s.alt}>{gecerliSurucu === benId ? t('yol.taslak.altSen') : t('yol.taslak.alt', { ad: adi(gecerliSurucu) })}</Text>
      <View style={s.tutarSatiri}>
        <Text style={s.tutar}>{hesap ? yaklasik(hesap.kisiBasiKurus) : '—'}</Text>
        <Text style={s.kisiBasi}>{t('yol.taslak.kisiBasi')}</Text>
      </View>
      {hesap ? (
        <Text style={s.ozet}>
          {t('yol.taslak.ozet', {
            yon: yon === 'gidisDonus' ? t('yol.taslak.yonGidisDonus') : t('yol.taslak.yonTekYon'),
            toplam: yaklasik(hesap.toplamKurus),
            n: arabadakiler.length,
          })}
        </Text>
      ) : null}

      <Text style={s.bolum}>{t('yol.taslak.kimlerVar')}</Text>
      <View style={s.yuzler}>
        {kisiler.map((k) => {
          const var_ = secili.includes(k.id);
          return (
            <Pressable key={k.id} accessibilityRole="checkbox" accessibilityState={{ checked: var_ }} accessibilityLabel={adi(k.id)} onPress={() => degistir(k.id)} style={s.yuzKap}>
              <View style={[s.halka, var_ && s.halkaSecili]}>
                <View style={[s.yuz, { backgroundColor: k.r.zemin }]}>
                  <Text style={[s.yuzHarf, { color: k.r.harf }]}>{k.ad.trim().charAt(0).toLocaleUpperCase('tr') || '?'}</Text>
                  {var_ ? (
                    <View style={s.rozet}>
                      <Ikon ad="tik" boyut={9} renk={renk.metin} kalinlik={3.5} />
                    </View>
                  ) : null}
                </View>
              </View>
              <Text style={[s.yuzAd, !var_ && { color: yolV15.ikincil }]} numberOfLines={1}>
                {adi(k.id)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable accessibilityRole="button" accessibilityHint={t('yol.taslak.surucuSec')} onPress={() => setSurucuListesi((x) => !x)} style={s.surucuSatiri}>
        <Text style={s.bolumKisa}>{t('yol.taslak.kimSuruyor')}</Text>
        <Text style={s.surucu}>{gecerliSurucu ? t('yol.taslak.surucu', { ad: adi(gecerliSurucu) }) : '—'}</Text>
      </Pressable>
      {surucuListesi ? (
        <View>
          {arabadakiler.map((id) => (
            <Pressable
              key={id}
              accessibilityRole="radio"
              accessibilityState={{ selected: id === gecerliSurucu }}
              onPress={() => {
                setSurucu(id);
                setSurucuListesi(false);
              }}
              style={s.satir}>
              <Text style={s.satirMetin}>{adi(id)}</Text>
              {id === gecerliSurucu ? <Ikon ad="tik" boyut={16} renk={renk.ana} kalinlik={2.4} /> : null}
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={s.satirlar}>
        <View style={s.satir}>
          <Text style={s.satirMetin}>{t('yol.taslak.yakit')}</Text>
          <Text style={s.satirDeger}>{araba?.yakitKurus != null ? yaklasik(araba.yakitKurus) : '—'}</Text>
        </View>
        <View style={s.satir}>
          <Text style={s.satirMetin}>{t('yol.taslak.kopru')}</Text>
          <Text style={s.satirDeger}>{araba?.kopruKurus != null ? yaklasik(araba.kopruKurus) : t('yol.taslak.kopruHaric')}</Text>
        </View>
      </View>
      <View style={{ paddingTop: 14 }}>
        <TuruncuDugme metin={t('yol.taslak.ekle')} onPress={ekle} mesgul={mesgul} pasif={pasif || !hesap || arabadakiler.length === 0 || !gecerliSurucu} />
      </View>
    </AltPencere>
  );
}

const s = StyleSheet.create({
  baslik: { fontFamily: yazi.ekstra, fontSize: 20, color: renk.metin },
  alt: { fontFamily: yazi.normal, fontSize: 14, color: yolV15.ikincil, paddingTop: 4 },
  tutarSatiri: { flexDirection: 'row', alignItems: 'baseline', gap: 6, paddingTop: 16 },
  tutar: { fontFamily: yazi.ekstra, fontSize: 34, letterSpacing: -0.68, color: renk.metin },
  kisiBasi: { fontFamily: yazi.kalin, fontSize: 15, color: yolV15.ikincil },
  ozet: { fontFamily: yazi.normal, fontSize: 13, color: yolV15.ikincil },
  bolum: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.metin, paddingTop: 18, paddingBottom: 10 },
  bolumKisa: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.metin },
  yuzler: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  yuzKap: { width: 56, alignItems: 'center', gap: 6 },
  // Kanvas: 40 pt yüz, 2,5 pt beyaz ara, 2 pt Mandalina halka (box-shadow 0 0 0 2.5 #fff, 0 0 0 4.5 #FF7A1A).
  halka: { width: 49, height: 49, borderRadius: 24.5, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', margin: -4.5 },
  halkaSecili: { borderColor: renk.vurgu },
  yuz: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  yuzHarf: { fontFamily: yazi.ekstra, fontSize: 14 },
  rozet: { position: 'absolute', right: -2, bottom: -2, width: 16, height: 16, borderRadius: 8, backgroundColor: renk.vurgu, borderWidth: 2, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  yuzAd: { fontFamily: yazi.kalin, fontSize: 12, color: renk.metin },
  surucuSatiri: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 14, paddingBottom: 4, minHeight: 44 },
  surucu: { fontFamily: yazi.kalin, fontSize: 15, color: renk.ana },
  satirlar: { paddingTop: 6 },
  satir: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: yolV15.cizgi },
  satirMetin: { fontFamily: yazi.normal, fontSize: 15, color: renk.metin },
  satirDeger: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
});
