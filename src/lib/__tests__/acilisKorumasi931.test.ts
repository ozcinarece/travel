// #931 eski runtime koruması: gömülü açılış ekranında logo olan derlemede (runtime < 0.2.0) animasyon oynamaz.
import { describe, expect, it, jest } from '@jest/globals';

import { LOGOSUZ_ACILIS_RUNTIME, acilisAnimasyonuOynarMi, buDerlemedeAcilisAnimasyonu, surumParcalari } from '@/lib/acilisKorumasi';

let mockRuntime: string | null = '0.1.0';
jest.mock('expo-updates', () => ({
  get runtimeVersion() {
    return mockRuntime;
  },
}));

describe('#931 eski runtime koruması', () => {
  it('eşik 0.2.0 (gömülü ekran logosuz); app.config.ts sürümü eşikten eski değil', () => {
    expect(LOGOSUZ_ACILIS_RUNTIME).toBe('0.2.0');
    // runtimeVersion politikası appVersion: yerel derlemenin runtime'ı = derlendiği `version`.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const config = require('../../../app.config').default as { version: string; runtimeVersion: unknown };
    // #1562: sürüm native değişiklikle yükselir (0.3.0); eşik aynı kalır, animasyon yeni derlemede de oynar.
    expect(acilisAnimasyonuOynarMi({ platform: 'android', runtimeSurumu: config.version })).toBe(true);
    expect(config.runtimeVersion).toEqual({ policy: 'appVersion' });
  });

  it('eski derleme (0.1.0, gömülü ekranda logo): animasyon yok, bugünkü açılış', () => {
    expect(acilisAnimasyonuOynarMi({ platform: 'android', runtimeSurumu: '0.1.0' })).toBe(false);
    expect(acilisAnimasyonuOynarMi({ platform: 'ios', runtimeSurumu: '0.1.0' })).toBe(false);
    expect(acilisAnimasyonuOynarMi({ platform: 'android', runtimeSurumu: '0.1.9' })).toBe(false);
  });

  it('yeni derleme (≥ 0.2.0): animasyon oynar', () => {
    for (const s of ['0.2.0', '0.2.1', '0.10.0', '1.0.0']) {
      expect({ s, ios: acilisAnimasyonuOynarMi({ platform: 'ios', runtimeSurumu: s }) }).toEqual({ s, ios: true });
      expect({ s, android: acilisAnimasyonuOynarMi({ platform: 'android', runtimeSurumu: s }) }).toEqual({ s, android: true });
    }
  });

  it('runtime bilinmiyor ya da sürüm değil (Expo Go `exposdk:57.0.0`), web: animasyon yok', () => {
    for (const s of [null, undefined, '', 'exposdk:57.0.0', '0.2', 'abc']) {
      expect(acilisAnimasyonuOynarMi({ platform: 'android', runtimeSurumu: s })).toBe(false);
    }
    expect(acilisAnimasyonuOynarMi({ platform: 'web', runtimeSurumu: '0.2.0' })).toBe(false);
    expect(surumParcalari('0.10.3')).toEqual([0, 10, 3]);
    expect(surumParcalari('exposdk:57.0.0')).toBeNull();
  });

  it('karar yerel derlemenin runtime\'ından (expo-updates) okunur', () => {
    mockRuntime = '0.1.0';
    expect(buDerlemedeAcilisAnimasyonu()).toBe(false);
    mockRuntime = '0.2.0';
    expect(buDerlemedeAcilisAnimasyonu()).toBe(true);
    mockRuntime = null;
    expect(buDerlemedeAcilisAnimasyonu()).toBe(false);
  });
});
