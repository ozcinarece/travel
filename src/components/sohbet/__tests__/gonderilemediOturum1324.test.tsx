// #1324 KK5: "Gönderilemedi" duyurusunun mesaj kümesi (#1304, modül düzeyinde) oturum kapanınca — çıkış ya da başka kullanıcıya
// geçiş — temizlenir: yeni oturumda aynı kimlikli satır yeniden duyurulur. Oturum aynı kalınca (ilk okuma, aynı kullanıcının
// yenilenen jetonu) küme korunur.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import { t } from '@/i18n';
import { OturumSaglayici } from '@/lib/oturum';

import { MesajBalonu } from '../MesajParcalari';

type Olay = 'INITIAL_SESSION' | 'SIGNED_IN' | 'SIGNED_OUT' | 'TOKEN_REFRESHED';
const mockAuth: { dinleyici: ((olay: Olay, s: { user: { id: string } } | null) => void) | null } = { dinleyici: null };
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'K-1', is_anonymous: false } } }, error: null }),
      onAuthStateChange: (f: (olay: Olay, s: { user: { id: string } } | null) => void) => {
        mockAuth.dinleyici = f;
        return { data: { subscription: { unsubscribe: () => undefined } } };
      },
    },
  },
}));
jest.mock('@/lib/kaliciOnbellek', () => ({ kaliciOnbellegiSil: async () => undefined }));

let duyur: jest.SpiedFunction<typeof AccessibilityInfo.announceForAccessibility>;
let onceki: typeof Platform.OS;
beforeEach(() => {
  onceki = Platform.OS;
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
  duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
});
afterEach(() => {
  Object.defineProperty(Platform, 'OS', { value: onceki, configurable: true });
  duyur.mockRestore();
});

const balon = (mesajId: string) => (
  <MesajBalonu benim ad="Ece" avatarRenk="#000" foto={null} ust metin="Çibörek?" silindi={false} saat="12:00" okundu={false} onTekrarDene={() => {}} mesajId={mesajId} />
);
const sayi = () => duyur.mock.calls.filter(([m]) => m === t('sohbet.balonTekrarDeneEtiket')).length;
/** Satır kaydırılıp geri gelir (yeniden mount); duyurulduysa sayı artar. */
const satirGoster = (mesajId: string) => render(balon(mesajId)).unmount();

/** Sağlayıcı kurulur ve ilk oturum okuması (`getSession`: K-1) biter. */
async function oturumKur() {
  const qc = new QueryClient();
  render(
    <QueryClientProvider client={qc}>
      <OturumSaglayici>{null}</OturumSaglayici>
    </QueryClientProvider>,
  );
  await act(async () => {});
}
const olay = (o: Olay, kullanici: string | null) => act(() => mockAuth.dinleyici?.(o, kullanici ? { user: { id: kullanici } } : null));

describe('#1324 KK5 duyurulanlar oturum kapanınca temizlenir', () => {
  it('çıkışta küme boşalır: aynı mesaj yeni oturumda yeniden duyurulur', async () => {
    await oturumKur();
    olay('INITIAL_SESSION', 'K-1');
    satirGoster('gecici-1324-a');
    satirGoster('gecici-1324-a');
    expect(sayi()).toBe(1);
    // Aynı kullanıcının jeton yenilemesi oturum geçişi değil: küme kalır.
    olay('TOKEN_REFRESHED', 'K-1');
    satirGoster('gecici-1324-a');
    expect(sayi()).toBe(1);
    olay('SIGNED_OUT', null);
    satirGoster('gecici-1324-a');
    expect(sayi()).toBe(2);
  });

  it('başka bir kullanıcıya geçişte küme boşalır', async () => {
    await oturumKur();
    olay('INITIAL_SESSION', 'K-1');
    satirGoster('gecici-1324-b');
    expect(sayi()).toBe(1);
    olay('SIGNED_IN', 'K-2');
    satirGoster('gecici-1324-b');
    expect(sayi()).toBe(2);
    satirGoster('gecici-1324-b');
    expect(sayi()).toBe(2);
  });
});
