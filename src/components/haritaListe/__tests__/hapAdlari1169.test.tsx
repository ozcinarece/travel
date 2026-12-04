// #1169 (#1163 / #1164 / #1167 incelemelerinden kalanlar): bölge hapı adları.
// KK1: kesik ("…") hap adı yok — sıra: yerin sığan kısa adı, grubun kendi yerlerinden sığan ilk kısa ad, ilçe adı ("Merkez"
// değilse), "Bölge". 81 il dosyasının hepsinde denenir.
// KK2: seyahatin merkezi boşken de "Merkez" il merkezinden (`ilMerkezi`) — Nevşehir merkezsiz de "Merkez · 18".
// KK3: aynı ad çakışmasında yedek ad kalın grubun kendi yerlerinden; katılan ince parçanın yeri (no'su küçük olsa da) ad vermez.
// Öz-inceleme: ilçe adını taşıyan hap çakışmada adını korur (sıra ilçe adını başka gruba vermez); aynı ilde iki "Bölge" yok.
// Konumlar yaklaşık ve test için üretilir (`ilFiksturu`); Google verisi yok.
import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HaritaListe } from '@/components/haritaListe/HaritaListe';
import { ilMerkezi } from '@/features/yerler/acilisKadraji';
import { bolgeKisaAdi, bolgeleriTuret, type V24Yer } from '@/features/yerler/haritaV24';
import { t } from '@/i18n';
import { ilYerleri, uygulamaYerleri, type IlDosyasi } from '@/testYardim/ilFiksturu';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));

const ILLER_KLASORU = join(__dirname, '../../../../icerik/iller');
const ilDosyalari = readdirSync(ILLER_KLASORU)
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({ slug: f.replace(/\.json$/, ''), dosya: JSON.parse(readFileSync(join(ILLER_KLASORU, f), 'utf8')) as IlDosyasi }));
const ilDosyasi = (slug: string) => ilDosyalari.find((d) => d.slug === slug)!.dosya;

/** Testin il merkezi (yaklaşık, bütün iller için aynı: yalnız göreli uzaklıklar önemli). */
const MERKEZ = { lat: 39, lng: 35 };
/** İlçe adından sabit bir yön (derece): ilçeler farklı yönlere dağılır, her çalıştırmada aynı. */
const yonu = (ilce: string) => [...ilce].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
function ilinYerleri(slug: string) {
  const dosya = ilDosyasi(slug);
  const yon = Object.fromEntries(dosya.oneriler.map((o) => [o.ilce ?? '', yonu(o.ilce ?? '')]));
  return uygulamaYerleri(slug, dosya, MERKEZ, yon);
}

describe('#1169 KK1: kesik hap adı yok', () => {
  it('geri düşüş sırası: sığan kısa ad → grubun sığan yedeği → ilçe ("Merkez" değilse) → "Bölge"', () => {
    // Ağrı: "Nuh'un Gemisi İzi (Durupınar)" (Doğubayazıt) → önceden "Nuh'un Gemisi İzi…".
    expect(bolgeKisaAdi("Nuh'un Gemisi İzi (Durupınar)", 'Doğubayazıt')).toBe('Doğubayazıt');
    // Kırıkkale: "Hasandede Camii ve Türbesi" (Merkez) → önceden "Hasandede Camii v…"; grubun öbür yeri sığıyorsa o.
    expect(bolgeKisaAdi('Hasandede Camii ve Türbesi', 'Merkez', ['Hasandede Camii ve Türbesi', 'Hasandede Göleti'])).toBe('Hasandede Göleti');
    // Yedek yoksa: ilçe; ilçe "Merkez" (o ad Merkez hapının) ya da yoksa "Bölge".
    expect(bolgeKisaAdi('Hasandede Camii ve Türbesi', 'Delice')).toBe('Delice');
    expect(bolgeKisaAdi('Dede Korkut Kümbeti', 'Merkez')).toBe(t('kesfet.v24.bolgeAdsiz'));
    expect(bolgeKisaAdi('Hasandede Camii ve Türbesi', null)).toBe(t('kesfet.v24.bolgeAdsiz'));
    expect(t('kesfet.v24.bolgeAdsiz')).toBe('Bölge');
    // Sığan ad aynen (genel sözcükler atılır).
    expect(bolgeKisaAdi('Gölcük Tabiat Parkı', 'Merkez')).toBe('Gölcük');
  });

  // Hap düzeyi (`bolgeleriTuret`, testin yaklaşık konumlarıyla): önceden "Nuh'un Gemisi İzi…", "Dede Korkut Kümbe…",
  // "Hasandede Camii v…" çıkıyordu.
  const HAPLAR: [string, string[]][] = [
    ['agri', ['Doğubayazıt', 'Meteor Çukuru']],
    ['bayburt', ['Merkez', 'Baksı']],
    ['kirikkale', ['Merkez', 'Keskin', 'Hasandede Göleti']],
  ];
  it.each(HAPLAR)('%s hap adları', (slug, beklenen) => {
    for (const m of [MERKEZ, null]) {
      const yerler = ilinYerleri(slug);
      expect(bolgeleriTuret(yerler, ilMerkezi(yerler, m)).map((b) => b.ad)).toEqual(beklenen);
    }
  });

  it('81 il dosyasının her yer adı için hap adı "…" ile bitmez ve en çok 18 karakter', () => {
    expect(ilDosyalari).toHaveLength(81);
    const kesik = ilDosyalari.flatMap(({ slug, dosya }) => dosya.oneriler.map((o) => [slug, bolgeKisaAdi(o.ad, o.ilce)] as const)).filter(([, ad]) => ad.endsWith('…') || ad.length > 18);
    expect(kesik).toEqual([]);
  });

  it.each([true, false])('81 ilin bölge haplarında "…" ile biten ad 0 (seyahat merkezi var: %s)', (merkezli) => {
    let hap = 0;
    const kesik: string[] = [];
    const tekrar: string[] = [];
    for (const { slug } of ilDosyalari) {
      const yerler = ilinYerleri(slug);
      const adlar = bolgeleriTuret(yerler, ilMerkezi(yerler, merkezli ? MERKEZ : null)).map((b) => b.ad);
      hap += adlar.length;
      kesik.push(...adlar.filter((a) => a.endsWith('…')).map((a) => `${slug}: ${a}`));
      // Aynı ilde aynı ad (iki "Bölge" dahil) yok.
      if (new Set(adlar.map((a) => a.toLocaleLowerCase('tr'))).size !== adlar.length) tekrar.push(`${slug}: ${adlar.join(' | ')}`);
    }
    expect(hap).toBeGreaterThan(81);
    expect(kesik).toEqual([]);
    expect(tekrar).toEqual([]);
  });
});

describe('#1169 KK2: seyahat merkezi boşken de Merkez il merkezinden', () => {
  it('Nevşehir merkezsiz seyahatte hap satırında "Merkez · 18"', () => {
    const { yerler, merkez } = ilYerleri('nevsehir');
    render(
      <HaritaListe
        yerler={yerler}
        kategoriler={null}
        ipucuAnahtari="test1169"
        kategori={null as never}
        onKategori={() => undefined}
        ilAdi="Nevşehir"
        otel={null}
        merkez={null}
        ilkMerkez={merkez}
        ilkZoom={9}
        listede={() => false}
        onDegistir={() => undefined}
        onAc={() => undefined}
      />,
    );
    expect(screen.getByText(t('kesfet.v24.bolge', { ad: t('kesfet.v24.merkez'), n: 18 }))).toBeTruthy();
  });
});

describe('#1169 KK3: aynı ad çakışmasında yedek ad kalın gruptan; ilçe adlı hap adını korur', () => {
  const M = { lat: 40, lng: 30 };
  const y = (no: number, ad: string, lat: number, lng: number, ilce: string | null): V24Yer => ({ place_id: `y${no}`, ad, no, lat, lng, ilce, kategori: null });
  // P (Kuzey ilçesi, 8 km doğu, 1 yer, ince, no 2): #1135 KK1 ile K'ye katılır; no'su K'nin yerlerinden küçük.
  // K (Kuzey ilçesi, 12 km kuzey, 6 yer, kalın): ilk yeri "Kaya Köyü" → "Kaya"; sırada önde (ust 2).
  // W (Kaya ilçesi, 40 km güney, 6 yer): ilçe adlı "Kaya" — sırada K'den sonra olsa da adını korur.
  // Q (Kuzey ilçesi, 40 km kuzey, 6 yer): "Kuzey Ormanı" ilçe adını alır (K ilçe adlı olmaz). Merkez ilçesi (6 yer): Merkez hedefi.
  const YERLER: V24Yer[] = [
    y(2, 'Pınar Şelalesi', M.lat, M.lng + 0.094, 'Kuzey'),
    ...['Kaya Köyü', 'Tepe', 'Dere', 'Orman', 'Yayla', 'Han'].map((ad, i) => y(3 + i, ad, M.lat + 0.108 + i * 0.001, M.lng, 'Kuzey')),
    ...[10, 11, 12, 13, 14, 15].map((no, i) => y(no, `Köy ${i}`, M.lat - 0.36 + i * 0.001, M.lng, 'Kaya')),
    ...[20, 21, 22, 23, 24, 25].map((no, i) => y(no, `Şehir ${i}`, M.lat + i * 0.001, M.lng - 0.001, 'Merkez')),
    ...[30, 31, 32, 33, 34, 35].map((no, i) => y(no, i === 0 ? 'Kuzey Ormanı' : `Yer ${i}`, M.lat + 0.36 + i * 0.001, M.lng, 'Kuzey')),
  ];

  it('K hapı "Pınar" (ince parçanın yeri) değil kendi yeri "Tepe"; W ilçe adı "Kaya"yı korur', () => {
    const bolgeler = bolgeleriTuret(YERLER, M);
    expect(bolgeler.map((b) => b.ad)).toEqual(['Merkez', 'Tepe', 'Kaya', 'Kuzey']);
    const k = bolgeler.find((b) => b.ad === 'Tepe')!;
    expect(k.yerler[0]).toBe('y2');
    expect(k.id).toBe('bolge:y3');
    expect(bolgeler.find((b) => b.ad === 'Kaya')!.id).toBe('bolge:y10');
  });
});
