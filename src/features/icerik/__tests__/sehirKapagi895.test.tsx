// #895: şehir kapağı bütün gezi kartlarında yedek — tek kapak kuralı (KK1), taslak şehrin kapağı (KK3), kartlar (KK5).
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { RafV9 } from '@/components/anasayfa/RafV9';
import { SeyahatKapagi } from '@/components/seyahatler/SeyahatKapagi';
import { seyahatKapagi } from '@/features/anasayfa/v9';
import type { AkisGezisi } from '@/features/icerik/kesfetAkisi';
import { hazirGeziKapagi, kapakSec, planHazirKapagi, type SehirKapagi } from '@/features/icerik/sehirKapaklari';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));

// Bolu gibi: rehberi taslakta, kapağı BO'da (RPC'den gelir). Kapaksız şehir RPC'de hiç yok.
const BOLU: SehirKapagi = { id: 's-bolu', ad: 'Bolu', slug: 'bolu', lat: 40.735, lng: 31.607, kapak_url: 'https://ornek.test/bolu.jpg', kapak_atif: { yazar: 'Tripmate' } };
const ESKISEHIR: SehirKapagi = { id: 's-esk', ad: 'Eskişehir', slug: 'eskisehir', lat: 39.776, lng: 30.52, kapak_url: 'https://ornek.test/esk.jpg', kapak_atif: null };
const KAPAKLAR = [BOLU, ESKISEHIR];

describe('#895 KK1 tek kapak kuralı', () => {
  it('kartın kendi kapağı önce; yoksa şehrin BO kapağı; o da yoksa null (ton yer tutucu)', () => {
    expect(kapakSec({ kapak_url: 'https://ornek.test/kendi.jpg' }, { ad: 'Bolu' }, KAPAKLAR)?.url).toBe('https://ornek.test/kendi.jpg');
    expect(kapakSec(null, { ad: 'Bolu' }, KAPAKLAR)).toEqual({ url: BOLU.kapak_url, atif: { yazar: 'Tripmate', lisans: null, kaynak_url: null } });
    expect(kapakSec(null, { ad: 'Van' }, KAPAKLAR)).toBeNull();
    expect(kapakSec(null, { ad: 'Bolu' }, undefined)).toBeNull();
  });

  it('eşleşme: ad (aksansız da), yoksa merkeze 25 km; hazır gezide şehir kimliği', () => {
    expect(kapakSec(null, { ad: 'Eskisehir' }, KAPAKLAR)?.url).toBe(ESKISEHIR.kapak_url);
    expect(kapakSec(null, { ad: 'Abant Gölü', lat: 40.74, lng: 31.6 }, KAPAKLAR)?.url).toBe(BOLU.kapak_url);
    expect(kapakSec(null, { ad: 'Abant Gölü', lat: 41.5, lng: 33 }, KAPAKLAR)).toBeNull();
    expect(hazirGeziKapagi({ kapak_url: null, sehir_id: 's-bolu', sehirler: null }, KAPAKLAR)?.url).toBe(BOLU.kapak_url);
    expect(hazirGeziKapagi({ kapak_url: 'https://ornek.test/gezi.jpg', sehir_id: 's-bolu' }, KAPAKLAR)?.url).toBe('https://ornek.test/gezi.jpg');
    // Liste gelmediyse gömülü (yayındaki) şehrin kapağı.
    expect(hazirGeziKapagi({ kapak_url: null, sehir_id: 'x', sehirler: { ad: 'Eskişehir', kapak_url: 'https://ornek.test/gomulu.jpg' } }, undefined)?.url).toBe('https://ornek.test/gomulu.jpg');
  });
});

describe('#895 KK2 · KK5 kartlar', () => {
  it('Gezilerim kartı: Bolu gezisi taslak şehrin kapağını alır; kapaksız şehirde ton yer tutucu', () => {
    const bolu = seyahatKapagi({ city_label: 'Bolu', lat: 40.73, lng: 31.61 }, KAPAKLAR);
    expect(bolu?.url).toBe(BOLU.kapak_url);
    const foto = render(<SeyahatKapagi kimlik="t1" yukseklik={60} kose={14} kapak={bolu} />);
    expect(foto.getByTestId('seyahat-kapagi-foto')).toBeTruthy();
    const van = seyahatKapagi({ city_label: 'Van', lat: 38.5, lng: 43.4 }, KAPAKLAR);
    expect(van).toBeNull();
    const ton = render(<SeyahatKapagi kimlik="t2" yukseklik={60} kose={14} kapak={van} />);
    expect(ton.getByTestId('seyahat-kapagi')).toBeTruthy();
  });

  it('hazır gezi rafı: kapaksız gezide şehrinki, kapaksız şehirde ton yer tutucu', () => {
    const gezi = (id: string, sehir_id: string): AkisGezisi =>
      ({ id, sehir_id, baslik: `Gezi ${id}`, slug: id, kapak_url: null, ozet: null, yazi_md: null, yazar_ad: null, gun_sayisi: 2, mekan_sayisi: 5, sira: null, created_at: '2026-12-01', gunDuraklari: [] }) as AkisGezisi;
    const ekran = render(<RafV9 raf={{ id: 'r1', baslik: 'Hafta sonu', tur: 'gezi', geziler: [gezi('g1', 's-bolu'), gezi('g2', 's-van')] } as never} onKart={() => undefined} sehirKapaklari={KAPAKLAR} />);
    const kart1 = ekran.getByTestId('raf-kart-g1');
    const kart2 = ekran.getByTestId('raf-kart-g2');
    expect(kart1.findAllByProps({ testID: 'seyahat-kapagi-foto' }).length).toBeGreaterThan(0);
    expect(kart2.findAllByProps({ testID: 'seyahat-kapagi' }).length).toBeGreaterThan(0);
  });
});

describe('#895 KK1 konumu gelmeyen kart: sunucunun 25 km eşleşmesi (`yakinSehirId`)', () => {
  it('ad eşleşmezse sunucunun bulduğu şehrin kapağı; ad eşleşirse ad önce; listede olmayan kimlik ve kimliksiz kartta null', () => {
    expect(kapakSec(null, { ad: 'Abant Gölü', yakinSehirId: 's-bolu' }, KAPAKLAR)?.url).toBe(BOLU.kapak_url);
    expect(kapakSec(null, { ad: 'Eskişehir', yakinSehirId: 's-bolu' }, KAPAKLAR)?.url).toBe(ESKISEHIR.kapak_url);
    // Aksansız ad 25 km adımından sonra gelir (`sehirEslestir` sırası): adla tam eşleşme yoksa yakın şehir kazanır.
    expect(kapakSec(null, { ad: 'Eskisehir', yakinSehirId: 's-bolu' }, KAPAKLAR)?.url).toBe(BOLU.kapak_url);
    expect(kapakSec(null, { ad: 'Abant Gölü', yakinSehirId: 's-yok' }, KAPAKLAR)).toBeNull();
    expect(kapakSec(null, { ad: 'Abant Gölü', yakinSehirId: null }, KAPAKLAR)).toBeNull();
    expect(kapakSec({ kapak_url: 'https://ornek.test/kendi.jpg' }, { ad: 'Abant Gölü', yakinSehirId: 's-bolu' }, KAPAKLAR)?.url).toBe(
      'https://ornek.test/kendi.jpg',
    );
  });
});

describe('#895 KK2 Plan hazır kapağı', () => {
  it('Bolu gezisi: Plan hazır da kart gibi taslak şehrin kapağını alır; kapaksız şehirde yer tutucu', () => {
    const sy = { city_label: 'Bolu', lat: 40.73, lng: 31.61 };
    expect(planHazirKapagi(sy, KAPAKLAR)).toEqual({ uri: BOLU.kapak_url, atif: { yazar: 'Tripmate', lisans: null, kaynak_url: null } });
    expect(planHazirKapagi(sy, KAPAKLAR).uri).toBe(seyahatKapagi(sy, KAPAKLAR)?.url);
    expect(planHazirKapagi({ city_label: 'Van', lat: 38.5, lng: 43.4 }, KAPAKLAR)).toEqual({ uri: null, atif: null });
    expect(planHazirKapagi(sy, undefined)).toEqual({ uri: null, atif: null });
  });
});
