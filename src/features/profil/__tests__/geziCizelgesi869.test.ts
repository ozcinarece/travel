// #869 KK7 (kanvas r39 `Profil_v28_Geziler`, not `nProf28`): Geziler zaman çizelgesinin saf hesapları — yıl süzgeci, sıra,
// "Yaklaşan · N gün" (gezinin saat dilimiyle), tarih rozeti, kısa aralık, ilk 3 durak, 3 karo.
import { describe, expect, it } from '@jest/globals';

import {
  cizelgeSirasi,
  fotoKarolari,
  gecerliYil,
  gezilerYillari,
  ilkDuraklar,
  kisaAralik,
  tarihRozeti,
  yaklasanGun,
  yilaGoreSuz,
} from '@/features/profil/geziCizelgesi';
import { gunRengi } from '@/theme';

const g = (id: string, start_date: string, end_date = start_date, tz = 'Europe/Istanbul') => ({ id, start_date, end_date, tz });

describe('#869 KK7 yıl süzgeci ve sıra', () => {
  const geziler = [g('a', '2025-04-10', '2025-04-12'), g('b', '2026-12-18', '2026-12-20'), g('c', '2026-09-25', '2026-09-28'), g('d', '2026-10-16', '2026-10-18')];

  it('yıllar yeniden eskiye, tekil', () => {
    expect(gezilerYillari(geziler)).toEqual([2026, 2025]);
    expect(gezilerYillari([])).toEqual([]);
  });

  it('seçili yıla göre süzer; listede olmayan yıl Tümü olur', () => {
    expect(yilaGoreSuz(geziler, 2025).map((x) => x.id)).toEqual(['a']);
    expect(yilaGoreSuz(geziler, 'tumu')).toHaveLength(4);
    expect(gecerliYil(2024, [2026, 2025])).toBe('tumu');
    expect(gecerliYil(2025, [2026, 2025])).toBe(2025);
  });

  it('zaman çizelgesi yeniden eskiye (yaklaşan en üstte); aynı başlangıçta önce geç biten', () => {
    expect(cizelgeSirasi(geziler).map((x) => x.id)).toEqual(['b', 'd', 'c', 'a']);
    expect(cizelgeSirasi([g('x', '2026-05-01', '2026-05-02'), g('y', '2026-05-01', '2026-05-04')]).map((x) => x.id)).toEqual(['y', 'x']);
  });
});

describe('#869 KK7 "Yaklaşan · N gün"', () => {
  it('gezinin saat dilimine göre kalan gün; başladıysa ya da bittiyse null', () => {
    const an = new Date('2026-12-01T22:30:00Z'); // İstanbul'da 2 Aralık 01:30, Londra'da hâlâ 1 Aralık.
    expect(yaklasanGun(g('a', '2026-12-18'), an)).toBe(16);
    expect(yaklasanGun(g('a', '2026-12-18', '2026-12-18', 'Europe/London'), an)).toBe(17);
    expect(yaklasanGun(g('a', '2026-12-03'), an)).toBe(1);
    expect(yaklasanGun(g('a', '2026-12-02', '2026-12-04'), an)).toBeNull();
    expect(yaklasanGun(g('a', '2026-11-20', '2026-11-22'), an)).toBeNull();
  });
});

describe('#869 KK7 tarih rozeti ve aralık', () => {
  it('AY / YY Türkçe büyük harf', () => {
    expect(tarihRozeti('2026-12-18')).toEqual({ ay: 'ARA', yil: '26' });
    expect(tarihRozeti('2026-04-01')).toEqual({ ay: 'NİS', yil: '26' });
    expect(tarihRozeti('2009-10-01')).toEqual({ ay: 'EKİ', yil: '09' });
  });

  it('kısa aralık: aynı ay, ay aşan, yıl aşan, tek gün', () => {
    expect(kisaAralik('2026-12-18', '2026-12-20')).toBe('18–20 Ara');
    expect(kisaAralik('2026-10-28', '2026-11-02')).toBe('28 Eki – 2 Kas');
    expect(kisaAralik('2026-12-30', '2027-01-02')).toBe('30 Ara 2026 – 2 Oca 2027');
    expect(kisaAralik('2026-12-18', '2026-12-18')).toBe('18 Ara');
  });
});

describe('#869 KK7 ilk 3 durak', () => {
  const ad = (id: string) => ({ p1: 'Gölcük', p2: 'Abant', p3: 'Kökez', p4: 'Yedigöller' })[id] ?? null;

  it('ilk 3 durağın adı " · " ile; ad bilinmiyorsa kategori, aynı metin iki kez yazılmaz', () => {
    const d = (place_id: string, primary_type: string | null = null) => ({ place_id, primary_type });
    expect(ilkDuraklar([d('p1'), d('p2'), d('p3'), d('p4')], ad)).toBe('Gölcük · Abant · Kökez');
    expect(ilkDuraklar([d('p1'), d('x', 'museum')], ad)).toBe('Gölcük · Müze');
    expect(ilkDuraklar([d('x', 'museum'), d('y', 'museum')], ad)).toBe('Müze');
    expect(ilkDuraklar([], ad)).toBeNull();
    expect(ilkDuraklar(undefined, ad)).toBeNull();
  });
});

describe('#869 KK7 3 karo', () => {
  const imzali = (yol: string) => (yol.startsWith('ok/') ? `https://kova.test/${yol}?imza` : null);

  it('önce sohbet fotoğrafları (imzalı adresi gelenler), sonra hazır gezi kapağı, kalan gün renkli boş karo', () => {
    expect(fotoKarolari({ fotolar: ['ok/1.jpg', 'ok/2.jpg', 'ok/3.jpg'], kapak: 'https://icerik.test/k.jpg' }, imzali).map((k) => k.tur)).toEqual(['foto', 'foto', 'foto']);
    expect(fotoKarolari({ fotolar: ['ok/1.jpg'], kapak: 'https://icerik.test/k.jpg' }, imzali)).toEqual([
      { tur: 'foto', uri: 'https://kova.test/ok/1.jpg?imza' },
      { tur: 'kapak', uri: 'https://icerik.test/k.jpg' },
      { tur: 'bos', renk: gunRengi(3) },
    ]);
    // İmzalanamayan (henüz gelmeyen) fotoğraf karo olmaz.
    expect(fotoKarolari({ fotolar: ['yok/1.jpg'], kapak: null }, imzali)).toEqual([
      { tur: 'bos', renk: gunRengi(1) },
      { tur: 'bos', renk: gunRengi(2) },
      { tur: 'bos', renk: gunRengi(3) },
    ]);
    expect(fotoKarolari({}, imzali).map((k) => k.tur)).toEqual(['bos', 'bos', 'bos']);
  });
});
