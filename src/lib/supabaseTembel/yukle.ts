// #657: tembel realtime/storage'ın gerçek modülleri. Dinamik `import()` Metro'da ayrı parça (chunk) üretir; her modül bir kez
// iner. İndirme reddedilirse (ağ kopması) önbellek boşaltılır, sonraki çağrı yeniden dener. Ayrı dosyada: jest dinamik içe
// aktarmayı çalıştırmadığından testler bu dosyayı taklit eder.
type Realtime = typeof import('@supabase/realtime-js');
type Storage = typeof import('@supabase/storage-js');

let realtime: Promise<Realtime> | null = null;
let storage: Promise<Storage> | null = null;

export const realtimeYukle = (): Promise<Realtime> =>
  (realtime ??= import('@supabase/realtime-js').catch((hata: unknown) => {
    realtime = null;
    throw hata;
  }));

export const storageYukle = (): Promise<Storage> =>
  (storage ??= import('@supabase/storage-js').catch((hata: unknown) => {
    storage = null;
    throw hata;
  }));
