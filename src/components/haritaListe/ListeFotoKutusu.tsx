// #1285 KK14 (UX önerileri kanvası `Harita_v40_FotoAtif`, A–E; önce r52 `Harita_v40_Kategori`): harita listesi satırının solundaki
// 56 × 56 pt, köşe 10 kutu.
// A · onaylı fotoğraflı öneri: fotoğraf + sol altta (−4 / −4 taşar) 22 pt kategori rozeti — 2 pt beyaz kenar, 11 pt beyaz glif (2,4).
// B · fotoğrafsız öneri: kategori renginde düz kutu, ortada 24 pt beyaz ikon (2,2 çizgi); rozet yok, ikon bir kez görünür.
// C · fotoğrafsız Google yeri: #F1F3F4 düz kutu, 24 pt #80868B ikon; rozet yok.
// D / E · bu ekranda eklenen öneri: rozet Mandalina #FF7A1A + 11 pt Gece #152A6B tik (3,2); fotoğrafsız kutuda da (E).
// Fotoğraf yalnız #1318'de onaylanmış kendi fotoğrafımız (`il_oneriler.foto_url`, atfıyla; atfı yer kartı şeridinin altında —
// listede atıf yazılmaz); Google fotoğrafı burada yok (KK15–KK16 ayrı iş, Google'a ek istek 0). Görsel dekoratiftir: satırın
// erişim etiketi adı ve alt satırı zaten okur; kutu ayrı bir ekran okuyucu öğesi değildir.
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Foto } from '@/components/ui/Foto';
import { V37_GLIFLER, type V37Glif } from '@/features/yerler/haritaV37';
import { renk } from '@/theme';

/** Kanvas ölçüleri (testlerde de okunur). */
export const LISTE_FOTO = { kutu: 56, kose: 10, rozet: 22, rozetKenar: 2, rozetTasma: -4, rozetGlif: 11, rozetCizgi: 2.4, tikCizgi: 3.2, duzGlif: 24, duzCizgi: 2.2 } as const;

type Props = {
  /** Satırın kimliği (testID'ler). */
  id: string;
  /** Onaylı kendi fotoğrafımız (atfı olan); null/boş → düz kutu. Google satırında hep null. */
  fotoUrl?: string | null;
  /** Düz kutunun zemini ve fotoğraflı kutunun rozeti (öneride v40 kategori rengi; Google satırında #F1F3F4). */
  zemin: string;
  /** Düz kutudaki 24 pt ikonun rengi (öneride beyaz; Google satırında #80868B). */
  ikonRengi?: string;
  glif: V37Glif;
  /** Bu ekranda eklenen öneri: rozet Mandalina + Gece tik (#964 "eklendi dairesi", pindeki gibi). */
  listede?: boolean;
  /** testID öneki: öneri `liste-foto`, Google `google-foto` (`satir-` / `diger-` sayımlarına karışmasın). */
  onek: string;
};

function Glif({ glif, boyut, cizgi, renk: r, testID }: { glif: V37Glif; boyut: number; cizgi: number; renk: string; testID?: string }) {
  return (
    <Svg testID={testID} width={boyut} height={boyut} viewBox="0 0 24 24" fill="none" stroke={r} strokeWidth={cizgi} strokeLinecap="round" strokeLinejoin="round">
      {V37_GLIFLER[glif].map((d) => (
        <Path key={d} d={d} />
      ))}
    </Svg>
  );
}

export const ListeFotoKutusu = memo(function ListeFotoKutusu({ id, fotoUrl, zemin, ikonRengi = renk.zemin, glif, listede = false, onek }: Props) {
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
          <Glif testID={`${onek}-ikon-${id}`} glif={glif} boyut={LISTE_FOTO.duzGlif} cizgi={LISTE_FOTO.duzCizgi} renk={ikonRengi} />
        </View>
      )}
      {listede ? (
        <View testID={`eklendi-dairesi-${id}`} style={[s.rozet, { backgroundColor: renk.vurgu }]}>
          <Svg testID={`eklendi-tik-${id}`} width={LISTE_FOTO.rozetGlif} height={LISTE_FOTO.rozetGlif} viewBox="0 0 24 24" fill="none" stroke={renk.ana} strokeWidth={LISTE_FOTO.tikCizgi} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M5 12.5l4.5 4.5L19 7.5" />
          </Svg>
        </View>
      ) : foto ? (
        <View testID={`kategori-dairesi-${id}`} style={[s.rozet, { backgroundColor: zemin }]}>
          <Glif glif={glif} boyut={LISTE_FOTO.rozetGlif} cizgi={LISTE_FOTO.rozetCizgi} renk={renk.zemin} />
        </View>
      ) : null}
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
