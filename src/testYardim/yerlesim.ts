// #1000 KK5: jest'te yerleşim (onLayout) yok; kayma testleri yüksekliği render edilmiş stilden deterministik hesaplar. Kural
// bilerek basit: `height` yazılıysa o; yoksa akıştaki (mutlak konumlu olmayan) çocuklar satırda en yükseği, sütunda toplamı
// (+ `gap`); üstüne iç boşluk, `minHeight` alt sınırı ve dış boşluk. Yazı satırı `lineHeight` (yoksa Figtree'nin 1,2 ×
// `fontSize`'ı). Ölçüsü stilde yazmayan yaprak 0 sayılır: karşılaştırılan iki ağaçta aynı yerde durduğu sürece sonucu
// değiştirmez. Yatay `ScrollView`'un içerik kabı satırdır.
import { StyleSheet } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';

type Stil = Record<string, unknown>;

/** Figtree'nin varsayılan satır yüksekliği / yazı boyu (hhea: 950 + 250, birim 1000). */
const FIGTREE_SATIR = 1.2;

export function duzStil(n: ReactTestInstance): Stil {
  const st = n.props.style;
  if (typeof st === 'function') return {};
  return (StyleSheet.flatten(st) ?? {}) as Stil;
}

/** Host bileşenin adı (`View`, `Text`, `RCTScrollView`…). */
const tur = (n: ReactTestInstance): unknown => n.type;

const sayi = (v: unknown): number => (typeof v === 'number' ? v : 0);

/** Bileşen katmanlarını atlayarak doğrudan host (View, Text…) çocuklar. */
export function hostCocuklar(n: ReactTestInstance): ReactTestInstance[] {
  return n.children.flatMap((c) => (typeof c === 'string' ? [] : typeof c.type === 'string' ? [c] : hostCocuklar(c)));
}

/** Ekranın (ilk) dikey `ScrollView`'unun içerik kabı: yenileme denetimi atlanır. */
export function dikeyKaydirmaIcerigi(kok: ReactTestInstance): ReactTestInstance {
  const dikey = kok.findAll((n) => tur(n) === 'RCTScrollView' && !n.props.horizontal)[0];
  return hostCocuklar(dikey).find((n) => tur(n) !== 'RCTRefreshControl')!;
}

/** Dış boşluk dahil yükseklik. `satirda`: yatay kaydırmanın içerik kabı (çocukları yan yana). */
export function stilYuksekligi(n: ReactTestInstance, satirda = false): number {
  const st = duzStil(n);
  const dikey = (ad: 'margin' | 'padding') => sayi(st[`${ad}Top`] ?? st[`${ad}Vertical`] ?? st[ad]) + sayi(st[`${ad}Bottom`] ?? st[`${ad}Vertical`] ?? st[ad]);
  let ic: number;
  if (typeof st.height === 'number') ic = st.height;
  else if (tur(n) === 'Text') ic = typeof st.lineHeight === 'number' ? st.lineHeight : sayi(st.fontSize) * FIGTREE_SATIR;
  else {
    const akista = hostCocuklar(n).filter((c) => duzStil(c).position !== 'absolute');
    const yatayKaydirma = tur(n) === 'RCTScrollView' && !!n.props.horizontal;
    const boylar = akista.map((c) => stilYuksekligi(c, yatayKaydirma && tur(c) !== 'RCTRefreshControl'));
    const satir = satirda || st.flexDirection === 'row';
    ic = satir ? Math.max(0, ...boylar) : boylar.reduce((a, b) => a + b, 0) + sayi(st.rowGap ?? st.gap) * Math.max(0, boylar.length - 1);
    ic += dikey('padding');
    if (typeof st.minHeight === 'number') ic = Math.max(ic, st.minHeight);
  }
  return ic + dikey('margin');
}

/** `kok`un akıştaki host çocuklarından `hedef`ten öncekilerin toplam yüksekliği: hedefin kök içindeki y'si (gap dahil). */
export function stilY(kok: ReactTestInstance, hedef: ReactTestInstance): number {
  const st = duzStil(kok);
  const cocuklar = hostCocuklar(kok);
  const i = cocuklar.indexOf(hedef);
  if (i < 0) throw new Error('hedef kökün doğrudan host çocuğu değil');
  return sayi(st.paddingTop ?? st.paddingVertical ?? st.padding) + cocuklar.slice(0, i).reduce((a, c) => a + stilYuksekligi(c) + sayi(st.rowGap ?? st.gap), 0);
}
