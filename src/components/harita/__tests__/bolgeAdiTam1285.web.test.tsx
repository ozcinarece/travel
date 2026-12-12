// #1285 KK5c (Ürün, 12 Aralık; kanvas `Harita_v40_Uzak`): web'de (react-native-web, jest.web.config.js) uzak zoomun bölge adı
// tam çizilir. react-native-web `numberOfLines={1}` için `overflow: hidden`, `text-overflow: ellipsis`, `white-space: nowrap`
// koyar; sabit `width` ile birlikte "MUDUR…" çıkıyordu (test kullanıcısı koşu 26–28, 390×844). Burada yazı 360 ve 390 px
// genişliğinde bir harita alanında, web haritasının işaretçi içeriği gibi kendi başına çizilir. Native karşılığı
// `bolgeAdiTam1285.test.tsx`.
// #1469 KK1: `numberOfLines` olmadan da tek satır: iki kelimeli ad ("KARA GÖL") kırılmaz — yazıda ve hale kopyasında
// `white-space: nowrap`, `overflow: visible`; `hidden`, "…" ve sabit `width` yok.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, type ReactNode } from 'react';
import { View } from 'react-native';

import { v40BolgeAdGenisligi, v40DamlaAdGenisligi } from '@/components/harita/geo';
import { PinIcerigi } from '@/components/harita/PinIcerigi';
import type { HaritaPini } from '@/components/harita/tipler';

type Kok = { render(n: ReactNode): void; unmount(): void };
const { createRoot } = jest.requireActual<{ createRoot: (el: Element) => Kok }>('react-dom/client');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Figtree 800 ilerleme genişliği toplamı (1000 birim em; fontun `hmtx`'inden, fontTools) — testin bağımsız kaynağı. */
const FONT_BIRIMI: Record<string, number> = { 'YEDİGÖLLER': 6113, MUDURNU: 5101, 'KARA GÖL': 5116 };
const cizilen = (ad: string) => (FONT_BIRIMI[ad] * 13) / 1000 + Array.from(ad).length * 0.78;

let kok: Kok | null = null;
let kap: HTMLElement | null = null;
afterEach(() => {
  act(() => kok?.unmount());
  kap?.remove();
  kok = null;
  kap = null;
});

function ciz(ad: string, en: number) {
  kap = document.createElement('div');
  document.body.appendChild(kap);
  kok = createRoot(kap);
  const pin: HaritaPini = { id: `ba:${ad}`, tur: 'v40', v40Bicim: 'bolgeAdi', konum: { lat: 40.7, lng: 31.6 }, renk: '#5F6368', hapMetin: ad };
  act(() =>
    kok!.render(
      <View style={{ width: en, height: 800 }}>
        <View style={{ position: 'absolute', left: en - 16 - v40BolgeAdGenisligi(ad), top: 400 }}>
          <PinIcerigi pin={pin} />
        </View>
      </View>,
    ),
  );
  return kap;
}

describe.each([360, 390])('#1285 KK5c web: %i px', (en) => {
  it.each(['YEDİGÖLLER', 'MUDURNU', 'KARA GÖL'])('%s tam görünür, tek satır: kesme yok, genişlik en az ölçülen', (ad) => {
    const dom = ciz(ad, en);
    const metinler = [dom.querySelector<HTMLElement>('[data-testid="v40-bolge-adi"]'), ...Array.from(dom.querySelectorAll<HTMLElement>('[data-testid="v40-bolge-adi-hale"]'))];
    expect(metinler).toHaveLength(2);
    for (const m of metinler) {
      expect(m).not.toBeNull();
      expect(m!.textContent).toBe(ad);
      const s = window.getComputedStyle(m!);
      expect(s.textOverflow).not.toBe('ellipsis');
      expect(s.overflow).not.toBe('hidden');
      // react-native-web `overflow`'u iki eksene açar.
      expect([s.overflowX, s.overflowY]).toEqual(['visible', 'visible']);
      // #1469 KK1: satır kırılmaz (react-native-web'in `numberOfLines` olmadan verdiği `pre-wrap` yerine).
      expect(s.whiteSpace).toBe('nowrap');
      expect(s.getPropertyValue('-webkit-line-clamp')).toBe('');
      // Sabit genişlik yok; en küçük genişlik ölçülen genişlik (çizilen yazıyı kapsar, satır kırılmaz).
      expect(m!.style.width).toBe('');
      expect(m!.style.maxWidth).toBe('');
      const minEn = parseFloat(s.minWidth);
      expect(minEn).toBe(v40BolgeAdGenisligi(ad));
      expect(minEn).toBeGreaterThanOrEqual(cizilen(ad));
      expect(minEn).toBeLessThanOrEqual(en - 32);
      expect(s.fontSize).toBe('13px');
      expect(s.letterSpacing).toBe('0.78px');
    }
    expect(dom.textContent).not.toContain('…');
  });
});

// #1479 KK1: web tek satırı (`overflow: visible`) yalnız bölge adında (`kesme={false}`). Seçili damlanın adı (`kesme={true}`,
// `numberOfLines={1}`, sabit `width`) taşanı keser ve "…" ile biter; yazıda ve hale kopyasında `overflow: hidden`,
// `text-overflow: ellipsis`.
describe('#1479 KK1 web: seçili damlanın adı kesilir', () => {
  it('v40-damla-ad ve halesi: overflow hidden, text-overflow ellipsis, sabit genişlik', () => {
    kap = document.createElement('div');
    document.body.appendChild(kap);
    kok = createRoot(kap);
    const pin: HaritaPini = { id: 'p1', tur: 'v40', v40Bicim: 'pin', secili: true, konum: { lat: 40.7, lng: 31.6 }, renk: '#E5483B', hapMetin: 'Yedigöller Milli Parkı Kamp Alanı' };
    act(() => kok!.render(<PinIcerigi pin={pin} />));
    const metinler = [kap.querySelector<HTMLElement>('[data-testid="v40-damla-ad"]'), ...Array.from(kap.querySelectorAll<HTMLElement>('[data-testid="v40-damla-ad-hale"]'))];
    expect(metinler).toHaveLength(2);
    for (const m of metinler) {
      expect(m).not.toBeNull();
      const s = window.getComputedStyle(m!);
      // react-native-web `numberOfLines={1}` için `overflow`'u iki eksende `hidden` yazar.
      expect([s.overflowX, s.overflowY]).toEqual(['hidden', 'hidden']);
      expect(s.textOverflow).toBe('ellipsis');
      expect(s.whiteSpace).toBe('nowrap');
      expect(parseFloat(s.width)).toBe(v40DamlaAdGenisligi(pin));
    }
  });
});
