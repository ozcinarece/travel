// #230 KK1–KK2: Gezi bitti hatırlatma satırında tek alacaklının IBAN kutusu (kanvas 25e).
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { Share } from 'react-native';

import { HatirlatmaSatiri } from '@/components/harcama/HatirlatmaSatiri';
import type { HarcamaOzeti } from '@/features/harcama/hesap';
import type { Kisiler } from '@/features/harcama/metin';

jest.mock('expo-router', () => ({ router: { navigate: jest.fn(), push: jest.fn() } }));

const AD: Record<string, string> = { ayse: 'Ayşe', mert: 'Mert', mertY: 'Mert Yılmaz' };
const k = { ad: (id: string) => AD[id] ?? 'Ayrılan üye', foto: () => null, renk: () => '#152a6b', uyeIdleri: Object.keys(AD) } as unknown as Kisiler;
const ozet = (karsilar: { id: string; tutar: number }[]) => ({ benimNet: -karsilar.reduce((a, x) => a + x.tutar, 0), karsilar }) as unknown as HarcamaOzeti;

describe('#230 HatirlatmaSatiri IBAN kutusu', () => {
  it('IBAN varsa Paylaş → Share.share({ message: iban })', () => {
    const paylas = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });
    const { getByText, getByLabelText } = render(<HatirlatmaSatiri ozet={ozet([{ id: 'ayse', tutar: 50000 }])} k={k} ibanlar={new Map([['ayse', 'TR330006100519786457841326']])} onBakiyeler={() => {}} seyahatId="t1" />);
    expect(getByText("Ayşe'nin IBAN'ı")).toBeTruthy();
    fireEvent.press(getByLabelText("Ayşe'nin IBAN'ını paylaş"));
    expect(paylas).toHaveBeenCalledWith({ message: 'TR330006100519786457841326' });
    paylas.mockRestore();
  });
  it('IBAN yoksa "Mert IBAN eklemedi" + Sohbette iste hazır metinle', () => {
    const { router } = jest.requireMock<{ router: { navigate: jest.Mock } }>('expo-router');
    const { getByText, getByLabelText } = render(<HatirlatmaSatiri ozet={ozet([{ id: 'mert', tutar: 16000 }])} k={k} ibanlar={new Map()} onBakiyeler={() => {}} seyahatId="t1" />);
    expect(getByText('Mert IBAN eklemedi')).toBeTruthy();
    fireEvent.press(getByLabelText("Mert'in IBAN'ını sohbette iste"));
    expect(router.navigate).toHaveBeenCalledWith({ pathname: '/seyahat/[id]/(sekmeler)/sohbet', params: { id: 't1', taslak: "Mert, sana 160 ₺ göndereceğim. IBAN'ını atar mısın?" } });
  });
  it('IBAN sorgusu yanıt vermeden ya da birden çok alacaklıda kutu yok', () => {
    const r1 = render(<HatirlatmaSatiri ozet={ozet([{ id: 'mert', tutar: 16000 }])} k={k} ibanlar={undefined} onBakiyeler={() => {}} seyahatId="t1" />);
    expect(r1.queryByText(/IBAN/)).toBeNull();
    const r2 = render(<HatirlatmaSatiri ozet={ozet([{ id: 'mert', tutar: 16000 }, { id: 'ayse', tutar: 100 }])} k={k} ibanlar={new Map()} onBakiyeler={() => {}} seyahatId="t1" />);
    expect(r2.queryByText(/IBAN/)).toBeNull();
  });
  it('#779 KK2: B satırında ve hazır metinde yalnız ilk ad', () => {
    const { router } = jest.requireMock<{ router: { navigate: jest.Mock } }>('expo-router');
    router.navigate.mockClear();
    const { getByText, getByLabelText } = render(<HatirlatmaSatiri ozet={ozet([{ id: 'mertY', tutar: 16000 }])} k={k} ibanlar={new Map()} onBakiyeler={() => {}} seyahatId="t1" />);
    expect(getByText('Mert IBAN eklemedi')).toBeTruthy();
    fireEvent.press(getByLabelText("Mert'in IBAN'ını sohbette iste"));
    expect(router.navigate).toHaveBeenCalledWith({ pathname: '/seyahat/[id]/(sekmeler)/sohbet', params: { id: 't1', taslak: "Mert, sana 160 ₺ göndereceğim. IBAN'ını atar mısın?" } });
  });
  it('#779 KK2 · #821 KK2: ayrılan üyeye Sohbette iste yok; "eklemedi" değil "görünmüyor"', () => {
    const { getByText, queryByText, queryByRole } = render(<HatirlatmaSatiri ozet={ozet([{ id: 'eski', tutar: 16000 }])} k={k} ibanlar={new Map()} onBakiyeler={() => {}} seyahatId="t1" />);
    expect(getByText("Ayrılan üyenin IBAN'ı görünmüyor")).toBeTruthy();
    expect(queryByText(/IBAN eklemedi/)).toBeNull();
    expect(queryByRole('button', { name: /sohbette iste/ })).toBeNull();
  });
  it('#821 KK1: IBAN\'lı kutunun etiketi de ilk adla ("Mert\'in IBAN\'ı", tam ad değil)', () => {
    const { getByText, queryByText, getByLabelText } = render(
      <HatirlatmaSatiri ozet={ozet([{ id: 'mertY', tutar: 16000 }])} k={k} ibanlar={new Map([['mertY', 'TR330006100519786457841326']])} onBakiyeler={() => {}} seyahatId="t1" />,
    );
    expect(getByText("Mert'in IBAN'ı")).toBeTruthy();
    expect(queryByText(/Yılmaz'ın IBAN/)).toBeNull();
    expect(getByLabelText("Mert'in IBAN'ını paylaş")).toBeTruthy();
  });
});
