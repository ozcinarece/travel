// #737 KK15: taslak harcamaya dokununca — sürücü (ödeyen) gerçek tutarı yazıp "Kesinleştir" der; ancak o zaman bakiyeye girer.
// Başkası düzenleyemez; yalnız sürücü ve ekleyen silebilir (kurallar sunucuda: harcamalar_taslak_guard, harcama_kesinlestir).
// Bu sayfanın kendi panosu kanvasta yok (tasarım bekliyor): mevcut alt sayfa, metin alanı ve düğmelerle kuruldu.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AltPencere } from '@/components/ui/AltPencere';
import { Buton } from '@/components/ui/Buton';
import { MetinAlani } from '@/components/ui/MetinAlani';
import { harcamaBasligi, type Kisiler } from '@/features/harcama/metin';
import { paraMetni, taslakYetkisi, tutarAyristir, tutarMetni, type Harcama } from '@/features/harcama/hesap';
import { useHarcamaSil } from '@/features/harcama/sorgular';
import { useTaslakKesinlestir } from '@/features/yol/sorgular';
import { t } from '@/i18n';
import { onayIste } from '@/lib/onay';
import { baslikStili, renk, yazi } from '@/theme';

type Props = {
  harcama: Harcama | null;
  seyahatId: string;
  benId: string | null;
  k: Kisiler;
  onKapat: () => void;
  onBildirim: (m: string) => void;
};

export function TaslakPenceresi(p: Props) {
  // Her taslak için tutar alanı o taslağın tahminiyle başlar (`key`).
  return <TaslakIcerik key={p.harcama?.id ?? 'yok'} {...p} />;
}

function TaslakIcerik({ harcama, seyahatId, benId, k, onKapat, onBildirim }: Props) {
  const [tutar, setTutar] = useState(() => (harcama ? tutarMetni(harcama.tl_kurus) : ''));
  const kesinlestir = useTaslakKesinlestir(seyahatId);
  const sil = useHarcamaSil(seyahatId);
  const yetki = harcama ? taslakYetkisi(harcama, benId) : { kesinlestirir: false, siler: false };
  const kurus = tutarAyristir(tutar);

  // #1496 KK1: kesinleştirme liste yeniden çekilene dek (en çok 3 sn) sürer; bu arada pencere kapanabilir (X, arka plan).
  // mutateAsync ile sonuç kapanmış pencerede de gelir: bildirim yine çıkar, onKapat yalnız pencere açıkken.
  const bagli = useRef(true);
  useEffect(
    () => () => {
      bagli.current = false;
    },
    [],
  );
  const kesinlestirBas = () => {
    if (!harcama || !kurus) return;
    kesinlestir.mutateAsync({ id: harcama.id, tl_kurus: kurus }).then(
      () => {
        if (bagli.current) onKapat();
        onBildirim(t('harcama.taslak.kesinlesti'));
      },
      () => onBildirim(t('harcama.taslak.kesinlesmedi')),
    );
  };
  const silBas = async () => {
    if (!harcama) return;
    const onay = await onayIste(t('harcama.form.silBaslik'), t('harcama.form.silMetin'), t('harcama.taslak.sil'), t('genel.vazgec'));
    if (!onay) return;
    sil.mutate(
      { id: harcama.id, fisYolu: null },
      {
        onSuccess: () => {
          onKapat();
          onBildirim(t('harcama.taslak.silindi'));
        },
        onError: () => onBildirim(t('harcama.taslak.silinemedi')),
      },
    );
  };

  return (
    <AltPencere acik={!!harcama} onKapat={onKapat} kapatEtiketi={t('harcama.taslak.kapat')} klavye gorunus="durak">
      {harcama ? (
        <View style={s.govde}>
          <Text accessibilityRole="header" style={s.baslik}>
            {harcamaBasligi(harcama)}
          </Text>
          <Text style={s.alt}>
            {t('harcama.taslak.etiket')} · {paraMetni(harcama.tl_kurus)}
          </Text>
          {yetki.kesinlestirir ? (
            <>
              <Text style={s.alt}>{t('harcama.taslak.alt', { tutar: paraMetni(harcama.tl_kurus) })}</Text>
              <MetinAlani
                etiket={t('harcama.taslak.tutar')}
                value={tutar}
                onChangeText={setTutar}
                keyboardType="decimal-pad"
                altMetin={tutar.trim() && !kurus ? t('harcama.taslak.tutarHatali') : undefined}
                altRenk={renk.uyari}
              />
              <Buton baslik={t('harcama.taslak.kesinlestir')} tur="vurgu" pasif={!kurus} yukleniyor={kesinlestir.isPending} onPress={kesinlestirBas} />
            </>
          ) : (
            <Text style={s.alt}>{t('harcama.taslak.surucuYazar', { ad: k.ad(harcama.odeyen_id) })}</Text>
          )}
          {yetki.siler ? <Buton baslik={t('harcama.taslak.sil')} tur="cerceveli" yukleniyor={sil.isPending} onPress={() => void silBas()} /> : null}
        </View>
      ) : null}
    </AltPencere>
  );
}

const s = StyleSheet.create({
  govde: { gap: 12 },
  baslik: { ...baslikStili(20), color: renk.metin },
  alt: { fontFamily: yazi.normal, fontSize: 14, color: renk.ikincil },
});
