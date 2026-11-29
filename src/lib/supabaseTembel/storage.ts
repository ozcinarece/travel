// #657 KK1: web davet girişinde (`WEB_GIRIS=davet`, src/davet-web) supabase-js'in `@supabase/storage-js` içe aktarması
// buraya yönlendirilir (metro.config.js). supabase-js istemciyi kurarken `StorageClient`'ı hemen oluşturur; gerçek modül
// ilk açılış paketine girmesin diye bu sınıf yalnız kurulum argümanlarını saklar. İlk depolama çağrısında (fotoğraf yükleme,
// imzalı adres) gerçek modül ayrı parça olarak (dinamik import) iner ve çağrı ona aktarılır. Depolama çağrılarının hepsi zaten
// Promise döner; tek eşzamanlı olan `getPublicUrl` ancak modül indikten sonra kullanılabilir (davet sayfalarında yok).
// Uygulamanın kendisi (tam giriş, native) bu dosyayı kullanmaz.
//
// Sınırlar:
// - Modül inemezse (`import()` reddi) çağrı fırlatmaz, supabase-js kalıbıyla `{ data: null, error }` döner; sonraki çağrı
//   yeniden dener.
// - `getPublicUrl` eşzamanlıdır: modül inmeden çağrılırsa fırlatmaz, `{ data: null, error }` döner ve modülü indirmeye başlar
//   (#682 KK2; davet sayfalarında kullanılmıyor; profil fotoğrafında yüklemeden sonra çağrıldığı için modül inmiş olur).
//   supabase-js'in tipinde `error` yok: davet girişinde çağıran `data`'yı okumadan önce `error`'a bakmalı, yoksa
//   `data.publicUrl` TypeError verir. Dönen hata düz `Error`'dır (`isStorageError` false).
//   Davet girişinin içe aktarma ağacındaki yeni kullanımları `src/lib/__tests__/davetGirisiTembelKoruma682.test.ts` yakalar.
// - Bilinmeyen her ad yöntem sayılır: `vectors`, `analytics` gibi alıcılar (getter) karşılanmaz.
// - `StorageApiError` ve storage-js'in diğer dışa aktarımları supabase-js üzerinden verilmez (`undefined`); hata sınıfı
//   karşılaştırması (`instanceof`) yapılamaz.
import { storageYukle } from './yukle';

type GercekModul = typeof import('@supabase/storage-js');
type GercekIstemci = InstanceType<GercekModul['StorageClient']>;
type Argumanlar = ConstructorParameters<GercekModul['StorageClient']>;
type Islev = (...a: unknown[]) => unknown;

/** Bir nesnenin bilinmeyen her yöntemini gerçek nesnenin aynı adlı yöntemine (Promise ile) aktaran vekil. */
function aktaran<T extends object>(hedef: T, gercek: () => Promise<object>, esZamanli: () => object | null): T {
  return new Proxy(hedef, {
    get(h, ad, alici) {
      if (typeof ad === 'symbol' || ad in h) return Reflect.get(h, ad, alici);
      // `await istemci` ya da Promise.resolve(istemci) vekili "thenable" sanmasın.
      if (ad === 'then') return undefined;
      return (...argumanlar: unknown[]) => {
        const hazir = esZamanli();
        if (hazir) return ((hazir as Record<string, Islev>)[ad] as Islev).apply(hazir, argumanlar);
        if (ad === 'getPublicUrl') {
          // #682 KK2: fırlatmaz; supabase-js kalıbıyla `{ data: null, error }` döner ve modülü indirmeye başlar
          // (sonraki çağrı gerçek adresi verir). İndirme hatası burada yutulur; sonraki Promise çağrısı yeniden dener.
          gercek().catch(() => undefined);
          return { data: null, error: new Error('storage: getPublicUrl modül inmeden desteklenmiyor (davet girişi, #657)') };
        }
        return gercek().then(
          (g) => ((g as Record<string, Islev>)[ad] as Islev).apply(g, argumanlar),
          // supabase-js kalıbı: depolama çağrıları hatayı fırlatmaz, `{ data, error }` döner.
          (hata: unknown) => ({ data: null, error: hata instanceof Error ? hata : new Error(String(hata)) }),
        );
      };
    },
  });
}

export class StorageClient {
  private gercek: GercekIstemci | null = null;
  private kurulum: Promise<GercekIstemci> | null = null;
  private readonly argumanlar: Argumanlar;

  constructor(...argumanlar: Argumanlar) {
    this.argumanlar = argumanlar;
    return aktaran(this, () => this.istemci(), () => this.gercek);
  }

  /** Gerçek istemciyi (ilk çağrıda modülü indirerek) kurar. Modül inemezse sonraki çağrı yeniden dener. */
  istemci(): Promise<GercekIstemci> {
    this.kurulum ??= storageYukle().then(
      (m) => (this.gercek = new m.StorageClient(...this.argumanlar)),
      (hata: unknown) => {
        this.kurulum = null;
        throw hata;
      },
    );
    return this.kurulum;
  }

  from(kova: string): object {
    return aktaran(
      {},
      () => this.istemci().then((g) => g.from(kova)),
      () => this.gercek?.from(kova) ?? null,
    );
  }
}
