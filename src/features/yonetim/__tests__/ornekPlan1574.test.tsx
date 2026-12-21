import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import { IlIlgiAlanlari } from '@/components/yonetim/il/IlIlgiAlanlari';
import type { IlYeri } from '@/features/yonetim/ilCalisma';
import { GUN_KAPASITESI, ornekPlan, soru1Hali, soruSirasi, type IlgiAlaniEslemeli, type Oncelik, type PlanYeri } from '@/features/yonetim/ornekPlan';

const yer = (id: string, ilce: string | null, km: number | null, durum: PlanYeri['durum'] = 'oneri'): PlanYeri => ({ id, ad: id.toUpperCase(), ilce, merkeze_km: km, durum });
const alan = (id: string, sira: number, yerler: [string, Oncelik][], ek: Partial<IlgiAlaniEslemeli> = {}): IlgiAlaniEslemeli => ({
  id,
  sira,
  ad: id,
  aciklama: null,
  acik: true,
  durum: 'onayli',
  yerler: yerler.map(([oneri_id, oncelik], i) => ({ oneri_id, oncelik, sira: i + 1 })),
  ...ek,
});
const adlar = (p: ReturnType<typeof ornekPlan>) => p.gunler.map((g) => g.yerler.map((y) => y.id));

describe('#1574 B4 ornekPlan', () => {
  it('ilçeler ayrı günlere, gün içi merkeze uzaklık sırasıyla', () => {
    const yerler = [yer('kale', null, 1), yer('medrese', null, 0.5), yer('kumbet', 'Ahlat', 60), yer('gol', 'Tatvan', 40)];
    const p = ornekPlan([alan('tarih', 1, [['kale', 'mutlaka'], ['medrese', 'mutlaka'], ['kumbet', 'mutlaka'], ['gol', 'tercihen']])], yerler);
    expect(adlar(p)).toEqual([['medrese', 'kale'], ['kumbet'], ['gol']]);
    expect(p.sigmayan).toBe(0);
  });

  it('kapalı alan, elenen ve yeni yer plana girmez; bir yer en yüksek önceliğiyle bir kez', () => {
    const yerler = [yer('a', null, 1), yer('b', null, 2, 'elendi'), yer('c', null, 3, 'yeni'), yer('d', null, 4, 'aday'), yer('e', null, 5)];
    const p = ornekPlan(
      [alan('x', 1, [['a', 'yer_kalirsa'], ['b', 'mutlaka'], ['c', 'mutlaka'], ['d', 'tercihen']]), alan('y', 2, [['a', 'mutlaka']]), alan('z', 3, [['e', 'mutlaka']], { acik: false })],
      yerler,
    );
    expect(adlar(p)).toEqual([['a', 'd']]);
  });

  it('günler dolunca Tercihen ve Yer kalırsa sığmaz; Mutlaka en az dolu güne girer', () => {
    const yerler = [
      ...['m1', 'm2', 'm3'].map((id, i) => yer(id, `ilce${i}`, i)),
      yer('m4', 'uzak', 9),
      yer('t1', 'baska', 9),
      ...Array.from({ length: GUN_KAPASITESI }, (_, i) => yer(`k${i}`, 'ilce0', 10 + i)),
    ];
    const p = ornekPlan(
      [alan('a', 1, [['m1', 'mutlaka'], ['m2', 'mutlaka'], ['m3', 'mutlaka'], ['m4', 'mutlaka'], ['t1', 'tercihen'], ...Array.from({ length: GUN_KAPASITESI }, (_, i): [string, Oncelik] => [`k${i}`, 'yer_kalirsa'])])],
      yerler,
    );
    expect(p.gunler).toHaveLength(3);
    expect(p.gunler.flatMap((g) => g.yerler.map((y) => y.id))).toContain('m4');
    expect(p.gunler[0].yerler).toHaveLength(GUN_KAPASITESI);
    // m4 ilk güne (hepsi 1 durak) girer; t1'in ilçesine gün yok; ilce0 günü 5'te dolar, 2 aday sığmaz.
    expect(p.sigmayan).toBe(3);
  });

  it('açık alan yoksa boş plan; kararlı', () => {
    expect(ornekPlan([alan('a', 1, [['x', 'mutlaka']], { acik: false })], [yer('x', null, 1)])).toEqual({ gunler: [], sigmayan: 0 });
  });

  it('boş ilçe ve "Merkez" aynı gün', () => {
    const p = ornekPlan([alan('a', 1, [['x', 'mutlaka'], ['y', 'mutlaka'], ['z', 'mutlaka']])], [yer('x', null, 1), yer('y', 'Merkez', 2), yer('z', 'merkez ', 3)]);
    expect(adlar(p)).toEqual([['x', 'y', 'z']]);
  });

  it('Soru 1: yalnız açık, onaylı ve en az 2 yeri olan alan; sıra bunlar arasında', () => {
    const yerler = new Map([yer('p', null, 1), yer('q', null, 2)].map((y) => [y.id, y] as const));
    const iki: [string, Oncelik][] = [['p', 'mutlaka'], ['q', 'tercihen']];
    const l = [alan('a', 1, iki, { acik: false }), alan('b', 2, iki, { durum: 'bekliyor' }), alan('c', 3, [['p', 'mutlaka']]), alan('d', 4, iki)];
    expect(soruSirasi(l, yerler, 'd')).toBe(1);
    expect(['a', 'b', 'c'].map((id) => soru1Hali(l.find((x) => x.id === id)!, yerler))).toEqual(['kapali', 'bekliyor', 'az_yer']);
    // Onay bekleyen alanın yerleri örnek plana girmez.
    expect(ornekPlan([l[1]], [...yerler.values()])).toEqual({ gunler: [], sigmayan: 0 });
  });
});

const ilYeri = (y: PlanYeri): IlYeri => ({ ...y, il_slug: 'bitlis', sira: 1, kategori: 'tarih', amaclar: [], neden: null, place_id: null, gorunur: true }) as unknown as IlYeri;

describe('#1574 B4 İlgi alanları sekmesi', () => {
  const yerler = [yer('kale', null, 1), yer('kumbet', 'Ahlat', 60), yer('gol', 'Tatvan', 40, 'aday')].map(ilYeri);
  const alanlar = [alan('Tarihi yapılar', 1, [['kale', 'mutlaka'], ['kumbet', 'tercihen']], { aciklama: 'Kale, medrese' }), alan('Göller', 2, [['gol', 'yer_kalirsa']], { acik: false })];

  it('seçenekler, seçili alanın yerleri, kurallar ve örnek plan; anahtar acik yazar', async () => {
    const onAcik = jest.fn(async (..._: unknown[]) => {});
    const onYenile = jest.fn();
    render(
      <IlIlgiAlanlari ilAdi="Bitlis" alanlar={alanlar} yerler={yerler} kurallar={[{ id: 'k', sira: 1, tur: 'otel_ussu', metin: 'Otel üssü önerisi: Tatvan' }]} kuralHata={false} onAcik={onAcik} onYenile={onYenile} yenileniyor={false} />,
    );
    expect(screen.getByText('SORU 1 SEÇENEKLERİ (SIRALI)')).toBeTruthy();
    expect(screen.getByText(`"Kale, medrese" · Soru 1'de 1. sırada`)).toBeTruthy();
    expect(screen.getByTestId('ilgi-yer-kale')).toBeTruthy();
    expect(within(screen.getByTestId('ilgi-yer-kumbet')).getByText('Tercihen')).toBeTruthy();
    expect(within(screen.getByTestId('ilgi-kurallar')).getByText('• Otel üssü önerisi: Tatvan')).toBeTruthy();
    const plan = screen.getByTestId('ilgi-ornek-plan');
    expect(within(plan).getByText('BU SEÇİMLE ÖRNEK PLAN (3 GÜN)')).toBeTruthy();
    // Kapalı "Göller"in gölü plana girmez.
    expect(within(plan).queryByText(/GOL/)).toBeNull();
    expect(within(plan).getByText(/KALE/)).toBeTruthy();

    fireEvent.press(screen.getByTestId('ilgi-Göller'));
    expect(screen.getByText("Kapalı, Soru 1'de görünmez")).toBeTruthy();
    expect(within(screen.getByTestId('ilgi-yer-gol')).getByText('Yer kalırsa')).toBeTruthy();

    await act(async () => fireEvent.press(screen.getByRole('switch', { name: "Göller: Soru 1'de göster" })));
    expect(onAcik).toHaveBeenCalledWith('Göller', true);
    fireEvent.press(screen.getByText('Örnek planı yenile'));
    expect(onYenile).toHaveBeenCalled();
  });

  it('ilgi alanı yoksa boş metin', () => {
    render(<IlIlgiAlanlari ilAdi="Bitlis" alanlar={[]} yerler={[]} kurallar={[]} kuralHata={false} onAcik={async () => {}} onYenile={() => {}} yenileniyor={false} />);
    expect(screen.getByText(/henüz ilgi alanı yok/)).toBeTruthy();
  });
});
