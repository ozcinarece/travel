// #657 KK1: web davet girişinde (`WEB_GIRIS=davet`, src/davet-web) supabase-js'in `@supabase/realtime-js` içe aktarması
// buraya yönlendirilir (metro.config.js). supabase-js istemciyi kurarken `RealtimeClient`'ı hemen oluşturur ve oturum
// değişince `setAuth` çağırır; gerçek modül (phoenix dahil) ilk açılış paketine girmesin diye bu sınıf yalnız bunları
// saklar. Bir kanala abone olunca (sohbet, seyahat canlılığı) gerçek modül ayrı parça olarak (dinamik import) iner, saklanan
// `setAuth` ve `.on(...)` çağrıları ona aynen aktarılır. Uygulamanın kendisi (tam giriş, native) bu dosyayı kullanmaz.
// Tipler: uygulama kodu gerçek modülün tiplerini görür (supabase-js'in .d.ts'i); bu dosya yalnız Metro'nun çözümlemesindedir.
//
// Sınırlar (davet sayfalarında kullanılmayan API'ler karşılanmaz):
// - İstemci: yalnız `setAuth`, `channel`, `getChannels`, `removeChannel`, `removeAllChannels`. `connect`, `disconnect`,
//   `isConnected`, `onHeartbeat` vb. yok.
// - Kanal: yalnız `on`, `subscribe`, `unsubscribe`, `topic`. `send`, `httpSend`, `track`, `untrack`, `presenceState`,
//   `state` yok. `getChannels` gerçek kanalları değil bu sarmalayıcıları döner.
// - Modül inemezse (`import()` reddi) aboneliğin geri çağrısı `CHANNEL_ERROR` alır; sonraki abonelik yeniden dener.
// - realtime-js'in diğer dışa aktarımları (sabitler, `RealtimeChannel` sınıfı) supabase-js üzerinden verilmez.
import { realtimeYukle } from './yukle';

type GercekModul = typeof import('@supabase/realtime-js');
type GercekIstemci = InstanceType<GercekModul['RealtimeClient']>;
type GercekKanal = ReturnType<GercekIstemci['channel']>;
type Durum = Parameters<NonNullable<Parameters<GercekKanal['subscribe']>[0]>>[0];
type Yanit = Awaited<ReturnType<GercekIstemci['removeChannel']>>;
type AboneGeriCagri = (durum: Durum, hata?: Error) => void;

export class RealtimeClient {
  private gercek: GercekIstemci | null = null;
  private kurulum: Promise<GercekIstemci> | null = null;
  /** Son `setAuth` çağrısının argümanları (gerçek istemci kurulunca aynen tekrarlanır). */
  private yetki: [(string | null)?] | null = null;
  private kanallar: TembelKanal[] = [];

  constructor(
    private readonly adres: string,
    private readonly secenekler?: ConstructorParameters<GercekModul['RealtimeClient']>[1],
  ) {}

  setAuth(token?: string | null): Promise<void> {
    this.yetki = token === undefined ? [] : [token];
    return this.gercek ? this.gercek.setAuth(token) : Promise.resolve();
  }

  /** Gerçek istemciyi (ilk çağrıda modülü indirerek) kurar. Modül inemezse sonraki çağrı yeniden dener. */
  istemci(): Promise<GercekIstemci> {
    this.kurulum ??= realtimeYukle().then(
      async (m) => {
        const g = new m.RealtimeClient(this.adres, this.secenekler);
        // Önce atanır: kurulum sürerken gelen `setAuth` doğrudan gerçeğe gider, kaybolmaz.
        this.gercek = g;
        if (this.yetki) await g.setAuth(...this.yetki);
        return g;
      },
      (hata: unknown) => {
        this.kurulum = null;
        throw hata;
      },
    );
    return this.kurulum;
  }

  channel(ad: string, parametreler?: Parameters<GercekIstemci['channel']>[1]): TembelKanal {
    const kanal = new TembelKanal(this, ad, parametreler);
    this.kanallar.push(kanal);
    return kanal;
  }

  getChannels(): TembelKanal[] {
    return [...this.kanallar];
  }

  /** Kanalı listeden düşürür (kanalın kendi `unsubscribe`'ı da çağırır). */
  kanalDus(kanal: TembelKanal): void {
    this.kanallar = this.kanallar.filter((k) => k !== kanal);
  }

  async removeChannel(kanal: TembelKanal): Promise<Yanit> {
    this.kanalDus(kanal);
    const gercekKanal = kanal.kapat();
    if (!gercekKanal || !this.gercek) return 'ok';
    return this.gercek.removeChannel(gercekKanal);
  }

  removeAllChannels(): Promise<Yanit[]> {
    return Promise.all([...this.kanallar].map((k) => this.removeChannel(k)));
  }
}

/** Gerçek kanal gelene kadar `.on(...)` çağrılarını biriktirir; `subscribe` ile gerçek kanalı kurar. */
export class TembelKanal {
  private dinleyiciler: unknown[][] = [];
  private gercek: GercekKanal | null = null;
  private kapandi = false;

  constructor(
    private readonly istemci: RealtimeClient,
    private readonly ad: string,
    private readonly parametreler?: Parameters<GercekIstemci['channel']>[1],
  ) {}

  get topic(): string {
    return this.gercek?.topic ?? `realtime:${this.ad}`;
  }

  on(...argumanlar: unknown[]): this {
    this.dinleyiciler.push(argumanlar);
    if (this.gercek) (this.gercek.on as (...a: unknown[]) => unknown)(...argumanlar);
    return this;
  }

  subscribe(geriCagri?: AboneGeriCagri, sure?: number): this {
    this.istemci.istemci().then(
      (g) => {
        if (this.kapandi || this.gercek) return;
        const kanal = g.channel(this.ad, this.parametreler);
        for (const d of this.dinleyiciler) (kanal.on as (...a: unknown[]) => unknown)(...d);
        this.gercek = kanal;
        kanal.subscribe(geriCagri, sure);
      },
      (hata: unknown) => {
        if (!this.kapandi) geriCagri?.('CHANNEL_ERROR' as Durum, hata instanceof Error ? hata : new Error(String(hata)));
      },
    );
    return this;
  }

  async unsubscribe(sure?: number): Promise<Yanit> {
    this.istemci.kanalDus(this);
    const kanal = this.kapat();
    return kanal ? kanal.unsubscribe(sure) : 'ok';
  }

  /** Kanalı kapalı işaretler (modül sonra inerse kurulmaz); kurulmuş gerçek kanalı döner. */
  kapat(): GercekKanal | null {
    this.kapandi = true;
    return this.gercek;
  }
}
