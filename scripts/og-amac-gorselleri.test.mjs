// #715 KK1: amaç zemini önizleme görselleri (kanvas 3f): depodaki PNG'ler, ölçü, SVG kaynağı ve web derlemesine kopyalama.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AMAC_OG_IKONLARI, AMAC_OG_TONLARI, OG_OLCU, amacOgDosyasi, amacOgSvg } from './og-amac-gorselleri.mjs';
import { amacGorselleriniKopyala } from './web-davet-og.mjs';

const KAYNAK = fileURLToPath(new URL('../assets/og/', import.meta.url));
const TONLAR = ['kultur_tarih', 'lezzet', 'doga', 'yavas', 'gece', 'cocuklu', 'yok'];

/** PNG başlığından (IHDR) genişlik ve yükseklik. */
function pngOlcu(dosya) {
  const b = readFileSync(dosya);
  assert.equal(b.subarray(1, 4).toString('latin1'), 'PNG', dosya);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

test('yedi amaç için depoda 1200×630 PNG var (ve fazlası yok)', () => {
  assert.deepEqual(Object.keys(AMAC_OG_TONLARI), TONLAR);
  assert.deepEqual(Object.keys(AMAC_OG_IKONLARI), TONLAR);
  assert.deepEqual(readdirSync(KAYNAK).sort(), TONLAR.map(amacOgDosyasi).sort());
  for (const ton of TONLAR) assert.deepEqual(pngOlcu(path.join(KAYNAK, amacOgDosyasi(ton))), [1200, 630], ton);
});

test('SVG kanvas 3f ölçülerinde: daire 121 px (sol alttan 38), ikon 71 px, logo 121×72 (sağ üstten 38), metin yok', () => {
  assert.deepEqual(OG_OLCU, { genislik: 1200, yukseklik: 630, kenar: 38, daire: 121, daireKose: 60, ikon: 71, logoGenislik: 121, logoYukseklik: 72 });
  const svg = amacOgSvg('lezzet');
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="1200" height="630"/);
  assert.match(svg, /viewBox="0 0 358 230" preserveAspectRatio="none"><rect width="358" height="230" fill="#FFE2CC"\/><path d="M0 230 L0 138 L70 87 L140 143 L220 69 L300 127 L358 97 L358 230 Z" fill="#FF9A4D" opacity="0.85"\/>/);
  assert.match(svg, /<rect x="38" y="471" width="121" height="121" rx="60" ry="60" fill="#C25200"\/>/);
  assert.match(svg, /<svg x="63" y="496" width="71" height="71" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.2"/);
  assert.ok(svg.includes('<path d="' + AMAC_OG_IKONLARI.lezzet + '"/>'));
  assert.match(svg, /<svg x="1041" y="38" width="121" height="72" viewBox="0 0 80 48">/);
  assert.match(svg, /stroke-dasharray="7 4\.5"/);
  assert.doesNotMatch(svg, /<text|font/);
  assert.throws(() => amacOgSvg('deniz'));
});

test('web derlemesi: yedi görsel dist/og/amac-<ton>.png; biri eksikse durur', () => {
  const dist = mkdtempSync(path.join(tmpdir(), 'og-amac-'));
  const bos = mkdtempSync(path.join(tmpdir(), 'og-amac-bos-'));
  try {
    const yazilan = amacGorselleriniKopyala(dist);
    assert.deepEqual(yazilan, TONLAR.map((t) => 'og/amac-' + t + '.png'));
    for (const y of yazilan) assert.deepEqual(pngOlcu(path.join(dist, y)), [1200, 630], y);
    assert.throws(() => amacGorselleriniKopyala(dist, bos), /amaç görseli yok: amac-kultur_tarih\.png/);
  } finally {
    rmSync(dist, { recursive: true, force: true });
    rmSync(bos, { recursive: true, force: true });
  }
});
