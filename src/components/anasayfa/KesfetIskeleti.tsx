// #1000 KK3 (UX önerileri kanvası r49 `Iskelet_v49_Kesfet`): Keşfet (Ana v9) yüklenirken veriye bağlı bölümlerin blok
// karşılığı. Logo, ♥, arama alanı ve alt menü gerçek haliyle ekranda kalır; buradakiler yalnız bloklar. "Yeni gezi oluştur"
// satırı #753'te kalktığından iskelette de yok (Ürün cevabı 5). Ölçüler kanvastan;
// kart ölçüleri gerçek kartla aynı sabitlerden (`v9.ts`), raf ölçüleri `RafV9` ile aynı.
import { StyleSheet, View } from 'react-native';

import { kartGenisligi, KART_ARALIK, KART_KOSE, KART_YUKSEKLIK } from '@/features/anasayfa/v9';
import { IskeletBlok, IskeletNabzi } from '@/ui/Iskelet';

/**
 * KK5 · #1000 Ürün cevabı 4: kart yerinin yüksekliği (214). Kanvasta kart ile arama alanı arası 18 pt (arama alanının kendi
 * üst boşluğu); iskelette sayfa noktalarının (16 pt) yeri tutulmaz. Birden çok kart gelince noktalar 16 pt ekler: içerik
 * iskeletten uzun olur, yukarıdaki öğeler oynamaz. Ekran beklemeyle açıldıysa içerik kart yeri de en az bu kadardır (hata
 * satırı kısa kalıp arama alanını yukarı çekmesin).
 */
export const KESFET_KART_YERI = KART_YUKSEKLIK;

/**
 * #1000 Ürün cevabı 1 (kural notu: "başlık blok"): arama alanındaki "Yeni bir gezi mi?" başlığının (#901) yerinde tek satırlık
 * blok. Gerçek başlık satırı boyunda: genişliği başlık yazısının genişliği (sarmalayan satır), yüksekliği yazı boyu (20), satırın
 * ortasında. Çağıran bunu görünmez gerçek başlığın satırına koyar; yer gerçek başlıkla birebir aynı kalır. Başlık açık lacivert
 * arama alanının (kart gibi bir kabın) içinde olduğundan rengi kart içindeki yazı yeri (`ic`, Çizgi; KK1): Buz zemin
 * (#EEF2FF) alanın kendi renginde (#EEF1FA) görünmez.
 */
export function KesfetBaslikIskeleti() {
  return (
    <IskeletNabzi style={s.baslikBlok} testID="kesfet-iskelet-baslik">
      <IskeletBlok ic tur="yazi" yukseklik={BASLIK_YAZI} />
    </IskeletNabzi>
  );
}

/** "Yeni bir gezi mi?" yazı boyu (#901 KK1: 20/800). */
const BASLIK_YAZI = 20;

/** Üst çubuktaki profil yuvarlağının yeri: 36 daire. */
export function KesfetProfilIskeleti() {
  return (
    <IskeletNabzi testID="kesfet-iskelet-profil">
      <IskeletBlok tur="daire" yukseklik={36} />
    </IskeletNabzi>
  );
}

/**
 * Kayan seyahat kartları: kart (390 pt ekranda 318×214, köşe 20) + sıradaki kartın ucu (60×214). Kartın içinde, alttan
 * 58'de ad 170×20, 36'da alt satır 104×12, 14'te iki 32 avatar yeri (2 pt beyaz kenar, birbirine 9 pt biner; alt
 * satıra ~10 pt binmeleri panodaki gibi, Ürün cevabı 5). Altında boşluk yok: arama alanı 18 pt aşağıda (sayfa noktalarının yeri tutulmaz).
 */
export function KesfetKartIskeleti({ ekran }: { ekran: number }) {
  return (
    <IskeletNabzi style={s.kartlar} testID="kesfet-iskelet-kartlar">
      <IskeletBlok genislik={kartGenisligi(ekran, 2)} yukseklik={KART_YUKSEKLIK} kose={KART_KOSE}>
        <IskeletBlok ic tur="yazi" genislik={170} yukseklik={20} style={[s.kartSol, { bottom: 58 }]} />
        <IskeletBlok ic tur="yazi" genislik={104} yukseklik={12} style={[s.kartSol, { bottom: 36 }]} />
        <View style={[s.kartSol, s.yuzler, { bottom: 14 }]}>
          <IskeletBlok ic kenar tur="daire" yukseklik={32} />
          <IskeletBlok ic kenar tur="daire" yukseklik={32} style={{ marginLeft: -9 }} />
        </View>
      </IskeletBlok>
      <IskeletBlok genislik={60} yukseklik={KART_YUKSEKLIK} kose={KART_KOSE} />
    </IskeletNabzi>
  );
}

/**
 * Raflar: "Arkadaşlarının rotaları" (başlık 190×16; iki kart: 200×130 köşe 14, 26 avatar, 88×12 ve 64×10 satır) ve bir BO
 * rafı (başlık 210×18; 150×186 köşe 16 kartlar, içinde alttan 12'de 100×16 alt yazı yeri). İlk raf aramanın altından 18,
 * ikincisi 14 (gerçek raflarla aynı).
 */
export function KesfetRafIskeleti() {
  return (
    <IskeletNabzi testID="kesfet-iskelet-raflar">
      <View style={[s.raf, { paddingTop: 18 }]}>
        <View style={[s.rafBaslik, { height: 24 }]}>
          <IskeletBlok tur="yazi" genislik={190} yukseklik={16} />
        </View>
        <View style={[s.satir, { gap: 12 }]}>
          {[0, 1].map((i) => (
            <View key={i} style={s.arkadasKart}>
              <IskeletBlok genislik="100%" yukseklik={130} kose={14} />
              <View style={s.arkadasAlt}>
                <IskeletBlok tur="daire" yukseklik={26} />
                <View style={s.arkadasSatirlar}>
                  <IskeletBlok tur="yazi" genislik={88} yukseklik={12} />
                  <IskeletBlok tur="yazi" genislik={64} yukseklik={10} />
                </View>
              </View>
            </View>
          ))}
        </View>
      </View>
      <View style={[s.raf, { paddingTop: 14 }]}>
        <View style={[s.rafBaslik, { height: 26 }]}>
          <IskeletBlok tur="yazi" genislik={210} yukseklik={18} />
        </View>
        <View style={[s.satir, { gap: 10 }]}>
          {[0, 1, 2].map((i) => (
            <IskeletBlok key={i} genislik={150} yukseklik={186} kose={16}>
              <IskeletBlok ic tur="yazi" genislik={100} yukseklik={16} style={s.boAlt} />
            </IskeletBlok>
          ))}
        </View>
      </View>
    </IskeletNabzi>
  );
}

const s = StyleSheet.create({
  kartlar: { flexDirection: 'row', gap: KART_ARALIK, paddingHorizontal: 16, overflow: 'hidden' },
  kartSol: { position: 'absolute', left: 16 },
  baslikBlok: { position: 'absolute', left: 0, right: 0, top: '50%', marginTop: -BASLIK_YAZI / 2 },
  yuzler: { flexDirection: 'row' },
  raf: { gap: 12 },
  rafBaslik: { paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' },
  satir: { flexDirection: 'row', paddingHorizontal: 16, overflow: 'hidden' },
  arkadasKart: { width: 200, flexShrink: 0, gap: 8 },
  arkadasAlt: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  arkadasSatirlar: { gap: 6 },
  boAlt: { position: 'absolute', left: 12, bottom: 12 },
});
