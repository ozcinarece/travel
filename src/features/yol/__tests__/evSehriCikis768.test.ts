// #768 KK1: `yol-ev-sehri:{uid}` oturum kapanınca ve hesap silinince cihazdan silinir; başka hesabın kaydına dokunulmaz.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { cikis } from '@/features/auth/giris';
import { hesabiSil } from '@/features/profil/sorgular';

import { evSehriAnahtari, evSehriniUnut } from '../evSehri';

const mockAuth = { uid: 'ben' as string | null, cikislar: 0 };

jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: () => undefined }));
jest.mock('@/lib/supabase', () => ({
  oturumKalici: true,
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: mockAuth.uid ? { user: { id: mockAuth.uid } } : null }, error: null }),
      signOut: () => {
        mockAuth.cikislar += 1;
        // Gerçekteki gibi oturum gider: uid çıkıştan önce okunmadıysa kayıt silinemez.
        mockAuth.uid = null;
        return Promise.resolve({ error: null });
      },
    },
    storage: { from: () => ({ remove: () => Promise.resolve({ data: [], error: null }) }) },
    rpc: () => Promise.resolve({ data: null, error: null }),
  },
}));

const KAYIT = JSON.stringify({ place_id: 'ChIJ-istanbul-7680', ad: 'İstanbul' });

beforeEach(async () => {
  await AsyncStorage.clear();
  mockAuth.uid = 'ben';
  mockAuth.cikislar = 0;
  await AsyncStorage.setItem(evSehriAnahtari('ben'), KAYIT);
  await AsyncStorage.setItem(evSehriAnahtari('baskasi'), KAYIT);
});

describe('#768 KK1 ev şehri çıkışta silinir', () => {
  it('oturum kapanınca yalnız o hesabın kaydı gider', async () => {
    await cikis();
    expect(mockAuth.cikislar).toBe(1);
    expect(await AsyncStorage.getItem(evSehriAnahtari('ben'))).toBeNull();
    expect(await AsyncStorage.getItem(evSehriAnahtari('baskasi'))).toBe(KAYIT);
  });

  it('hesap silinince kayıt gider', async () => {
    await hesabiSil('ben');
    expect(mockAuth.cikislar).toBe(1);
    expect(await AsyncStorage.getItem(evSehriAnahtari('ben'))).toBeNull();
    expect(await AsyncStorage.getItem(evSehriAnahtari('baskasi'))).toBe(KAYIT);
  });

  it('oturum yoksa kayda dokunulmaz, çıkış düşmez', async () => {
    mockAuth.uid = null;
    await expect(cikis()).resolves.toBeUndefined();
    expect(await AsyncStorage.getItem(evSehriAnahtari('ben'))).toBe(KAYIT);
  });

  it('depolama hata verirse çıkış ve hesap silme düşmez', async () => {
    const sil = jest.spyOn(AsyncStorage, 'removeItem').mockRejectedValue(new Error('depolama yok'));
    await expect(cikis()).resolves.toBeUndefined();
    mockAuth.uid = 'ben';
    await expect(hesabiSil('ben')).resolves.toBeUndefined();
    await expect(evSehriniUnut('ben')).resolves.toBeUndefined();
    expect(mockAuth.cikislar).toBe(2);
    sil.mockRestore();
  });
});
