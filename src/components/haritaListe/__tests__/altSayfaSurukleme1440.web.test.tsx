// #1440 (test kullanıcısı koşu 26–28, adım 25): Yer ekle haritasının üç yükseklikli alt sayfası web'de. Bu dosya web ortamında
// (jest.web.config.js) çalışır: react-native-web DOM'a çizer, Gesture Handler'ın web uygulaması gerçek işaretçi olaylarını
// (pointerdown / pointermove / pointerup) dinler, Reanimated yayı requestAnimationFrame ile oynar (sahte saat). Taklit jest yok.
// KK1: tutamaktan sürükleme kısa → yarım → tam (ve geri) çalışır, bırakınca en yakın yüksekliğe oturur; bırakıştan sonra
// tarayıcının gönderdiği `click` tutamağın dokunma eylemini çalıştırıp yüksekliği bozmaz (fare: kısa → tam sürükle, bırak → yarıma
// iniyordu). Dokunma (sürüklemesiz) ve klavye etkinleştirmesi eskisi gibi. KK2: dokunma ve bırakma sonrası geçiş `EN_UZUN_MS`
// (350 ms, #921) içinde oturur.
// #1459 KK1: parmakla sürüklemede tarayıcı `click` göndermez; bayrak bırakıştan `BIRAKIS_TIK_MS` sonra iner, işaretçisiz gelen
// ilk etkinleştirme (ekran okuyucu, `detail` 1) boşa gitmez. KK2: üç jestin `onBegin` sıfırlaması ayrı ayrı sınanır (sürüklemenin
// hemen ardından gelen dokunuş, bekleyen indirme iptal edilmişken de çalışır).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, useState, type ReactNode } from 'react';
import { Pressable, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { BIRAKIS_TIK_MS } from '@/components/haritaListe/surukleTiklamasi';
import { UcYukseklikliSayfa } from '@/components/haritaListe/UcYukseklikliSayfa';
import { basliktaDokun, type SayfaHali33 } from '@/features/yerler/haritaV33';
import { EN_UZUN_MS } from '@/ui/hareket';

type Kok = { render(n: ReactNode): void; unmount(): void };
const { createRoot } = jest.requireActual<{ createRoot: (el: Element) => Kok }>('react-dom/client');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** jsdom'da `PointerEvent` yok: Gesture Handler'ın okuduğu alanlarla (`pointerId`, `pointerType`) fare olayı. */
class IsaretciOlayi extends MouseEvent {
  pointerId: number;
  pointerType: string;
  constructor(tur: string, o: MouseEventInit & { pointerId?: number; pointerType?: string }) {
    super(tur, o);
    this.pointerId = o.pointerId ?? 1;
    this.pointerType = o.pointerType ?? 'mouse';
    // #1459: Gesture Handler hızı `timeStamp`ten hesaplar; jsdom onu gerçek saatten verir. Sahte saatle aynı olsun, yoksa
    // bırakmadan önceki duruş (`ilerlet`) görülmez ve kısa sürüklemeler fırlatma sayılır (kararsız test).
    Object.defineProperty(this, 'timeStamp', { value: Date.now() });
  }
}

// Alan 800, sayfa yükseklikleri (görünen, alttan): kısa 100, yarım 380, tam 700 → sayfanın üst kenarı (translateY) 700 / 420 / 100.
const ALAN = 800;
const Y = { kisa: 100, yarim: 380, tam: 700 } as const;
const ust = (h: SayfaHali33) => ALAN - Y[h];

const tutamakDokunusu = jest.fn();
const satirDokunusu = jest.fn();
const halBildirimi = jest.fn();
const kartDokunusu = jest.fn();
const kartKapandi = jest.fn();

function Ekran({ kartli = false }: { kartli?: boolean }) {
  const [hal, setHal] = useState<SayfaHali33>('kisa');
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <UcYukseklikliSayfa
        alan={ALAN}
        yukseklik={Y}
        hal={hal}
        onHal={(h) => {
          halBildirimi(h);
          setHal(h);
        }}
        onUstYukseklik={() => undefined}
        kart={
          kartli
            ? {
                icerik: (
                  <Pressable testID="kart-dugme" onPress={() => kartDokunusu()}>
                    <Text>Ekle</Text>
                  </Pressable>
                ),
                onKapat: () => kartKapandi(),
                tahmin: 200,
              }
            : null
        }
        ust={
          // HaritaListe'deki gibi: tutamak + başlık bir Pressable, dokununca sıradaki yükseklik (`basliktaDokun`).
          <Pressable
            testID="v33-tutamak"
            onPress={() => {
              tutamakDokunusu();
              setHal(basliktaDokun);
            }}>
            <Text>Başlık</Text>
          </Pressable>
        }
        govde={() => (
          <Pressable testID="satir" onPress={() => satirDokunusu()}>
            <Text>Satır</Text>
          </Pressable>
        )}
      />
    </GestureHandlerRootView>
  );
}

let kap: HTMLDivElement;
let kok: Kok;
const sayfa = () => kap.querySelector<HTMLElement>('[data-testid="v33-sayfa"]')!;
const ogesi = (id: string) => kap.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
/** Sayfanın üst kenarı (px): `translateY`. */
const ustKenar = () => Number(/translateY\((-?[\d.]+)px\)/.exec(sayfa().style.transform)?.[1]);
const ilerlet = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

function olay(hedef: HTMLElement, tur: string, y: number, pointerType: string) {
  act(() => {
    hedef.dispatchEvent(new IsaretciOlayi(tur, { bubbles: true, cancelable: true, clientX: 100, clientY: y, button: 0, buttons: tur === 'pointerup' ? 0 : 1, pointerType }));
    jest.advanceTimersByTime(16);
  });
}

/**
 * Tarayıcıdaki gibi sürükleme: bas, 10 px'lik adımlarla (16 ms arayla: ~600 px/sn, fırlatma eşiğinin altında) `y1`e götür,
 * dur, bırak; fareyle ardından aynı öğeye `click` gelir (tarayıcı gönderir).
 */
function surukle(hedef: HTMLElement, y0: number, y1: number, pointerType: 'mouse' | 'touch' = 'mouse') {
  olay(hedef, 'pointerdown', y0, pointerType);
  const yon = Math.sign(y1 - y0);
  for (let y = y0 + yon * 10; yon * (y1 - y) > 0; y += yon * 10) olay(hedef, 'pointermove', y, pointerType);
  olay(hedef, 'pointermove', y1, pointerType);
  // Parmak bırakmadan önce durur (hız sıfırlanır: yay hızla kısalmaz, tam süresini oynar).
  ilerlet(150);
  olay(hedef, 'pointermove', y1, pointerType);
  olay(hedef, 'pointerup', y1, pointerType);
  if (pointerType === 'mouse') tikla(hedef);
}

function tikla(hedef: HTMLElement, detail = 1) {
  act(() => {
    hedef.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
  });
}

/** Sayfanın üst kenarı `y`yken tutamaktan tutup üst kenarı `hedefUst`e getiren sürükleme. */
function tutamaktanSurukle(hedefUst: number, pointerType: 'mouse' | 'touch' = 'mouse') {
  const bas = ustKenar() + 6;
  surukle(ogesi('v33-tutamak'), bas, hedefUst + 6, pointerType);
}

beforeEach(() => {
  jest.useFakeTimers();
  tutamakDokunusu.mockClear();
  satirDokunusu.mockClear();
  halBildirimi.mockClear();
  kartDokunusu.mockClear();
  kartKapandi.mockClear();
  // Gesture Handler işaretçiyi görünümün kutusu içinde sayar; jsdom'da kutu yok (0 × 0): bütün öğeler ekran boyunda.
  jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844, toJSON: () => ({}) } as DOMRect);
  Object.assign(Element.prototype, { setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => true });
  kap = document.createElement('div');
  document.body.appendChild(kap);
  kok = createRoot(kap);
  act(() => kok.render(<Ekran />));
});

afterEach(() => {
  act(() => kok.unmount());
  kap.remove();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('#1440 KK1: web\'de işaretçiyle sürükleme', () => {
  it('fareyle kısa → tam: sayfa tama oturur; bırakıştan sonraki click tutamağın dokunma eylemini çalıştırmaz', () => {
    expect(ustKenar()).toBe(ust('kisa'));
    // Tama varmadan (üst kenar 160, tam 100'e yakın) bırakılır: en yakın yüksekliğe kendisi oturur.
    tutamaktanSurukle(160);
    ilerlet(EN_UZUN_MS);
    expect(halBildirimi).toHaveBeenLastCalledWith('tam');
    expect(tutamakDokunusu).not.toHaveBeenCalled();
    expect(ustKenar()).toBe(ust('tam'));
  });

  it('parmakla (touch) ve fareyle kısa → yarım → tam → yarım → kısa: her bırakışta en yakın yükseklik', () => {
    const yollar: [number, SayfaHali33, 'mouse' | 'touch'][] = [
      [450, 'yarim', 'touch'],
      [160, 'tam', 'mouse'],
      [390, 'yarim', 'mouse'],
      [660, 'kisa', 'touch'],
    ];
    for (const [hedefUst, hal, tur] of yollar) {
      tutamaktanSurukle(hedefUst, tur);
      ilerlet(EN_UZUN_MS);
      expect({ tur, hal: halBildirimi.mock.calls.at(-1)?.[0], ust: ustKenar() }).toEqual({ tur, hal, ust: ust(hal) });
    }
    expect(tutamakDokunusu).not.toHaveBeenCalled();
  });

  it('satırdan sürükleme (kısa / yarımda gövde sayfayı taşır) bırakılınca satıra dokunma sayılmaz', () => {
    tutamaktanSurukle(450, 'touch');
    ilerlet(EN_UZUN_MS);
    expect(ustKenar()).toBe(ust('yarim'));
    const satir = ogesi('satir');
    surukle(satir, 500, 230);
    ilerlet(EN_UZUN_MS);
    expect(ustKenar()).toBe(ust('tam'));
    expect(satirDokunusu).not.toHaveBeenCalled();
    // Sürüklemesiz dokunuş satıra ulaşır.
    olay(satir, 'pointerdown', 300, 'mouse');
    olay(satir, 'pointerup', 300, 'mouse');
    tikla(satir);
    expect(satirDokunusu).toHaveBeenCalledTimes(1);
  });

  it('dokunma (sürüklemesiz) ve klavye etkinleştirmesi tutamağın eylemini çalıştırır; sürüklemeden sonra da', () => {
    const t = ogesi('v33-tutamak');
    olay(t, 'pointerdown', 706, 'mouse');
    olay(t, 'pointerup', 706, 'mouse');
    tikla(t);
    ilerlet(EN_UZUN_MS);
    expect(tutamakDokunusu).toHaveBeenCalledTimes(1);
    expect(ustKenar()).toBe(ust('yarim'));
    // Sürükle (yarım → tam), sonra klavyeyle (Enter / ekran okuyucu: `detail` 0) etkinleştir: tam → yarım.
    tutamaktanSurukle(160);
    ilerlet(EN_UZUN_MS);
    expect(ustKenar()).toBe(ust('tam'));
    tikla(t, 0);
    ilerlet(EN_UZUN_MS);
    expect(tutamakDokunusu).toHaveBeenCalledTimes(2);
    expect(ustKenar()).toBe(ust('yarim'));
  });
});

describe('#1440 KK2: geçiş süresi (#921 EN_UZUN_MS)', () => {
  it('tutamağa dokununca sayfa hareket eder ve EN_UZUN_MS içinde yerine oturur', () => {
    const t = ogesi('v33-tutamak');
    olay(t, 'pointerdown', 706, 'mouse');
    olay(t, 'pointerup', 706, 'mouse');
    tikla(t);
    ilerlet(100);
    // Anında atlamaz (yay), 100 ms'de yolda.
    expect(ustKenar()).toBeLessThan(ust('kisa'));
    expect(ustKenar()).toBeGreaterThan(ust('yarim'));
    ilerlet(EN_UZUN_MS - 100);
    expect(ustKenar()).toBe(ust('yarim'));
  });

  // Bırakışta yay parmağın hızını devralır (#921: "parmağı bırakınca hızı devralır"), bu yüzden süre burada üst sınır olarak denetlenir.
  it('sürükleme bırakılınca kalan yol EN_UZUN_MS içinde biter', () => {
    tutamaktanSurukle(200);
    const birakista = ustKenar();
    expect(birakista).toBeGreaterThan(ust('tam'));
    ilerlet(EN_UZUN_MS - 16);
    expect(ustKenar()).toBe(ust('tam'));
  });
});

describe('#1459 KK1: parmakla sürüklemeden sonra bayrak açık kalmaz', () => {
  it('bırakış süresi tarayıcının click\'ini kaçırmayacak kadar uzun', () => {
    expect(BIRAKIS_TIK_MS).toBeGreaterThanOrEqual(100);
  });

  it('satırdan parmakla sürükle → işaretçisiz click (detail 1) satıra 1 kez ulaşır', () => {
    tutamaktanSurukle(450, 'touch');
    ilerlet(EN_UZUN_MS);
    const satir = ogesi('satir');
    surukle(satir, 500, 230, 'touch');
    ilerlet(EN_UZUN_MS);
    expect(ustKenar()).toBe(ust('tam'));
    tikla(satir, 1);
    expect(satirDokunusu).toHaveBeenCalledTimes(1);
  });

  it('tutamaktan parmakla sürükle → işaretçisiz click (detail 1) tutamağın eylemini çalıştırır', () => {
    tutamaktanSurukle(160, 'touch');
    ilerlet(EN_UZUN_MS);
    expect(ustKenar()).toBe(ust('tam'));
    tikla(ogesi('v33-tutamak'), 1);
    ilerlet(EN_UZUN_MS);
    expect(tutamakDokunusu).toHaveBeenCalledTimes(1);
    expect(ustKenar()).toBe(ust('yarim'));
  });

  it('parmakla bırakıştan hemen sonra fareyle sürükleme: eski indirme yeni sürüklemenin bayrağını indirmez, click yutulur', () => {
    tutamaktanSurukle(450, 'touch');
    tutamaktanSurukle(160, 'mouse');
    ilerlet(EN_UZUN_MS);
    expect(tutamakDokunusu).not.toHaveBeenCalled();
    expect(ustKenar()).toBe(ust('tam'));
  });

  it('fareyle sürüklemede bırakışla gelen click yine yutulur (bekleme onu geçirmez)', () => {
    tutamaktanSurukle(160, 'mouse');
    ilerlet(EN_UZUN_MS);
    expect(tutamakDokunusu).not.toHaveBeenCalled();
    expect(ustKenar()).toBe(ust('tam'));
  });
});

describe('#1459 KK2: her jestin onBegin sıfırlaması', () => {
  /** Sürüklemesiz dokunuş: bas, bırak, tarayıcının click'i. */
  const dokun = (hedef: HTMLElement, y: number) => {
    olay(hedef, 'pointerdown', y, 'mouse');
    olay(hedef, 'pointerup', y, 'mouse');
    tikla(hedef);
  };

  it('tutamak (üst jest): parmakla sürüklemenin hemen ardından dokunuş çalışır', () => {
    tutamaktanSurukle(160, 'touch');
    dokun(ogesi('v33-tutamak'), ustKenar() + 6);
    expect(tutamakDokunusu).toHaveBeenCalledTimes(1);
  });

  it('satır (gövde jesti): parmakla sürüklemenin hemen ardından dokunuş çalışır', () => {
    const satir = ogesi('satir');
    surukle(satir, 760, 600, 'touch');
    dokun(satir, 600);
    expect(satirDokunusu).toHaveBeenCalledTimes(1);
  });

  it('yer kartı (kart jesti): parmakla sürüklemenin hemen ardından kart düğmesi çalışır', () => {
    act(() => kok.render(<Ekran kartli />));
    ilerlet(EN_UZUN_MS);
    const dugme = ogesi('kart-dugme');
    // Kapatma ya da açma yolunun (56) altında: kart yerinde kalır.
    surukle(dugme, 650, 680, 'touch');
    expect(kartKapandi).not.toHaveBeenCalled();
    dokun(dugme, 650);
    expect(kartDokunusu).toHaveBeenCalledTimes(1);
  });
});
