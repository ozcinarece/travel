// Ece 21 Aralık: otel araması yalnız seyahatin şehri (locationRestriction) ve yalnız konaklama yerleri. Google sahte `fetch`
// ile taklit edilir (gerçek istek ve Google içeriği yok; kimlikler uydurma). Çalıştırma:
// `cd supabase/functions && deno test --no-lock --allow-env _shared/otelAramasi_test.ts`.
import { konaklamaMi, otomatikTamamla, OTEL_ARAMA_TURLERI } from './google.ts';

function esit(a: unknown, b: unknown, mesaj: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${mesaj}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
}

const oneri = (id: string, types: string[]) => ({ placePrediction: { placeId: id, text: { text: id }, types } });

async function dene(tur: 'lodging' | 'cities' | undefined, yaricapM: number) {
  const asil = globalThis.fetch;
  Deno.env.set('GOOGLE_SERVER_KEY', 'sahte');
  let gonderilen: Record<string, unknown> = {};
  globalThis.fetch = ((_u: string, init?: RequestInit) => {
    gonderilen = JSON.parse(String(init?.body ?? '{}'));
    const govde = { suggestions: [oneri('otel1', ['hotel', 'lodging']), oneri('okul1', ['school']), oneri('pansiyon1', ['guest_house'])] };
    return Promise.resolve(new Response(JSON.stringify(govde), { status: 200 }));
  }) as typeof fetch;
  try {
    const sonuc = await otomatikTamamla({ girdi: 'öğretmen evi', oturum: 'oturum12345', tur, merkez: { lat: 38.4, lng: 42.1, yaricapM } });
    return { gonderilen, idler: sonuc.map((o) => o.place_id) };
  } finally {
    globalThis.fetch = asil;
  }
}

Deno.test('otel: şehir sınırı, konaklama türleri, konaklama olmayan sonuç düşer', async () => {
  const { gonderilen, idler } = await dene('lodging', 30_000);
  esit(gonderilen.includedPrimaryTypes, OTEL_ARAMA_TURLERI, 'türler');
  esit(gonderilen.includedRegionCodes, ['tr'], 'ülke');
  esit((gonderilen.locationRestriction as { circle: { radius: number } }).circle.radius, 30_000, 'sınır yarıçapı');
  esit(gonderilen.locationBias, undefined, 'eğilim yok');
  esit(idler, ['otel1', 'pansiyon1'], 'yalnız konaklama');
});

Deno.test('otel: yarıçap en çok 50 km', async () => {
  const { gonderilen } = await dene('lodging', 90_000);
  esit((gonderilen.locationRestriction as { circle: { radius: number } }).circle.radius, 50_000, 'üst sınır');
});

Deno.test('otel dışı arama bugünkü gibi: eğilim, süzgeç yok', async () => {
  const { gonderilen, idler } = await dene(undefined, 5000);
  esit((gonderilen.locationBias as { circle: { radius: number } }).circle.radius, 5000, 'eğilim');
  esit(gonderilen.locationRestriction, undefined, 'sınır yok');
  esit(idler, ['otel1', 'okul1', 'pansiyon1'], 'hepsi');
});

Deno.test('konaklamaMi', () => {
  esit([konaklamaMi(['school']), konaklamaMi(['bed_and_breakfast']), konaklamaMi(undefined)], [false, true, false], 'tür');
});
