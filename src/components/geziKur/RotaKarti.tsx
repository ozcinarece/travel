// #574 KK4 (UX önerileri kanvası `Kur_v11_Acilis` · `Kur_v11_Sehir`): rota kartları. #1575 (Kur v52) sonrası yalnız arkadaş
// rotası kartı kaldı; hazır rota kartı (`RotaKarti`) ve kapak geçişi kullanılmıyordu, silindi.
// - Arkadaş rotası: 200 pt, 130 pt kapak (köşe 14), 26 pt yüz, "Mardin, 3 gün" 14/700 ve "Ayşe'nin rotası" 12 #5B6178.
// Kapaksız kartta kanvastaki yer tutucu (`SeyahatKapagi`). Google fotoğrafı yok.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SeyahatKapagi } from '@/components/seyahatler/SeyahatKapagi';
import { Avatar } from '@/components/ui/Avatar';
import type { ArkadasPaylasimi } from '@/features/arkadaslar/sorgular';
import type { KapakAtfi as Atif } from '@/features/icerik/kapakAtfi';
import type { Kapak as SehirKapakFoto } from '@/features/icerik/sehirKapaklari';
import { ilkAd } from '@/features/paylasim/baslik';
import { kisiRengi } from '@/features/seyahatler/gezilerim';
import { t } from '@/i18n';
import { ilgiEkli } from '@/lib/ek';
import { yazi } from '@/theme';

/** Kanvastaki renkler (`Kur_v11_*`). */
export const kurRenk = {
  metin: '#0E1430',
  ikincil: '#5B6178',
  lacivert: '#152A6B',
  turuncu: '#FF7A1A',
  cizgi: '#E4E7EE',
  acikMavi: '#C9D2F2',
  beyaz: '#FFFFFF',
  /** #1058 (`Kur_v39_Nereye`): Nereye listesinde vurgulu (ilk) satırın zemini. */
  seciliSatir: '#EEF3FF',
  /** #1058: Nereye satırının konum ikonu kutusu (vurgulu satırda beyaz). */
  kutuZemin: '#F6F7FA',
} as const;

/** Kanvas: arkadaş yüzlerinin zemini ve harfi sırayla (A #152A6B/beyaz, M #C9D2F2/#152A6B, D #E3F4EC/#0E7A52). */
export const YUZLER: readonly (readonly [string, string])[] = [
  [kurRenk.lacivert, kurRenk.beyaz],
  [kurRenk.acikMavi, kurRenk.lacivert],
  ['#E3F4EC', '#0E7A52'],
];

/**
 * #614 madde 4: bir kişinin yüz rengi (zemin, harf) kimliğinden türetilir; rota kartındaki yüz ile "Kimlerle?" yuvarlağı aynı
 * kişiye aynı rengi verir (sıradan bağımsız). Karma Gezilerim'deki `kisiRengi` (#692); renkler kanvastaki üçlü (`YUZLER`).
 */
export function kisiYuzu(kimlik: string): readonly [string, string] {
  return kisiRengi(kimlik, YUZLER);
}

export type Kapak = { uri: string | null; atif: Atif | null };

const ARKADAS_KART = 200;
const ARKADAS_KAPAK = 130;

/** "Ayşe'nin rotası"; ad yoksa ya da ek konamazsa yalnız şehir/gün satırı kalır (null). */
export function arkadasRotasiMetni(p: Pick<ArkadasPaylasimi, 'paylasan_ad'>): string | null {
  const ad = ilkAd(p.paylasan_ad);
  const ekli = ad ? ilgiEkli(ad) : null;
  return ekli ? t('geziKur.arkadasAlt', { ad: ekli }) : null;
}

export function ArkadasRotaKarti({ p, kapak, onSec }: { p: ArkadasPaylasimi; /** #895: şehrin BO kapağı. */ kapak?: SehirKapakFoto | null; onSec: () => void }) {
  const ad = ilkAd(p.paylasan_ad) ?? t('seyahatV7.adsiz');
  const baslik = t('geziKur.arkadasBaslik', { sehir: p.sehir, n: p.gun_sayisi });
  const alt = arkadasRotasiMetni(p);
  const [zemin, harf] = kisiYuzu(p.paylasan);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[baslik, alt].filter(Boolean).join(', ')}
      onPress={onSec}
      style={({ pressed }) => [s.arkadasKart, pressed && { opacity: 0.9 }]}
      testID={`arkadas-rotasi-${p.id}`}
    >
      <SeyahatKapagi kimlik={p.id} yukseklik={ARKADAS_KAPAK} kose={14} kapak={kapak} />
      <View style={s.arkadasSatir}>
        <Avatar ad={ad} url={p.foto} boyut={26} arkaPlan={zemin} harfRengi={harf} yuvarlak harfBoyutu={11} />
        <View style={{ flex: 1 }}>
          <Text style={s.arkadasBaslik} numberOfLines={1}>
            {baslik}
          </Text>
          {alt ? (
            <Text style={s.arkadasAlt} numberOfLines={1}>
              {alt}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  arkadasKart: { width: ARKADAS_KART, gap: 8 },
  arkadasSatir: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  arkadasBaslik: { fontFamily: yazi.kalin, fontSize: 14, color: kurRenk.metin },
  arkadasAlt: { fontFamily: yazi.normal, fontSize: 12, color: kurRenk.ikincil },
});
