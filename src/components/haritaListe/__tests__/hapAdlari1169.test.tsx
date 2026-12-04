// #1169 (#1163 / #1164 / #1167 incelemelerinden kalanlar): bölge hapı adları.
// KK1: kesik ("…") hap adı yok — kısa ad hapa sığmıyorsa ilçe adı, ilçe yoksa "Bölge". 81 il dosyasının hepsinde denenir.
// KK2: seyahatin merkezi boşken de "Merkez" il merkezinden (`ilMerkezi`) — Nevşehir merkezsiz de "Merkez · 18".
// KK3: aynı ad çakışmasında yedek ad kalın grubun kendi yerlerinden; katılan ince parçanın yeri (no'su küçük olsa da) ad vermez.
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
  it('üç örnek: sığmayan kısa ad yerine ilçe adı; ilçe yoksa ya da "Merkez" ise "Bölge"', () => {
    // Ağrı: "Nuh'un Gemisi İzi (Durupınar)" (Doğubayazıt) → önceden "Nuh'un Gemisi İzi…".
    expect(bolgeKisaAdi("Nuh'un Gemisi İzi (Durupınar)", 'Doğubayazıt')).toBe('Doğubayazıt');
    // Bayburt: "Dede Korkut Kümbeti" (Merkez) → önceden "Dede Korkut Kümbe…"; "Merkez" adı Merkez hapının, yerine "Bölge".
    expect(bolgeKisaAdi('Dede Korkut Kümbeti', 'Merkez')).toBe(t('kesfet.v24.bolgeAdsiz'));
    // Kırıkkale: "Hasandede Camii ve Türbesi" (Merkez) → önceden "Hasandede Camii v…".
    expect(bolgeKisaAdi('Hasandede Camii ve Türbesi', 'Merkez')).toBe(t('kesfet.v24.bolgeAdsiz'));
    expect(bolgeKisaAdi('Hasandede Camii ve Türbesi', 'Delice')).toBe('Delice');
    expect(bolgeKisaAdi('Hasandede Camii ve Türbesi', null)).toBe(t('kesfet.v24.bolgeAdsiz'));
    expect(t('kesfet.v24.bolgeAdsiz')).toBe('Bölge');
    // Sığan ad aynen (genel sözcükler atılır).
    expect(bolgeKisaAdi('Gölcük Tabiat Parkı', 'Merkez')).toBe('Gölcük');
  });

  it('81 il dosyasının her yer adı için hap adı "…" ile bitmez ve en çok 18 karakter', () => {
    expect(ilDosyalari).toHaveLength(81);
    const kesik = ilDosyalari.flatMap(({ slug, dosya }) => dosya.oneriler.map((o) => [slug, bolgeKisaAdi(o.ad, o.ilce)] as const)).filter(([, ad]) => ad.endsWith('…') || ad.length > 18);
    expect(kesik).toEqual([]);
  });

  it.each([true, false])('81 ilin bölge haplarında "…" ile biten ad 0 (seyahat merkezi var: %s)', (merkezli) => {
    let hap = 0;
    const kesik: string[] = [];
    for (const { slug } of ilDosyalari) {
      const yerler = ilinYerleri(slug);
      for (const b of bolgeleriTuret(yerler, ilMerkezi(yerler, merkezli ? MERKEZ : null))) {
        hap += 1;
        if (b.ad.endsWith('…')) kesik.push(`${slug}: ${b.ad}`);
      }
    }
    expect(hap).toBeGreaterThan(81);
    expect(kesik).toEqual([]);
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

describe('#1169 KK3: aynı ad çakışmasında yedek ad kalın gruptan', () => {
  const M = { lat: 40, lng: 30 };
  const y = (no: number, ad: string, lat: number, lng: number, ilce: string | null): V24Yer => ({ place_id: `y${no}`, ad, no, lat, lng, ilce, kategori: null });
  // Z (ilçesiz, 40 km güney, 6 yer): ilk yeri "Kuzey Kalesi" → hap "Kuzey", sırada önde (no 1).
  // K (Kuzey ilçesi, 12 km kuzey, 6 yer, kalın): ilçe adını alır → "Kuzey"; çakışır, yedek ad gerekir.
  // P (Kuzey ilçesi, 8 km doğu, 1 yer, ince, no 2): #1135 KK1 ile K'ye katılır; no'su K'nin yerlerinden küçük.
  // Merkez ilçesi (6 yer, merkezde): Merkez hedefi.
  const YERLER: V24Yer[] = [
    y(1, 'Kuzey Kalesi', M.lat - 0.36, M.lng, null),
    y(2, 'Pınar Şelalesi', M.lat, M.lng + 0.094, 'Kuzey'),
    ...['Kaya Köyü', 'Tepe', 'Dere', 'Orman', 'Yayla', 'Han'].map((ad, i) => y(3 + i, ad, M.lat + 0.108 + i * 0.001, M.lng, 'Kuzey')),
    ...[10, 11, 12, 13, 14].map((no, i) => y(no, `Güney ${i}`, M.lat - 0.36 + (i + 1) * 0.001, M.lng, null)),
    ...[20, 21, 22, 23, 24, 25].map((no, i) => y(no, `Şehir ${i}`, M.lat + i * 0.001, M.lng - 0.001, 'Merkez')),
  ];

  it('K hapı "Pınar" (ince parçanın yeri) değil, kendi yeri "Kaya" adını alır; yerleri P\'yi de içerir', () => {
    const bolgeler = bolgeleriTuret(YERLER, M);
    expect(bolgeler.map((b) => b.ad)).toEqual(['Merkez', 'Kuzey', 'Kaya']);
    const k = bolgeler.find((b) => b.ad === 'Kaya')!;
    expect(k.yerler[0]).toBe('y2');
    expect(k.id).toBe('bolge:y3');
  });
});
