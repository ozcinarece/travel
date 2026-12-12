// #1439 (kanvas `Plan_v13_Gun` / `Plan_v13_Genel`): Program gün haritası alt sayfa başlığı — kısa gün adı, 360/390 pt'de
// kesilmeden sığma, alt satırda "· {yol} dk yol" düşmesi, ekran okuyucuda tam gün adı.
// Genişlikler uygulamanın Figtree TTF'lerinden ölçülür (`testYardim/yaziOlcumu`); sütun genişliği program.tsx'teki başlık
// satırının stillerinden (aşağıda kaynaktan okunup doğrulanır).
import { describe, expect, it } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import { StyleSheet } from 'react-native';

import { t } from '@/i18n';
import type { Gun } from '@/lib/tipler';
import { metinGenisligi } from '@/testYardim/yaziOlcumu';
import { baslikStili, yazi } from '@/theme';

import { GunBasligi, ozetSigiyor } from '../GunBasligi';
import { gunEtiketBaslik, gunEtiketOkunur, gunEtiketUzun } from '../GunKartlari';

const gun = (date: string | null, index = 1): Gun =>
  ({ id: 'g', trip_id: 't', index, date, start_time: null, end_time: null, order_manual: false, start_stay_id: null, end_stay_id: null }) as Gun;

// En uzun birleşimler (KK2): "Çar 30 Kasım", "Cmt 26 Aralık", "Per 30 Ağustos".
const EN_UZUNLAR: [string, string, string][] = [
  ['2022-11-30', 'Çar 30 Kasım', 'Çarşamba 30 Kasım'],
  ['2026-12-26', 'Cmt 26 Aralık', 'Cumartesi 26 Aralık'],
  ['2029-08-30', 'Per 30 Ağustos', 'Perşembe 30 Ağustos'],
];

// program.tsx başlık satırı: serit iç boşluğu 16 + 16 · gün karesi 40 · gap 10 · [başlık sütunu] · gap 10 · ⋯ 40 · gap 10 ·
// "Haritaya dön" hapı (metin 13/800 + 12 + 12). Alt sayfa ekran genişliğinde.
const KAYNAK = readFileSync(join(__dirname, '../../../app/seyahat/[id]/(sekmeler)/program.tsx'), 'utf8');
const HAP = 12 * 2 + metinGenisligi(t('program.liste.haritayaDon'), { fontFamily: yazi.ekstra, fontSize: 13 });
const sutun = (ekran: number) => ekran - 16 * 2 - 40 - 10 - 10 - 40 - 10 - HAP;
const BASLIK = baslikStili(19);
const OZET = { fontFamily: yazi.normal, fontSize: 13 };
// Kerning yok sayıldığı için 2 pt pay.
const PAY = 2;

describe('#1439 düzen varsayımları program.tsx ile aynı', () => {
  it('serit, gün karesi, ⋯ ve hap ölçüleri', () => {
    expect(KAYNAK).toContain('serit: { paddingHorizontal: 16 }');
    expect(KAYNAK).toMatch(/listeBaslik: \{[^}]*flexDirection: 'row'[^}]*gap: 10/);
    expect(KAYNAK).toMatch(/gunKare: \{ width: 40,/);
    expect(KAYNAK).toMatch(/ikonDugme: \{ width: 40,/);
    expect(KAYNAK).toMatch(/haritayaDon: \{[^}]*paddingHorizontal: 12/);
    expect(KAYNAK).toContain("haritayaDonMetin: { fontFamily: yazi.ekstra, fontSize: 13");
    expect(KAYNAK).toContain('<GunBasligi gun={gun} ozet={listeOzeti} ozetKisa={listeOzetiKisa} />');
  });
});

describe('#1439 KK1 · başlık kısa gün adıyla', () => {
  it.each(EN_UZUNLAR)('%s → "%s" (virgülsüz, tam ay)', (tarih, kisa) => {
    expect(gunEtiketBaslik(gun(tarih))).toBe(kisa);
  });
  it('tarihsiz günde bugünkü metin', () => {
    expect(gunEtiketBaslik(gun(null, 3))).toBe(gunEtiketUzun(gun(null, 3)));
    expect(gunEtiketBaslik(gun(null, 3))).toBe('3. gün');
  });
  it('başlık bileşende kısa adla çizilir', () => {
    render(<GunBasligi gun={gun('2026-12-26')} ozet="x" />);
    expect(screen.getByText('Cmt 26 Aralık')).toBeTruthy();
    expect(screen.queryByText(/Cumartesi/)).toBeNull();
  });
});

describe('#1439 KK2 · 360 ve 390 pt\'de kesilmeden sığar', () => {
  it('eski uzun biçim 390 pt\'de sığmıyordu (hata yeniden üretilir)', () => {
    expect(metinGenisligi(gunEtiketUzun(gun('2026-12-26')), BASLIK)).toBeGreaterThan(sutun(390));
  });
  const sigar = (tarih: string, ekran: number) => expect(metinGenisligi(gunEtiketBaslik(gun(tarih)), BASLIK) + PAY).toBeLessThanOrEqual(sutun(ekran));
  it.each(EN_UZUNLAR)('390 pt: %s → "%s" sığar', (tarih) => sigar(tarih, 390));
  // BİLİNEN AÇIK (Ürün kararı bekliyor): 360 pt'de "Haritaya dön" hapı (102,6 pt) varken sütun 115,4 pt; "Çar 30 Kasım" 114,5
  // (kerning payı içinde, sınırda), "Cmt 26 Aralık" 118,3, "Per 30 Ağustos" 131,1 pt. Düzen değişmeden KK2 360'ta
  // karşılanamıyor. Düzeltilince `it.failing` → `it`.
  it.failing.each(EN_UZUNLAR)('360 pt: %s → "%s" sığar (bilinen açık)', (tarih) => sigar(tarih, 360));
  it('başlık stili ölçülenle aynı (19/800, −0,3)', () => {
    render(<GunBasligi gun={gun('2026-12-26')} ozet="x" />);
    const st = StyleSheet.flatten(screen.getByText('Cmt 26 Aralık').props.style);
    expect(st).toMatchObject({ fontFamily: BASLIK.fontFamily, fontSize: 19, letterSpacing: -0.3 });
  });
});

describe('#1439 KK3 · alt satır; sığmazsa "· {yol} dk yol" düşer', () => {
  const tam = t('program.liste.ozet', { bas: '09:00', bit: '13:28', n: 3, yol: 25 });
  const kisa = t('program.liste.ozetKisa', { bas: '09:00', bit: '13:28', n: 3 });
  const SATIR = 13 * 1.2;
  // jest'te onLayout yok: sütun genişliğinde kaç satır tutacağını ölçülen genişlikten hesaplayıp yerleşimi biz veririz.
  const yerlestir = (ekran: number) => {
    render(<GunBasligi gun={gun('2026-12-26')} ozet={tam} ozetKisa={kisa} />);
    const satir = Math.ceil((metinGenisligi(tam, OZET) + PAY) / sutun(ekran));
    const olcum = screen.getByTestId('gunBasligiOzetOlcum', { includeHiddenElements: true });
    const gizliMetin = olcum.findAll((n) => typeof n.props.onLayout === 'function')[0];
    act(() => {
      fireEvent(screen.getByText(tam, { includeHiddenElements: false }), 'layout', { nativeEvent: { layout: { width: sutun(ekran), height: SATIR } } });
      fireEvent(gizliMetin, 'layout', { nativeEvent: { layout: { width: sutun(ekran), height: satir * SATIR } } });
    });
  };

  it('metinler', () => {
    expect(tam).toBe('09:00 – 13:28 · 3 durak · 25 dk yol');
    expect(kisa).toBe('09:00 – 13:28 · 3 durak');
  });

  const gorunenOzet = (ekran: number) => {
    yerlestir(ekran);
    const sigiyor = metinGenisligi(tam, OZET) + PAY <= sutun(ekran);
    const gorunen = sigiyor ? tam : kisa;
    expect(screen.getByText(gorunen, { includeHiddenElements: false })).toBeTruthy();
    if (!sigiyor) expect(screen.queryByText(tam, { includeHiddenElements: false })).toBeNull();
    return gorunen;
  };

  it('390 pt: gösterilen satır sığar, saat aralığı ve durak sayısı kalır', () => {
    expect(metinGenisligi(gorunenOzet(390), OZET) + PAY).toBeLessThanOrEqual(sutun(390));
  });

  it('360 pt: tam hali sığmaz → "· 25 dk yol" düşer', () => {
    expect(gorunenOzet(360)).toBe(kisa);
  });

  // BİLİNEN AÇIK (Ürün kararı bekliyor): 360 pt'de kısa hali de (132,4 pt) 115,4 pt'lik sütuna sığmaz.
  it.failing('360 pt: kısa hali sığar (bilinen açık)', () => {
    expect(metinGenisligi(gorunenOzet(360), OZET) + PAY).toBeLessThanOrEqual(sutun(360));
  });

  it('390 pt\'de "Haritaya dön" varken tam hali sığmaz → kısa hali gösterilir', () => {
    expect(metinGenisligi(tam, OZET)).toBeGreaterThan(sutun(390));
    yerlestir(390);
    expect(screen.getByText(kisa, { includeHiddenElements: false })).toBeTruthy();
  });

  it('ölçülmeden önce ve sığınca tam hali; kısa hali yoksa hep tam', () => {
    expect(ozetSigiyor(0, 0)).toBe(true);
    expect(ozetSigiyor(15.6, 15.6)).toBe(true);
    expect(ozetSigiyor(15.6, 31.2)).toBe(false);
    render(<GunBasligi gun={gun('2026-12-26')} ozet={tam} ozetKisa={null} />);
    expect(screen.queryByTestId('gunBasligiOzetOlcum', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText(tam)).toBeTruthy();
  });

  it('ölçüm kopyası ekran okuyucudan gizli', () => {
    render(<GunBasligi gun={gun('2026-12-26')} ozet={tam} ozetKisa={kisa} />);
    const olcum = screen.getByTestId('gunBasligiOzetOlcum', { includeHiddenElements: true });
    expect(olcum.props).toMatchObject({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', 'aria-hidden': true });
  });
});

describe('#1439 KK4 · ekran okuyucu tam gün adını okur', () => {
  it.each(EN_UZUNLAR)('%s → "%s" görünür, "%s" okunur', (tarih, kisa, okunur) => {
    expect(gunEtiketOkunur(gun(tarih))).toBe(okunur);
    render(<GunBasligi gun={gun(tarih)} ozet="x" />);
    const baslik = screen.getByText(kisa);
    expect(baslik.props.accessibilityLabel).toBe(okunur);
    expect(baslik.props.accessibilityRole).toBe('header');
    expect(screen.getByLabelText(okunur)).toBeTruthy();
  });
  it('tarihsiz günde okunan da görünenle aynı', () => {
    expect(gunEtiketOkunur(gun(null, 2))).toBe('2. gün');
  });
});
