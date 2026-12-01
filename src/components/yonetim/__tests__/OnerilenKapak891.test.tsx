import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { KapakOnerisi } from '@/features/yonetim/kapakOneri';

import { OnerilenKapak } from '../OnerilenKapak';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const oneri = (id: string): KapakOnerisi => ({
  id,
  sira: 1,
  yol: `gezi/g/${id.padEnd(24, '0')}.webp`,
  kaynak: 'commons',
  sayfa_url: 'https://commons.wikimedia.org/wiki/File:K.jpg',
  lisans: 'CC BY-SA 4.0',
  yazar: 'Ayşe Y.',
  atif: `Foto: Ayşe Y. · ${id}`,
  created_at: '2026-12-01T10:00:00Z',
});

describe('#891 Önerilen kapak küçükleri', () => {
  const liste = [oneri('a'), oneri('b'), oneri('c')];
  const adresler = Object.fromEntries(liste.map((o) => [o.yol, `https://ornek.supabase.co/storage/v1/object/sign/kapak-aday/${o.yol}?token=t`]));
  const hicbiri = { baslik: 'Hiçbiri', onPress: () => {} };

  it('KK1: şimdiki kapak varsa önerinin yanında küçük "Şimdiki" görseli; yoksa çizilmez', () => {
    const { rerender } = render(<OnerilenKapak oneriler={liste} adresler={adresler} onOnayla={async () => {}} ikincil={hicbiri} simdikiKapak="https://ornek/k.webp" />);
    // Görünen "ŞİMDİKİ" ekran okuyucudan gizli (görselin etiketiyle çift okunmasın); görselin etiketi erişilebilir.
    expect(screen.getByText('ŞİMDİKİ', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText('ŞİMDİKİ', { includeHiddenElements: false })).toBeNull();
    expect(screen.getByLabelText('Şimdiki kapak', { includeHiddenElements: false })).toBeTruthy();
    expect(screen.queryByText('Önizleme yüklenemedi')).toBeNull();
    // Şimdiki kapak yüklenemezse öneri tarafındaki karşılık.
    fireEvent(screen.getByLabelText('Şimdiki kapak'), 'error', { nativeEvent: { error: 'x' } });
    expect(screen.getByText('Önizleme yüklenemedi')).toBeTruthy();
    rerender(<OnerilenKapak oneriler={liste} adresler={adresler} onOnayla={async () => {}} ikincil={hicbiri} simdikiKapak={null} />);
    expect(screen.queryByText('ŞİMDİKİ', { includeHiddenElements: true })).toBeNull();
  });

  it('KK2: Hiçbiri ve Geç yan yana; KK4: "1 / 3" sayacının ekran okuyucu etiketi', async () => {
    const red = jest.fn(async () => {});
    const gec = jest.fn();
    render(<OnerilenKapak oneriler={liste} adresler={adresler} onOnayla={async () => {}} ikincil={{ baslik: 'Hiçbiri', onPress: red }} gec={{ baslik: 'Geç', onPress: gec }} />);
    // Ekran okuyucu "Öneri 1, toplam 3" okur (görünmez metin, erişilebilir); görünen "1 / 3" okuyucudan gizli.
    expect(screen.getByText('Öneri 1, toplam 3', { includeHiddenElements: false })).toBeTruthy();
    expect(screen.getByText('1 / 3', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText('1 / 3', { includeHiddenElements: false })).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByText('Hiçbiri'));
    });
    expect(red).toHaveBeenCalled();
    fireEvent.press(screen.getByText('Geç'));
    expect(gec).toHaveBeenCalled();
  });
});
