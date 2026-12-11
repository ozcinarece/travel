// places-photo — #31: Place Photo (New) adını URI'ye çevirir; istemci galeride fotoğrafı görünür olunca ister (tembel).
// Fotoğraf başına faturalanır. #321 KK1: URI sunucuda tutulmaz (istekler arası önbellek yok); istemci yalnız bellekte.
// Anahtar istemciye gitmez (PRD §7).
// #316 KK1: `adlar` (en çok 12) ile toplu — Yer ekle çekmecesi Nearby'nin verdiği fotoğraf adlarını tek çağrıda çevirir
// (ayrıca Details yok). Cevap `uriler`, adlarla aynı sırada; alınamayan fotoğraf null.
import { fotoUri, hataLogu } from '../_shared/google.ts';
import { govde, hata, json, kullaniciDogrula, type Kullanici } from '../_shared/http.ts';
import { sayacli } from '../_shared/sayac.ts';
import { sinirKontrol } from '../_shared/sinir.ts';

type Istek = { ad?: string; adlar?: string[]; genislik?: number };

const AD = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;

Deno.serve(sayacli('places-photo', async (istek) => {
  const k = await kullaniciDogrula(istek);
  if (k instanceof Response) return k;
  const g = await govde<Istek>(istek);
  const genislik = Math.min(Math.max(Math.trunc(Number(g.genislik) || 800), 100), 1600);
  if (Array.isArray(g.adlar)) return toplu(k, g.adlar, genislik);
  const ad = typeof g.ad === 'string' ? g.ad : '';
  if (!AD.test(ad)) return hata('fotoğraf adı geçersiz');
  const sinir = await sinirKontrol(k, 'photo');
  if (sinir) return sinir;
  try {
    return json({ uri: await fotoUri(ad, genislik) });
  } catch (e) {
    hataLogu('places-photo', e);
    return hata('fotoğraf alınamadı', 502);
  }
}));

/** #316 KK1: toplu çeviri. Her tekil ad bir Photo isteğidir ve öyle sayılır (#226). */
async function toplu(k: Kullanici, adlar: unknown[], genislik: number): Promise<Response> {
  if (adlar.length > 12) return hata('en fazla 12 fotoğraf');
  if (!adlar.every((a): a is string => typeof a === 'string' && AD.test(a))) return hata('fotoğraf adı geçersiz');
  const tekil = new Set(adlar);
  if (tekil.size > 0) {
    const sinir = await sinirKontrol(k, 'photo', tekil.size);
    if (sinir) return sinir;
  }
  // Aynı ad iki kez gelirse tek istek (istek içi; istekler arası saklama yok, #321).
  const sozler = new Map<string, Promise<string | null>>();
  for (const a of tekil) {
    sozler.set(
      a,
      fotoUri(a, genislik).catch((e) => {
        hataLogu('places-photo toplu', e);
        return null;
      }),
    );
  }
  const uriler = await Promise.all(adlar.map((a) => sozler.get(a)!));
  return json({ uriler });
}
