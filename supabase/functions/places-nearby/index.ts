// places-nearby — Nearby Search (New), POPULARITY. 3.4 KK4 öneri çipleri (en fazla 20) ve
// #17 otel adayları (`cip: 'otel'`, en fazla 12). #164: öneri istekleri konaklamayı dışlar (excludedPrimaryTypes). #178: Turistik
// çipinde turistik değeri olmayan ibadet yerleri süzülür. #321 KK1: cevap sunucuda tutulmaz (ne izolat belleğinde ne DB'de;
// PRD §7); istemci yalnız bellekte tutar. Her çağrı en az bir Nearby isteğidir.
// #189: kalite süzgeci — birincil tip çipin kümesinde olmalı, yorum / puan alt sınırı (Ayarlar: kesfet_esikleri), elle gizlenen
// yerler (kesfet_gizli) çıkar. Ek Google isteği yok.
// #190: kategori çiplerinde istek de birincil tiple atılır (includedPrimaryTypes); sonradan süzgeç güvenlik ağı.
// #189 Ek 2: `sehir: true` şehir listesi isteğidir — yarıçapı istemci değil ayar belirler (kesfet_esikleri.sehir_yaricap_m,
// varsayılan 8 km). Cevap kullanılan yarıçapı da taşır. #66: yarıçap en az 100 m.
// #1020 KK7 · KK9 (Harita v38): `diger: <sekme>` Yer ekle / sihirbaz listesindeki "Yakındaki diğer yerler" isteğidir — alan maskesi
// en dar (id, ad, konum, birincil tip; Nearby Search Pro), sekme eşlemesi `_shared/digerYerler.ts`'te. Aynı günlük `nearby`
// sınırına sayılır (429 → istemcide "Şu an gösterilemiyor"); sunucuda yeniden deneme yok, süzgeç yalnız birincil tip.
import { digerEslemesi, digerGoogleHataDurumu, digerSuz } from '../_shared/digerYerler.ts';
import { cipTipleri, digerYerAra, GoogleHatasi, hafifYer, hataLogu, istekBirincilTipleri, kesfetSuzgeci, KONAKLAMA_TIPLERI, yakinAra, type YakinYer } from '../_shared/google.ts';
import { govde, hata, json, kullaniciDogrula } from '../_shared/http.ts';
import { kesfetAyari } from '../_shared/kesfetAyari.ts';
import { sayacli } from '../_shared/sayac.ts';
import { sinirKontrol } from '../_shared/sinir.ts';

type Istek = { merkez: { lat: number; lng: number }; yaricapM?: number; cip?: string; enFazla?: number; sehir?: boolean; diger?: string };

Deno.serve(sayacli('places-nearby', async (istek) => {
  const k = await kullaniciDogrula(istek);
  if (k instanceof Response) return k;

  const g = await govde<Istek>(istek);
  const lat = Number(g.merkez?.lat);
  const lng = Number(g.merkez?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return hata('merkez geçersiz');
  if (g.diger !== undefined) {
    const esleme = typeof g.diger === 'string' ? digerEslemesi(g.diger) : null;
    if (!esleme) return hata('diger geçersiz');
    const sekme = g.diger as string;
    const yaricap = Math.min(Math.max(Number(g.yaricapM) || 3000, 100), 15_000);
    const sinir = await sinirKontrol(k, 'nearby');
    if (sinir) return sinir;
    try {
      const yerler = await digerYerAra({ merkez: { lat, lng }, yaricapM: yaricap, tipler: esleme.istek });
      return json({ yerler: digerSuz(sekme, yerler) });
    } catch (e) {
      // Log'a yalnız durum kodu (Google cevabı ya da yer adı yazılmaz).
      if (e instanceof GoogleHatasi) {
        hataLogu('places-nearby diger google', e);
        // #1029 KK3: Google 4xx kesin hata (422, istemci yeniden denemez); 429 ve 5xx 502.
        return hata('yerler şu an alınamıyor', digerGoogleHataDurumu(e.durum));
      }
      hataLogu('places-nearby diger', e);
      return hata('sunucu hatası', 500);
    }
  }
  // #970 KK3: çip sabite alınıp daraltılır; kapanışlarda (cevapla, yakinAra) `string` kalır (deno check).
  const cip = g.cip;
  if (typeof cip !== 'string') return hata('cip geçersiz');
  // #1032 KK3: yalnız tablonun kendi anahtarları (`constructor` gibi prototip adı 400).
  const tipler = cipTipleri(cip);
  if (!tipler) return hata('cip geçersiz');
  const ayarIstegi = kesfetAyari();
  const yaricapM = g.sehir === true ? (await ayarIstegi).sehirYaricapM : Math.min(Math.max(Number(g.yaricapM) || 3000, 100), 15_000);
  const enFazla = Math.min(Math.max(Math.trunc(Number(g.enFazla) || 20), 1), 20);

  const cevapla = async (ham: YakinYer[]) => {
    const ayar = await ayarIstegi;
    // `onbellek: false` eski istemcilerle aynı cevap biçimi için kalır (#321: sunucu önbelleği yok).
    return json({ yerler: kesfetSuzgeci(ham, cip, ayar.esikler, ayar.gizli).map(hafifYer), onbellek: false, yaricapM });
  };

  const sinir = await sinirKontrol(k, 'nearby');
  if (sinir) return sinir;
  // #226: tip hatası yeniden denemeleri (en çok 2 ek istek) her biri 1 sayılır; sığmayan deneme yapılmaz, 429 döner.
  let denemeSiniri: Response | null = null;
  const yenidenDenemeIzni = async () => {
    denemeSiniri = await sinirKontrol(k, 'nearby');
    return denemeSiniri === null;
  };
  try {
    // #164 KK2: otel adayları dışındaki tüm istekler (Turistik, Tümü, kategoriler) konaklamayı dışlar.
    const haric = cip === 'otel' ? undefined : KONAKLAMA_TIPLERI;
    // #178 KK2 (#400: sihirbazın `gormen` isteğinde de): Turistik'te mahalle camisi yok — ibadet yeri yalnız turistik tip ya da ≥ 1.000 yorumla.
    const yerler = await yakinAra({ merkez: { lat, lng }, yaricapM, tipler, enFazla, haric, ibadetSuzgeci: cip === 'turistik' || cip === 'gormen', birincilTipler: istekBirincilTipleri(cip), yenidenDenemeIzni });
    return await cevapla(yerler);
  } catch (e) {
    // Kapanışta atandığı için TS daraltmasını aşmak üzere açık tip.
    const reddedildi = denemeSiniri as Response | null;
    if (reddedildi) return reddedildi;
    if (e instanceof GoogleHatasi) {
      hataLogu('places-nearby google', e);
      return hata('öneriler şu an alınamıyor', 502);
    }
    hataLogu('places-nearby', e);
    return hata('sunucu hatası', 500);
  }
}));
