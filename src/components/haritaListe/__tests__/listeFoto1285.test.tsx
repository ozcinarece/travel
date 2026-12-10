// #1285 KK14 (kanvas `Harita_v40_FotoAtif` A–E; önce `Harita_v40_Kategori`): liste satırının 56 pt kutusu.
// A: onaylı fotoğraf (`il_oneriler.foto_url`, #1318) + 22 pt kategori rozeti. B: fotoğrafsız öneri — kategori renginde düz kutu,
// 24 pt beyaz ikon (2,2), rozet yok. C: Google — #F1F3F4 kutu, 24 pt #80868B ikon, rozet yok. D/E: eklenen — Mandalina rozet +
// Gece tik, fotoğrafsız kutuda da. Kart şeridi ve atıf: `haritaV39_1057` (#1285 KK14).
// Yer adları ve kimlikleri uydurmadır (Google verisi yok).
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { DigerYerlerBolumu, type DigerSatiri } from '@/components/haritaListe/DigerYerler';
import { YerSatiri24, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { LISTE_FOTO } from '@/components/haritaListe/ListeFotoKutusu';
import { useIlYerleri } from '@/features/icerik/ilOnerileri';
import { ilListesiYerleri } from '@/features/yerler/haritaV24';
import { haritaV40, renk, yazi } from '@/theme';

// İl listesi sorgusunun seçtiği alanlar (yalnız `useIlYerleri` için; satırlar bu taklidi kullanmaz).
const mockSecilen: string[] = [];
jest.mock('@/lib/supabase', () => {
  const zincir: Record<string, unknown> = {};
  for (const ad of ['eq', 'order']) zincir[ad] = () => zincir;
  zincir.then = (cozum: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(cozum);
  return {
    supabase: {
      from: () => ({
        select: (alanlar: string) => {
          mockSecilen.push(alanlar);
          return zincir;
        },
      }),
    },
  };
});
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));

const ATIF = { yazar: 'Örnek Fotoğrafçı', lisans: 'CC BY-SA 4.0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:Ornek.jpg' };
const FOTO = 'https://ornekproje.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/bolu/0123456789abcdef01234567.webp';

const yer = (o: Partial<HaritaListeYeri> = {}): HaritaListeYeri => ({
  place_id: 'test-oneri-1',
  ad: 'Örnek Lokanta',
  no: 1,
  lat: 40.73,
  lng: 31.6,
  ilce: 'Merkez',
  kategori: 'yemek',
  kategoriAdi: 'Yemek',
  ...o,
});

const satir = (y: HaritaListeYeri, listede = false) =>
  render(<YerSatiri24 yer={y} alt="Yemek · otele 1 km" listede={listede} mesgul={false} bekliyor={false} vurgulu={false} enSevilen onPress={jest.fn()} onAc={jest.fn()} onDegistir={jest.fn()} />);

const stil = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

describe('#1285 KK14 öneri satırı', () => {
  it('onaylı fotoğraflı öneri: 56 pt köşe 10 kutuda fotoğraf, düz zemin yok; 22 pt rozet kategori renginde, sol altta −4', () => {
    satir(yer({ foto_url: FOTO, foto_atif: ATIF }));
    expect(screen.getByTestId('liste-foto-test-oneri-1')).toBeTruthy();
    expect(screen.queryByTestId('liste-foto-duz-test-oneri-1')).toBeNull();
    const kutu = stil('liste-foto-test-oneri-1');
    expect([kutu.width, kutu.height, kutu.borderRadius]).toEqual([56, 56, 10]);
    // Fotoğraf `Foto` (expo-image) ile, verilen adresten.
    const gorsel = screen.UNSAFE_root.findAll((n) => (n.props as { source?: { uri?: string } }).source?.uri === FOTO);
    expect(gorsel.length).toBeGreaterThan(0);
    const rozet = stil('kategori-dairesi-test-oneri-1');
    expect(rozet).toMatchObject({ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: renk.zemin, left: -4, bottom: -4, position: 'absolute', backgroundColor: haritaV40.yemek });
    // Ad, "● En sevilen" ve Ekle yerinde.
    expect(screen.getByTestId('ad-test-oneri-1')).toBeTruthy();
    expect(screen.getByTestId('en-sevilen-test-oneri-1')).toBeTruthy();
  });

  it('B · fotoğrafsız öneri: kategori renginde düz kutu, ortada 24 pt beyaz ikon (2,2); rozet yok (ikon bir kez)', () => {
    satir(yer({ kategori: 'doga', kategoriAdi: 'Doğa', foto_url: null }));
    expect(screen.queryByTestId('liste-foto-test-oneri-1')).toBeNull();
    expect(stil('liste-foto-duz-test-oneri-1')).toMatchObject({ width: 56, height: 56, borderRadius: 10, backgroundColor: haritaV40.doga, alignItems: 'center', justifyContent: 'center' });
    const ikon = screen.getByTestId('liste-foto-ikon-test-oneri-1');
    expect(ikon.props).toMatchObject({ width: 24, height: 24, stroke: renk.zemin, strokeWidth: 2.2 });
    expect(screen.queryByTestId('kategori-dairesi-test-oneri-1')).toBeNull();
    expect(screen.queryByTestId('eklendi-dairesi-test-oneri-1')).toBeNull();
    expect(screen.UNSAFE_root.findAll((n) => !!(n.props as { source?: { uri?: string } }).source?.uri)).toHaveLength(0);
  });

  it('boşluktan ibaret adres fotoğraf sayılmaz (düz zemin)', () => {
    satir(yer({ foto_url: '  ', foto_atif: ATIF }));
    expect(screen.getByTestId('liste-foto-duz-test-oneri-1')).toBeTruthy();
  });

  it('atfı olmayan fotoğraf listede de görünmez (düz kutu)', () => {
    satir(yer({ foto_url: FOTO, foto_atif: null }));
    expect(screen.queryByTestId('liste-foto-test-oneri-1')).toBeNull();
    expect(screen.getByTestId('liste-foto-duz-test-oneri-1')).toBeTruthy();
  });

  const tik = (id: string) => screen.getByTestId(id);

  it('D · eklenen, fotoğraflı: fotoğraf kalır, rozet Mandalina #FF7A1A + 11 pt Gece #152A6B tik (3,2)', () => {
    satir(yer({ foto_url: FOTO, foto_atif: ATIF }), true);
    expect(screen.getByTestId('liste-foto-test-oneri-1')).toBeTruthy();
    expect(screen.queryByTestId('kategori-dairesi-test-oneri-1')).toBeNull();
    expect(stil('eklendi-dairesi-test-oneri-1')).toMatchObject({ width: 22, height: 22, borderWidth: 2, borderColor: renk.zemin, left: -4, bottom: -4, backgroundColor: '#ff7a1a' });
    expect(tik('eklendi-tik-test-oneri-1').props).toMatchObject({ width: 11, height: 11, stroke: '#152a6b', strokeWidth: 3.2 });
  });

  it('E · eklenen, fotoğrafsız: düz kutu ve 24 pt ikon aynı kalır, tik rozeti eklenir', () => {
    satir(yer({ foto_url: null }), true);
    expect(stil('liste-foto-duz-test-oneri-1').backgroundColor).toBe(haritaV40.yemek);
    expect(screen.getByTestId('liste-foto-ikon-test-oneri-1').props).toMatchObject({ width: 24, stroke: renk.zemin });
    expect(stil('eklendi-dairesi-test-oneri-1')).toMatchObject({ width: 22, backgroundColor: '#ff7a1a' });
    expect(tik('eklendi-tik-test-oneri-1').props.stroke).toBe('#152a6b');
    expect(screen.queryByTestId('kategori-dairesi-test-oneri-1')).toBeNull();
  });

  it('kutu ve rozet ayrı ekran okuyucu öğesi değil; satırın etiketi değişmez', () => {
    satir(yer({ foto_url: FOTO, foto_atif: ATIF }));
    const etiket = screen.getByTestId('satir-test-oneri-1').props.accessibilityLabel as string;
    expect(etiket).toContain('Örnek Lokanta');
    expect(screen.getByTestId('liste-foto-test-oneri-1').props.accessible).toBeFalsy();
  });
});

describe('#1285 KK14 Google satırı (Yakındaki diğer yerler)', () => {
  const g: DigerSatiri = { place_id: 'test-google-1', ad: 'Örnek Pide', lat: 40.73, lng: 31.6, primary_type: 'restaurant', alt: 'Restoran · 2 km' };

  it('C · fotoğraf yok: 56 pt #F1F3F4 düz kutu, 24 pt #80868B ikon (2,2), rozet yok; ad 15/800', () => {
    render(<DigerYerlerBolumu durum="hazir" satirlar={[g]} mesgul={new Set()} onYukseklik={jest.fn()} onSatirBas={jest.fn()} onEkle={jest.fn()} />);
    expect([haritaV40.googleKutu, haritaV40.googleKutuIkon]).toEqual(['#F1F3F4', '#80868B']);
    expect(screen.queryByTestId('google-foto-test-google-1')).toBeNull();
    expect(stil('google-foto-duz-test-google-1')).toMatchObject({ width: 56, height: 56, borderRadius: 10, backgroundColor: '#F1F3F4' });
    expect(screen.getByTestId('google-foto-ikon-test-google-1').props).toMatchObject({ width: 24, height: 24, stroke: '#80868B', strokeWidth: 2.2 });
    expect(screen.queryByTestId('kategori-dairesi-test-google-1')).toBeNull();
    expect(stil('diger-ad-test-google-1')).toMatchObject({ fontSize: 15, fontFamily: yazi.ekstra });
    expect(screen.UNSAFE_root.findAll((n) => !!(n.props as { source?: { uri?: string } }).source?.uri)).toHaveLength(0);
    // Satır sayımı (`^diger-`) kutuyla şişmez.
    expect(screen.getAllByTestId(/^diger-test-google/).map((n) => n.props.testID)).toEqual(['diger-test-google-1']);
  });
});

describe('#1285 KK14 veri', () => {
  it('il listesinin onaylı fotoğrafı atfıyla düzen yerine geçer; atfı okunamayan fotoğraf hiç görünmez (ikisi de null)', () => {
    const satirlar = [
      { place_id: 'a', ad: 'A', sira: 1, lat: 1, lng: 1, ilce: null, kategori: 'yemek', primary_type: null, foto_url: FOTO, foto_atif: ATIF },
      { place_id: 'b', ad: 'B', sira: 2, lat: 1, lng: 1, ilce: null, kategori: 'doga', primary_type: null },
      { place_id: 'c', ad: 'C', sira: 3, lat: 1, lng: 1, ilce: null, kategori: 'doga', primary_type: null, foto_url: FOTO, foto_atif: { yazar: '  ' } },
    ];
    const yerler = ilListesiYerleri(satirlar, (k) => k);
    expect(yerler.map((y) => y.foto_url)).toEqual([FOTO, null, null]);
    expect(yerler.map((y) => y.foto_atif)).toEqual([ATIF, null, null]);
  });

  it('il listesi sorgusu onaylı fotoğrafı ve atfını (`foto_url`, `foto_atif`) okur', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { unmount } = renderHook(() => useIlYerleri({ slug: 'bolu', ad: 'Bolu', ilceler: null }), { wrapper: sarmal });
    await waitFor(() => expect(mockSecilen.length).toBeGreaterThan(0));
    const alanlar = mockSecilen[0].split(',').map((a) => a.trim());
    expect(alanlar).toContain('foto_url');
    expect(alanlar).toContain('foto_atif');
    unmount();
    qc.clear();
  });

  it('kanvas ölçüleri', () => {
    expect(LISTE_FOTO).toMatchObject({ kutu: 56, kose: 10, rozet: 22, rozetKenar: 2, rozetTasma: -4, rozetGlif: 11, rozetCizgi: 2.4, tikCizgi: 3.2, duzGlif: 24, duzCizgi: 2.2 });
  });
});
