// #657 KK1: web davet girişinde supabase-js'in realtime ve storage modülleri tembel karşılıklarına yönlenir
// (metro.config.js); gerçek modüller ilk çağrıda iner ve çağrılar onlara aynen aktarılır.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import path from 'node:path';

import { RealtimeClient } from '../supabaseTembel/realtime';
import { StorageClient } from '../supabaseTembel/storage';

const mockRealtimeKayit: { tur: string; argumanlar: unknown[] }[] = [];
const mockStorageKayit: { tur: string; argumanlar: unknown[] }[] = [];

jest.mock('@supabase/realtime-js', () => {
  class Kanal {
    topic: string;
    constructor(ad: string) {
      this.topic = `realtime:${ad}`;
    }
    on(...a: unknown[]) {
      mockRealtimeKayit.push({ tur: 'on', argumanlar: a });
      return this;
    }
    subscribe(...a: unknown[]) {
      mockRealtimeKayit.push({ tur: 'subscribe', argumanlar: a });
      return this;
    }
    async unsubscribe() {
      mockRealtimeKayit.push({ tur: 'unsubscribe', argumanlar: [] });
      return 'ok';
    }
  }
  class RealtimeClient {
    constructor(...a: unknown[]) {
      mockRealtimeKayit.push({ tur: 'kurulum', argumanlar: a });
    }
    async setAuth(...a: unknown[]) {
      mockRealtimeKayit.push({ tur: 'setAuth', argumanlar: a });
    }
    channel(ad: string, p?: unknown) {
      mockRealtimeKayit.push({ tur: 'channel', argumanlar: [ad, p] });
      return new Kanal(ad);
    }
    async removeChannel(k: Kanal) {
      mockRealtimeKayit.push({ tur: 'removeChannel', argumanlar: [k.topic] });
      return 'ok';
    }
  }
  return { RealtimeClient };
});

jest.mock('@supabase/storage-js', () => {
  class StorageClient {
    constructor(...a: unknown[]) {
      mockStorageKayit.push({ tur: 'kurulum', argumanlar: a });
    }
    from(kova: string) {
      return {
        upload: async (...a: unknown[]) => (mockStorageKayit.push({ tur: `${kova}.upload`, argumanlar: a }), { data: { path: a[0] }, error: null }),
        getPublicUrl: (yol: string) => ({ data: { publicUrl: `https://ornek/${kova}/${yol}` } }),
      };
    }
    async listBuckets() {
      mockStorageKayit.push({ tur: 'listBuckets', argumanlar: [] });
      return { data: [], error: null };
    }
  }
  return { StorageClient };
});

// jest dinamik `import()` çalıştırmaz; gerçek modüller yukarıdaki taklitlerden gelir.
jest.mock('../supabaseTembel/yukle', () => ({
  realtimeYukle: () => Promise.resolve(jest.requireMock('@supabase/realtime-js')),
  storageYukle: () => Promise.resolve(jest.requireMock('@supabase/storage-js')),
}));

const bekle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  mockRealtimeKayit.length = 0;
  mockStorageKayit.length = 0;
});

describe('tembel realtime', () => {
  it('kurulum ve setAuth gerçek modülü indirmez; abone olunca kurar, yetkiyi ve dinleyicileri aktarır', async () => {
    const istemci = new RealtimeClient('wss://ornek/realtime/v1', { params: { apikey: 'a' } });
    await istemci.setAuth('jeton-1');
    await istemci.setAuth('jeton-2');
    const dinleyici = () => undefined;
    const kanal = istemci.channel('seyahat:1').on('postgres_changes', { event: '*', table: 'mesajlar' }, dinleyici);
    await bekle();
    expect(mockRealtimeKayit).toEqual([]);
    const geriCagri = jest.fn();
    expect(kanal.subscribe(geriCagri)).toBe(kanal);
    await bekle();
    expect(mockRealtimeKayit.map((k) => k.tur)).toEqual(['kurulum', 'setAuth', 'channel', 'on', 'subscribe']);
    expect(mockRealtimeKayit[0].argumanlar).toEqual(['wss://ornek/realtime/v1', { params: { apikey: 'a' } }]);
    expect(mockRealtimeKayit[1].argumanlar).toEqual(['jeton-2']);
    expect(mockRealtimeKayit[3].argumanlar).toEqual(['postgres_changes', { event: '*', table: 'mesajlar' }, dinleyici]);
    expect(mockRealtimeKayit[4].argumanlar[0]).toBe(geriCagri);
    // Kurulduktan sonra setAuth doğrudan gerçeğe gider.
    await istemci.setAuth(null);
    expect(mockRealtimeKayit.at(-1)).toEqual({ tur: 'setAuth', argumanlar: [null] });
    expect(await istemci.removeChannel(kanal)).toBe('ok');
    expect(mockRealtimeKayit.at(-1)).toEqual({ tur: 'removeChannel', argumanlar: ['realtime:seyahat:1'] });
    expect(istemci.getChannels()).toEqual([]);
  });

  it('modül inmeden kaldırılan kanal hiç kurulmaz', async () => {
    const istemci = new RealtimeClient('wss://ornek/realtime/v1');
    const kanal = istemci.channel('seyahat-silme:1').on('postgres_changes', {}, () => undefined).subscribe();
    expect(await istemci.removeChannel(kanal)).toBe('ok');
    await bekle();
    expect(mockRealtimeKayit.map((k) => k.tur)).not.toContain('channel');
  });
});

describe('tembel storage', () => {
  it('kurulum gerçek modülü indirmez; ilk çağrıda kurar ve aynı argümanlarla aktarır', async () => {
    const istemci = new StorageClient('https://ornek/storage/v1', { apikey: 'a' });
    const kova = istemci.from('sohbet') as { upload: (...a: unknown[]) => Promise<unknown>; getPublicUrl: (y: string) => unknown };
    expect(mockStorageKayit).toEqual([]);
    expect(() => kova.getPublicUrl('x.jpg')).toThrow(/getPublicUrl/);
    await expect(kova.upload('1/a.jpg', 'govde', { contentType: 'image/jpeg' })).resolves.toEqual({ data: { path: '1/a.jpg' }, error: null });
    expect(mockStorageKayit).toEqual([
      { tur: 'kurulum', argumanlar: ['https://ornek/storage/v1', { apikey: 'a' }] },
      { tur: 'sohbet.upload', argumanlar: ['1/a.jpg', 'govde', { contentType: 'image/jpeg' }] },
    ]);
    // Modül indikten sonra eşzamanlı yöntem de çalışır; kova dışı yöntemler de aktarılır.
    expect(kova.getPublicUrl('x.jpg')).toEqual({ data: { publicUrl: 'https://ornek/sohbet/x.jpg' } });
    await (istemci as unknown as { listBuckets: () => Promise<unknown> }).listBuckets();
    expect(mockStorageKayit.filter((k) => k.tur === 'kurulum')).toHaveLength(1);
    // Vekil "thenable" değil.
    expect((istemci as unknown as { then?: unknown }).then).toBeUndefined();
  });
});

describe('metro.config.js çözümlemesi', () => {
  const kok = path.resolve(__dirname, '../../..');
  const supabaseJs = path.join(kok, 'node_modules/@supabase/supabase-js/dist/index.cjs');
  const yukle = (davet: boolean) => {
    const onceki = process.env.WEB_GIRIS;
    if (davet) process.env.WEB_GIRIS = 'davet';
    else delete process.env.WEB_GIRIS;
    let config: { resolver: { resolveRequest?: unknown } } | undefined;
    jest.isolateModules(() => {
      // Expo'nun varsayılan yapılandırması jest'te yüklenmez; burada yalnız çözümleyici sınanır.
      jest.doMock('expo/metro-config', () => ({ getDefaultConfig: () => ({ resolver: { assetExts: [], blockList: [] } }) }));
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- CommonJS yapılandırma, her çağrıda yeniden okunur
      config = require(path.join(kok, 'metro.config.js'));
    });
    if (onceki === undefined) delete process.env.WEB_GIRIS;
    else process.env.WEB_GIRIS = onceki;
    return config!;
  };

  it('yalnız davet girişinde, yalnız web ve yalnız supabase-js içinden tembel dosyaya yönlenir', () => {
    expect(yukle(false).resolver.resolveRequest).toBeUndefined();
    const coz = yukle(true).resolver.resolveRequest as (c: object, m: string, p: string) => unknown;
    const varsayilan = jest.fn(() => ({ type: 'sourceFile', filePath: 'gercek' }));
    const baglam = (origin: string) => ({ originModulePath: origin, resolveRequest: varsayilan });
    expect(coz(baglam(supabaseJs), '@supabase/realtime-js', 'web')).toEqual({ type: 'sourceFile', filePath: path.join(kok, 'src/lib/supabaseTembel/realtime.ts') });
    expect(coz(baglam(supabaseJs), '@supabase/storage-js', 'web')).toEqual({ type: 'sourceFile', filePath: path.join(kok, 'src/lib/supabaseTembel/storage.ts') });
    // Tembel dosyanın kendi dinamik içe aktarması gerçek modüle gider.
    expect(coz(baglam(path.join(kok, 'src/lib/supabaseTembel/yukle.ts')), '@supabase/realtime-js', 'web')).toEqual({ type: 'sourceFile', filePath: 'gercek' });
    expect(coz(baglam(supabaseJs), '@supabase/realtime-js', 'android')).toEqual({ type: 'sourceFile', filePath: 'gercek' });
    expect(coz(baglam(supabaseJs), '@supabase/auth-js', 'web')).toEqual({ type: 'sourceFile', filePath: 'gercek' });
  });
});
