// #1439 (kanvas `Plan_v13_Gun` / `Plan_v13_Genel`): Program gün haritası alt sayfa başlığı — kısa gün adı, 360/390 pt'de
// kesilmeden sığma (dar sütunda üç harfli ay), alt satırda sondan "· {yol} dk yol" ve "· {n} durak" düşmesi, ekran okuyucuda
// tam gün adı.
// Genişlikler uygulamanın Figtree TTF'lerinden ölçülür (`testYardim/yaziOlcumu`); sütun genişliği program.tsx'teki başlık
// satırının ölçülerinden (`testYardim/gunBasligiDuzeni`; #1463 KK4: gerçek ekranda çizilip `planSekmesi.test.tsx`'te doğrulanır).
import { describe, expect, it } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { t } from '@/i18n';
import type { Gun } from '@/lib/tipler';
import { gunBasligiSutunu } from '@/testYardim/gunBasligiDuzeni';
import { metinGenisligi } from '@/testYardim/yaziOlcumu';
import { baslikStili, yazi } from '@/theme';

import { GunBasligi, gunBaslikAdaylari, olcumStili, siganAday, tekSatiraSigiyor } from '../GunBasligi';
import { gunEtiketBaslik, gunEtiketKisa, gunEtiketOkunur, gunEtiketUzun } from '../GunKartlari';

const gun = (date: string | null, index = 1): Gun =>
  ({ id: 'g', trip_id: 't', index, date, start_time: null, end_time: null, order_manual: false, start_stay_id: null, end_stay_id: null }) as Gun;

// En uzun birleşimler (KK2): "Çar 30 Kasım", "Cmt 26 Aralık", "Per 30 Ağustos"; dar sütunda üç harfli ayla.
const EN_UZUNLAR: [string, string, string, string][] = [
  ['2022-11-30', 'Çar 30 Kasım', 'Çarşamba 30 Kasım', 'Çar 30 Kas'],
  ['2026-12-26', 'Cmt 26 Aralık', 'Cumartesi 26 Aralık', 'Cmt 26 Ara'],
  ['2029-08-30', 'Per 30 Ağustos', 'Perşembe 30 Ağustos', 'Per 30 Ağu'],
];

const sutun = gunBasligiSutunu;
// #1577 KK2: başlık 15/700 (önce 19/800 başlık yazısı).
const BASLIK = { fontFamily: yazi.kalin, fontSize: 15 };
const OZET = { fontFamily: yazi.normal, fontSize: 13 };
// Kerning yok sayıldığı için 2 pt pay.
const PAY = 2;
const BASLIK_SATIR = 20;
const OZET_SATIR = 13 * 1.2;
// jest'te onLayout yok: görünmez kopyanın sütun genişliğinde kaç satır tutacağını ölçülen genişlikten hesaplayıp yerleşimi
// biz veririz (cihazdaki `onLayout` gibi). Pay, sınırdaki metni "sığmıyor" tarafına iter.
const satirSayisi = (metin: string, stil: object, ekran: number) => Math.max(1, Math.ceil((metinGenisligi(metin, stil) + PAY) / sutun(ekran)));
const yerles = (dugum: Parameters<typeof fireEvent>[0], ekran: number, h: number) =>
  fireEvent(dugum, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: sutun(ekran), height: h } } });
const gizli = (id: string) => screen.getByTestId(id, { includeHiddenElements: true });
const gorunen = { includeHiddenElements: false } as const;

describe('#1439 KK1 · başlık kısa gün adıyla', () => {
  it.each(EN_UZUNLAR)('%s → "%s" (virgülsüz, tam ay)', (tarih, kisa) => {
    expect(gunEtiketBaslik(gun(tarih))).toBe(kisa);
  });
  it('tarihsiz günde bugünkü metin', () => {
    expect(gunEtiketBaslik(gun(null, 3))).toBe(gunEtiketUzun(gun(null, 3)));
    expect(gunEtiketBaslik(gun(null, 3))).toBe('3. gün');
  });
  it('#1577 KK2: başlık bileşende "1. gün · Cmt 26 Aralık"', () => {
    render(<GunBasligi gun={gun('2026-12-26')} ozetler={['x']} />);
    expect(screen.getByText('1. gün · Cmt 26 Aralık')).toBeTruthy();
    expect(screen.queryByText(/Cumartesi/)).toBeNull();
  });
  it('#1577 KK2: adaylar uzundan kısaya; tarihsiz gün tek hal', () => {
    expect(gunBaslikAdaylari(gun('2026-12-26', 2))).toEqual(['2. gün · Cmt 26 Aralık', '2. gün · Cmt 26 Ara', '2. gün · 26 Ara']);
    expect(gunBaslikAdaylari(gun(null, 3))).toEqual(['3. gün']);
  });
});

describe('#1439 KK2 · 320, 360 ve 390 pt\'de kesilmeden sığar; sığmazsa üç harfli ay', () => {
  it('eski uzun biçim 360 pt\'de sığmıyordu (hata yeniden üretilir)', () => {
    // #1439 zamanındaki başlık yazısıyla (19/800); #1577'de başlık 15/700 ve gün karesi yerine nokta (sütun 18 pt geniş); 390 pt'de artık sığdığı için hata 360 pt'de üretilir.
    expect(metinGenisligi(gunEtiketUzun(gun('2026-12-26')), baslikStili(19))).toBeGreaterThan(sutun(360));
  });
  it('ay kısaltmaları tr.json\'dan', () => {
    expect(Array.from({ length: 12 }, (_, i) => t(`takvim.aylarKisa.${i + 1}`))).toEqual(['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']);
    expect(gunEtiketKisa(gun('2029-08-30'))).toBe('Per 30 Ağu');
  });

  // Bileşen sütun genişliğinde yerleştirilir; görünen başlık metni ve genişliği denetlenir. #1577 KK2: üç aday.
  const gorunenBaslik = (tarih: string, ekran: number) => {
    render(<GunBasligi gun={gun(tarih)} ozetler={['x']} />);
    const [tam, kisa] = gunBaslikAdaylari(gun(tarih));
    act(() => {
      yerles(screen.getByText(tam, gorunen), ekran, BASLIK_SATIR);
      yerles(gizli('gunBasligiOlcumBaslik'), ekran, satirSayisi(tam, BASLIK, ekran) * BASLIK_SATIR);
      yerles(gizli('gunBasligiOlcumBaslik1'), ekran, satirSayisi(kisa, BASLIK, ekran) * BASLIK_SATIR);
    });
    const metin = String(screen.getByRole('header').props.children);
    expect(metinGenisligi(metin, BASLIK) + PAY).toBeLessThanOrEqual(sutun(ekran));
    return metin;
  };
  const beklenen = (tarih: string, ekran: number) => gunBaslikAdaylari(gun(tarih)).find((m) => metinGenisligi(m, BASLIK) + PAY <= sutun(ekran));
  it.each(EN_UZUNLAR)('390 pt: %s → sığan ilk aday, kesilmeden', (tarih, kisa) => {
    expect(gorunenBaslik(tarih, 390)).toBe(beklenen(tarih, 390));
    // Aralık ve Kasım tam ayla sığar.
    if (!kisa.includes('Ağustos')) expect(gorunenBaslik(tarih, 390)).toBe(`1. gün · ${kisa}`);
  });
  // #1577: gün noktasıyla sütun genişledi; 360 pt'de en uzun tam hal de sığıyor, kısalma en dar ekranda (320 pt) denenir.
  it.each(EN_UZUNLAR)('#1577 360 pt: %s → sığan en uzun hal', (tarih) => {
    expect(gorunenBaslik(tarih, 360)).toBe(beklenen(tarih, 360));
  });
  it('#1577 360 pt: gün noktasıyla "1. gün · Çar 30 Kasım" artık kısalmadan sığar', () => {
    expect(gorunenBaslik('2022-11-30', 360)).toBe('1. gün · Çar 30 Kasım');
  });
  it.each(EN_UZUNLAR)('320 pt: %s → "1. gün · %s" sığmaz, kısa hal sığar', (tarih, kisa) => {
    expect(metinGenisligi(`1. gün · ${kisa}`, BASLIK) + PAY).toBeGreaterThan(sutun(320));
    expect(gorunenBaslik(tarih, 320)).toBe(beklenen(tarih, 320));
  });
  it('ölçülmeden önce tam ay; tarihsiz günde ölçüm yok', () => {
    render(<GunBasligi gun={gun('2026-12-26')} ozetler={['x']} />);
    expect(screen.getByText('1. gün · Cmt 26 Aralık', gorunen)).toBeTruthy();
    render(<GunBasligi gun={gun(null, 2)} ozetler={['x']} />);
    expect(screen.queryByTestId('gunBasligiOlcum', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText('2. gün')).toBeTruthy();
  });
  it('#1577 KK2: başlık stili ölçülenle aynı (15/700), ölçüm kopyası da; özet 13', () => {
    render(<GunBasligi gun={gun('2026-12-26')} ozetler={['x']} />);
    const st = StyleSheet.flatten(screen.getByText('1. gün · Cmt 26 Aralık', gorunen).props.style);
    expect(st).toMatchObject({ fontFamily: yazi.kalin, fontSize: 15 });
    expect(StyleSheet.flatten(gizli('gunBasligiOlcumBaslik').props.style)).toMatchObject({ fontFamily: yazi.kalin, fontSize: 15 });
    expect(StyleSheet.flatten(screen.getByText('x').props.style)).toMatchObject({ fontSize: 13 });
    // İki satır (20 + 17) 44 pt'lik başlık satırına sığar.
    expect((st.lineHeight as number) + (StyleSheet.flatten(screen.getByText('x').props.style).lineHeight as number)).toBeLessThanOrEqual(44);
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
  it('320 pt: "· 3 durak" da düşer, "09:00 – 13:28" sığar', () => {
    expect(metinGenisligi(kisa, OZET)).toBeGreaterThan(sutun(320));
    expect(gorunenOzet(320)).toBe('09:00 – 13:28');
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
  it('tek aday ölçülmez, hep gösterilir', () => {
    render(<GunBasligi gun={gun(null, 1)} ozetler={[saat]} />);
    expect(screen.queryByTestId('gunBasligiOlcum', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText(saat)).toBeTruthy();
  });
  it('ölçüm kopyası ekran okuyucudan gizli', () => {
    render(<GunBasligi gun={gun('2026-12-26')} ozetler={ozetler} />);
    expect(gizli('gunBasligiOlcum').props).toMatchObject({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', 'aria-hidden': true });
  });
});

describe('#1577 KK2 · "Kaydedildi" alt satırda', () => {
  it('kaydedildi iken özetin yerinde, Başarı yeşili; değilken özet', () => {
    const r = render(<GunBasligi gun={gun('2026-12-26')} ozetler={['09:00 – 13:00']} kaydedildi />);
    expect(screen.getByText(t('program.liste.kaydedildi'))).toBeTruthy();
    expect(screen.queryByText('09:00 – 13:00', gorunen)).toBeNull();
    r.rerender(<GunBasligi gun={gun('2026-12-26')} ozetler={['09:00 – 13:00']} />);
    expect(screen.getByText('09:00 – 13:00', gorunen)).toBeTruthy();
  });
});

describe('#1439 KK4 · ekran okuyucu tam gün adını okur', () => {
  it.each(EN_UZUNLAR)('%s → "1. gün · %s" görünür, "1. gün, %s" okunur', (tarih, kisa, okunur) => {
    expect(gunEtiketOkunur(gun(tarih))).toBe(okunur);
    render(<GunBasligi gun={gun(tarih)} ozetler={['x']} />);
    const baslik = screen.getByText(`1. gün · ${kisa}`);
    expect(baslik.props.accessibilityLabel).toBe(`1. gün, ${okunur}`);
    expect(baslik.props.accessibilityRole).toBe('header');
    expect(screen.getByLabelText(`1. gün, ${okunur}`)).toBeTruthy();
  });
  it('üç harfli ay gösterilirken de tam ad okunur', () => {
    render(<GunBasligi gun={gun('2026-12-26')} ozetler={['x']} />);
    act(() => {
      yerles(screen.getByText('1. gün · Cmt 26 Aralık', gorunen), 360, BASLIK_SATIR);
      yerles(gizli('gunBasligiOlcumBaslik'), 360, 2 * BASLIK_SATIR);
    });
    expect(screen.getByText('1. gün · Cmt 26 Ara', gorunen).props.accessibilityLabel).toBe('1. gün, Cumartesi 26 Aralık');
    expect(screen.getByLabelText('1. gün, Cumartesi 26 Aralık')).toBeTruthy();
  });
  it('tarihsiz günde okunan da görünenle aynı', () => {
    expect(gunEtiketOkunur(gun(null, 2))).toBe('2. gün');
  });
});

// #1463 KK2: boş gün ("Bu güne henüz durak eklenmedi") ve hesaplanıyor metni ("09:00 – hesaplanıyor… · 3 durak") 145 pt'lik
// sütuna sığmıyordu ("…" ile kesiliyordu). Başlıktaki aday düzeniyle kısa ikinci aday: "Henüz durak yok", "Hesaplanıyor…".
describe('#1463 KK2 · boş gün ve hesaplanıyor metni 360 ve 390 pt\'de kesilmeden sığar', () => {
  const bos = [t('program.liste.ozetBos'), t('program.liste.ozetBosKisa')];
  const hesap = [t('program.liste.ozetHesaplaniyor', { bas: '09:00', n: 3 }), t('program.liste.ozetHesaplaniyorKisa')];

  const gorunenOzet = (ozetler: string[], ekran: number) => {
    render(<GunBasligi gun={gun('2026-12-26')} ozetler={ozetler} />);
    act(() => {
      yerles(screen.getByText(ozetler[0], gorunen), ekran, OZET_SATIR);
      yerles(gizli('gunBasligiOlcumOzet0'), ekran, satirSayisi(ozetler[0], OZET, ekran) * OZET_SATIR);
    });
    const metin = ozetler.find((m) => screen.queryByText(m, gorunen));
    expect(metin).toBeDefined();
    return metin!;
  };

  it('metinler tr.json\'dan', () => {
    expect(bos).toEqual(['Bu güne henüz durak eklenmedi', 'Henüz durak yok']);
    expect(hesap).toEqual(['09:00 – hesaplanıyor… · 3 durak', 'Hesaplanıyor…']);
  });
  it.each([390, 360])('%i pt: uzun haller sığmıyor (hata yeniden üretilir), kısa haller gösterilir ve sığar', (ekran) => {
    for (const [uzun, kisa] of [bos, hesap]) {
      expect(metinGenisligi(uzun, OZET) + PAY).toBeGreaterThan(sutun(ekran));
      expect(gorunenOzet([uzun, kisa], ekran)).toBe(kisa);
      expect(metinGenisligi(kisa, OZET) + PAY).toBeLessThanOrEqual(sutun(ekran));
    }
  });
  it('geniş sütunda uzun hal kalır', () => {
    expect(gorunenOzet(bos, 600)).toBe(bos[0]);
    expect(gorunenOzet(hesap, 600)).toBe(hesap[0]);
  });
});

// #1463 KK1 · KK3: ölçüm kopyası sütun genişliğinde (left/right 0; yoksa kopya sütundan geniş yerleşir ve kısaltma cihazda hiç
// devreye girmez), yüksekliği 0 ve kırpılı (başlık satırından taşmaz); web'de sayfada bul'da çıkmaz ve seçilemez.
describe('#1463 KK1 · KK3 · ölçüm kopyasının kabı', () => {
  const kap = () => StyleSheet.flatten(gizli('gunBasligiOlcum').props.style);
  it('sütun genişliğinde: mutlak, left 0, right 0, top 0', () => {
    render(<GunBasligi gun={gun('2026-12-26')} ozetler={['a', 'b']} />);
    expect(kap()).toMatchObject({ position: 'absolute', left: 0, right: 0, top: 0 });
    expect(kap().width).toBeUndefined();
  });
  it('başlık satırının dışına taşmaz: yükseklik 0, taşan kırpılır, görünmez', () => {
    render(<GunBasligi gun={gun('2026-12-26')} ozetler={['a', 'b']} />);
    expect(kap()).toMatchObject({ height: 0, overflow: 'hidden', opacity: 0 });
  });
  it('web\'de `visibility: hidden` ve seçilemez (sayfada bul görmez); native\'de bu stil yok', () => {
    expect(StyleSheet.flatten(olcumStili('web'))).toMatchObject({ visibility: 'hidden', userSelect: 'none', left: 0, right: 0, height: 0 });
    for (const os of ['ios', 'android']) {
      const st = StyleSheet.flatten(olcumStili(os)) as Record<string, unknown>;
      expect(st.visibility).toBeUndefined();
      expect(st).toMatchObject({ left: 0, right: 0, height: 0, overflow: 'hidden' });
    }
  });
});
