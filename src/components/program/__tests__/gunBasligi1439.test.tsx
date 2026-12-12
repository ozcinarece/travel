// #1439 (kanvas `Plan_v13_Gun` / `Plan_v13_Genel`): Program gün haritası alt sayfa başlığı — kısa gün adı, 360/390 pt'de
// kesilmeden sığma (dar sütunda üç harfli ay), alt satırda sondan "· {yol} dk yol" ve "· {n} durak" düşmesi, ekran okuyucuda
// tam gün adı.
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

import { GunBasligi, siganAday, tekSatiraSigiyor } from '../GunBasligi';
import { gunEtiketBaslik, gunEtiketKisa, gunEtiketOkunur, gunEtiketUzun } from '../GunKartlari';

const gun = (date: string | null, index = 1): Gun =>
  ({ id: 'g', trip_id: 't', index, date, start_time: null, end_time: null, order_manual: false, start_stay_id: null, end_stay_id: null }) as Gun;

// En uzun birleşimler (KK2): "Çar 30 Kasım", "Cmt 26 Aralık", "Per 30 Ağustos"; dar sütunda üç harfli ayla.
const EN_UZUNLAR: [string, string, string, string][] = [
  ['2022-11-30', 'Çar 30 Kasım', 'Çarşamba 30 Kasım', 'Çar 30 Kas'],
  ['2026-12-26', 'Cmt 26 Aralık', 'Cumartesi 26 Aralık', 'Cmt 26 Ara'],
  ['2029-08-30', 'Per 30 Ağustos', 'Perşembe 30 Ağustos', 'Per 30 Ağu'],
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
const BASLIK_SATIR = 19 * 1.2;
const OZET_SATIR = 13 * 1.2;
// jest'te onLayout yok: görünmez kopyanın sütun genişliğinde kaç satır tutacağını ölçülen genişlikten hesaplayıp yerleşimi
// biz veririz (cihazdaki `onLayout` gibi). Pay, sınırdaki metni "sığmıyor" tarafına iter.
const satirSayisi = (metin: string, stil: object, ekran: number) => Math.max(1, Math.ceil((metinGenisligi(metin, stil) + PAY) / sutun(ekran)));
const yerles = (dugum: Parameters<typeof fireEvent>[0], ekran: number, h: number) =>
  fireEvent(dugum, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: sutun(ekran), height: h } } });
const gizli = (id: string) => screen.getByTestId(id, { includeHiddenElements: true });
const gorunen = { includeHiddenElements: false } as const;

describe('#1439 düzen varsayımları program.tsx ile aynı', () => {
  it('serit, gün karesi, ⋯ ve hap ölçüleri', () => {
    expect(KAYNAK).toContain('serit: { paddingHorizontal: 16 }');
    expect(KAYNAK).toMatch(/listeBaslik: \{[^}]*flexDirection: 'row'[^}]*gap: 10/);
    expect(KAYNAK).toMatch(/gunKare: \{ width: 40,/);
    expect(KAYNAK).toMatch(/ikonDugme: \{ width: 40,/);
    expect(KAYNAK).toMatch(/haritayaDon: \{[^}]*paddingHorizontal: 12/);
    expect(KAYNAK).toContain("haritayaDonMetin: { fontFamily: yazi.ekstra, fontSize: 13");
    expect(KAYNAK).toContain('<GunBasligi gun={gun} ozetler={listeOzetleri} />');
    expect(KAYNAK).toContain("[t('program.liste.ozet', ozetP), t('program.liste.ozetKisa', ozetP), t('program.liste.ozetSaat', ozetP)]");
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
    render(<GunBasligi gun={gun('2026-12-26')} ozetler={['x']} />);
    expect(screen.getByText('Cmt 26 Aralık')).toBeTruthy();
    expect(screen.queryByText(/Cumartesi/)).toBeNull();
  });
});

describe('#1439 KK2 · 360 ve 390 pt\'de kesilmeden sığar; sığmazsa üç harfli ay', () => {
  it('eski uzun biçim 390 pt\'de sığmıyordu (hata yeniden üretilir)', () => {
    expect(metinGenisligi(gunEtiketUzun(gun('2026-12-26')), BASLIK)).toBeGreaterThan(sutun(390));
  });
  it('ay kısaltmaları tr.json\'dan', () => {
    expect(Array.from({ length: 12 }, (_, i) => t(`takvim.aylarKisa.${i + 1}`))).toEqual(['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']);
    expect(gunEtiketKisa(gun('2029-08-30'))).toBe('Per 30 Ağu');
  });

  // Bileşen sütun genişliğinde yerleştirilir; görünen başlık metni ve genişliği denetlenir.
  const gorunenBaslik = (tarih: string, ekran: number) => {
    render(<GunBasligi gun={gun(tarih)} ozetler={['x']} />);
    const tam = gunEtiketBaslik(gun(tarih));
    act(() => {
      yerles(screen.getByText(tam, gorunen), ekran, BASLIK_SATIR);
      yerles(gizli('gunBasligiOlcumBaslik'), ekran, satirSayisi(tam, BASLIK, ekran) * BASLIK_SATIR);
    });
    const metin = String(screen.getByRole('header').props.children);
    expect(metinGenisligi(metin, BASLIK) + PAY).toBeLessThanOrEqual(sutun(ekran));
    return metin;
  };
  it.each(EN_UZUNLAR)('390 pt: %s → tam ayla "%s" sığar', (tarih, kisa) => {
    expect(gorunenBaslik(tarih, 390)).toBe(kisa);
  });
  it.each(EN_UZUNLAR)('360 pt: %s → "%s" sığmaz, üç harfli ayla sığar', (tarih, kisa, _okunur, kisaAy) => {
    expect(metinGenisligi(kisa, BASLIK) + PAY).toBeGreaterThan(sutun(360));
    expect(gorunenBaslik(tarih, 360)).toBe(kisaAy);
  });
  it('ölçülmeden önce tam ay; tarihsiz günde ölçüm yok', () => {
    render(<GunBasligi gun={gun('2026-12-26')} ozetler={['x']} />);
    expect(screen.getByText('Cmt 26 Aralık', gorunen)).toBeTruthy();
    render(<GunBasligi gun={gun(null, 2)} ozetler={['x']} />);
    expect(screen.queryByTestId('gunBasligiOlcum', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText('2. gün')).toBeTruthy();
  });
  it('başlık stili ölçülenle aynı (19/800, −0,3), ölçüm kopyası da', () => {
    render(<GunBasligi gun={gun('2026-12-26')} ozetler={['x']} />);
    const st = StyleSheet.flatten(screen.getByText('Cmt 26 Aralık', gorunen).props.style);
    expect(st).toMatchObject({ fontFamily: BASLIK.fontFamily, fontSize: 19, letterSpacing: -0.3 });
    expect(StyleSheet.flatten(gizli('gunBasligiOlcumBaslik').props.style)).toMatchObject({ fontFamily: BASLIK.fontFamily, fontSize: 19, letterSpacing: -0.3 });
  });
});

describe('#1439 KK3 · alt satır; sığmazsa önce "· {yol} dk yol", sonra "· {n} durak" düşer', () => {
  const p = { bas: '09:00', bit: '13:28', n: 3, yol: 25 };
  const ozetler = [t('program.liste.ozet', p), t('program.liste.ozetKisa', p), t('program.liste.ozetSaat', p)];
  const [tam, kisa, saat] = ozetler;

  const gorunenOzet = (ekran: number) => {
    render(<GunBasligi gun={gun('2026-12-26')} ozetler={ozetler} />);
    act(() => {
      yerles(screen.getByText(tam, gorunen), ekran, OZET_SATIR);
      yerles(gizli('gunBasligiOlcumOzet0'), ekran, satirSayisi(tam, OZET, ekran) * OZET_SATIR);
      yerles(gizli('gunBasligiOlcumOzet1'), ekran, satirSayisi(kisa, OZET, ekran) * OZET_SATIR);
    });
    const metin = ozetler.find((m) => screen.queryByText(m, gorunen));
    expect(metin).toBeDefined();
    expect(metinGenisligi(metin!, OZET) + PAY).toBeLessThanOrEqual(sutun(ekran));
    return metin;
  };

  it('metinler', () => {
    expect(ozetler).toEqual(['09:00 – 13:28 · 3 durak · 25 dk yol', '09:00 – 13:28 · 3 durak', '09:00 – 13:28']);
  });
  it('390 pt: "· 25 dk yol" düşer, "09:00 – 13:28 · 3 durak" sığar', () => {
    expect(metinGenisligi(tam, OZET)).toBeGreaterThan(sutun(390));
    expect(gorunenOzet(390)).toBe('09:00 – 13:28 · 3 durak');
  });
  it('360 pt: "· 3 durak" da düşer, "09:00 – 13:28" sığar', () => {
    expect(metinGenisligi(kisa, OZET)).toBeGreaterThan(sutun(360));
    expect(gorunenOzet(360)).toBe('09:00 – 13:28');
  });
  it('geniş sütunda tam hali kalır', () => {
    expect(gorunenOzet(600)).toBe(tam);
  });

  it('seçim: ölçülmeden önce ilk aday, sığan ilk aday, hiçbiri sığmazsa sonuncusu', () => {
    expect(tekSatiraSigiyor(0, 40)).toBe(true);
    expect(tekSatiraSigiyor(15.6, undefined)).toBe(true);
    expect(tekSatiraSigiyor(15.6, 15.6)).toBe(true);
    expect(tekSatiraSigiyor(15.6, 31.2)).toBe(false);
    expect(siganAday(3, 15.6, [])).toBe(0);
    expect(siganAday(3, 15.6, [31.2, 15.6])).toBe(1);
    expect(siganAday(3, 15.6, [31.2, 31.2])).toBe(2);
    expect(siganAday(1, 15.6, [])).toBe(0);
  });
  it('tek aday (boş gün, hesaplanıyor) ölçülmez, hep gösterilir', () => {
    render(<GunBasligi gun={gun(null, 1)} ozetler={[saat]} />);
    expect(screen.queryByTestId('gunBasligiOlcum', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText(saat)).toBeTruthy();
  });
  it('ölçüm kopyası ekran okuyucudan gizli', () => {
    render(<GunBasligi gun={gun('2026-12-26')} ozetler={ozetler} />);
    expect(gizli('gunBasligiOlcum').props).toMatchObject({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', 'aria-hidden': true });
  });
});

describe('#1439 KK4 · ekran okuyucu tam gün adını okur', () => {
  it.each(EN_UZUNLAR)('%s → "%s" görünür, "%s" okunur', (tarih, kisa, okunur) => {
    expect(gunEtiketOkunur(gun(tarih))).toBe(okunur);
    render(<GunBasligi gun={gun(tarih)} ozetler={['x']} />);
    const baslik = screen.getByText(kisa);
    expect(baslik.props.accessibilityLabel).toBe(okunur);
    expect(baslik.props.accessibilityRole).toBe('header');
    expect(screen.getByLabelText(okunur)).toBeTruthy();
  });
  it('üç harfli ay gösterilirken de tam ad okunur', () => {
    render(<GunBasligi gun={gun('2026-12-26')} ozetler={['x']} />);
    act(() => {
      yerles(screen.getByText('Cmt 26 Aralık', gorunen), 360, BASLIK_SATIR);
      yerles(gizli('gunBasligiOlcumBaslik'), 360, 2 * BASLIK_SATIR);
    });
    expect(screen.getByText('Cmt 26 Ara', gorunen).props.accessibilityLabel).toBe('Cumartesi 26 Aralık');
    expect(screen.getByLabelText('Cumartesi 26 Aralık')).toBeTruthy();
  });
  it('tarihsiz günde okunan da görünenle aynı', () => {
    expect(gunEtiketOkunur(gun(null, 2))).toBe('2. gün');
  });
});
