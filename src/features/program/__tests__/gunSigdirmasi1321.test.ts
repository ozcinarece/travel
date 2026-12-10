// #1321 (test kullanıcısı koşu 21, web 390×844, Bolu): Plan › 1. günün haritası açılınca 2. durağın işaretçisi alt sayfanın üst
// kenarına yapışık, yarısı örtülüydü (işaretçinin alt kenarı 437 px, sayfa üstü 427 px). Kök neden: gün sığdırmasının alt payı
// (24 px) noktaya göreydi; durak pininin çapası karenin ortasında, altında yarım kare + ad (ve zoom ≥ 15'te puan) satırı konumun
// 33–51 px altına taşıyor. Pay artık işaretçinin alt kenarına göre (`GUN_SIGDIRMA_ALT`). Koordinatlar uydurmadır (Google verisi değil).
import { describe, expect, it, jest } from '@jest/globals';

import { gunDuragiPini, otelPini } from '@/components/harita/cekirdek/pinler';
import { DURAK_PIN_ALT_TASMA, etiketYuksekligi, pinCapasi, pinCapi, sigdirmaKamerasi } from '@/components/harita/geo';
import type { HaritaPini, Konum } from '@/components/harita/tipler';

import { GUN_SIGDIRMA_ALT, GUN_SIGDIRMA_BOSLUK, GUN_SIGDIRMA_UST, gunSigdirmasi } from '../haritaVerisi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({}) }));

// Koşu 21'in ölçüsü: harita kabı 390 × 776 (sekme çubuğu altta), yarım açık sayfa %45 ≈ 349 → sayfa üstü 427 px.
const EKRAN = { genislik: 390, yukseklik: 776 };
const SAYFA = Math.round(776 * 0.45);
const SAYFA_UST = EKRAN.yukseklik - SAYFA;
/** Başlık alanı (ölçülen ~60). */
const UST_YUKSEKLIK = 60;

const OTEL = { lat: 40.735, lng: 31.6 };
// Kuzey–güney dizili iki durak: 2. durak en güneyde (koşudaki gibi sayfaya en yakın işaretçi o).
const DURAKLAR = [
  { lat: 40.752, lng: 31.62 },
  { lat: 40.61, lng: 31.71 },
];

/** Web Mercator: noktanın, `merkez`/`zoom` kamerasıyla haritadaki ekran konumu (px). */
function ekranda(n: Konum, merkez: Konum, zoom: number) {
  const px = (k: Konum) => {
    const s = Math.sin((k.lat * Math.PI) / 180);
    return { x: ((k.lng + 180) / 360) * 256 * 2 ** zoom, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * 2 ** zoom };
  };
  const a = px(n);
  const m = px(merkez);
  return { x: a.x - m.x + EKRAN.genislik / 2, y: a.y - m.y + EKRAN.yukseklik / 2 };
}

/** Durak pininin konumun altına taşan kısmı: kutu (kare + 2 + etiket) × (1 − çapa y). */
function altTasma(p: HaritaPini, detay: boolean) {
  const kutu = pinCapi(p) + 2 + etiketYuksekligi(detay);
  return kutu * (1 - pinCapasi(p, detay).y);
}

/** Harita.web `SigdirGit` gibi: alt kenar payı = sığdırmanın alt payı + alt sayfa. */
function kamera(alt: number) {
  const sig = gunSigdirmasi([OTEL, ...DURAKLAR], UST_YUKSEKLIK)!;
  return sigdirmaKamerasi(sig.noktalar, EKRAN, { top: sig.ust, bottom: alt + SAYFA, left: 48, right: 48 }, { kesirli: true });
}

const pinler = (secili: boolean) =>
  DURAKLAR.map((konum, i) => gunDuragiPini({ id: `gd:${i}`, konum, gunNo: 1, sira: i + 1, ad: 'Durak', puan: 4.5, yorumSayisi: 120, secili }));

describe('#1321 gün sığdırması işaretçinin alt kenarına göre', () => {
  it('alt pay = en büyük durak pininin konum altı taşması + boşluk (seçili kare, iki satırlı etiket)', () => {
    for (const secili of [false, true]) for (const detay of [false, true]) for (const p of pinler(secili)) expect(altTasma(p, detay)).toBeLessThanOrEqual(DURAK_PIN_ALT_TASMA + 1e-9);
    expect(GUN_SIGDIRMA_ALT).toBe(DURAK_PIN_ALT_TASMA + GUN_SIGDIRMA_BOSLUK);
    expect(gunSigdirmasi([OTEL], UST_YUKSEKLIK)).toEqual({ noktalar: [OTEL], ust: UST_YUKSEKLIK + GUN_SIGDIRMA_UST, alt: GUN_SIGDIRMA_ALT });
    expect(gunSigdirmasi([], UST_YUKSEKLIK)).toBeUndefined();
  });

  it('bütün durak işaretçileri (ad + puan dahil, seçili de) alt sayfanın üstünde; en alttaki ile sayfa arasında boşluk var', () => {
    const k = kamera(GUN_SIGDIRMA_ALT);
    for (const secili of [false, true])
      for (const detay of [false, true])
        for (const p of pinler(secili)) {
          const y = ekranda(p.konum, k.merkez, k.zoom).y;
          expect(y + altTasma(p, detay)).toBeLessThanOrEqual(SAYFA_UST - GUN_SIGDIRMA_BOSLUK + 0.5);
          // Üstte de tam görünür: karenin üstü başlık alanının altında.
          expect(y - pinCapi(p) / 2).toBeGreaterThanOrEqual(UST_YUKSEKLIK - 0.5);
        }
    // Otel karesi (çapa ortada) de sayfanın üstünde.
    const otel = otelPini('otel', OTEL);
    expect(ekranda(otel.konum, k.merkez, k.zoom).y + pinCapi(otel) / 2).toBeLessThan(SAYFA_UST);
  });

  it('eski pay (24, noktaya göre) koşu 21\'deki gibi en alttaki işaretçiyi sayfanın arkasına sokardı', () => {
    const k = kamera(24);
    const enAlt = pinler(false).at(-1)!;
    const y = ekranda(enAlt.konum, k.merkez, k.zoom).y;
    // Nokta payın içinde ama işaretçinin alt kenarı sayfanın üst kenarını geçiyor (koşu: 437 > 427).
    expect(y).toBeLessThan(SAYFA_UST);
    expect(y + altTasma(enAlt, false)).toBeGreaterThan(SAYFA_UST);
  });
});
