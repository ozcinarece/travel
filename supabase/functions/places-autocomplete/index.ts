// places-autocomplete — PRD 3.2 KK1 / 3.3 KK1 / 3.4 arama kutusu.
// İstemci Autocomplete'i doğrudan çağırmaz; oturum token'ı istemcide üretilir ve seçimde aynı token'la tek bir Details
// isteği oturumu kapatır: Yer ekle'de `places-full` (#316), otel seçiminde `places-light` (#347). places-light'ta seçilen
// yer önbellekteyse Google'a gidilmez ve oturum kapanmaz: 12 tuşun altında kapatmak hiçbir alan maskesinde ucuzlatmıyor
// (hesap ve kaynak: _shared/oturum.ts). Sonuçlar önbelleklenmez.
// #902 KK2: `kimlik` istenirse Autocomplete yerine yalnız place_id döner: Text Search IDs Only (`places.id` maskesi, ücretsiz
// SKU). İl listesindeki bir yerin kimliği çözülemediğinde (Yer ekle "+ Ekle") ad + il konumuyla aranır. Ad, konum ya da başka
// alan dönmez; oturum token'ı gerekmez. Kötüye kullanıma karşı autocomplete kovasında sayılır.
import { GoogleHatasi, icerikKimlik, metinAra, otomatikTamamla } from '../_shared/google.ts';
import { govde, hata, json, kullaniciDogrula } from '../_shared/http.ts';
import { sayacli } from '../_shared/sayac.ts';
import { sinirKontrol } from '../_shared/sinir.ts';

/** #902: kimlik aramasının yarıçapı (il merkezinden); Google üst sınırı 50 km. */
const KIMLIK_YARICAP_M = 50_000;

const gecerliMerkez = (m: unknown): m is { lat: number; lng: number } => {
  const x = m as { lat?: unknown; lng?: unknown } | null;
  return typeof x?.lat === 'number' && typeof x?.lng === 'number' && Math.abs(x.lat) <= 90 && Math.abs(x.lng) <= 180;
};

type Istek = {
  /** #902 KK2: yalnız place_id (IDs Only); `input` + `merkez` gerekir. */
  kimlik?: boolean;
  input: string;
  sessionToken: string;
  tur?: 'cities' | 'lodging';
  merkez?: { lat: number; lng: number; yaricapM?: number };
  /** Kaç öneri dönsün (3.2 KK1: 3). Üst sınır 5. */
  limit?: number;
  /** #118: Autocomplete boş dönerse Text Search ile (ad + merkez) tek sonuç dene — içerik yerlerinin kimlik çözümü. */
  aramaYedegi?: boolean;
};

Deno.serve(sayacli('places-autocomplete', async (istek) => {
  const k = await kullaniciDogrula(istek);
  if (k instanceof Response) return k;

  const g = await govde<Istek>(istek);
  const girdi = typeof g.input === 'string' ? g.input.trim() : '';
  const oturum = typeof g.sessionToken === 'string' ? g.sessionToken : '';
  if (g.kimlik === true) {
    if (girdi.length < 2 || girdi.length > 200) return hata('input 2–200 karakter');
    if (!gecerliMerkez(g.merkez)) return hata('merkez gerekli');
    const sinir = await sinirKontrol(k, 'autocomplete');
    if (sinir) return sinir;
    try {
      const idler = await icerikKimlik({ metin: girdi, merkez: { lat: g.merkez.lat, lng: g.merkez.lng }, yaricapM: KIMLIK_YARICAP_M });
      return json({ idler });
    } catch (e) {
      console.error('places-autocomplete kimlik', e instanceof GoogleHatasi ? e.durum : 500);
      return hata('kimlik şu an aranamıyor', 502);
    }
  }
  if (girdi.length < 2 || girdi.length > 100) return json({ oneriler: [] });
  // Google Places (New): oturum anahtarı en çok 36 ASCII karakter; daha uzunu 400 INVALID_ARGUMENT (#118 kök nedeni).
  if (!/^[A-Za-z0-9_-]{8,36}$/.test(oturum)) return hata('sessionToken geçersiz (8–36 karakter)');
  const tur = g.tur === 'cities' || g.tur === 'lodging' ? g.tur : undefined;
  const limit = Math.min(Math.max(Number(g.limit) || 3, 1), 5);
  const sinir = await sinirKontrol(k, 'autocomplete');
  if (sinir) return sinir;

  try {
    const oneriler = await otomatikTamamla({ girdi, oturum, tur, merkez: g.merkez });
    if (oneriler.length === 0 && g.aramaYedegi === true && g.merkez) {
      // #226: Text Search yedeği ayrı bir Google isteği (Pro); kendi kovasında sayılır.
      const metinSiniri = await sinirKontrol(k, 'metin');
      if (metinSiniri) return metinSiniri;
      const yer = await metinAra({ metin: girdi, merkez: g.merkez, yaricapM: g.merkez.yaricapM ?? 5000 });
      if (yer) return json({ oneriler: [{ place_id: yer.place_id, ana: yer.ad, ikincil: '', tipler: yer.primary_type ? [yer.primary_type] : [] }], kaynak: 'arama' });
    }
    return json({ oneriler: oneriler.slice(0, limit) });
  } catch (e) {
    if (e instanceof GoogleHatasi) {
      console.error('places-autocomplete google', e.durum, e.message);
      return hata('arama şu an yapılamıyor', 502);
    }
    console.error('places-autocomplete', e);
    return hata('sunucu hatası', 500);
  }
}));
