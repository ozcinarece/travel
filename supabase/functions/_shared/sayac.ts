// #110 API sayacı: her fonksiyon çağrısı (`cagri`) ve giden Google isteği (`google`) günlük toplanır (public.api_sayac).
// İzolat başına bellekte birikir, cevap gittikten sonra (waitUntil) tek RPC ile yazılır; yazılamazsa sonraki çağrıda
// yeniden denenir. Kullanıcı, yer ya da istek içeriği saklanmaz — yalnız gün × fonksiyon sayıları.

import { hataTuru } from './arkaPlan.ts';

declare const EdgeRuntime: { waitUntil(is: Promise<unknown>): void } | undefined;

let fonksiyon = '';
let cagri = 0;
let google = 0;

/** Google'a giden her istek (Places, Photo, Routes) bir kez sayılır. */
export function googleSay(adet = 1) {
  google += adet;
}

async function bosalt() {
  const url = Deno.env.get('SUPABASE_URL');
  const anahtar = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anahtar || !fonksiyon || (cagri === 0 && google === 0)) return;
  const govde = { p_fonksiyon: fonksiyon, p_cagri: cagri, p_google: google };
  cagri = 0;
  google = 0;
  // #1400 KK2: loga yalnız HTTP durumu ya da hata türü; cevap gövdesi ve hata metni yazılmaz.
  let sorun: number | string | undefined;
  try {
    const cevap = await fetch(`${url}/rest/v1/rpc/api_sayac_artir`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: anahtar, authorization: `Bearer ${anahtar}` },
      body: JSON.stringify(govde),
    });
    if (cevap.ok) return;
    sorun = cevap.status;
    await cevap.body?.cancel();
  } catch (e) {
    sorun ??= hataTuru(e);
  }
  cagri += govde.p_cagri;
  google += govde.p_google;
  console.error('api_sayac', sorun);
}

/** `Deno.serve(sayacli('places-full', async (istek) => …))`: POST çağrılarını sayar, cevaptan sonra yazar. */
export function sayacli(ad: string, isleyici: (istek: Request) => Promise<Response>) {
  fonksiyon = ad;
  return async (istek: Request): Promise<Response> => {
    if (istek.method === 'POST') cagri += 1;
    try {
      return await isleyici(istek);
    } catch (e) {
      // #1411 KK2: işleyicinin yakalamadığı hata Deno'nun varsayılan işleyicisine (ham metinle loga) bırakılmaz; loga yalnız
      // etiket + hata türü, cevap sabit metinli 500. `http.ts` burada içe alınmaz (npm bağımlılığı); gövde `hata()` ile aynı.
      console.error(`${ad} işlenmeyen`, hataTuru(e));
      return new Response(JSON.stringify({ hata: 'sunucu hatası' }), {
        status: 500,
        headers: { 'Access-Control-Allow-Origin': '*', 'content-type': 'application/json; charset=utf-8' },
      });
    } finally {
      const is = bosalt();
      if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(is);
    }
  };
}
