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
  const adresler = Object.fromEntries(liste.map((o) => [o.yol, `https://ornek.supabase.co/storage/v1/object/sign/kapak-aday/${o.yol}?token=t`]));
  const onizleme = (o: KapakOnerisi) => screen.getByLabelText(`Önerilen kapak: ${o.atif}`);
  const onayla = () => screen.getByRole('button', { name: 'Onayla' });

  it('büyük önizleme, altında lisans ve atıf; Başkasını göster sıradakine geçer; Onayla o öneriyle çağrılır', async () => {
    const onOnayla = jest.fn(async (_o: KapakOnerisi) => {});
    render(<OnerilenKapak oneriler={liste} adresler={adresler} onOnayla={onOnayla} ikincil={{ baslik: 'Hiçbiri', onPress: () => {} }} />);
    expect(screen.getByText('ÖNERİLEN KAPAK')).toBeTruthy();
    expect(screen.getByText('1 / 2', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText(/Foto: Ayşe Y\./)).toBeTruthy();
    expect(screen.getByText(/· CC BY-SA 4\.0/)).toBeTruthy();
    fireEvent.press(screen.getByText('Başkasını göster'));
    expect(screen.getByText('2 / 2', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText(/Foto: Can D\./)).toBeTruthy();
    fireEvent(onizleme(liste[1]), 'load', { nativeEvent: { source: { width: 1600, height: 1067 } } });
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
    render(<OnerilenKapak oneriler={[liste[0]]} adresler={adresler} onOnayla={onOnayla} ikincil={{ baslik: 'Geç', onPress: ikincil }} />);
    expect(screen.queryByText('Başkasını göster')).toBeNull();
    expect(screen.queryByText('1 / 1', { includeHiddenElements: true })).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByText('Geç'));
    });
    expect(ikincil).toHaveBeenCalled();
    fireEvent(onizleme(liste[0]), 'load', { nativeEvent: { source: { width: 1600, height: 1067 } } });
    await act(async () => {
      fireEvent.press(screen.getByText('Onayla'));
    });
    expect(screen.getByText('İşlem yapılamadı. Yeniden dene.')).toBeTruthy();
  });

  it('önizleme yüklenene kadar Onayla kapalı; yüklenemezse "Önizleme yüklenemedi" ve Onayla kapalı kalır', async () => {
    const onOnayla = jest.fn(async (_o: KapakOnerisi) => {});
    render(<OnerilenKapak oneriler={liste} adresler={adresler} onOnayla={onOnayla} ikincil={{ baslik: 'Geç', onPress: () => {} }} />);
    expect(onayla().props.accessibilityState?.disabled).toBe(true);
    fireEvent.press(onayla());
    expect(onOnayla).not.toHaveBeenCalled();
    fireEvent(onizleme(liste[0]), 'load', { nativeEvent: { source: { width: 1600, height: 1067 } } });
    expect(onayla().props.accessibilityState?.disabled).toBe(false);
    // Başka öneriye geçince durum sıfırlanır: yeni önizleme yüklenene kadar yine kapalı.
    fireEvent.press(screen.getByText('Başkasını göster'));
    expect(onayla().props.accessibilityState?.disabled).toBe(true);
    fireEvent(onizleme(liste[1]), 'error', { nativeEvent: { error: 'x' } });
    expect(screen.getByText('Önizleme yüklenemedi')).toBeTruthy();
    fireEvent.press(onayla());
    expect(onOnayla).not.toHaveBeenCalled();
    // İlk öneriye dönünce aynı adres yeniden yüklenmeden onaylanamaz.
    fireEvent.press(screen.getByText('Başkasını göster'));
    expect(screen.queryByText('Önizleme yüklenemedi')).toBeNull();
    expect(onayla().props.accessibilityState?.disabled).toBe(true);
  });

  it('aynı yerde yeniden kullanılan kartta kaynak değişince yüklenme durumu sıfırlanır; imzalı adres yoksa yüklenemedi', () => {
    const ikincil = { baslik: 'Geç', onPress: () => {} };
    const { rerender } = render(<OnerilenKapak oneriler={[liste[0]]} adresler={adresler} onOnayla={async () => {}} ikincil={ikincil} />);
    fireEvent(onizleme(liste[0]), 'load', { nativeEvent: { source: { width: 1600, height: 1067 } } });
    expect(onayla().props.accessibilityState?.disabled).toBe(false);
    rerender(<OnerilenKapak oneriler={[liste[1]]} adresler={adresler} onOnayla={async () => {}} ikincil={ikincil} />);
    expect(onayla().props.accessibilityState?.disabled).toBe(true);
    rerender(<OnerilenKapak oneriler={[liste[1]]} adresler={{}} onOnayla={async () => {}} ikincil={ikincil} />);
    expect(screen.getByText('Önizleme yüklenemedi')).toBeTruthy();
    expect(onayla().props.accessibilityState?.disabled).toBe(true);
  });
});
