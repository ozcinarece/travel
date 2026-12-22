// #290 KK8 (kanvas 25c · 29c): açık mavi (#C9D2F2) zeminde baş harf Lacivert (#152A6B).
// #298 KK1–KK3 (kanvas 16 · 03c · 25c): harf Figtree 800, kanvastaki boylar; "+N" sayaç avatarı; büyük yazıda harf büyümez.
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { readFileSync } from 'fs';
import { join } from 'path';

import { EkranBasligi } from '@/components/EkranBasligi';
import { Avatar, avatarEtiketi, avatarHarfi, harfBoyu } from '@/components/ui/Avatar';
import { renk } from '@/theme';

const harfStili = (arkaPlan: string, boyut = 28) => {
  const e = render(<Avatar ad="Mert" boyut={boyut} arkaPlan={arkaPlan} />);
  return StyleSheet.flatten(e.getByText('M').props.style);
};

describe('Avatar baş harf rengi ve yazısı', () => {
  it('#C9D2F2 zeminde #152A6B; diğer zeminler değişmedi', () => {
    expect(harfStili(renk.anaAcik).color).toBe('#152a6b');
    expect(harfStili(renk.ana).color).toBe(renk.zemin);
    expect(harfStili(renk.vurgu).color).toBe(renk.metin);
    expect(harfStili(renk.yuzey).color).toBe(renk.metin);
  });

  it('#298 KK1: harf Figtree 800; boyu kanvasla aynı (44 → 16, 36 → 14, 32 → 12, 28 → 12), ara boylar ≈ boyut × 0,37', () => {
    for (const [boyut, harf] of [
      [44, 16],
      [36, 14],
      [32, 12],
      [28, 12],
    ]) {
      expect(harfStili(renk.ana, boyut)).toEqual(expect.objectContaining({ fontFamily: 'Figtree_800ExtraBold', fontSize: harf }));
    }
    expect(harfBoyu(40)).toBe(15);
    expect(harfBoyu(64)).toBe(24);
    expect(harfBoyu(26)).toBe(10);
    // Varsayılan kutu (30) de kurala uyar.
    const e = render(<Avatar ad="Ayşe" />);
    expect(StyleSheet.flatten(e.getByText('A').props.style)).toEqual(expect.objectContaining({ fontFamily: 'Figtree_800ExtraBold', fontSize: 11 }));
  });

  it('#298 KK1: harfBoyutu verilirse o kullanılır (çağıranın kanvas boyu)', () => {
    const e = render(<Avatar ad="Deniz" boyut={56} harfBoyutu={20} />);
    expect(StyleSheet.flatten(e.getByText('D').props.style).fontSize).toBe(20);
  });

  it('#298 KK2: ad "+N" sayacıysa metnin tamamı yazılır', () => {
    const e = render(<Avatar ad="+2" boyut={44} arkaPlan={renk.anaAcik} />);
    expect(e.getByText('+2')).toBeTruthy();
    expect(e.queryByText('+')).toBeNull();
    expect(avatarHarfi(' +12 ')).toBe('+12');
    // Sayaç değil, "+" ile başlayan bir ad: kutudan taşmasın diye ilk karakter.
    expect(avatarHarfi('+90 532 000 00 00')).toBe('+');
    // Adlarda yalnız ilk harf, Türkçe büyük harf kuralıyla.
    expect(avatarHarfi('ilker')).toBe('İ');
    expect(avatarHarfi('   ')).toBe('?');
  });

  it('#298 KK3: harf metni büyük yazıda büyümez (maxFontSizeMultiplier 1); etiket aynı kalır', () => {
    const e = render(<Avatar ad="Mert Yılmaz" boyut={44} />);
    expect(e.getByText('M').props.maxFontSizeMultiplier).toBe(1);
    expect(e.getByLabelText('Mert Yılmaz')).toBeTruthy();
    const arti = render(<Avatar ad="+1" boyut={44} />);
    expect(arti.getByText('+1').props.maxFontSizeMultiplier).toBe(1);
    // #868 KK1: sayaç avatarının etiketi "+1" değil "1 kişi daha".
    expect(arti.getByLabelText('1 kişi daha')).toBeTruthy();
    expect(arti.queryByLabelText('+1')).toBeNull();
  });

  it('#868 KK1–KK2: sayaç etiketi "N kişi daha"; 99\'u geçen sayaç "+99" yazar, etiket gerçek sayıyı söyler', () => {
    expect(avatarEtiketi('+3')).toBe('3 kişi daha');
    expect(avatarEtiketi('Mert')).toBe('Mert');
    expect(avatarEtiketi('+90 532 000 00 00')).toBe('+90 532 000 00 00');
    expect(avatarHarfi('+99')).toBe('+99');
    expect(avatarHarfi('+120')).toBe('+99');
    const e = render(<Avatar ad="+120" boyut={44} />);
    expect(e.getByText('+99')).toBeTruthy();
    expect(e.queryByText('+120')).toBeNull();
    expect(e.getByLabelText('120 kişi daha').props.accessible).toBe(true);
    // Baştaki sıfırlar atılır; ad avatarı tek öğe yapılmaz (üstteki satırın etiketi okunur).
    expect(avatarHarfi('+099')).toBe('+99');
    expect(avatarEtiketi('+007')).toBe('7 kişi daha');
    expect(render(<Avatar ad="Mert" />).getByLabelText('Mert').props.accessible).toBeUndefined();
    expect(render(<Avatar ad="+3" gizli />).getByLabelText('3 kişi daha', { includeHiddenElements: true }).props.accessible).toBeUndefined();
  });
});

describe('#868 KK5: büyük başlıklar en çok 1,3 kat büyür', () => {
  it('EkranBasligi, AdimKabugu ve MekanPaneli başlığında maxFontSizeMultiplier 1,3', () => {
    const kaynak = (yol: string) => readFileSync(join(__dirname, yol), 'utf8');
    expect(kaynak('../../EkranBasligi.tsx')).toMatch(/accessibilityRole="header" maxFontSizeMultiplier=\{1\.3\} style=\{stil\.baslik\}/);
    expect(kaynak('../../sihirbaz/AdimKabugu.tsx')).toMatch(/accessibilityRole="header" maxFontSizeMultiplier=\{1\.3\} style=\{s\.baslik\}/);
    expect(kaynak('../../mekan/MekanPaneli.tsx')).toMatch(/accessibilityRole="header" maxFontSizeMultiplier=\{1\.3\} style=\{s\.ad\}/);
  });

  it('EkranBasligi çizildiğinde başlık 1,3 sınırlı', () => {
    const e = render(<EkranBasligi baslik="Ayarlar" />);
    expect(e.getByText('Ayarlar').props.maxFontSizeMultiplier).toBe(1.3);
  });
});
