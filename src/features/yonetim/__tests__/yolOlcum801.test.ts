import { describe, expect, it } from '@jest/globals';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { yolSatiri } from '../genelBakis';
import { ogrenmeMetni } from '../yolFiyat';

const ist = (kesinlesen: number, gercek: number | null = null, sapma: number | null = null) => ({
  yol_cifti_id: 'c1',
  kesinlesen,
  ortanca_gercek_kurus: gercek,
  ortanca_sapma_yuzde: sapma,
});

// #801 KK2: 1–2 kesinleşmede N görünür, ortanca "—"; 0'da "Kesinleşen: —".
describe('#801 KK2 az veri', () => {
  it('1–2 kesinleşme: "Kesinleşen N · —"', () => {
    expect(ogrenmeMetni(ist(1))).toBe('Kesinleşen 1 · —');
    expect(ogrenmeMetni(ist(2))).toBe('Kesinleşen 2 · —');
  });

  it('0 kesinleşme: "Kesinleşen: —"', () => {
    expect(ogrenmeMetni(ist(0))).toBe('Kesinleşen: —');
    expect(ogrenmeMetni(undefined)).toBe('Kesinleşen: —');
  });

  it('3 ve üstü ama ortanca boş gelirse de N görünür', () => {
    expect(ogrenmeMetni(ist(3))).toBe('Kesinleşen 3 · —');
  });
});

// #801 KK3: ortanca gerçek tam lira. #811 KK1: sapma işaretli (artı: tahmin düşük kaldı, eksi: yüksek kaldı), 0'da işaretsiz.
describe('#801 KK3 · #811 KK1 tam lira ve işaretli sapma', () => {
  it('ortanca gerçek kuruşsuz', () => {
    expect(ogrenmeMetni(ist(4, 124049, 3))).toBe('Kesinleşen 4 · ortanca gerçek 1.240 ₺ · ortanca sapma +%3');
    expect(ogrenmeMetni(ist(4, 124050, 3))).toBe('Kesinleşen 4 · ortanca gerçek 1.241 ₺ · ortanca sapma +%3');
  });

  it('sapma artı, eksi ve sıfır', () => {
    expect(ogrenmeMetni(ist(7, 312100, 9))).toBe('Kesinleşen 7 · ortanca gerçek 3.121 ₺ · ortanca sapma +%9');
    expect(ogrenmeMetni(ist(7, 312100, -4))).toBe('Kesinleşen 7 · ortanca gerçek 3.121 ₺ · ortanca sapma −%4');
    expect(ogrenmeMetni(ist(7, 312100, 0))).toBe('Kesinleşen 7 · ortanca gerçek 3.121 ₺ · ortanca sapma %0');
  });
});

const yol = (acildi: number, oy: number, taslak: number, olay_var = true) => ({ olay_var, acildi, oy, taslak });

// #801 KK5–KK6: Genel bakış yol satırı.
describe('#801 KK5–KK6 yol satırı', () => {
  it('hiç olay yok: veri bekleniyor', () => {
    expect(yolSatiri(yol(0, 0, 0, false))).toBe('Yol: veri bekleniyor');
  });

  it('seçili dönemde olay yok: "bu dönemde yok"', () => {
    expect(yolSatiri(yol(0, 0, 0))).toBe('Yol · bu dönemde yok');
  });

  it('açılış olayı yokken oy ya da taslak var: "açılış bekleniyor", ters huni yok', () => {
    expect(yolSatiri(yol(0, 5, 2))).toBe('Yol: açılış bekleniyor → 5 oy → 2 taslak');
    expect(yolSatiri(yol(0, 0, 1))).toBe('Yol: açılış bekleniyor → 0 oy → 1 taslak');
  });

  it('açılış varsa olağan huni', () => {
    expect(yolSatiri(yol(1200, 40, 3))).toBe('Yol: 1.200 açıldı → 40 oy → 3 taslak');
    expect(yolSatiri(yol(40, 40, 3))).toBe('Yol: 40 açıldı → 40 oy → 3 taslak');
  });

  // #811 KK2: dönemde 0 < açıldı < oy (sayım #790'la başladı): açıldı'nın yanında kısa not, huni ters okunmaz.
  it('kısmi açılış: açıldı oydan azsa not', () => {
    expect(yolSatiri(yol(3, 12, 2))).toBe('Yol: 3 açıldı (açılış sayımı sonradan başladı; oy değişikliği de sayılır) → 12 oy → 2 taslak');
  });
});

// #801 KK+2: BO hunisi `yol_acildi`'nin `tur` alanını okumaz (açılışta tur her zaman 'araba', olay.ts:3).
describe('#801 KK+2 huni tur alanını okumaz', () => {
  it('yonetim_olcum_hunisi yol olaylarını yalnız sayar', () => {
    const goc = join(__dirname, '../../../../supabase/migrations');
    const son = readdirSync(goc)
      .filter((f) => readFileSync(join(goc, f), 'utf8').includes('function public.yonetim_olcum_hunisi'))
      .sort()
      .pop()!;
    const sql = readFileSync(join(goc, son), 'utf8');
    // #811 KK4: gövde dosya sonuna kadar değil, fonksiyonun kendi `$$ … $$` sınırına kadar.
    const bas = sql.indexOf('$$', sql.indexOf('function public.yonetim_olcum_hunisi'));
    const son2 = sql.indexOf('$$', bas + 2);
    expect(bas).toBeGreaterThan(-1);
    expect(son2).toBeGreaterThan(bas);
    const govde = sql.slice(bas, son2 + 2);
    expect(govde).toContain("'yol_acildi'");
    expect(govde).not.toMatch(/meta\s*->>?\s*'tur'/);
    expect(govde).not.toMatch(/meta\s*@>/);
  });
});
