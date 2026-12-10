import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { KapakAtfi } from '@/features/icerik/kapakAtfi';
import { ty } from '@/features/yonetim/metin';
import {
  KopyaSilinemedi,
  onayliKopyaSil,
  useYerFotoAdaylari,
  useYerFotoOnaylilar,
  useYerFotoYenile,
  yerFotoAdaylariniReddet,
  yerFotoKaldir,
  yerFotoOnayla,
} from '@/features/yonetim/yerFotoSorgulari';
import { yazi } from '@/theme';

import { Hap } from '../Hap';
import { OnayliFoto, OnerilenKapak } from '../OnerilenKapak';
import { yIl, yRenk } from '../tema';

/**
 * #1318 KK3: BO › İl önerileri — fotoğraf adayı bekleyen her yer için bir kart: büyük önizleme, lisans ve yazar
 * (`KapakAtifSatiri`), Onayla · Başkasını göster · Hepsini reddet. Desen kapak önerisi kartının (`OnerilenKapak`) aynısı;
 * yeni görsel yok. Reddedilen dosyalar sonraki aday aramasında gelmez, yenileri gelir.
 * #1331: iki daraltılabilir bölüm. Adaylı yerler (varsayılan açık) ve "Onaylı fotoğraflar" (varsayılan kapalı; kartın onaylı
 * hali, tek düğme Kaldır). Veri gelene kadar "Yükleniyor…". İkisi de boşsa hiçbir şey çizilmez. Sorgu hatası bölüm başına.
 * #1337 incelemesi: Kaldır'da yer temizlenip herkese açık kopya silinemezse kart listeden düşer; hata bu yüzden kartta değil
 * bölüm düzeyinde, yenilemeden sonra da görünür kalır ("Yeniden dene" yalnız kova silmesini tekrarlar).
 */
export function YerFotoAdaylari({ il }: { il: string }) {
  const sorgu = useYerFotoAdaylari(il);
  const onayli = useYerFotoOnaylilar(il);
  const yenile = useYerFotoYenile();
  const [silinemeyen, setSilinemeyen] = useState<Silinemeyen[]>([]);
  const yerler = sorgu.data?.yerler ?? [];
  const onaylilar = onayli.data ?? [];
  if ((sorgu.isPending && !sorgu.isError) || (onayli.isPending && !onayli.isError)) return <Text style={s.not}>{ty('kapakOneri.toplu.yukleniyor')}</Text>;
  if (!yerler.length && !onaylilar.length && !silinemeyen.length && !sorgu.isError && !onayli.isError) return null;
  return (
    <View style={s.kap} testID="yer-foto-adaylari">
      {silinemeyen.map((k) => (
        <KopyaHatasi key={k.yol} kayit={k} onSilindi={() => setSilinemeyen((l) => l.filter((x) => x.yol !== k.yol))} />
      ))}
      {sorgu.isError && onayli.isError ? <Text style={s.hata}>{ty('yerFoto.yuklenemedi')}</Text> : null}
      {sorgu.isError && !onayli.isError ? <Text style={s.hata}>{ty('yerFoto.adaylarYuklenemedi')}</Text> : null}
      {yerler.length ? (
        <Bolum baslik={ty('yerFoto.baslik', { n: yerler.length })} acikBasla testID="yer-foto-bekleyen">
          <Text style={s.not}>{ty('yerFoto.not')}</Text>
          {yerler.map((y) => {
            const yollar = y.adaylar.map((a) => a.yol);
            return (
              <View key={y.oneri_id} style={s.yer}>
                <Text style={s.yerAdi} accessibilityRole="header" aria-level={3}>
                  {ty('yerFoto.yer', { sira: y.sira, ad: y.ad })}
                </Text>
                <OnerilenKapak
                  key={y.adaylar.map((a) => a.id).join()}
                  oneriler={y.adaylar}
                  adresler={sorgu.data?.adresler ?? {}}
                  baslik={ty('yerFoto.oneri')}
                  onizlemeEtiketi={(atif) => ty('yerFoto.onizleme', { ad: y.ad, atif })}
                  onaylaErisimEtiketi={ty('yerFoto.onaylaErisim', { ad: y.ad })}
                  onOnayla={async (a) => {
                    await yerFotoOnayla(a, y.oneri_id, yollar);
                    await yenile();
                  }}
                  ikincil={{
                    baslik: ty('yerFoto.hepsiniReddet'),
                    erisimEtiketi: ty('yerFoto.hepsiniReddetErisim', { ad: y.ad }),
                    onPress: async () => {
                      const soru =
                        y.adaylar.length === 1 ? ty('yerFoto.reddetOnayTek', { ad: y.ad }) : ty('yerFoto.reddetOnay', { n: y.adaylar.length, ad: y.ad });
                      if (!window.confirm(soru)) return;
                      await yerFotoAdaylariniReddet(y.oneri_id, yollar);
                      await yenile();
                    },
                  }}
                />
              </View>
            );
          })}
        </Bolum>
      ) : null}
      {onayli.isError && !sorgu.isError ? <Text style={s.hata}>{ty('yerFoto.onaylilarYuklenemedi')}</Text> : null}
      {onaylilar.length ? (
        <Bolum baslik={ty('yerFoto.onayliBaslik', { n: onaylilar.length })} testID="yer-foto-onayli">
          {onaylilar.map((o) => (
            <View key={o.oneri_id} style={s.yer}>
              <Text style={s.yerAdi} accessibilityRole="header" aria-level={3}>
                {ty('yerFoto.yer', { sira: o.sira, ad: o.ad })}
              </Text>
              <OnayliFoto
                uri={o.foto_url}
                atif={o.foto_atif}
                baslik={ty('yerFoto.onayli')}
                onizlemeEtiketi={ty('yerFoto.onayliOnizleme', { ad: o.ad, atif: atifMetni(o.foto_atif) })}
                kaldir={{
                  baslik: ty('yerFoto.kaldir'),
                  erisimEtiketi: ty('yerFoto.kaldirErisim', { ad: o.ad }),
                  onPress: async () => {
                    if (!window.confirm(ty('yerFoto.kaldirOnay', { ad: o.ad }))) return;
                    try {
                      await yerFotoKaldir(o.oneri_id);
                    } catch (e) {
                      // Yer fotoğrafsız kaldı, kart yenilemede düşecek: hata bölüm düzeyine taşınır. Diğer hatalar kartta.
                      if (!(e instanceof KopyaSilinemedi) && (e as Error | null)?.name !== 'KopyaSilinemedi') throw e;
                      const { yol } = e as KopyaSilinemedi;
                      setSilinemeyen((l) => (l.some((x) => x.yol === yol) ? l : [...l, { yol, ad: o.ad }]));
                    } finally {
                      await yenile();
                    }
                  },
                }}
              />
            </View>
          ))}
        </Bolum>
      ) : null}
    </View>
  );
}

type Silinemeyen = { yol: string; ad: string };

/** #1337: herkese açık kopyası silinemeyen yer için bölüm düzeyinde hata satırı + "Yeniden dene" (yalnız kova silmesi). */
function KopyaHatasi({ kayit, onSilindi }: { kayit: Silinemeyen; onSilindi: () => void }) {
  const [mesgul, setMesgul] = useState(false);
  return (
    <View style={s.kopyaHata} testID="yer-foto-kopya-hatasi">
      <Text style={s.hata} accessibilityRole="alert" accessibilityLiveRegion="polite">
        {ty('yerFoto.kopyaSilinemedi', { ad: kayit.ad })}
      </Text>
      <Hap
        baslik={ty('yerFoto.kopyaYeniden')}
        erisimEtiketi={ty('yerFoto.kopyaYenidenErisim', { ad: kayit.ad })}
        yukleniyor={mesgul}
        devreDisi={mesgul}
        onPress={() =>
          void (async () => {
            setMesgul(true);
            try {
              await onayliKopyaSil(kayit.yol);
              onSilindi();
            } catch {
              // Satır kalır; yeniden denenebilir.
            } finally {
              setMesgul(false);
            }
          })()
        }
      />
    </View>
  );
}

/** Önizlemenin ekran okuyucu adı için "Foto: Yazar · Lisans" (atıf satırıyla aynı metin). */
function atifMetni(a: KapakAtfi | null): string {
  if (!a) return '';
  return `${ty('kapakAtfi.atif', { yazar: a.yazar })}${a.lisans ? ty('kapakAtfi.lisans', { lisans: a.lisans }) : ''}`;
}

/** Daraltılabilir bölüm: başlık (düzey 2) bir düğme; ▾ açık, ▸ kapalı. */
function Bolum({ baslik, acikBasla = false, testID, children }: { baslik: string; acikBasla?: boolean; testID?: string; children: ReactNode }) {
  const [acik, setAcik] = useState(acikBasla);
  return (
    <View style={s.bolum} testID={testID}>
      <View accessibilityRole="header" aria-level={2}>
        <Pressable accessibilityRole="button" accessibilityLabel={baslik} accessibilityState={{ expanded: acik }} onPress={() => setAcik((a) => !a)} hitSlop={8} style={s.bolumBaslik}>
          <Text style={s.baslik}>{`${baslik} ${acik ? '▾' : '▸'}`}</Text>
        </Pressable>
      </View>
      {acik ? children : null}
    </View>
  );
}

const s = StyleSheet.create({
  kap: { gap: 16 },
  bolum: { gap: 12 },
  bolumBaslik: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  kopyaHata: { gap: 8, alignItems: 'flex-start' },
  baslik: { fontFamily: yazi.kalin, fontSize: 15, color: yIl.metin },
  not: { fontFamily: yazi.normal, fontSize: 13, color: yIl.ikincil },
  yer: { gap: 6 },
  yerAdi: { fontFamily: yazi.kalin, fontSize: 13, color: yIl.metin },
  hata: { fontFamily: yazi.kalin, fontSize: 13, color: yRenk.hata },
});
