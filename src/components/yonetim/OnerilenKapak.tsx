import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Foto } from '@/components/ui/Foto';
import type { KapakAtfi } from '@/features/icerik/kapakAtfi';
import { hicbiriOnayMetni, oneriAtfi, sonrakiOneri, type KapakHedefi, type KapakOnerisi } from '@/features/yonetim/kapakOneri';
import { kapakOnerileriniReddet, kapakOnerisiOnayla, useKapakOneriYenile, useKapakOnerileri } from '@/features/yonetim/kapakOneriSorgulari';
import { ty } from '@/features/yonetim/metin';
import { yazi } from '@/theme';

import { Hap } from './Hap';
import { KapakAtifSatiri } from './KapakAtifSatiri';
import { yRenk } from './tema';

type Props = {
  oneriler: KapakOnerisi[];
  /** Yol → imzalı önizleme adresi (özel `kapak-aday` kovası). */
  adresler: Record<string, string>;
  onOnayla: (o: KapakOnerisi) => Promise<void>;
  /** "Hiçbiri" (hedefin bekleyen bütün önerileri reddedilir; #891 KK2: toplu sayfada da). */
  ikincil: { baslik: string; onPress: () => Promise<void> | void; /** #944 KK2: ekran okuyucudaki bağlamlı ad. */ erisimEtiketi?: string };
  /** #891 KK2: toplu sayfada "Geç" (karar yok, sıradaki hedef); #933 KK3: Başkası'ndan sonra, Hiçbiri'den ayrı. */
  gec?: { baslik: string; onPress: () => void };
  /** #891 KK1: hedefin şimdiki kapağı; varsa önerinin yanında küçük "Şimdiki" görseli (toplu sayfa). */
  simdikiKapak?: string | null;
  /** Başlığın altındaki açıklama (ör. mevcut kapak uyarısı). */
  not?: string;
  /** "Başkasını göster" (tek sayfa) ya da "Başkası" (toplu sayfa, KK4). */
  baskasiBaslik?: string;
  /** #933 KK2: bir işlem (Onayla / Hiçbiri) sürerken true; kart kalkınca false. Toplu sayfa "Düzenlemeye git"i kilitler. */
  onMesgul?: (mesgul: boolean) => void;
  /** #1318: üst etiket (varsayılan "Önerilen kapak"; yer fotoğrafında "Önerilen fotoğraf"). */
  baslik?: string;
  /** #1318: önizlemenin ekran okuyucu adı (varsayılan "Önerilen kapak: {atıf}"). */
  onizlemeEtiketi?: (atif: string) => string;
  /** #1331 KK4: Onayla'nın ekran okuyucu adı (ör. "Abant Gölü için bu fotoğrafı onayla"); yoksa görünen ad. */
  onaylaErisimEtiketi?: string;
};

/**
 * #882 KK3 (KK4 de kullanır): "Önerilen kapak" — büyük önizleme, altında lisans ve atıf (editörün mevcut atıf satırı,
 * `KapakAtifSatiri`: "Foto: {yazar} · {lisans}" + kaynak sayfası), "1 / 3" sayaç ve düğmeler: Onayla (vurgu), Başkasını
 * göster, Geç; en sonda aralıklı kırmızı metin düğmesi Hiçbiri (#933 KK3). Görsel dil BO'nun mevcut parçalarından (IcerikFotolari satır kutusu, Hap, üst etiket); kanvasta
 * bu kartın çizimi yok (tasarım bekliyor).
 */
export function OnerilenKapak({
  oneriler,
  adresler,
  onOnayla,
  ikincil,
  gec,
  simdikiKapak,
  not,
  baskasiBaslik = ty('kapakOneri.baskasi'),
  onMesgul,
  baslik = ty('kapakOneri.baslik'),
  onizlemeEtiketi = (atif) => ty('kapakOneri.onizleme', { atif }),
  onaylaErisimEtiketi,
}: Props) {
  const [indeks, setIndeks] = useState(0);
  const [mesgul, setMesgul] = useState<'onay' | 'ikincil' | null>(null);
  // #933 KK2: meşguliyet dışarı bildirilir; kart kalkarken (sıradaki hedef) kilit açılır.
  const mesgulBildir = useRef(onMesgul);
  useEffect(() => {
    mesgulBildir.current = onMesgul;
  });
  useEffect(() => {
    mesgulBildir.current?.(!!mesgul);
  }, [mesgul]);
  useEffect(() => () => mesgulBildir.current?.(false), []);
  const [hata, setHata] = useState(false);
  // Önizlemenin yüklenme durumu adrese bağlı: adres değişince (başka öneri, toplu sayfada sıradaki hedef, yenilenen imza)
  // durum kendiliğinden "yükleniyor"a döner. Onayla yalnız görülen fotoğrafta açık.
  const [yukleme, setYukleme] = useState<{ uri: string; durum: 'tamam' | 'hata' } | null>(null);
  // #891: şimdiki kapak yüklenemezse öneri tarafındaki gibi "Önizleme yüklenemedi" (adrese bağlı).
  const [simdikiHata, setSimdikiHata] = useState<string | null>(null);
  if (!oneriler.length) return null;
  const o = oneriler[Math.min(indeks, oneriler.length - 1)];
  const uri = adresler[o.yol];
  const onizleme: 'yukleniyor' | 'tamam' | 'hata' = !uri ? 'hata' : yukleme?.uri === uri ? yukleme.durum : 'yukleniyor';
  const atif = oneriAtfi(o);
  const calistir = async (tur: 'onay' | 'ikincil', is: () => Promise<void> | void) => {
    setMesgul(tur);
    setHata(false);
    try {
      await is();
    } catch {
      setHata(true);
    } finally {
      setMesgul(null);
    }
  };

  return (
    <View style={s.kap} testID="onerilen-kapak">
      <View style={s.ust}>
        <Text style={s.etiket}>{baslik.toLocaleUpperCase('tr-TR')}</Text>
        {oneriler.length > 1 ? (
          <View>
            {/* #891 KK4: "1 / 3" görünür ama ekran okuyucudan gizli; okuyucu görünmez metni okur (web'de rolsüz Text'in aria-label'ı okunmaz). */}
            <Text style={s.etiket} {...GIZLI}>
              {ty('kapakOneri.sayac', { n: indeks + 1, toplam: oneriler.length })}
            </Text>
            <Text style={s.gorunmez}>{ty('kapakOneri.sayacEtiket', { n: indeks + 1, toplam: oneriler.length })}</Text>
          </View>
        ) : null}
      </View>
      <View style={s.gorseller}>
        <View style={s.onizleme}>
          {uri ? (
            <Foto
              key={uri}
              source={{ uri }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              accessibilityLabel={onizlemeEtiketi(o.atif)}
              onLoad={() => setYukleme({ uri, durum: 'tamam' })}
              onError={() => setYukleme({ uri, durum: 'hata' })}
            />
          ) : null}
          {onizleme === 'hata' ? (
            <View style={s.onizlemeHata}>
              <Text style={s.hata}>{ty('kapakOneri.onizlemeYuklenemedi')}</Text>
            </View>
          ) : null}
        </View>
        {simdikiKapak ? (
          <View style={s.simdiki}>
            {/* Görselin etiketi ("Şimdiki kapak") okunur; görünen üst etiket ikinci kez okunmasın. */}
            <Text style={s.etiket} {...GIZLI}>
              {ty('kapakOneri.toplu.simdiki').toLocaleUpperCase('tr-TR')}
            </Text>
            <View style={s.simdikiGorsel}>
              <Foto
                key={simdikiKapak}
                source={{ uri: simdikiKapak }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                accessibilityLabel={ty('kapakOneri.toplu.simdikiEtiket')}
                onLoad={() => setSimdikiHata(null)}
                onError={() => setSimdikiHata(simdikiKapak)}
              />
              {simdikiHata === simdikiKapak ? (
                <View style={s.onizlemeHata}>
                  <Text style={s.hata}>{ty('kapakOneri.onizlemeYuklenemedi')}</Text>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}
      </View>
      <KapakAtifSatiri atif={atif} />
      {not ? <Text style={s.not}>{not}</Text> : null}
      {hata ? <Text style={s.hata}>{ty('kapakOneri.islemHata')}</Text> : null}
      <View style={s.dugmeler} testID="onerilen-kapak-dugmeler">
        <View style={s.anaDugmeler}>
          {/* Bir işlem sürerken diğer düğmeler de basılmaz (çift onay ya da onay sırasında başka öneriye geçme olmasın). */}
          {/* Önizleme yüklenmeden (ya da yüklenemediyse) Onayla kapalı: görülmeyen fotoğraf kapak olmasın. */}
          <Hap tur="vurgu" baslik={ty('kapakOneri.onayla')} erisimEtiketi={onaylaErisimEtiketi} yukleniyor={mesgul === 'onay'} devreDisi={!!mesgul || onizleme !== 'tamam'} onPress={() => void calistir('onay', () => onOnayla(o))} />
          {oneriler.length > 1 ? <Hap baslik={baskasiBaslik} devreDisi={!!mesgul} onPress={() => setIndeks((i) => sonrakiOneri(i, oneriler.length))} /> : null}
          {gec ? <Hap baslik={gec.baslik} devreDisi={!!mesgul} onPress={gec.onPress} /> : null}
        </View>
        {/* #933 KK3: Hiçbiri (geri dönüşsüz ret) en sonda, 12 px aralıklı kırmızı metin düğmesi; Geç ile karışmasın. */}
        <Hap tur="tehlikeMetin" baslik={ikincil.baslik} erisimEtiketi={ikincil.erisimEtiketi} yukleniyor={mesgul === 'ikincil'} devreDisi={!!mesgul} onPress={() => void calistir('ikincil', ikincil.onPress)} />
      </View>
    </View>
  );
}

/**
 * #1331 KK1–KK2: kartın "onaylı" hali — aynı çerçeve, üst etiket ve önizleme (herkese açık kopya), "Foto: Yazar · Lisans"
 * satırı ve kaynak bağlantısı (`KapakAtifSatiri`); tek düğme: Kaldır (kırmızı metin düğmesi, Hiçbiri'nin deseni). Onayı
 * çağıran sorar. Yeni görsel yok.
 */
export function OnayliFoto({
  uri,
  atif,
  baslik,
  onizlemeEtiketi,
  kaldir,
}: {
  uri: string;
  atif: KapakAtfi | null;
  baslik: string;
  onizlemeEtiketi: string;
  kaldir: { baslik: string; erisimEtiketi?: string; onPress: () => Promise<void> | void };
}) {
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState(false);
  const [onizlemeHata, setOnizlemeHata] = useState<string | null>(null);
  return (
    <View style={s.kap} testID="onayli-foto">
      <View style={s.ust}>
        <Text style={s.etiket}>{baslik.toLocaleUpperCase('tr-TR')}</Text>
      </View>
      <View style={s.gorseller}>
        <View style={s.onizleme}>
          <Foto key={uri} source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={onizlemeEtiketi} onLoad={() => setOnizlemeHata(null)} onError={() => setOnizlemeHata(uri)} />
          {onizlemeHata === uri ? (
            <View style={s.onizlemeHata}>
              <Text style={s.hata}>{ty('kapakOneri.onizlemeYuklenemedi')}</Text>
            </View>
          ) : null}
        </View>
      </View>
      <KapakAtifSatiri atif={atif} />
      {hata ? <Text style={s.hata}>{ty('kapakOneri.islemHata')}</Text> : null}
      <View style={s.dugmeler}>
        <Hap
          tur="tehlikeMetin"
          baslik={kaldir.baslik}
          erisimEtiketi={kaldir.erisimEtiketi}
          yukleniyor={mesgul}
          devreDisi={mesgul}
          onPress={() =>
            void (async () => {
              setMesgul(true);
              setHata(false);
              try {
                await kaldir.onPress();
              } catch {
                setHata(true);
              } finally {
                setMesgul(false);
              }
            })()
          }
        />
      </View>
    </View>
  );
}

/**
 * KK3: gezi ve şehir düzenleme sayfasında (Fotoğraflar sekmesi, kapak satırının üstünde) hedefin bekleyen önerileri.
 * Öneri yoksa hiçbir şey çizilmez. Onaylanınca `onKapak` editörün taslağına yeni kapağı ve atfı yazar (otomatik kayıt eski
 * kapağı geri yazmasın diye).
 */
export function HedefinOnerilenKapagi({
  hedef,
  id,
  kapakVar,
  onKapak,
}: {
  hedef: KapakHedefi;
  id: string;
  /** #891 KK3 / #933 KK1: "Mevcut kapağın yerini alır." yalnız kapak varken. */
  kapakVar: boolean;
  onKapak: (k: { kapak_url: string; kapak_atif: KapakAtfi }) => void;
}) {
  const sorgu = useKapakOnerileri(hedef, id);
  const yenile = useKapakOneriYenile();
  const oneriler = sorgu.data?.oneriler ?? [];
  if (sorgu.isError) return <Text style={s.hata}>{ty('kapakOneri.yuklenemedi')}</Text>;
  if (!oneriler.length) return null;
  return (
    <OnerilenKapak
      key={oneriler.map((o) => o.id).join()}
      oneriler={oneriler}
      adresler={sorgu.data?.adresler ?? {}}
      // #933 KK1: "Mevcut kapağın yerini alır." toplu sayfayla aynı metin.
      not={kapakVar ? `${ty('kapakOneri.not')} ${ty('kapakOneri.mevcutKapak')}` : ty('kapakOneri.not')}
      onOnayla={async (o) => {
        onKapak(await kapakOnerisiOnayla(o));
        await yenile();
      }}
      ikincil={{
        baslik: ty('kapakOneri.hicbiri'),
        erisimEtiketi: ty('kapakOneri.hicbiriErisim'),
        onPress: async () => {
          if (!window.confirm(hicbiriOnayMetni(oneriler.length))) return;
          await kapakOnerileriniReddet(hedef, id);
          await yenile();
        },
      }}
    />
  );
}

/** Görünür ama ekran okuyucudan gizli (web: aria-hidden; iOS / Android karşılıkları). */
const GIZLI = { 'aria-hidden': true, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

const s = StyleSheet.create({
  kap: { gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: yRenk.ayrac },
  ust: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  etiket: { fontFamily: yazi.ekstra, fontSize: 11, color: yRenk.ikincil },
  // #891 KK1: önerinin yanında şimdiki kapak (dar ekranda alta iner).
  gorseller: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 10 },
  simdiki: { width: 140, gap: 4 },
  simdikiGorsel: { width: '100%', aspectRatio: 3 / 2, borderRadius: 10, overflow: 'hidden', backgroundColor: yRenk.yuzey },
  onizleme: { flexGrow: 1, flexBasis: 280, maxWidth: 560, aspectRatio: 3 / 2, borderRadius: 12, overflow: 'hidden', backgroundColor: yRenk.yuzey },
  onizlemeHata: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 12 },
  not: { fontFamily: yazi.normal, fontSize: 11.5, lineHeight: 16.7, color: yRenk.ikincil },
  hata: { fontFamily: yazi.yari, fontSize: 11.5, color: yRenk.hata },
  // #933 KK3: Onayla · Başkası · Geç kendi arasında 8 px; Hiçbiri gruptan 12 px ayrı (alt satıra inerse sola hizalı).
  // #944 KK3: "12 px" düğmelerin dokunma alanları arasıdır. Önceki düğmeden (Geç, Başkası ya da Onayla) "Hiçbiri" yazısına
  // görünen aralık ~21,5 px: `gap: 12` + Hiçbiri'nin saydam 1,5 px çerçevesi + 8 px yan dolgusu (`Hap` metinDugme). Kod bilerek böyle.
  dugmeler: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  anaDugmeler: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // Yalnız ekran okuyucu için: 1 px, taşan kısım kırpılır, saydam.
  gorunmez: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', color: 'transparent' },
});
