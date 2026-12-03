// places-full — #80 mekan paneli (Genel): fotoğraf adları (≤ 10), saatler, adres, editoryal özet. Yorumlar burada DEĞİL
// (places-reviews; yalnız Yorumlar sekmesinde). #321 KK1: cevap sunucuda tutulmaz (ne izolat belleğinde ne DB'de; PRD §7);
// istemci yalnız bellekte tutar. Her çağrı bir Google isteğidir.
// #316 KK2: arama seçimi `sessionToken` ile gelir — Google'a giden bu istek Autocomplete oturumunu kapatır (ayrı hafif Details yok).
import { GoogleHatasi, tamDetay } from '../_shared/google.ts';
import { govde, hata, json, kullaniciDogrula } from '../_shared/http.ts';
import { oturumAnahtari, tekOku } from '../_shared/oturum.ts';
import { sayacli } from '../_shared/sayac.ts';
import { sinirKontrol } from '../_shared/sinir.ts';
import { PLACES_FULL_SINIRLARI, siraylaSinir } from '../_shared/sinirSirasi.ts';

type Istek = { id: string; tz?: string; sessionToken?: string };

Deno.serve(sayacli('places-full', async (istek) => {
  const k = await kullaniciDogrula(istek);
  if (k instanceof Response) return k;
  const g = await govde<Istek>(istek);
  // #970 KK3: daraltma kapanışa (detay) taşınmaz; kimlik sabite alınır (deno check).
  const id = g.id;
  if (typeof id !== 'string' || !id) return hata('id gerekli');
  const tz = typeof g.tz === 'string' && g.tz.length < 64 ? g.tz : undefined;
  const oturum = oturumAnahtari(g.sessionToken);
  try {
    const sonuc = await tekOku({
      oturum,
      // #226: tamDetay ilk fotoğrafı ayrıca Place Photo ile URI'ye çeviriyor (fotoUri); o istek de Photo kovasından düşülür.
      // #970 KK2: places-light'taki sıra — önce Photo, sonra Details; Photo'ya sığmayan istek Details hakkını boşuna yakmaz.
      sinir: () => siraylaSinir(PLACES_FULL_SINIRLARI, (kategori) => sinirKontrol(k, kategori)),
      detay: (o) => tamDetay(id, tz, o),
    });
    if ('red' in sonuc) return sonuc.red;
    return json({ yer: sonuc.deger });
  } catch (e) {
    if (e instanceof GoogleHatasi) {
      console.error('places-full google', e.durum, e.message);
      return hata('mekan bilgisi şu an alınamıyor', 502);
    }
    console.error('places-full', e);
    return hata('sunucu hatası', 500);
  }
}));
