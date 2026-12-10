// #1285 KK14 (UX önerileri kanvası r52 `Harita_v40_Kategori`, "listede görseller"): harita listesi satırının solundaki kutu.
// 56 × 56 pt, köşe 10; sol altında (−4 / −4 taşar) 22 pt kategori rozeti — 2 pt beyaz kenar, 11 pt beyaz glif (2,4 çizgi).
// Rozet öneride kategori renginde, Google yerinde gri (#80868B). Fotoğraf yalnız #1318'de onaylanmış kendi fotoğrafımız
// (`il_oneriler.foto_url`, Commons, saklanır); Google fotoğrafı burada yok (KK15–KK16 ayrı iş, Google'a ek istek 0). Fotoğraf
// yoksa kutu kategori renginde (Google'da gri) düz zemin + beyaz kategori ikonu. Görsel dekoratiftir: satırın erişim etiketi
// adı ve alt satırı zaten okur; kutu ayrı bir ekran okuyucu öğesi değildir.
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Foto } from '@/components/ui/Foto';
import { V37_GLIFLER, type V37Glif } from '@/features/yerler/haritaV37';
import { renk } from '@/theme';

/** Kanvas ölçüleri (testlerde de okunur). */
export const LISTE_FOTO = { kutu: 56, kose: 10, rozet: 22, rozetKenar: 2, rozetTasma: -4, rozetGlif: 11, rozetCizgi: 2.4, duzGlif: 28, duzCizgi: 2.2 } as const;

type Props = {
  /** Satırın kimliği (testID'ler). */
  id: string;
  /** Onaylı kendi fotoğrafımız; null/boş → düz zemin. Google satırında hep null. */
  fotoUrl?: string | null;
  /** Kategori rengi (öneride v40 rengi; Google satırında gri). */
  zemin: string;
  glif: V37Glif;
  /** Bu ekranda eklenen öneri: rozet Mandalina + Gece tik (#964 "eklendi dairesi", pindeki gibi). */
  listede?: boolean;
  /** testID öneki: öneri `liste-foto`, Google `google-foto` (`satir-` / `diger-` sayımlarına karışmasın). */
  onek: string;
};

function Glif({ glif, boyut, cizgi }: { glif: V37Glif; boyut: number; cizgi: number }) {
  return (
    <Svg width={boyut} height={boyut} viewBox="0 0 24 24" fill="none" stroke={renk.zemin} strokeWidth={cizgi} strokeLinecap="round" strokeLinejoin="round">
      {V37_GLIFLER[glif].map((d) => (
        <Path key={d} d={d} />
      ))}
    </Svg>
  );
}

export const ListeFotoKutusu = memo(function ListeFotoKutusu({ id, fotoUrl, zemin, glif, listede = false, onek }: Props) {
  const foto = fotoUrl?.trim() || null;
  return (
    // Kutu ve rozet odak almaz (düz View); fotoğraf `accessible={false}`. Satırın etiketi ad, durum ve alt satırı zaten okur.
    <View style={s.kap}>
      {foto ? (
        <View testID={`${onek}-${id}`} style={s.kutu}>
          <Foto source={{ uri: foto }} style={s.gorsel} contentFit="cover" accessible={false} />
        </View>
      ) : (
        <View testID={`${onek}-duz-${id}`} style={[s.kutu, s.duz, { backgroundColor: zemin }]}>
          <Glif glif={glif} boyut={LISTE_FOTO.duzGlif} cizgi={LISTE_FOTO.duzCizgi} />
        </View>
      )}
      {listede ? (
        <View testID={`eklendi-dairesi-${id}`} style={[s.rozet, { backgroundColor: renk.vurgu }]}>
          <Svg width={LISTE_FOTO.rozetGlif} height={LISTE_FOTO.rozetGlif} viewBox="0 0 24 24" fill="none" stroke={renk.metin} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M5 12.5l4.5 4.5L19 7.5" />
          </Svg>
        </View>
      ) : (
        <View testID={`kategori-dairesi-${id}`} style={[s.rozet, { backgroundColor: zemin }]}>
          <Glif glif={glif} boyut={LISTE_FOTO.rozetGlif} cizgi={LISTE_FOTO.rozetCizgi} />
        </View>
      )}
    </View>
  );
});

const s = StyleSheet.create({
  kap: { width: LISTE_FOTO.kutu, height: LISTE_FOTO.kutu, flexShrink: 0 },
  kutu: { width: LISTE_FOTO.kutu, height: LISTE_FOTO.kutu, borderRadius: LISTE_FOTO.kose, overflow: 'hidden' },
  gorsel: { width: LISTE_FOTO.kutu, height: LISTE_FOTO.kutu },
  duz: { alignItems: 'center', justifyContent: 'center' },
  rozet: {
    position: 'absolute',
    left: LISTE_FOTO.rozetTasma,
    bottom: LISTE_FOTO.rozetTasma,
    width: LISTE_FOTO.rozet,
    height: LISTE_FOTO.rozet,
    borderRadius: LISTE_FOTO.rozet / 2,
    borderWidth: LISTE_FOTO.rozetKenar,
    borderColor: renk.zemin,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
