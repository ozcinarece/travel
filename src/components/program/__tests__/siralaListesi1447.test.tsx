// #1447 KK2: bacağı olmayan ilk durağın önünde boş aralık yok (otelsiz gün); bacağı olan duraklarda aralık aynı (otelli gün).
// #1447 KK3: liste (otel satırları ve "Listende bekliyor" dahil) soldan ve sağdan 16 pt; bırakma çizgisi bununla hizalı.
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { ARA_YUKSEKLIK, birakmaCizgisiY, LISTE_YATAY, SiralaListesi, type SiralaSatiri, type Yuva } from '../SiralaListesi';

const bacak = { metin: '6 dk · 450 m', ikon: 'yurume' as const };
const satir = (id: string, ek: Partial<SiralaSatiri> = {}): SiralaSatiri => ({ id, ad: `Yer ${id}`, saat: '10:00', alt: 'Müze · 1 sa', numara: 1, ...ek });
const ciz = (satirlar: SiralaSatiri[]) =>
  render(<SiralaListesi satirlar={satirlar} bas={<Text>Başlangıç</Text>} son={<Text>Bitiş</Text>} alt={<Text>Listende 2</Text>} yukseklik={600} onTasi={() => undefined} onSatirBas={() => undefined} />);
/** Aralık kapları (bacak hapının yuvası ya da boş aralık): 38 pt yükseklikli görünümler. */
const araSayisi = (r: ReturnType<typeof ciz>) => r.UNSAFE_root.findAll((n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.height === ARA_YUKSEKLIK).length;

describe('#1447 KK2: ilk durağın önünde boş aralık yok', () => {
  it('otelsiz gün: ilk durağın bacağı yok → aralık yok; sonraki bacaklı duraklarda aralık var', () => {
    const r = ciz([satir('a'), satir('b', { bacak }), satir('c', { bacak })]);
    expect(araSayisi(r)).toBe(2);
    expect(r.getAllByText(bacak.metin)).toHaveLength(2);
  });

  it('otelli gün: ilk durağın otelden bacağı var → her durağın önünde aralık (değişmez)', () => {
    const r = ciz([satir('a', { bacak }), satir('b', { bacak }), satir('c', { bacak })]);
    expect(araSayisi(r)).toBe(3);
    expect(r.getAllByText(bacak.metin)).toHaveLength(3);
  });

  it('bacağı henüz gelmemiş ara durakta aralık yine çizilir (yalnız ilk durak)', () => {
    const r = ciz([satir('a'), satir('b'), satir('c', { bacak })]);
    expect(araSayisi(r)).toBe(2);
  });

  it('ilk sıraya bırakma çizgisi: aralık yoksa satırın üst kenarında, varsa aralığın ortasında', () => {
    const yuvalar: Yuva[] = [
      { y: 44, h: 50 },
      { y: 94, h: 88 },
    ];
    expect(birakmaCizgisiY(1, 0, yuvalar, false)).toBe(44 - 1.5);
    expect(birakmaCizgisiY(1, 0, yuvalar)).toBe(44 + ARA_YUKSEKLIK / 2 - 1.5);
    // Aşağı taşıma değişmez.
    expect(birakmaCizgisiY(0, 1, yuvalar, false)).toBe(birakmaCizgisiY(0, 1, yuvalar));
  });
});

describe('#1447 KK3: listenin yatay dolgusu 16', () => {
  it('kaydırılan içerik (başlangıç, duraklar, bitiş, "Listende" satırı) soldan ve sağdan 16 pt', () => {
    const r = ciz([satir('a'), satir('b', { bacak })]);
    const icerik = StyleSheet.flatten(r.UNSAFE_getByType(ScrollView).props.contentContainerStyle);
    expect(LISTE_YATAY).toBe(16);
    expect(icerik.paddingHorizontal).toBe(16);
    expect(icerik.paddingLeft ?? 16).toBe(16);
    expect(icerik.paddingRight ?? 16).toBe(16);
    // Başlangıç, bitiş ve "Listende" satırları aynı kabın içinde.
    const kap = r.UNSAFE_getByType(ScrollView);
    for (const metin of ['Başlangıç', 'Bitiş', 'Listende 2']) {
      expect(kap.findAll((n) => n.props.children === metin).length).toBeGreaterThan(0);
    }
  });
});
