// places-light — toplu HAFİF Place Details (PRD §7, teknik not §3 tablo).
// Bir istekte en fazla 25 place_id. `saatler: true` ile haftalık açılış periyotları da gelir (3.7 KK5; yalnız program durakları).
// #321 KK1: cevap sunucuda tutulmaz (ne izolat belleğinde ne DB'de; ad/puan/saat saklanmaz, PRD §7); istemci yalnız bellekte
// tutar (`src/features/yerler/hafifOnbellek.ts`). Her tekil kimlik bir Google isteğidir. Şehir modunda (sehir: true) puan yerine saat dilimi + ülke kodu döner.
// #172 KK3: `puansiz: true` — puan / "şu an açık" göstermeyen çağrılar Pro maskeyle (Enterprise alanları yok); saatli
// istekte yok sayılır (açılış saatleri zaten Enterprise). `saatler` + `foto`: saat ve fotoğraf tek istekte (≤ 12 kimlik).
import { GoogleHatasi } from '../_shared/google.ts';
import { govde, hata, json, kullaniciDogrula } from '../_shared/http.ts';
import { oturumAnahtari } from '../_shared/oturum.ts';
import { sayacli } from '../_shared/sayac.ts';
import { sinirKontrol } from '../_shared/sinir.ts';
import { lightOku } from './oku.ts';

type Istek = { ids: string[]; sehir?: boolean; saatler?: boolean; foto?: boolean; ozet?: boolean; puansiz?: boolean; sessionToken?: string };

Deno.serve(sayacli('places-light', async (istek) => {
  const k = await kullaniciDogrula(istek);
  if (k instanceof Response) return k;

  const g = await govde<Istek>(istek);
  const ids = Array.isArray(g.ids) ? g.ids.filter((x): x is string => typeof x === 'string' && x.length > 0) : [];
  if (ids.length === 0) return json({ yerler: [] });
  if (ids.length > 25) return hata('en fazla 25 place_id');
  const sehir = g.sehir === true;
  const saatler = g.saatler === true && !sehir;
  // #29: fotoğraf önizleme kartı için; #119: içerik karoları (gezi durakları, yerler) için en çok 12 kimlikle de —
  // `photos` alanı Details maskesine ek SKU getirmez, Photo medyası istemci yüklerken faturalanır.
  const foto = g.foto === true && !sehir && ids.length <= 12;
  // #45: editorialSummary yalnız pin paneli (tek mekan, fotoğrafla birlikte).
  const ozet = foto && !saatler && g.ozet === true;
  const puansiz = g.puansiz === true && !sehir && !saatler && !ozet;
  // #347: token Google'a giden ilk (seçilen) kayda bağlanır ve oturumu kapatır (bkz. _shared/oturum.ts).
  const oturum = oturumAnahtari(g.sessionToken);

  // Aynı istekte tekrarlanan kimlik bir kez sorulur (istek içi; istekler arası saklama yok, #321).
  const tekil = [...new Set(ids)];
  // #226: her tekil kimlik bir Details isteğidir ve öyle sayılır.
  // `foto` ile her kimlik için ayrıca bir Photo isteği gider (hafifDetay → fotoUri); Photo kovasına sığmazsa reddedilir.
  // Photo önce sayılır: Photo'ya sığmayan istek, Details hakkını boşuna yakmadan reddedilir (#226).
  if (foto) {
    const fotoSiniri = await sinirKontrol(k, 'photo', tekil.length);
    if (fotoSiniri) return fotoSiniri;
  }
  const sinir = await sinirKontrol(k, 'details', tekil.length);
  if (sinir) return sinir;
  try {
    // #1379 KK1: Google'ın tanımadığı (404 + NOT_FOUND) kimlik bütün isteği düşürmez: yeri null.
    const { yerler, bulunamayan } = await lightOku(tekil, oturum, { sehir, saatler, foto, ozet, puansiz });
    // KK3: log'a yalnız sayı (kimlik, ad ya da Google içeriği yazılmaz).
    if (bulunamayan.length > 0) console.warn('places-light bulunamayan', bulunamayan.length, '/', tekil.length);
    // #1390 KK3: cevapta yalnız `yerler`; istemci bulunamayanı null yerden anlar (ayrı `bulunamayan` alanı kullanılmıyordu).
    return json({ yerler });
  } catch (e) {
    if (e instanceof GoogleHatasi) {
      console.error('places-light google', e.durum, e.message);
      return hata('mekan bilgisi şu an alınamıyor', 502);
    }
    console.error('places-light', e);
    return hata('sunucu hatası', 500);
  }
}));
