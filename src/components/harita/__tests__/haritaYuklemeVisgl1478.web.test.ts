// #1478 (#1474 takibi): Maps JS yüklemesi gerçek vis.gl (`@vis.gl/react-google-maps`, kurulu sürüm) ile, jsdom'da.
// Taklit edilen yalnız ağ (Maps JS betiği) ve haritanın kendisi (`Map`, işaretçiler): yükleyici (`APIProvider`,
// `useApiLoadingStatus`, `useApiIsLoaded`, `__resetModuleState`) ve Google'ın yükleme işlevi (vis.gl'in `bootstrap`'ı) gerçek.
// - KK1: `libraries` sabit; iki hatadan sonra kutu ekrandayken 5 yeniden çizimde ek betik isteği yok.
// - KK2: #1466'nın yeniden denemesi (`__resetModuleState` iç API'si): bir hata → harita kurulur; iki hata → kutu, ek istek yok.
//   vis.gl sürümü değişip iç API kalkarsa ya da davranışı değişirse bu testler düşer.
// - KK3: kutu ekrandayken sonradan gelen başarılı yükleme (yeni harita açılışı) kutuyu kaldırır, harita kurulur.
//
// vis.gl yükleme durumunu sayfa (modül) düzeyinde tutar, `setOptions`'ın "bir kez" bayrağını `__resetModuleState` bile
// sıfırlamaz: her test sayfa yeni açılmış gibi modülleri baştan yükler (`jest.resetModules`) ve JSX yerine o testin React'iyle
// `createElement` kullanır (aynı React örneği).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { ComponentType } from 'react';

import type { HaritaProps } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

/** Haritanın yerine: gerçek vis.gl'in `Map`'i gibi yalnız API `LOADED` olunca kurulur (`useApiIsLoaded`). */
jest.mock('@vis.gl/react-google-maps', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const gercek = jest.requireActual<typeof import('@vis.gl/react-google-maps')>('@vis.gl/react-google-maps');
  const React = require('react') as typeof import('react');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const Map = () => (gercek.useApiIsLoaded() ? React.createElement('div', { 'data-testid': 'google-harita' }) : null);
  const Bos = () => null;
  return { ...gercek, Map, AdvancedMarker: Bos, Marker: Bos, Circle: Bos, useMap: () => null, useMapsLibrary: () => null };
});

process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY = 'test-anahtari';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Kok = { render(n: unknown): void; unmount(): void };
type Moduller = {
  React: typeof import('react');
  act: (f: () => void | Promise<void>) => Promise<void>;
  createRoot: (el: Element) => Kok;
  Harita: ComponentType<HaritaProps>;
  HaritaOnYukleme: ComponentType;
  gercek: Record<string, unknown>;
  metin: string;
};

const MAPS_JS = 'maps.googleapis.com/maps/api/js';
/** Sayfaya eklenen her Maps JS betiği bir istek. */
let istekler: HTMLScriptElement[] = [];
/** Sıradaki isteklerin cevabı; boşsa ağ yok (hata). */
let cevaplar: ('basari' | 'hata')[] = [];
let gozcu: MutationObserver | null = null;
let m: Moduller;
const kokler: { kok: Kok; kap: HTMLElement }[] = [];

/** Google'ın betiği yüklenmiş gibi: gerçek `importLibrary`'yi (ve vis.gl'in `LOADED`'da okuduğu `Settings`'i) kurar, vis.gl'in
 *  beklediği geri çağrıyı (`__ib__`) çağırır. */
function yuklenmis() {
  const maps = (window as unknown as { google: { maps: Record<string, unknown> } }).google.maps;
  maps.importLibrary = async () => ({});
  maps.Settings = { getInstance: () => ({}) };
  (maps.__ib__ as () => void)();
}

function cevapla(betik: HTMLScriptElement) {
  if (cevaplar.shift() === 'basari') yuklenmis();
  else betik.dispatchEvent(new Event('error'));
}

beforeEach(() => {
  jest.resetModules();
  delete (window as { google?: unknown }).google;
  document.head.querySelectorAll('script').forEach((s) => s.remove());
  istekler = [];
  cevaplar = [];
  gozcu = new MutationObserver((kayitlar) => {
    for (const k of kayitlar)
      k.addedNodes.forEach((n) => {
        if (n instanceof HTMLScriptElement && n.src.includes(MAPS_JS)) {
          istekler.push(n);
          cevapla(n);
        }
      });
  });
  gozcu.observe(document.head, { childList: true });
  /* eslint-disable @typescript-eslint/no-require-imports */
  const React = require('react') as typeof import('react');
  m = {
    React,
    act: React.act as Moduller['act'],
    createRoot: (require('react-dom/client') as { createRoot: Moduller['createRoot'] }).createRoot,
    Harita: (require('../Harita.web') as { Harita: ComponentType<HaritaProps> }).Harita,
    HaritaOnYukleme: (require('../haritaOnYukleme.web') as { HaritaOnYukleme: ComponentType }).HaritaOnYukleme,
    gercek: jest.requireActual<Record<string, unknown>>('@vis.gl/react-google-maps'),
    metin: (require('@/i18n') as typeof import('@/i18n')).t('harita.yuklenemedi'),
  };
  /* eslint-enable @typescript-eslint/no-require-imports */
  // vis.gl'in geliştirme uyarıları ("setOptions bir kez", "yüklenemedi") beklenen; çıktıyı kirletmesin.
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
});

afterEach(async () => {
  for (const { kok, kap } of kokler.splice(0)) {
    await m.act(() => kok.unmount());
    kap.remove();
  }
  gozcu?.disconnect();
  jest.restoreAllMocks();
});

/** Ağ cevapları ve vis.gl'in zincirli sözleri bitene kadar bekler. */
const bekle = () =>
  m.act(async () => {
    for (let i = 0; i < 10; i += 1) await new Promise((r) => setTimeout(r, 0));
  });

async function ciz<P extends object>(tur: ComponentType<P>, props: P) {
  const kap = document.createElement('div');
  document.body.appendChild(kap);
  const kok = m.createRoot(kap);
  kokler.push({ kok, kap });
  await m.act(() => kok.render(m.React.createElement(tur, props)));
  await bekle();
  return {
    kap,
    yeniden: (p: P) => m.act(() => kok.render(m.React.createElement(tur, p))),
    kaldir: async () => {
      await m.act(() => kok.unmount());
      kokler.splice(kokler.findIndex((k) => k.kok === kok), 1);
      kap.remove();
    },
  };
}

const HARITA: HaritaProps = { merkez: { lat: 40.7, lng: 31.6 }, zoom: 13, haritaYuksekligi: 300 };
const harita = (kap: HTMLElement) => kap.querySelector('[data-testid="google-harita"]');
const kutu = (kap: HTMLElement) => (kap.textContent ?? '').includes(m.metin);

/** Sihirbazın ön yüklemesi ("Devam") ağ hatasıyla düşer, sonra harita adımı açılır. */
async function onYuklemeDuser() {
  const on = await ciz(m.HaritaOnYukleme, {});
  expect(istekler).toHaveLength(1);
  await on.kaldir();
}

describe('#1478 KK2: #1466 yeniden denemesi gerçek vis.gl ile', () => {
  it('kurulu vis.gl iç API\'yi (`__resetModuleState`) hâlâ dışa aktarıyor', () => {
    expect(typeof m.gercek.__resetModuleState).toBe('function');
  });

  it('bir hata → harita adımında bir kez yeniden denenir, harita kurulur, kutu yok', async () => {
    cevaplar = ['hata', 'basari'];
    await onYuklemeDuser();
    const h = await ciz(m.Harita, HARITA);
    expect(istekler).toHaveLength(2);
    expect(harita(h.kap)).not.toBeNull();
    expect(kutu(h.kap)).toBe(false);
  });

  it('iki hata → kutu; aynı açılışta ek istek yok', async () => {
    await onYuklemeDuser();
    const h = await ciz(m.Harita, HARITA);
    expect(istekler).toHaveLength(2);
    expect(kutu(h.kap)).toBe(true);
    expect(harita(h.kap)).toBeNull();
    await bekle();
    expect(istekler).toHaveLength(2);
  });
});

describe('#1478 KK1: sabit kütüphane listesi', () => {
  it('iki hatadan sonra kutu ekrandayken 5 yeniden çizimde ek betik isteği 0', async () => {
    await onYuklemeDuser();
    const h = await ciz(m.Harita, HARITA);
    expect(istekler).toHaveLength(2);
    for (let i = 1; i <= 5; i += 1) {
      await h.yeniden({ ...HARITA, zoom: 13 + i / 10 });
      await bekle();
    }
    expect(istekler).toHaveLength(2);
    expect(kutu(h.kap)).toBe(true);
  });

  it('ön yükleme düşmüşken sihirbazın 5 yeniden çizimi de yeni istek açmaz', async () => {
    const on = await ciz(m.HaritaOnYukleme, {});
    expect(istekler).toHaveLength(1);
    for (let i = 0; i < 5; i += 1) {
      await on.yeniden({});
      await bekle();
    }
    expect(istekler).toHaveLength(1);
  });
});

describe('#1478 KK3: ağ dönünce kutu yerine harita', () => {
  it('kutu ekrandayken yeni harita açılışındaki başarılı yükleme haritayı kurar; ek istek yok', async () => {
    await onYuklemeDuser();
    const ilk = await ciz(m.Harita, HARITA);
    expect(kutu(ilk.kap)).toBe(true);
    await ilk.kaldir();
    // Ağ geri geldi; kullanıcı haritayı yeniden açar (vis.gl açılışta bir kez ister).
    cevaplar = ['basari'];
    const h = await ciz(m.Harita, HARITA);
    expect(istekler).toHaveLength(3);
    expect(kutu(h.kap)).toBe(false);
    expect(harita(h.kap)).not.toBeNull();
    for (let i = 1; i <= 5; i += 1) {
      await h.yeniden({ ...HARITA, zoom: 13 + i / 10 });
      await bekle();
    }
    expect(istekler).toHaveLength(3);
    expect(harita(h.kap)).not.toBeNull();
  });

  it('yeni açılışın yüklemesi de düşerse kutu kalır', async () => {
    await onYuklemeDuser();
    await (await ciz(m.Harita, HARITA)).kaldir();
    const h = await ciz(m.Harita, HARITA);
    expect(istekler).toHaveLength(3);
    expect(kutu(h.kap)).toBe(true);
    expect(harita(h.kap)).toBeNull();
  });

  it('olağan yüklemede (hata yok) tek istek, harita; yeniden çizimlerde ek istek yok', async () => {
    cevaplar = ['basari'];
    const h = await ciz(m.Harita, HARITA);
    for (let i = 1; i <= 3; i += 1) {
      await h.yeniden({ ...HARITA, zoom: 13 + i / 10 });
      await bekle();
    }
    expect(istekler).toHaveLength(1);
    expect(harita(h.kap)).not.toBeNull();
  });
});
