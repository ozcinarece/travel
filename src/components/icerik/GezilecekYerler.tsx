// #401 KK6 (Marka kimliği kanvası, `Ekran07cIlOnerileri` D): Şehir rehberi › Gezilecek yerler. Şehir rehberindeki
// "{il}'de gezilecek N yer · Listeyi gör" satırı açar. Üstte 44 px geri, 28 px başlık "{il}'de gezilecek yerler" ve "N yer";
// altında sabit kategori sekmeleri (Hepsi + dolu kategoriler); liste il listesinin ortak gövdesi (`IlYerListesi`): sıra her
// zaman `sira`, satırda "Kategori · İlçe · N km" ve neden, + / ✓; en altta kapalı "Yakındaki diğer yerler" (kapalıyken 0 istek).
// + seyahatin listesine ekler; ✓ çıkarma 5 sn "Geri al" bandıyla (#387, şehir rehberiyle aynı). Satıra dokunma mekan paneli.
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { GeriAlBandi } from '@/components/listem/GeriAlBandi';
import { MekanPaneli } from '@/components/mekan/MekanPaneli';
import { useGuneYerlestir } from '@/components/yerler/useGuneYerlestir';
import { IlYerListesi } from '@/components/ortak/IlYerListesi';
import { KategoriSekmeleri } from '@/components/ortak/KategoriSekmeleri';
import { doluKategoriler, ilBulunma, mekanHafifi, type IlSekmesi, type IlYeri } from '@/features/icerik/ilOnerileri';
import { useGeriAlinabilirSil } from '@/features/mekanlar/geriAlinabilirSil';
import { useMekanEkle, useMekanGuncelle, useMekanlar } from '@/features/mekanlar/sorgular';
import type { OnerilenMekan } from '@/features/sihirbaz/onerilenler';
import { t } from '@/i18n';
import { konumu, yolTarifiHedefi } from '@/lib/konum';
import { varsayilanDakika } from '@/lib/kategori';
import type { Seyahat } from '@/lib/tipler';
import { anaV5, minDokunma, renk, yazi } from '@/theme';

type Props = {
  seyahat: Seyahat;
  /** İlin adı (rehber şehri ya da seyahatin şehri). */
  il: string;
  yerler: IlYeri[];
  onGeri: () => void;
};

export function GezilecekYerler({ seyahat, il, yerler, onGeri }: Props) {
  const kenar = useSafeAreaInsets();
  const [sekme, setSekme] = useState<IlSekmesi>(null);
  const kategoriler = useMemo(() => doluKategoriler(yerler), [yerler]);

  const mekanlar = useMekanlar(seyahat.id);
  const ekle = useMekanEkle(seyahat.id);
  const guncelle = useMekanGuncelle(seyahat.id);
  // #387 inceleme 2: silme hatası bilgi bandında (3,5 sn), şehir rehberiyle aynı.
  const [bildirim, setBildirim] = useState<string | null>(null);
  useEffect(() => {
    if (!bildirim) return;
    const z = setTimeout(() => setBildirim(null), 3500);
    return () => clearTimeout(z);
  }, [bildirim]);
  const geriAlinabilir = useGeriAlinabilirSil(seyahat.id, () => setBildirim(t('listem.hata')));
  // #903 KK1: gün bağlamı yok — yeni eklenen yerden sonra "Hangi güne koyalım?".
  const yerlestir = useGuneYerlestir(seyahat.id, setBildirim);
  const cikanId = geriAlinabilir.bekleyen?.mekanId;
  const listedeki = (placeId: string) => mekanlar.data?.find((m) => m.place_id === placeId && m.id !== cikanId);
  const [mesgulId, setMesgulId] = useState<string | null>(null);
  const [panel, setPanel] = useState<OnerilenMekan | null>(null);
  const [panelSure, setPanelSure] = useState<Record<string, number>>({});
  const degistir = async (y: OnerilenMekan) => {
    const m = listedeki(y.place_id);
    if (m) {
      yerlestir.kapat();
      return geriAlinabilir.cikar(m, y.ad);
    }
    if (geriAlinabilir.bekleyen?.placeId === y.place_id) return geriAlinabilir.geriAl();
    setMesgulId(y.place_id);
    try {
      const eklenen = await ekle.mutateAsync({ place_id: y.place_id, primary_type: y.primary_type, lat: y.lat, lng: y.lng, default_minutes: panelSure[y.place_id] ?? y.dakika, kaynak: y.neden === 'rehber' ? 'rehber' : 'oneri' });
      if (eklenen?.yeni) yerlestir.goster(y);
    } catch {
      // #903: açık yerleştirme bildirimi kapanır; hata metni altında kaybolmasın.
      yerlestir.kapat();
      setBildirim(t('sihirbaz.onerilenler.ekleHata'));
    } finally {
      setMesgulId(null);
    }
  };

  const panelMekani = panel ? listedeki(panel.place_id) : undefined;
  const panelDakika = panel ? (panelMekani?.default_minutes ?? panelSure[panel.place_id] ?? varsayilanDakika(panel.primary_type)) : 0;

  return (
    <View style={[s.ekran, { paddingTop: kenar.top + 8 }]}>
      <RehbereDonUst onGeri={onGeri} />
      <View style={s.baslikBlok}>
        <Text accessibilityRole="header" style={s.baslik}>
          {t('ilOneri.gezilecekBaslik', { il: ilBulunma(il) })}
        </Text>
        <Text style={s.sayi}>{t('ilOneri.yerSayisi', { n: yerler.length })}</Text>
      </View>
      <KategoriSekmeleri ipucuAnahtari="gezilecekYerler" kategoriler={kategoriler} secili={sekme} onSec={setSekme} />
      <IlYerListesi
        yerler={yerler}
        sekme={sekme}
        anahtar={seyahat.id}
        merkez={konumu(seyahat)}
        listede={(id) => !!listedeki(id)}
        mesgulId={mesgulId}
        onDegistir={degistir}
        onAc={setPanel}
        stil={{ flex: 1 }}
      />

      {panel ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <MekanPaneli
            placeId={panel.place_id}
            tz={seyahat.tz}
            hafif={mekanHafifi(panel)}
            dakika={panelDakika}
            onSure={(fark) => {
              const yeni = Math.min(480, Math.max(15, panelDakika + fark));
              if (panelMekani) guncelle.mutate({ id: panelMekani.id, default_minutes: yeni });
              else setPanelSure((x) => ({ ...x, [panel.place_id]: yeni }));
            }}
            baglam="kesfet"
            icinde={!!panelMekani}
            mesgul={mesgulId === panel.place_id}
            onCta={() => degistir(panel)}
            onYolTarifi={() =>
              Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${yolTarifiHedefi(panel, panel.ad)}&destination_place_id=${encodeURIComponent(panel.place_id)}&travelmode=walking`)
            }
            onKapat={() => setPanel(null)}
          />
        </View>
      ) : null}
      {geriAlinabilir.bekleyen ? (
        <GeriAlBandi metin={geriAlinabilir.bekleyen.metin} olay={geriAlinabilir.bekleyen} onGeriAl={geriAlinabilir.geriAl} alt={kenar.bottom + 16} />
      ) : yerlestir.acik ? (
        yerlestir.bildirim(kenar.bottom + 12)
      ) : bildirim ? (
        <GeriAlBandi metin={bildirim} alt={kenar.bottom + 16} />
      ) : null}
    </View>
  );
}

/** Üstteki "Şehir rehberine dön" oku (`Ekran07cIlOnerileri` D); #700: ekranın yükleme ve hata hallerinde de aynısı. */
export function RehbereDonUst({ onGeri }: { onGeri: () => void }) {
  return (
    <View style={s.ust}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('ilOneri.rehbereDon')} onPress={onGeri} style={({ pressed }) => [s.geri, pressed && { opacity: 0.7 }]}>
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={renk.metin} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M15 5l-7 7 7 7" />
        </Svg>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  ust: { height: minDokunma, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' },
  geri: { width: minDokunma, height: minDokunma, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  baslikBlok: { paddingTop: 4, paddingHorizontal: 16, paddingBottom: 8, gap: 4 },
  baslik: { fontFamily: yazi.ekstra, fontSize: 28, letterSpacing: -0.28, color: renk.metin },
  sayi: { fontFamily: yazi.normal, fontSize: 15, color: anaV5.ikincil },
});
