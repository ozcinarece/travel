// #1571 Kur v52 · P1 (UX önerileri kanvası r55 `Kur_v52_Nereye`, `Kur_v52_Soru2`, `Kur_v52_KendimOneriler`, not `nKur52`):
// KK1 popüler şehirler ve ilin teması; KK2 "Tarihim belli" / "Henüz belli değil" seçenekleri; KK3–KK5 Tripmate önerileri
// (dolu sekmeler, sayılı; "+ Seç" / "Seçildi"; alt çubuk). Yerler sentetik (ad ve konum elle yazılmış, Google verisi değil).
import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { AdimNeZaman } from '@/components/sihirbaz/AdimNeZaman';
import { AdimTripmateOnerileri, SecimCubugu, tmSekmeleri, TripmateRozeti } from '@/components/sihirbaz/AdimTripmateOnerileri';
import { ilTemasi, populerSehirler } from '@/features/geziKur/populer';
import type { IlYeri } from '@/features/icerik/ilOnerileri';
import { t } from '@/i18n';
import type { Sehir } from '@/lib/tipler';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
type Yeni = { place_id: string; lat: number; lng: number; kaynak?: string };
const mockEkle = jest.fn(async (_y: Yeni) => undefined);
const mockSil = jest.fn(async (_id: string) => undefined);
jest.mock('@/features/mekanlar/sorgular', () => ({
  useMekanEkle: () => ({ mutateAsync: (y: Yeni) => mockEkle(y) }),
  useMekanSil: () => ({ mutateAsync: (id: string) => mockSil(id) }),
}));

const sehir = (id: string, ad: string, gezi_sayisi: number): Sehir => ({ id, ad, slug: id, kapak_url: null, lat: null, lng: null, gezi_sayisi });

describe('#1571 KK1 popüler şehirler', () => {
  it('hazır gezi sayısı çoktan aza, eşitlikte Türkçe ad sırası; en çok 4; il slug\'ı rehber şehrinden', () => {
    const liste = [sehir('izmir', 'İzmir', 1), sehir('bolu', 'Bolu', 3), sehir('eskisehir', 'Eskişehir', 3), sehir('bitlis', 'Bitlis', 2), sehir('ankara', 'Ankara', 0), sehir('cankiri', 'Çankırı', 1)];
    const p = populerSehirler(liste);
    expect(p.map((x) => x.sehir.id)).toEqual(['bolu', 'eskisehir', 'bitlis', 'cankiri']);
    expect(p[0].il).toBe('bolu');
    expect(populerSehirler(undefined)).toEqual([]);
  });

  it('ilin teması: en çok önerisi olan iki kategori, ikincisi küçük harf; tek kategori; öneri yoksa null', () => {
    expect(ilTemasi(['tarih', 'doga', 'doga', 'tarih', 'doga', 'yemek'])).toBe('Doğa · tarih');
    // Eşitlikte kanvas sırası (doğa, yemek, tarih…).
    expect(ilTemasi(['tarih', 'yemek'])).toBe('Yemek · tarih');
    expect(ilTemasi(['manzara'])).toBe('Manzara');
    expect(ilTemasi([])).toBeNull();
  });
});

describe('#1571 KK2 Ne zaman seçenekleri', () => {
  it('"Tarihim belli" seçiliyken takvim var, "Henüz belli değil"e dokunmak onSec(false)', () => {
    const onSec = jest.fn();
    render(<AdimNeZaman aralik={null} onAralik={jest.fn()} tarihsizGun={null} onTarihsizGun={jest.fn()} secenekler={{ belli: true, onSec }} />);
    expect(screen.getByTestId('tarih-belli').props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId('tarih-belli-degil').props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.getByLabelText(t('sihirbaz.nezaman.oncekiAy'))).toBeTruthy();
    fireEvent.press(screen.getByText(t('sihirbaz.nezaman.belliDegil')));
    expect(onSec).toHaveBeenLastCalledWith(false);
  });

  it('"Henüz belli değil"de takvim yok, "Kaç gün?" sayacı var; "Tarihim belli" onSec(true)', () => {
    const onSec = jest.fn();
    render(<AdimNeZaman aralik={null} onAralik={jest.fn()} tarihsizGun={3} onTarihsizGun={jest.fn()} secenekler={{ belli: false, onSec }} />);
    expect(screen.queryByLabelText(t('sihirbaz.nezaman.oncekiAy'))).toBeNull();
    expect(screen.getByText(t('sihirbaz.nezaman.kacGun'))).toBeTruthy();
    expect(screen.getByText(t('sihirbaz.nezaman.gunSayisi', { n: 3 }))).toBeTruthy();
    fireEvent.press(screen.getByTestId('tarih-belli'));
    expect(onSec).toHaveBeenLastCalledWith(true);
  });

  it('seçenek verilmezse (çekmece) kartlar yok, takvim var', () => {
    render(<AdimNeZaman aralik={null} onAralik={jest.fn()} tarihsizGun={null} onTarihsizGun={jest.fn()} />);
    expect(screen.queryByTestId('tarih-belli')).toBeNull();
    expect(screen.getByLabelText(t('sihirbaz.nezaman.oncekiAy'))).toBeTruthy();
  });
});

const yer = (n: number, kategori: IlYeri['kategori']): IlYeri => ({
  id: `y${n}`,
  sira: n,
  ad: `Deneme Yeri ${n}`,
  kategori,
  ilce: 'Merkez',
  merkeze_km: 10 + n,
  neden: null,
  place_id: `test-yer-${n}`,
  primary_type: null,
  lat: 38.4 + n * 0.01,
  lng: 42.1 + n * 0.01,
});
const YERLER = [yer(1, 'tarih'), yer(2, 'doga'), yer(3, 'tarih'), yer(4, 'yemek'), yer(5, 'tarih'), yer(6, 'doga')];
const SEYAHAT = { id: 't1', name: 'Bitlis', city_label: 'Bitlis', lat: 38.4, lng: 42.1, tz: 'Europe/Istanbul' } as never;

describe('#1571 KK4 sekmeler', () => {
  it('"Hepsi" + yalnız dolu kategoriler, sayılı, çoktan aza (eşitlikte kanvas sırası); boş sekme yok', () => {
    const s = tmSekmeleri(YERLER);
    expect(s.map((x) => [x.id, x.sayi])).toEqual([
      [null, 6],
      ['tarih', 3],
      ['doga', 2],
      ['yemek', 1],
    ]);
    expect(s[0].baslik).toBe(t('sihirbaz.tm.hepsi'));
    expect(s.some((x) => x.id === 'tatli_kahve')).toBe(false);
    expect(tmSekmeleri([]).map((x) => x.id)).toEqual([null]);
  });
});

describe('#1571 KK3–KK5 Tripmate önerileri adımı', () => {
  it('sekme süzer; listedeki yer "Seçildi", diğerleri "Seç"; Seç ekler (rehber kaynağıyla), Seçildi çıkarır', async () => {
    mockEkle.mockClear();
    mockSil.mockClear();
    const havuz = [{ id: 'm-2', place_id: 'test-yer-2', lat: 38.42, lng: 42.12, primary_type: null, default_minutes: 60 }];
    render(<AdimTripmateOnerileri seyahat={SEYAHAT} yerler={YERLER} havuz={havuz as never} onHata={jest.fn()} onAc={jest.fn()} />);
    expect(screen.getAllByTestId(/^tm-satir-/)).toHaveLength(6);
    expect(screen.getByTestId('tm-sekme-hepsi').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.queryByTestId('tm-sekme-tatli_kahve')).toBeNull();
    expect(screen.queryByTestId('harita')).toBeNull();
    expect(screen.getByLabelText(t('sihirbaz.tm.secildiEtiket', { ad: 'Deneme Yeri 2' }))).toBeTruthy();
    expect(screen.getByLabelText(t('sihirbaz.tm.secEtiket', { ad: 'Deneme Yeri 1' }))).toBeTruthy();

    fireEvent.press(screen.getByTestId('tm-sekme-tarih'));
    expect(screen.getAllByTestId(/^tm-satir-/).map((x) => x.props.testID)).toEqual(['tm-satir-y1', 'tm-satir-y3', 'tm-satir-y5']);

    await act(async () => {
      fireEvent.press(screen.getByTestId('tm-sec-y1'));
    });
    expect(mockEkle).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'test-yer-1', kaynak: 'rehber' }));

    fireEvent.press(screen.getByTestId('tm-sekme-hepsi'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('tm-sec-y2'));
    });
    expect(mockSil).toHaveBeenCalledWith('m-2');
  });

  it('rozet metni', () => {
    render(<TripmateRozeti />);
    expect(screen.getByText(t('sihirbaz.tm.rozet'))).toBeTruthy();
  });
});

describe('#1571 KK5 alt çubuk', () => {
  it('"3 yer seçtin" · "Bitlis · 3 gün"; Planı kur çağrılır', () => {
    const onPlaniKur = jest.fn();
    render(<SecimCubugu secilen={3} il="Bitlis" gun={3} onPlaniKur={onPlaniKur} />);
    expect(screen.getByText('3 yer seçtin')).toBeTruthy();
    expect(screen.getByText('Bitlis · 3 gün')).toBeTruthy();
    fireEvent.press(screen.getByTestId('tm-plani-kur'));
    expect(onPlaniKur).toHaveBeenCalledTimes(1);
  });

  it('seçim yokken Planı kur pasif', () => {
    const onPlaniKur = jest.fn();
    render(<SecimCubugu secilen={0} il="Bitlis" gun={2} onPlaniKur={onPlaniKur} />);
    expect(screen.getByText(t('sihirbaz.tm.secilenYok'))).toBeTruthy();
    const d = screen.getByTestId('tm-plani-kur');
    expect(d.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(d);
    expect(onPlaniKur).not.toHaveBeenCalled();
  });
});
