// CORS başlıkları + JSON/hata cevabı. Bağımlılıksız (#1415): `sayac.ts` (dolayısıyla `google.ts`, `routes.ts`) bunu içe alır;
// `http.ts` npm:@supabase/supabase-js'e bağlı olduğundan oradan alınmaz. `http.ts` bunları aynen yeniden dışa verir.

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(govde: unknown, durum = 200): Response {
  return new Response(JSON.stringify(govde), {
    status: durum,
    headers: { ...CORS, 'content-type': 'application/json; charset=utf-8' },
  });
}

export function hata(mesaj: string, durum = 400): Response {
  return json({ hata: mesaj }, durum);
}
