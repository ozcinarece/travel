// #1000 KK4 (UX önerileri kanvası r49 `Iskelet_v49_Gezilerim`): Gezilerim (v14) yüklenirken veriye bağlı bölümlerin blok
// karşılığı. "Gezilerim" başlığı, "+ Yeni gezi" ve alt menü gerçek haliyle kalır. Ölçüler kanvastan; kart ölçüleri
// `GezilerimV14` ile aynı (Şimdi 168/20, Yaklaşan 176/18, Geçmiş görseli 60/14). Ekranın içerik kenarı (16) çağıranda.
import { StyleSheet, View } from 'react-native';

import { IskeletBlok, IskeletNabzi } from '@/ui/Iskelet';

/** Bölüm başlığı (Yaklaşan, Geçmiş) yeri: üstten 22, alttan 10, 24 satırda 92×16. */
function BaslikIskeleti() {
  return (
    <View style={s.baslik}>
      <IskeletBlok tur="yazi" genislik={92} yukseklik={16} />
    </View>
  );
}

/** Kart üstündeki avatar yerleri: Çizgi, 2 pt beyaz kenar, 8 pt biner. */
function KartYuzleri({ adet, cap }: { adet: number; cap: number }) {
  return (
    <View style={s.yuzler}>
      {Array.from({ length: adet }, (_, i) => (
        <IskeletBlok key={i} ic kenar tur="daire" yukseklik={cap} style={i > 0 ? s.binme : null} />
      ))}
    </View>
  );
}

function YaklasanIskeleti() {
  return (
    <IskeletBlok genislik="auto" yukseklik={176} kose={18} style={s.yaklasan}>
      <IskeletBlok ic tur="yazi" genislik={90} yukseklik={14} style={[s.sol12, { bottom: 60 }]} />
      <IskeletBlok ic tur="yazi" genislik={70} yukseklik={10} style={[s.sol12, { bottom: 44 }]} />
      <View style={[s.sol12, { bottom: 12 }]}>
        <KartYuzleri adet={2} cap={24} />
      </View>
    </IskeletBlok>
  );
}

function GecmisIskeleti({ adGenislik }: { adGenislik: number }) {
  return (
    <View style={s.gecmis}>
      <IskeletBlok genislik={60} yukseklik={60} kose={14} />
      <View style={s.gecmisMetin}>
        <IskeletBlok tur="yazi" genislik={adGenislik} yukseklik={14} />
        <View style={s.gecmisAlt}>
          <View style={s.yuzler}>
            <IskeletBlok kenar tur="daire" yukseklik={22} />
            <IskeletBlok kenar tur="daire" yukseklik={22} style={s.binme} />
          </View>
          <IskeletBlok tur="yazi" genislik={80} yukseklik={10} />
        </View>
      </View>
    </View>
  );
}

/**
 * Şimdi kartı (168, köşe 20; alttan 48'de ad 150×18, 14'te üç 28 avatar yeri), Yaklaşan başlığı ve iki kart (176, köşe 18;
 * ad 90×14, alt satır 70×10, iki 24 avatar), Geçmiş başlığı ve iki satır (60×60 köşe 14; ad, iki 22 avatar, tarih 80×10).
 */
export function GezilerimIskeleti() {
  return (
    <IskeletNabzi testID="gezilerim-iskelet">
      <IskeletBlok genislik="auto" yukseklik={168} kose={20} style={s.simdi}>
        <IskeletBlok ic tur="yazi" genislik={150} yukseklik={18} style={[s.sol16, { bottom: 48 }]} />
        <View style={[s.sol16, { bottom: 14 }]}>
          <KartYuzleri adet={3} cap={28} />
        </View>
      </IskeletBlok>
      <BaslikIskeleti />
      <View style={s.izgara}>
        <YaklasanIskeleti />
        <YaklasanIskeleti />
      </View>
      <BaslikIskeleti />
      <GecmisIskeleti adGenislik={96} />
      <GecmisIskeleti adGenislik={72} />
    </IskeletNabzi>
  );
}

const s = StyleSheet.create({
  simdi: { marginTop: 14 },
  sol16: { position: 'absolute', left: 16 },
  sol12: { position: 'absolute', left: 12 },
  yuzler: { flexDirection: 'row' },
  binme: { marginLeft: -8 },
  baslik: { paddingTop: 22, paddingBottom: 10, height: 56, flexDirection: 'row', alignItems: 'center' },
  izgara: { flexDirection: 'row', gap: 10 },
  yaklasan: { flex: 1, flexShrink: 1 },
  gecmis: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  gecmisMetin: { flexGrow: 1, gap: 8 },
  gecmisAlt: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
