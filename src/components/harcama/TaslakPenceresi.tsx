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
  // #1502 KK1: aynı karede iki basış (isPending henüz yansımadan) RPC'yi iki kez çağırmasın; HarcamaFormu'ndaki desen.
  const kesinlesiyor = useRef(false);
  // #1508 KK2: Sil onayı açıkken kesinleştirme başladı mı (sayaç) ve son kesinleştirme nasıl bitti.
  const kesinlesmeSayaci = useRef(0);
  const kesinlesmeSonucu = useRef<'suruyor' | 'basarili' | 'hata' | null>(null);
  /** #1508 KK2: kesinleştirme sürerken onaydaki Sil yok sayıldı; kesinleşme bildirimi bunu da söyler. */
  const silYokSayildi = useRef(false);
  // #1508 KK1: silme isteği sürerken (pasif henüz yansımadan aynı karede basılsa da) Kesinleştir çalışmaz.
  const siliniyor = useRef(false);
  const kesinlestirBas = () => {
    if (kesinlesiyor.current || siliniyor.current) return;
    if (!harcama || !kurus) return;
    kesinlesiyor.current = true;
    kesinlesmeSayaci.current += 1;
    kesinlesmeSonucu.current = 'suruyor';
    kesinlestir.mutateAsync({ id: harcama.id, tl_kurus: kurus }).then(
      () => {
        kesinlesiyor.current = false;
        kesinlesmeSonucu.current = 'basarili';
        const yokSayildi = silYokSayildi.current;
        silYokSayildi.current = false;
        if (bagli.current) onKapat();
        onBildirim(t(yokSayildi ? 'harcama.taslak.kesinlestiSilinmedi' : 'harcama.taslak.kesinlesti'));
      },
      () => {
        kesinlesiyor.current = false;
        kesinlesmeSonucu.current = 'hata';
        const yokSayildi = silYokSayildi.current;
        silYokSayildi.current = false;
        // #1508 KK2: onaylanan Sil de yok sayıldıysa tek bildirim ikisini birden söyler (silme burada başlatılmaz: KK1).
        onBildirim(t(yokSayildi ? 'harcama.taslak.kesinlesmediSilinmedi' : 'harcama.taslak.kesinlesmedi'));
      },
    );
  };
  const silBas = async () => {
    // #1502 KK2: Sil, Kesinleştir ile aynı karede basılırsa (pasif henüz yansımadan) ya da onay sürerken kesinleştirme başlarsa silinmez.
    // #1508 KK2: o durumda onaydaki Sil sessiz kalmaz; aşağıdaki bildirimler.
    if (!harcama || kesinlesiyor.current || siliniyor.current) return;
    const sayac = kesinlesmeSayaci.current;
    // #1515 KK3: onay başlığı da "taslak" der (HarcamaFormu'nun ortak "Harcama silinsin mi?" başlığı değil).
    // #1522 KK1: gövde de taslağa özel; taslak bakiyeye girmediği için ortak "Bakiyeler yeniden hesaplanır" burada yanlış.
    const onay = await onayIste(t('harcama.taslak.silBaslik'), t('harcama.taslak.silMetin'), t('harcama.taslak.sil'), t('genel.vazgec'));
    if (!onay) return;
    if (kesinlesmeSayaci.current !== sayac) {
      // #1508 KK2: onay açıkken kesinleştirme başladı; Sil sessizce kaybolmasın.
      // Sürüyorsa kesinleşme bildirimi "silinmedi" der (tek bildirim); kesinleştiyse onu şimdi söyle.
      // Onay cevaplanmadan hatayla bittiyse harcama hâlâ taslak ve kullanıcı hatayı görüp onayladı: silme aşağıda sürer.
      if (kesinlesmeSonucu.current === 'suruyor') {
        silYokSayildi.current = true;
        return;
      }
      if (kesinlesmeSonucu.current === 'basarili') {
        // "Harcama kesinleşti" zaten çıktı; bu yalnız Sil'in neden olmadığını söyler.
        onBildirim(t('harcama.taslak.kesinlestigiIcinSilinmedi'));
        return;
      }
    }
    // #1515 KK1: aynı karede iki Sil basışı (ikisi de onayı geçti) ikinci silmeyi başlatmasın. Kesinleştirme burada sürüyor
    // olamaz: başta kontrol edildi, onay sırasında başladıysa sayaç dalı yukarıda döndü ya da hatayla bitmişti.
    if (siliniyor.current) return;
    siliniyor.current = true;
    sil.mutate(
      { id: harcama.id, fisYolu: null },
      {
        onSuccess: () => {
          onKapat();
          onBildirim(t('harcama.taslak.silindi'));
        },
        onError: () => onBildirim(t('harcama.taslak.silinemedi')),
        onSettled: () => {
          siliniyor.current = false;
        },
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
              {/* #1508 KK1: silme sürerken Kesinleştir pasif. */}
              <Buton
                baslik={t('harcama.taslak.kesinlestir')}
                tur="vurgu"
                pasif={!kurus || sil.isPending}
                yukleniyor={kesinlestir.isPending}
                ipucu={sil.isPending ? t('harcama.taslak.kesinlestirPasif') : undefined}
                onPress={kesinlestirBas}
              />
            </>
          ) : (
            <Text style={s.alt}>{t('harcama.taslak.surucuYazar', { ad: k.ad(harcama.odeyen_id) })}</Text>
          )}
          {/* #1502 KK2: kesinleştirme sürerken Sil pasif (kesinleşmekte olan harcama silinmesin); #1508 KK3: gerekçesi ekran okuyucuya. */}
          {yetki.siler ? (
            <Buton
              baslik={t('harcama.taslak.sil')}
              tur="cerceveli"
              pasif={kesinlestir.isPending}
              yukleniyor={sil.isPending}
              ipucu={kesinlestir.isPending ? t('harcama.taslak.silPasif') : undefined}
              onPress={() => void silBas()}
            />
          ) : null}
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
