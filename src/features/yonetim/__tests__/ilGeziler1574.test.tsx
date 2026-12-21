import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import { IlGeziler } from '@/components/yonetim/il/IlGeziler';
import {
  durakKonumu,
  geziSirasi,
  ornekDuraklar,
  ortalamaGunMetni,
  yerAdlari,
  type IlGeziOzeti,
  type IlGezisi,
  type IlYeriKonumu,
} from '@/features/yonetim/ilGeziler';
import type { OrnekPlan } from '@/features/yonetim/ornekPlan';

const mockPush = jest.fn();
const mockOlustur = jest.fn(async (..._: unknown[]) => 'yeni-gezi');
const mockOrnekten = jest.fn(async (..._: unknown[]) => ({ id: 'ornek-gezi', durak: 3, konumsuz: 0 }));

jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock('@/components/ui/Foto', () => ({ Foto: () => null }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { email: 'yonetici@example.com', user_metadata: { full_name: 'Ece Ö' } } } }) }));
jest.mock('@/features/yonetim/geziSorgulari', () => ({
  GEZI_LISTESI: ['yonetim', 'geziler'],
  geziOlustur: (...a: unknown[]) => mockOlustur(...a),
}));
jest.mock('@/features/yonetim/ilGeziSorgulari', () => {
  class OrnekGeziHatasi extends Error {
    taslakKalmisOlabilir: boolean;
    constructor(kalmis: boolean) {
      super('x');
      this.taslakKalmisOlabilir = kalmis;
    }
  }
  return { OrnekGeziHatasi, ornekPlandanGezi: (...a: unknown[]) => mockOrnekten(...a) };
});

const gezi = (id: string, baslik: string, yayin: boolean, updated_at: string, ek: Partial<IlGezisi> = {}): IlGezisi => ({
  id,
  baslik,
  gun_sayisi: 1,
  mekan_sayisi: 6,
  yayin,
  kapak_url: null,
  ozet: null,
  updated_at,
  ...ek,
});
const geziler = [
  gezi('g2', 'Ahlat ve Süphan', false, '2026-12-20T10:00:00Z', { ozet: 'kümbetler, Aygır Gölü' }),
  gezi('g1', "Bitlis'te üç gün", true, '2026-12-01T10:00:00Z', { gun_sayisi: 3, mekan_sayisi: 14 }),
];
const ozet: IlGeziOzeti = {
  gun: 90,
  kurulan: 38,
  ortalama_gun: 2.6,
  en_cok_eklenen: [
    { id: 'y1', ad: 'Nemrut Krater Gölü', kisi: 12 },
    { id: 'y2', ad: 'Ahlat Mezarlığı', kisi: 9 },
  ],
  bosluk: [{ id: 'y9', ad: 'Hizan köyleri', kisi: 4 }],
};

const ciz = (p: Partial<Parameters<typeof IlGeziler>[0]> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <IlGeziler ilAdi="Bitlis" sehirId="s1" geziler={geziler} ozet={ozet} ozetHata={false} {...p} />
    </QueryClientProvider>,
  );

describe('#1574 B5 saf kurallar', () => {
  it('yayındakiler önce, sonra son düzenlenen', () => {
    expect(geziSirasi(geziler).map((g) => g.id)).toEqual(['g1', 'g2']);
  });
  it('ortalama gün Türkçe ondalık; yoksa tire', () => {
    expect(ortalamaGunMetni(2.6)).toBe('2,6');
    expect(ortalamaGunMetni(3)).toBe('3');
    expect(ortalamaGunMetni(null)).toBe('—');
  });
  it('yer adları " · " ile', () => {
    expect(yerAdlari(ozet.en_cok_eklenen)).toBe('Nemrut Krater Gölü · Ahlat Mezarlığı');
  });
});

describe('#1574 B5 BO › İl çalışma alanı › Geziler', () => {
  it('ilin hazır gezileri: başlık, gün · durak · özet, durum rozeti; yayındaki üstte', () => {
    ciz();
    expect(screen.getByText('BİTLİS GEZİLERİ')).toBeTruthy();
    const ilk = within(screen.getByTestId('il-gezi-g1'));
    expect(ilk.getByText("Bitlis'te üç gün")).toBeTruthy();
    expect(ilk.getByText('3 gün · 14 durak')).toBeTruthy();
    expect(ilk.getByText('Yayında')).toBeTruthy();
    const ikinci = within(screen.getByTestId('il-gezi-g2'));
    expect(ikinci.getByText('1 gün · 6 durak · kümbetler, Aygır Gölü')).toBeTruthy();
    expect(ikinci.getByText('Taslak')).toBeTruthy();
  });

  it('Düzenle gezi editörünü açar', () => {
    ciz();
    fireEvent.press(screen.getByRole('button', { name: 'Ahlat ve Süphan: düzenle' }));
    expect(mockPush).toHaveBeenCalledWith('/yonetim/geziler?id=g2&sekme=yazi');
  });

  it('+ Yeni gezi: plan yoksa yalnız Boş başla kartı (Sorularla / Örnek plandan çizilmez); ilin şehrinde taslak açıp editöre gider', async () => {
    ciz();
    fireEvent.press(screen.getByRole('button', { name: '+ Yeni gezi' }));
    expect(screen.queryByText('Sorularla oluştur')).toBeNull();
    expect(screen.queryByText('Örnek plandan')).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: /Boş başla/ }));
    });
    expect(mockOlustur).toHaveBeenCalledWith('s1', 'Ece');
    expect(mockPush).toHaveBeenCalledWith('/yonetim/geziler?id=yeni-gezi&sekme=yazi');
  });

  it('gezi açılamazsa hata görünür, editöre gidilmez', async () => {
    mockOlustur.mockRejectedValueOnce(new Error('ağ'));
    mockPush.mockClear();
    ciz();
    fireEvent.press(screen.getByRole('button', { name: '+ Yeni gezi' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: /Boş başla/ }));
    });
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('şehir kaydı yoksa yeni gezi kapalı ve neden yazılı', () => {
    ciz({ sehirId: null, geziler: [] });
    expect(screen.getByRole('button', { name: '+ Yeni gezi' }).props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText("Bu ilin şehir kaydı yok. Gezi açmak için önce Şehirler'den ili ekle.")).toBeTruthy();
  });

  it('toplu özet: yalnız sayılar ve yer adları; boşluk kutusu', () => {
    ciz();
    const o = within(screen.getByTestId('il-gezi-ozeti'));
    expect(o.getByText('KULLANICILARIN KURDUĞU GEZİLER · SON 90 GÜN')).toBeTruthy();
    expect(o.getByText('38')).toBeTruthy();
    expect(o.getByText('2,6')).toBeTruthy();
    expect(o.getByText('Nemrut Krater Gölü · Ahlat Mezarlığı')).toBeTruthy();
    expect(within(screen.getByTestId('il-gezi-bosluk')).getByText('Hizan köyleri')).toBeTruthy();
  });

  it('boşluk yoksa kutu çıkmaz; özet yüklenemezse yazar', () => {
    ciz({ ozet: { ...ozet, bosluk: [], en_cok_eklenen: [] } });
    expect(screen.queryByTestId('il-gezi-bosluk')).toBeNull();
    expect(screen.queryByText('EN ÇOK EKLENEN YERLER')).toBeNull();
    ciz({ ozet: undefined, ozetHata: true });
    expect(screen.getByText('Özet yüklenemedi.')).toBeTruthy();
  });

  it('3\'ten az kişide sayı yerine "3\'ten az", ortalama tire', () => {
    ciz({ ozet: { ...ozet, kurulan: null, ortalama_gun: null, bosluk: [], en_cok_eklenen: [] } });
    const o = within(screen.getByTestId('il-gezi-ozeti'));
    expect(o.getByText("3'ten az")).toBeTruthy();
    expect(o.getByText('—')).toBeTruthy();
  });
});

const plan: OrnekPlan = {
  gunler: [{ yerler: [{ id: 'o1', ad: 'Nemrut Krater Gölü' }, { id: 'o2', ad: 'Ahlat Mezarlığı' }] }, { yerler: [{ id: 'o3', ad: 'Bitlis Kalesi' }] }],
  sigmayan: 0,
};
const simdi = new Date('2026-12-21T12:00:00Z');
const yer = (id: string, ek: Partial<IlYeriKonumu> = {}): IlYeriKonumu => ({
  id,
  ad: `Yer ${id}`,
  place_id: null,
  primary_type: 'park',
  osm: `node/${id.slice(1)}`,
  lat: 38.6,
  lng: 42.2,
  konum_kaynagi: 'osm',
  google_fetched_at: null,
  ...ek,
});

describe('#1574 B4b örnek plandan durak: konum PRD §7', () => {
  it('OSM konumu osm_id ile taşınır; kaynaksız eski satır OSM kimliğiyle OSM sayılır', () => {
    expect(durakKonumu(yer('o1'), simdi)).toEqual({ konum_kaynagi: 'osm', osm_id: 'node/1', lat: 38.6, lng: 42.2 });
    expect(durakKonumu(yer('o1', { konum_kaynagi: null }), simdi)?.konum_kaynagi).toBe('osm');
    expect(durakKonumu(yer('o1', { konum_kaynagi: null, osm: null }), simdi)).toBeNull();
  });
  it('Google konumu yerin kendi damgasıyla taşınır (yeni 30 gün başlamaz); 30 günü geçen ya da boşalan konum yok sayılır', () => {
    const g = { konum_kaynagi: 'google_30g' as const, osm: null, place_id: 'ChIJ1' };
    expect(durakKonumu(yer('o1', { ...g, google_fetched_at: '2026-12-01T00:00:00Z' }), simdi)).toEqual({
      konum_kaynagi: 'google_30g',
      google_fetched_at: '2026-12-01T00:00:00Z',
      lat: 38.6,
      lng: 42.2,
    });
    expect(durakKonumu(yer('o1', { ...g, google_fetched_at: '2026-11-20T00:00:00Z' }), simdi)).toBeNull();
    expect(durakKonumu(yer('o1', { ...g, google_fetched_at: null }), simdi)).toBeNull();
    expect(durakKonumu(yer('o1', { ...g, google_fetched_at: '2026-12-01T00:00:00Z', lat: null, lng: null }), simdi)).toBeNull();
  });
  it('günler ve sıra plandaki gibi; konumsuz yer atlanır, sıra boşluk bırakmaz; ad bizim metnimiz', () => {
    const { duraklar, konumsuz } = ornekDuraklar(plan.gunler, [yer('o1', { lat: null, lng: null }), yer('o2', { place_id: 'ChIJ2' }), yer('o3')], simdi);
    expect(konumsuz).toBe(1);
    expect(duraklar.map((d) => [d.gun, d.sira, d.ad, d.place_id])).toEqual([
      [1, 1, 'Yer o2', 'ChIJ2'],
      [2, 1, 'Yer o3', null],
    ]);
    expect(duraklar[0]).not.toHaveProperty('google_fetched_at');
  });
});

describe('#1574 B4b BO › Geziler › Örnek plandan', () => {
  it('plan varsa kart çizilir; basınca taslak gezi açılır ve editöre gidilir', async () => {
    mockPush.mockClear();
    ciz({ ornekPlan: plan });
    fireEvent.press(screen.getByRole('button', { name: '+ Yeni gezi' }));
    expect(screen.getByText('İlgi alanları sekmesindeki örnek planı geziye çevir')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('il-gezi-yol-ornek'));
    });
    expect(mockOrnekten).toHaveBeenCalledWith({ sehirId: 's1', yazar: 'Ece', baslik: 'Bitlis örnek planı', plan });
    expect(mockPush).toHaveBeenCalledWith('/yonetim/geziler?id=ornek-gezi&sekme=yazi');
  });

  it('planda durak yoksa kart çizilmez', () => {
    ciz({ ornekPlan: { gunler: [], sigmayan: 0 } });
    fireEvent.press(screen.getByRole('button', { name: '+ Yeni gezi' }));
    expect(screen.queryByText('Örnek plandan')).toBeNull();
  });

  it('konumsuz yer eklenemediyse editöre geçilmez; kaç yerin eklenmediği ve Düzenle görünür', async () => {
    mockPush.mockClear();
    mockOrnekten.mockResolvedValueOnce({ id: 'ornek-gezi', durak: 2, konumsuz: 1 });
    ciz({ ornekPlan: plan });
    fireEvent.press(screen.getByRole('button', { name: '+ Yeni gezi' }));
    await act(async () => {
      fireEvent.press(screen.getByTestId('il-gezi-yol-ornek'));
    });
    expect(mockPush).not.toHaveBeenCalled();
    const e = within(screen.getByTestId('il-gezi-eksik'));
    expect(e.getByText(/2 durak eklendi\. 1 yer konumu olmadığı ya da listeden çıktığı için eklenmedi/)).toBeTruthy();
    fireEvent.press(e.getByRole('button', { name: 'Bitlis örnek planı: düzenle' }));
    expect(mockPush).toHaveBeenCalledWith('/yonetim/geziler?id=ornek-gezi&sekme=yazi');
  });

  it('açılamazsa hata görünür', async () => {
    mockOrnekten.mockRejectedValueOnce(new Error('ağ'));
    ciz({ ornekPlan: plan });
    fireEvent.press(screen.getByRole('button', { name: '+ Yeni gezi' }));
    await act(async () => {
      fireEvent.press(screen.getByTestId('il-gezi-yol-ornek'));
    });
    expect(screen.getByText('Gezi açılamadı, tekrar dene.')).toBeTruthy();
  });

  it('hiçbir yer durak olamıyorsa gezi açılmaz, neden yazılır', async () => {
    mockPush.mockClear();
    mockOrnekten.mockResolvedValueOnce({ id: null, durak: 0, konumsuz: 3 } as never);
    ciz({ ornekPlan: plan });
    fireEvent.press(screen.getByRole('button', { name: '+ Yeni gezi' }));
    await act(async () => {
      fireEvent.press(screen.getByTestId('il-gezi-yol-ornek'));
    });
    expect(screen.getByText(/hiçbirinin konumu yok; gezi açılmadı/)).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('geri alma düştüyse yarım taslak uyarısı', async () => {
    const { OrnekGeziHatasi } = jest.requireMock('@/features/yonetim/ilGeziSorgulari') as { OrnekGeziHatasi: new (b: boolean) => Error };
    mockOrnekten.mockRejectedValueOnce(new OrnekGeziHatasi(true));
    ciz({ ornekPlan: plan });
    fireEvent.press(screen.getByRole('button', { name: '+ Yeni gezi' }));
    await act(async () => {
      fireEvent.press(screen.getByTestId('il-gezi-yol-ornek'));
    });
    expect(screen.getByText(/Yarım bir taslak listede kalmış olabilir/)).toBeTruthy();
  });

  it('art arda iki basış tek gezi açar', async () => {
    mockOrnekten.mockClear();
    ciz({ ornekPlan: plan });
    fireEvent.press(screen.getByRole('button', { name: '+ Yeni gezi' }));
    await act(async () => {
      const k = screen.getByTestId('il-gezi-yol-ornek');
      fireEvent.press(k);
      fireEvent.press(k);
    });
    expect(mockOrnekten).toHaveBeenCalledTimes(1);
  });
});
