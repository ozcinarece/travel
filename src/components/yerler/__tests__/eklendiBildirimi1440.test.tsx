// #1440 KK1: "N. güne eklendi" bildirimi (düğmesiz) kısa alt sayfanın tutamağını örterken dokunmayı geçirir; gün soran hali
// (Geri al, gün kutuları) dokunuşu kendisi alır. Tarayıcıdaki uçtan uca karşılığı: e2e/altSayfa1440.spec.ts.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { GuneYerlestirBildirimi } from '@/components/yerler/GuneYerlestirBildirimi';

describe('#1440 "N. güne eklendi" bildirimi dokunmayı geçirir', () => {
  const ortak = { onSec: jest.fn(), onGeriAl: jest.fn(), onKapat: jest.fn(), mesgul: false, ad: 'Abant Gölü', onerilenId: 'g1', olay: 1, kutular: [] };
  const olay = (ekran: ReturnType<typeof render>) => ekran.getByTestId('gune-yerlestir-bildirimi').props.pointerEvents;

  it('gün sorarken dokunuşu kendisi alır; güne konunca altındaki alt sayfa tutamağına geçirir', () => {
    const ekran = render(<GuneYerlestirBildirimi {...ortak} eklenenGun={null} />);
    expect(olay(ekran)).toBe('auto');
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} eklenenGun={2} />);
    expect(olay(ekran)).toBe('none');
  });
});
