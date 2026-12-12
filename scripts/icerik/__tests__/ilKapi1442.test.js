// #1442 KK-ek1: `il` adımının iki kapısı saf fonksiyonda ve testte: (1) kimlik denetimi kuru çalıştırmada da yapılır,
// (2) şüpheli satır varsa liste yüklenmez (kuru ve gerçek yüklemede aynı).
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { IL_KIMLIK_M, ilKimlikDenetle, ilKimlikIdleri, ilKimlikKapisi, ilKonumIdleri } from '../il.mjs';

const METRE_DERECE = (6371000 * Math.PI) / 180;
const OSM = { lat: 40.7356123, lng: 31.6061456 };
const kuzey = (p, m) => ({ lat: p.lat + m / METRE_DERECE, lng: p.lng });

const veri = {
  il: 'Deneme',
  slug: 'deneme',
  oneriler: [
    { sira: 1, ad: 'Eski Çarşı', kategori: 'carsi', osm: 'node/1', place_id: 'ChIJ_kimlik_1' },
    { sira: 2, ad: 'Uzak Bina', kategori: 'muze', osm: 'node/2', place_id: 'ChIJ_kimlik_2' },
    { sira: 3, ad: 'OSMsiz Lokanta', kategori: 'yemek', place_id: 'ChIJ_osmsuz_3' },
  ],
};
const osmKonumlari = new Map([
  ['node/1', OSM],
  ['node/2', OSM],
]);

describe('#1442 KK-ek1 kapı 1: kimlik denetimi kuru çalıştırmada da yapılır', () => {
  const kimlikIdler = ['ChIJ_kimlik_1', 'ChIJ_kimlik_2'];
  const googleIdler = ['ChIJ_osmsuz_3'];

  it('kuru=true: OSM\'li satırların id\'leri Google\'a sorulur, OSM\'siz satırınki sorulmaz', () => {
    expect(ilKonumIdleri({ kimlikIdler, googleIdler, kuru: true })).toEqual(kimlikIdler);
  });

  it('kuru=false: ikisi birden, tekrarsız', () => {
    expect(ilKonumIdleri({ kimlikIdler: [...kimlikIdler, 'ChIJ_kimlik_1'], googleIdler, kuru: false })).toEqual([...kimlikIdler, ...googleIdler]);
  });

  it('kuru=true\'da istek boş kalmaz: denetlenecek satır varsa Google\'a gidilir', () => {
    const idler = ilKimlikIdleri(veri, osmKonumlari);
    expect(idler.length).toBe(2);
    expect(ilKonumIdleri({ kimlikIdler: idler, googleIdler, kuru: true }).length).toBeGreaterThan(0);
  });
});

describe('#1442 KK-ek1 kapı 2: şüpheli satır varsa liste yüklenmez', () => {
  it('şüpheli satır yoksa kapı açık (null)', () => {
    const g = new Map([
      ['ChIJ_kimlik_1', kuzey(OSM, 10)],
      ['ChIJ_kimlik_2', kuzey(OSM, IL_KIMLIK_M - 1)],
    ]);
    expect(ilKimlikKapisi(ilKimlikDenetle(veri, osmKonumlari, g))).toBeNull();
  });

  it('tek şüpheli satır bütün listeyi durdurur; iletide yalnız sayı ve eşik', () => {
    const g = new Map([
      ['ChIJ_kimlik_1', kuzey(OSM, 10)],
      ['ChIJ_kimlik_2', kuzey(OSM, 400)],
    ]);
    const ileti = ilKimlikKapisi(ilKimlikDenetle(veri, osmKonumlari, g));
    expect(ileti).toEqual(expect.stringContaining('1 satırda kimlik şüpheli'));
    expect(ileti).toEqual(expect.stringContaining('yüklenmedi'));
    expect(ileti).not.toMatch(/Uzak Bina|ChIJ_|\d+[.,]\d{3,}/);
  });

  it('Google konumu gelmeyen satır (uyarı) kapıyı kapatmaz', () => {
    expect(ilKimlikKapisi(ilKimlikDenetle(veri, osmKonumlari, new Map()))).toBeNull();
  });
});

// hat.mjs ağ ve secret ister; jest'te çalıştırılmaz. İki kapının hat'ta kullanıldığı kaynaktan denetlenir: çağrı silinir ya da
// sonucu yok sayılırsa (ör. kuru'ya sabit `false`, durma iletisi atılmazsa) bu test düşer.
describe('#1442 KK-ek1: kapılar hat.mjs ilYukle\'de bağlı', () => {
  const kaynak = readFileSync(path.join(__dirname, '..', 'hat.mjs'), 'utf8');
  const ilYukle = kaynak.slice(kaynak.indexOf('async function ilYukle('), kaynak.indexOf('async function yetimleriSil('));

  it('Google\'a sorulan id\'ler kapı 1\'den, gerçek KURU ile', () => {
    expect(ilYukle).toMatch(/const istenen = ilKonumIdleri\(\{ kimlikIdler, googleIdler, kuru: KURU \}\);/);
    expect(ilYukle).toMatch(/if \(istenen\.length\) \{/);
  });

  it('kapı 2 kapalıysa yüklemeden önce durur', () => {
    const kapi = ilYukle.search(/const kimlikDurma = ilKimlikKapisi\(kimlik\);\s*if \(kimlikDurma\) \{[^;]*;\s*throw new HatHatasi\(kimlikDurma\);\s*\}/);
    expect(kapi).toBeGreaterThan(-1);
    expect(kapi).toBeLessThan(ilYukle.indexOf('icerik_il_taslak_yukle'));
  });
});
