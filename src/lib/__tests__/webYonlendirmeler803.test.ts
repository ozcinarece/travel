// #803 KK7 · KK8: web'de `/r/h/{slug}` hazır gezi paylaş sayfasına gider; eski `/gezi/{slug}` linkleri ona 301'lenir ve bu
// kural tam uygulamanın `/gezi/:slug` sayfa kuralından önce yazılır (Pages ilk eşleşeni uygular). Web giriş dosyası aynı
// bileşeni dışa aktarır (kopya yok).
import { describe, expect, it } from '@jest/globals';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BETIK = path.join(__dirname, '../../../scripts/web-yonlendirmeler.js');

function derle(sayfalar: Record<string, string>): string[] {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-'));
  for (const [ad, icerik] of Object.entries(sayfalar)) {
    fs.mkdirSync(path.dirname(path.join(kok, ad)), { recursive: true });
    fs.writeFileSync(path.join(kok, ad), icerik);
  }
  execFileSync('node', [BETIK, kok], { stdio: 'pipe' });
  return fs.readFileSync(path.join(kok, '_redirects'), 'utf8').trim().split('\n');
}

describe('#803 web yönlendirmeleri', () => {
  it('KK7: /r/h/:slug kendi sayfasına; /r/:token kuralından önce', () => {
    const kurallar = derle({ 'r/[token].html': 'davet', 'r/g/[token].html': 'paylasim', 'r/h/[slug].html': 'hazir', 'gezi/[slug].html': 'gezi' });
    const hi = kurallar.indexOf('/r/h/:slug /r/h/_slug 200');
    expect(hi).toBeGreaterThanOrEqual(0);
    expect(kurallar.indexOf('/r/:token /r/_token 200')).toBeGreaterThan(hi);
    expect(kurallar).toContain('/r/g/:token /r/g/_token 200');
  });

  it('KK8: /gezi/:slug → /r/h/:slug?eski=1 301 (KK9 olayı yazılmaz), tam uygulamanın /gezi/:slug sayfa kuralından önce (ilk satır)', () => {
    const kurallar = derle({ 'r/[token].html': 'davet', 'r/h/[slug].html': 'hazir', 'gezi/[slug].html': 'gezi' });
    expect(kurallar[0]).toBe('/gezi/:slug /r/h/:slug?eski=1 301');
    const sayfa = kurallar.indexOf('/gezi/:slug /gezi/_slug 200');
    expect(sayfa).toBeGreaterThan(0);
    expect(kurallar.filter((k) => k.startsWith('/gezi/:slug '))).toHaveLength(2);
  });

  it('hazır gezi sayfası yoksa 301 yazılmaz (olmayan sayfaya yönlendirme yok)', () => {
    const kurallar = derle({ 'r/[token].html': 'davet', 'gezi/[slug].html': 'gezi' });
    expect(kurallar.some((k) => k.includes('/r/h/'))).toBe(false);
  });

  it('KK7: web giriş dosyası uygulamanın bileşenini dışa aktarır (kopya yok)', () => {
    const kaynak = fs.readFileSync(path.join(__dirname, '../../davet-web/r/h/[slug].tsx'), 'utf8');
    expect(kaynak).toMatch(/export \{ default \} from '@\/app\/r\/h\/\[slug\]';/);
    expect(kaynak.split('\n').filter((s) => s.trim() && !s.startsWith('//'))).toHaveLength(1);
  });
});
