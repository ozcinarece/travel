import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { KapakOnerisi } from '@/features/yonetim/kapakOneri';

import { OnerilenKapak } from '../OnerilenKapak';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const oneri = (id: string, sira: number, yazar: string, lisans: string): KapakOnerisi => ({
  id,
  sira,
  yol: `gezi/g/${id.padEnd(24, '0')}.webp`,
  kaynak: lisans === 'Pexels' ? 'pexels' : 'commons',
  sayfa_url: lisans === 'Pexels' ? 'https://www.pexels.com/photo/x-1/' : 'https://commons.wikimedia.org/wiki/File:K.jpg',
  lisans,
  yazar,
  atif: `Foto: ${yazar} · ${lisans}`,
  created_at: '2026-12-01T10:00:00Z',
});

describe('#882 KK3 Önerilen kapak', () => {
  const liste = [oneri('a', 1, 'Ayşe Y.', 'CC BY-SA 4.0'), oneri('b', 2, 'Can D.', 'Pexels')];

  it('büyük önizleme, altında lisans ve atıf; Başkasını göster sıradakine geçer; Onayla o öneriyle çağrılır', async () => {
    const onOnayla = jest.fn(async (_o: KapakOnerisi) => {});
    render(<OnerilenKapak oneriler={liste} adresler={{}} onOnayla={onOnayla} ikincil={{ baslik: 'Hiçbiri', onPress: () => {} }} />);
    expect(screen.getByText('ÖNERİLEN KAPAK')).toBeTruthy();
    expect(screen.getByText('1 / 2')).toBeTruthy();
    expect(screen.getByText(/Foto: Ayşe Y\./)).toBeTruthy();
    expect(screen.getByText(/· CC BY-SA 4\.0/)).toBeTruthy();
    fireEvent.press(screen.getByText('Başkasını göster'));
    expect(screen.getByText('2 / 2')).toBeTruthy();
    expect(screen.getByText(/Foto: Can D\./)).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText('Onayla'));
    });
    expect(onOnayla).toHaveBeenCalledWith(liste[1]);
  });

  it('tek öneride "Başkasını göster" yok; ikincil düğme (Hiçbiri / Geç) çalışır; hata satırı', async () => {
    const ikincil = jest.fn(async () => {});
    const onOnayla = jest.fn(async () => {
      throw new Error('x');
    });
    render(<OnerilenKapak oneriler={[liste[0]]} adresler={{}} onOnayla={onOnayla} ikincil={{ baslik: 'Geç', onPress: ikincil }} />);
    expect(screen.queryByText('Başkasını göster')).toBeNull();
    expect(screen.queryByText('1 / 1')).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByText('Geç'));
    });
    expect(ikincil).toHaveBeenCalled();
    await act(async () => {
      fireEvent.press(screen.getByText('Onayla'));
    });
    expect(screen.getByText('İşlem yapılamadı, tekrar dene.')).toBeTruthy();
  });
});
