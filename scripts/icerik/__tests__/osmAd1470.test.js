// #1470 KK1: `hat.mjs` `osm` işleminin `ad` doğrulaması ve özet satırı. Hat ayrı bir node sürecinde gerçekten çalışır;
// `fetch` o süreçte sahtedir (her çağrının adresi bir dosyaya yazılır, Overpass yanıtı ortamdan gelir). Ağa çıkılmaz,
// Google'a ve Supabase'e gidilmez (`istek.merkez` verildiği için şehir merkezi veritabanından okunmaz).
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { coz } from '../sifre.mjs';

const HAT = path.resolve(__dirname, '..', 'hat.mjs');
// Her test ayrı bir node süreci başlatır (yoğun tam koşuda yavaşlayabilir).
const SURE = 60000;

const SAHTE_FETCH = `
import { appendFileSync } from 'node:fs';
globalThis.fetch = async (url) => {
  appendFileSync(process.env.SAHTE_FETCH_KAYIT, String(url) + '\\n');
  return new Response(process.env.SAHTE_OVERPASS, { status: 200, headers: { 'content-type': 'application/json' } });
};
`;

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const acik = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
const ozelPem = privateKey.export({ type: 'pkcs8', format: 'pem' });

const yol = (id, name, highway) => ({
  type: 'way',
  id,
  bounds: { minlat: 40.46, minlon: 31.2, maxlat: 40.461, maxlon: 31.202 },
  geometry: [{ lat: 40.46, lon: 31.2 }, { lat: 40.46, lon: 31.202 }],
  tags: { name, highway },
});
const overpass = {
  elements: [
    { type: 'node', id: 1, lat: 40.46, lon: 31.21, tags: { name: 'Müze', tourism: 'museum' } },
    yol(41, 'Arasta', 'pedestrian'),
    yol(42, 'Arasta Sokağı', 'residential'),
    yol(43, 'Çarşı Sokağı', 'residential'),
  ],
};

let dizin;
beforeEach(() => {
  dizin = mkdtempSync(path.join(tmpdir(), 'osm1470-'));
});
afterEach(() => rmSync(dizin, { recursive: true, force: true }));

/** `osm` işlemini çalıştırır; ortam yalnız bu değişkenlerden oluşur (gerçek anahtar ya da token taşınmaz). */
function osmCalistir(istekEk) {
  const kayit = path.join(dizin, 'fetch.txt');
  const ozet = path.join(dizin, 'ozet.md');
  const cikti = path.join(dizin, 'cikti.json');
  const istek = { merkez: { lat: 40.46, lng: 31.2 }, yaricap_m: 3000, acik_anahtar: acik, ...istekEk };
  const r = spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(SAHTE_FETCH)}`, HAT], {
    env: {
      PATH: process.env.PATH,
      ISLEM: 'osm',
      ISTEK: JSON.stringify(istek),
      CIKTI: cikti,
      GITHUB_STEP_SUMMARY: ozet,
      GITHUB_RUN_ID: '1470',
      SAHTE_FETCH_KAYIT: kayit,
      SAHTE_OVERPASS: JSON.stringify(overpass),
    },
    encoding: 'utf8',
    timeout: SURE - 5000,
  });
  const oku = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
  return {
    kod: r.status,
    stdout: r.stdout,
    stderr: r.stderr,
    istekler: oku(kayit).split('\n').filter(Boolean),
    ozet: oku(ozet),
    cikti: oku(cikti),
  };
}

describe('hat osm: ad doğrulaması ve özet (#1470 KK1)', () => {
  it.each([['a'], [42]])('geçersiz ad (%p) → tek satırlık HatHatasi, Overpass\'a istek gitmez, sonuç yazılmaz', (ad) => {
    const r = osmCalistir({ ad });
    expect(r.kod).toBe(1);
    expect(r.istekler).toEqual([]);
    expect(r.cikti).toBe('');
    expect(r.ozet).toBe('');
    const satirlar = r.stdout.split('\n').filter(Boolean);
    expect(satirlar).toEqual(['::error title=osm başarısız::istek.ad: 2–60 karakterlik metin, en az iki harf ya da rakam']);
    expect(r.stderr).toBe('');
  }, SURE);

  it('geçerli ad → tek Overpass isteği; özet "adla bulunan yol N" yazar; yaya yolu sonuçta carsi', async () => {
    const r = osmCalistir({ ad: 'Arasta' });
    expect(r.stderr).toBe('');
    expect(r.kod).toBe(0);
    expect(r.istekler).toHaveLength(1);
    expect(r.istekler[0]).toMatch(/overpass/i);
    expect(r.ozet).toContain('### OSM adayları');
    // Yaya yolu "Arasta" ve "Arasta Sokağı" sayılır; "Çarşı Sokağı" (ad eşleşmez) ve müze (yol değil) sayılmaz.
    expect(r.ozet).toMatch(/^- wikidata 0 · opening_hours 0 · adla bulunan yol 2$/m);
    expect(r.ozet).toMatch(/^- 3 aday · .* · çarşı 2$/m);
    expect(r.stdout).toContain('adla bulunan yol 2');

    const sonuc = JSON.parse(await coz(JSON.parse(r.cikti), ozelPem));
    expect(sonuc.adaylar.map((a) => [a.osm, a.kategori])).toEqual([
      ['node/1', undefined],
      ['way/41', 'carsi'],
      ['way/42', 'carsi'],
    ]);
  }, SURE);

  it('ad yokken özet "adla bulunan yol" parçasını yazmaz', () => {
    const r = osmCalistir({});
    expect(r.stderr).toBe('');
    expect(r.kod).toBe(0);
    expect(r.istekler).toHaveLength(1);
    expect(r.ozet).toMatch(/^- wikidata 0 · opening_hours 0$/m);
    expect(r.ozet).not.toContain('adla bulunan yol');
    expect(r.stdout).not.toContain('adla bulunan yol');
  }, SURE);
});
