// #869 Parça 1 (UX önerileri kanvası r39 `Profil_v28_Ozet` · `Profil_v28_Cantam` · `Profil_v28_Geziler`, not `nProf28`):
// alt çizgili sekmeler ve son seçilen sekme (KK1), Özet'te görünürlük seçici, harita süzgeci, "+ Ekle" çipi ve 2 sütunlu
// rozetler (KK2), "Gezilerin"in Geziler sekmesine taşınması (KK3), erişilebilirlik (KK11).
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import { haritaIlleri, ProfilV12 } from '@/components/profil/ProfilV12';
import type { ProfilGezisi, ProfilOzeti } from '@/features/profil/profilV12';
import { cantamaGit, itmeKilidiniSifirla } from '@/features/profil/cantamaGit';
import { gecerliSekme, profilSekmeAnahtari, sonSekmeSifirla } from '@/features/profil/sonSekme';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));
let mockOzet: ProfilOzeti | null = null;
jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: jest.fn(async () => ({ data: mockOzet, error: null })), from: jest.fn(), functions: { invoke: jest.fn() } },
}));
jest.mock('@/features/icerik/sorgular', () => ({ useSehirler: () => ({ data: [] }) }));
jest.mock('@/features/profil/sorgular', () => ({ useProfilGuncelle: () => ({ mutate: jest.fn() }) }));
jest.mock('@/lib/baglanti', () => ({ useCevrimdisi: () => false }));
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadaslarim: () => ({ data: [] }) }));
let mockUid = 'ece';
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: mockUid } } }) }));
jest.mock('@/components/paylasim/PaylasimCekmecesi', () => ({ PaylasimCekmecesi: () => null }));
// Eşya listesi: Çantam (N) sayısı; `etkin` arkadaşın profilinde false olmalı.
const mockEsyaCagrilari: boolean[] = [];
// #878 KK3: eşya listesi okunurken ('yukleniyor') ya da okunamazsa ('hata') sekme başlığı.
let mockEsyaDurumu: 'dolu' | 'yukleniyor' | 'hata' = 'dolu';
jest.mock('@/features/canta/sorgular', () => ({
  useEsyalar: (etkin = true) => {
    mockEsyaCagrilari.push(etkin);
    if (!etkin || mockEsyaDurumu === 'yukleniyor') return { data: undefined, isError: false };
    if (mockEsyaDurumu === 'hata') return { data: undefined, isError: true };
    return { data: [{ id: 1 }, { id: 2 }, { id: 3 }], isError: false };
  },
}));
// Çantam sekmesinin gövdesi (eşya listesi tablosu, Parça 2; ayrı sınanır: cantaAkisi).
jest.mock('@/components/canta/EsyaListem', () => ({
  EsyaListem: () => {
    const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
    return jest.requireActual<typeof import('react')>('react').createElement(Text, null, 'esya-listem');
  },
}));

const gezi = (p: Partial<ProfilGezisi>): ProfilGezisi => ({
  id: 'g1',
  sehir: 'Bolu',
  ad: null,
  start_date: '2026-11-07',
  end_date: '2026-11-08',
  tz: 'Europe/Istanbul',
  gun_sayisi: 2,
  durak_sayisi: 5,
  kisi_sayisi: 2,
  bitti: true,
  uyesiyim: false,
  kisiler: [],
  ...p,
});

const kendi: ProfilOzeti = {
  id: 'ece',
  ad: 'Ece Özçınar',
  foto: null,
  kendi: true,
  gizlilik: 'friends',
  harita_acik: true,
  gidilen: [6, 34, 35],
  istek: [36, 48],
  benim_istek: null,
  yol_arkadasi: 5,
  rozetler: { lezzet: 12, doga: 5, kultur: 1, ekip: 3, planci: 4 },
  geziler: [gezi({}), gezi({ id: 'g2', sehir: 'Datça' })],
};
const arkadas: ProfilOzeti = { ...kendi, id: 'deniz', ad: 'Deniz Kaya', kendi: false, gizlilik: null, benim_istek: [36] };

let istemci: QueryClient | undefined;
afterEach(async () => {
  istemci?.clear();
  mockOzet = null;
  mockEsyaCagrilari.length = 0;
  mockEsyaDurumu = 'dolu';
  mockUid = 'ece';
  jest.clearAllMocks();
  sonSekmeSifirla();
  itmeKilidiniSifirla();
  await AsyncStorage.clear();
});

const ciz = (o: ProfilOzeti) => {
  mockOzet = o;
  istemci = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={istemci}>
      <ProfilV12 kisi={o.id} />
    </QueryClientProvider>,
  );
};

describe('#869 KK1 sekmeler', () => {
  it('kendi profilinde Özet · Çantam (N) · Geziler (N); başlıkta "N yol arkadaşı"; sekme rolü ve seçili durumu', async () => {
    const e = ciz(kendi);
    await waitFor(() => expect(e.getByText('Ece Özçınar')).toBeTruthy());
    expect(e.getByText('5 yol arkadaşı')).toBeTruthy();
    const sekmeler = e.getAllByRole('tab');
    expect(sekmeler.map((s) => s.props.testID)).toEqual(['profil-sekme-ozet', 'profil-sekme-cantam', 'profil-sekme-geziler']);
    expect(e.getByText('Özet')).toBeTruthy();
    expect(e.getByText('Bavulum (3)')).toBeTruthy();
    expect(e.getByText('Geziler (2)')).toBeTruthy();
    expect(e.getByLabelText('Profil bölümleri').props.accessibilityRole).toBe('tablist');
    expect(e.getByTestId('profil-sekme-ozet').props.accessibilityState).toEqual({ selected: true });
    expect(e.getByTestId('profil-ozet')).toBeTruthy();

    fireEvent.press(e.getByTestId('profil-sekme-cantam'));
    expect(e.getByTestId('profil-sekme-cantam').props.accessibilityState).toEqual({ selected: true });
    expect(e.getByText('esya-listem')).toBeTruthy();
    expect(e.queryByTestId('profil-ozet')).toBeNull();
  });

  it('arkadaşın profilinde Çantam sekmesi yok, eşya listesi okunmaz', async () => {
    const e = ciz(arkadas);
    await waitFor(() => expect(e.getByText('Deniz Kaya')).toBeTruthy());
    expect(e.getAllByRole('tab').map((s) => s.props.testID)).toEqual(['profil-sekme-ozet', 'profil-sekme-geziler']);
    expect(e.queryByText(/Bavulum/)).toBeNull();
    expect(mockEsyaCagrilari.every((x) => x === false)).toBe(true);
  });

  it('son seçilen sekme cihazda hatırlanır; profil yeniden açılınca o sekmeyle gelir', async () => {
    const e = ciz(kendi);
    fireEvent.press(await e.findByTestId('profil-sekme-geziler'));
    await waitFor(async () => expect(await AsyncStorage.getItem(profilSekmeAnahtari('ece'))).toBe('geziler'));
    e.unmount();
    // Uygulama yeniden başlamış gibi: bellek boş, kayıt cihazda.
    sonSekmeSifirla();
    const y = ciz(kendi);
    await waitFor(() => expect(y.getByTestId('profil-sekme-geziler').props.accessibilityState).toEqual({ selected: true }));
    expect(y.getByTestId('gezi-g1')).toBeTruthy();
    expect(y.queryByTestId('profil-ozet')).toBeNull();
  });

  it('arkadaşın profili kayıttan etkilenmez, Özet ile açılır; kayıt bozuksa Özet', async () => {
    await AsyncStorage.setItem(profilSekmeAnahtari('ece'), 'cantam');
    const e = ciz(arkadas);
    await waitFor(() => expect(e.getByTestId('profil-sekme-ozet').props.accessibilityState).toEqual({ selected: true }));
    fireEvent.press(e.getByTestId('profil-sekme-geziler'));
    expect(await AsyncStorage.getItem(profilSekmeAnahtari('ece'))).toBe('cantam');
    expect(gecerliSekme('xyz')).toBeNull();
    expect(gecerliSekme(null)).toBeNull();
    expect(gecerliSekme('cantam')).toBe('cantam');
  });

  it('kayıt kullanıcıya özel: aynı cihazda başka hesap öncekinin sekmesini almaz', async () => {
    await AsyncStorage.setItem(profilSekmeAnahtari('ece'), 'geziler');
    mockUid = 'ali';
    const e = ciz({ ...kendi, id: 'ali', ad: 'Ali Can' });
    await waitFor(() => expect(e.getByTestId('profil-sekme-ozet').props.accessibilityState).toEqual({ selected: true }));
    fireEvent.press(e.getByTestId('profil-sekme-cantam'));
    await waitFor(async () => expect(await AsyncStorage.getItem(profilSekmeAnahtari('ali'))).toBe('cantam'));
    expect(await AsyncStorage.getItem(profilSekmeAnahtari('ece'))).toBe('geziler');
  });

  it('#869 madde 2: gezi yokken de Geziler (0) sekmesi görünür; kayıtlı sekme Geziler ise boş hal açılır', async () => {
    await AsyncStorage.setItem(profilSekmeAnahtari('ece'), 'geziler');
    const e = ciz({ ...kendi, geziler: [] });
    await waitFor(() => expect(e.getByTestId('profil-geziler-bos')).toBeTruthy());
    expect(e.getAllByRole('tab').map((s) => s.props.testID)).toEqual(['profil-sekme-ozet', 'profil-sekme-cantam', 'profil-sekme-geziler']);
    expect(e.getByText('Geziler (0)')).toBeTruthy();
    expect(e.getByTestId('profil-sekme-geziler').props.accessibilityState).toEqual({ selected: true });
  });

  it('arkadaşın haritası kapalıysa (v12 gibi) sekme satırı ve gövde yok; yalnız başlık ve "{Ad} ile gezi planla"', async () => {
    const e = ciz({ ...arkadas, harita_acik: false, gidilen: null, istek: [], yol_arkadasi: null, rozetler: {}, geziler: [] });
    await waitFor(() => expect(e.getByText('Deniz Kaya')).toBeTruthy());
    expect(e.queryAllByRole('tab')).toHaveLength(0);
    expect(e.queryByTestId('profil-ozet')).toBeNull();
    expect(e.queryByTestId('profil-geziler-bos')).toBeNull();
    expect(e.getByText('Deniz ile gezi planla')).toBeTruthy();
  });

  it('#869 madde 2: arkadaşın gezisi yoksa (haritası açık) Özet · Geziler (0) kalır', async () => {
    const e = ciz({ ...arkadas, geziler: [] });
    await waitFor(() => expect(e.getByTestId('profil-ozet')).toBeTruthy());
    expect(e.getAllByRole('tab').map((s) => s.props.testID)).toEqual(['profil-sekme-ozet', 'profil-sekme-geziler']);
    expect(e.getByText('Geziler (0)')).toBeTruthy();
  });
});

describe('#869 KK2 Özet', () => {
  it('harita kartında "N / 81 il" ve sağ üstte "Arkadaşlar ▾"; dokununca mevcut gizlilik menüsü; eski satır yok', async () => {
    const e = ciz(kendi);
    await waitFor(() => expect(e.getByTestId('profil-harita')).toBeTruthy());
    expect(e.getByText('/ 81 il')).toBeTruthy();
    expect(e.queryByText(/görüyor/)).toBeNull();
    const secici = e.getByLabelText('Haritanı kimler görsün: Arkadaşlar');
    expect(secici.props.accessibilityRole).toBe('button');
    fireEvent.press(secici);
    await waitFor(() => expect(e.getByText('Birlikte gezdiğim kişiler ✓')).toBeTruthy());
    expect(e.getByText('Yalnız ben')).toBeTruthy();
    // #898 KK7: seçili satır "seçili" durumuyla; görünen "✓" ekran okuyucu etiketinde yok (çift okunmasın).
    const secili = e.getByLabelText('Birlikte gezdiğim kişiler');
    expect(secili.props.accessibilityState).toEqual({ selected: true });
    expect(e.getByText('Yalnız ben').parent?.parent?.props.accessibilityState?.selected).toBeFalsy();
  });

  it('arkadaşın profilinde görünürlük seçici yok', async () => {
    const e = ciz(arkadas);
    await waitFor(() => expect(e.getByTestId('profil-harita')).toBeTruthy());
    expect(e.queryByTestId('profil-gizlilik')).toBeNull();
    expect(e.getByText('Gittiği (3)')).toBeTruthy();
  });

  it('Tümü / Gittiğin (N) / Hedef (N) süzgeci haritayı süzer', async () => {
    const e = ciz(kendi);
    await waitFor(() => expect(e.getByText('Gittiğin (3)')).toBeTruthy());
    expect(e.getByText('Hedef (2)')).toBeTruthy();
    expect(e.getByTestId('harita-suzgecleri').props.accessibilityRole).toBe('radiogroup');
    expect(e.getByLabelText('Haritada göster')).toBeTruthy();
    expect(e.getByTestId('harita-suzgec-tumu').props.accessibilityRole).toBe('radio');
    expect(e.getByTestId('harita-suzgec-tumu').props.accessibilityState).toEqual({ checked: true });
    expect(e.getByTestId('il-34-gidilen')).toBeTruthy();
    expect(e.getByTestId('il-36-istek')).toBeTruthy();

    fireEvent.press(e.getByText('Gittiğin (3)'));
    expect(e.getByTestId('harita-suzgec-gidilen').props.accessibilityState).toEqual({ checked: true });
    expect(e.getByTestId('harita-suzgec-tumu').props.accessibilityState).toEqual({ checked: false });
    expect(e.getByTestId('il-34-gidilen')).toBeTruthy();
    expect(e.getByTestId('il-36-bos')).toBeTruthy();

    fireEvent.press(e.getByText('Hedef (2)'));
    expect(e.getByTestId('il-34-bos')).toBeTruthy();
    expect(e.getByTestId('il-36-istek')).toBeTruthy();
    expect(e.getByLabelText('Türkiye haritası: 0 il gidildi, 2 il isteniyor')).toBeTruthy();
  });

  it('haritaIlleri: süzgece göre iller', () => {
    expect(haritaIlleri('tumu', [1, 2], [3])).toEqual({ gidilen: [1, 2], istek: [3] });
    expect(haritaIlleri('gidilen', [1, 2], [3])).toEqual({ gidilen: [1, 2], istek: [] });
    expect(haritaIlleri('hedef', [1, 2], [3])).toEqual({ gidilen: [], istek: [3] });
  });

  it('rozetler 2 sütunlu ızgara ve "N kazanıldı"', async () => {
    const e = ciz(kendi);
    await waitFor(() => expect(e.getByText('4 kazanıldı')).toBeTruthy());
    // Test ekranı 750 pt: ⌊(750 − 40) / 2⌋.
    expect(e.getByTestId('rozet-lezzet')).toHaveStyle({ width: 355 });
  });

  it('#876: 2×2 ızgara, ilk 4 rozet kazanılanlar önce; kazanılmamışlar soluk; "N kazanıldı" 5 rozetten', async () => {
    const e = ciz({ ...kendi, rozetler: { lezzet: 1, doga: 0, kultur: 4, ekip: 2, planci: 7 } });
    await waitFor(() => expect(e.getByText('2 kazanıldı')).toBeTruthy());
    expect(e.getAllByTestId(/^rozet-/).map((r) => r.props.testID)).toEqual(['rozet-kultur', 'rozet-planci', 'rozet-lezzet-yok', 'rozet-doga-yok']);
    // #878 KK2: kart soluk değil; yalnız ikon kutusu soluk, ad ikincil renkte (4,5:1), kazanılmışın adı ana metin renginde.
    expect(e.getByTestId('rozet-lezzet-yok')).not.toHaveStyle({ opacity: 0.38 });
    expect(e.getByTestId('kutu-rozet-lezzet')).toHaveStyle({ opacity: 0.38 });
    expect(e.getByTestId('kutu-rozet-kultur')).not.toHaveStyle({ opacity: 0.38 });
    expect(e.getByText('Lezzet')).toHaveStyle({ color: '#5B6178' });
    expect(e.getByText('Kültür')).toHaveStyle({ color: '#0E1430' });
  });
});

describe('#878 Profil v28 Özet küçükleri', () => {
  it('KK1: "+ Ekle" çipinde 14 px çizgi artı ikonu, metin yalnız "Ekle"', async () => {
    const e = ciz(kendi);
    await waitFor(() => expect(e.getByTestId('istek-ekle-cip')).toBeTruthy());
    expect(e.getByText('Ekle')).toBeTruthy();
    expect(e.queryByText('+ Ekle')).toBeNull();
    // Svg'nin genişliği ve çizgi kalınlığı il çiplerindeki pinle aynı (14 px, 2,2, Lacivert); ikon metnin önünde.
    const arti = e.getByTestId('ekle-cip-arti');
    expect(arti).toHaveStyle({ width: 14, height: 14 });
    expect(e.UNSAFE_getAllByProps({ testID: 'ekle-cip-arti', strokeWidth: 2.2, stroke: '#152A6B' }).length).toBeGreaterThan(0);
    const cocuklar = (e.toJSON() && JSON.stringify(e.toJSON())) || '';
    const cipJson = cocuklar.slice(cocuklar.indexOf('"testID":"istek-ekle-cip"'));
    expect(cipJson.indexOf('ekle-cip-arti')).toBeLessThan(cipJson.indexOf('"Ekle"'));
  });

  it('KK3: sayı okunurken "Bavulum" sayılı başlığın görünmez kalıbında durur; sayı gelince kalıp kalkar', async () => {
    mockEsyaDurumu = 'yukleniyor';
    const e = ciz(kendi);
    await waitFor(() => expect(e.getByText('Ece Özçınar')).toBeTruthy());
    expect(e.getByText('Bavulum')).toHaveStyle({ position: 'absolute', left: 0 });
    const kalip = e.getByTestId('profil-sekme-kalip-cantam', { includeHiddenElements: true });
    expect(kalip).toHaveStyle({ opacity: 0 });
    expect(kalip.props.children).toBe('Bavulum (00)');
    // Ekran okuyucu kalıbı okumaz, sekmenin adı "Bavulum".
    expect(e.getByTestId('profil-sekme-cantam').props.accessibilityLabel).toBe('Bavulum');

    mockEsyaDurumu = 'dolu';
    e.rerender(
      <QueryClientProvider client={istemci!}>
        <ProfilV12 kisi="ece" />
      </QueryClientProvider>,
    );
    expect(e.getByText('Bavulum (3)')).not.toHaveStyle({ position: 'absolute' });
    expect(e.queryByTestId('profil-sekme-kalip-cantam', { includeHiddenElements: true })).toBeNull();
  });

  it('KK3: eşya listesi okunamazsa sayısız "Bavulum" kalıpsız kalır', async () => {
    mockEsyaDurumu = 'hata';
    const e = ciz(kendi);
    await waitFor(() => expect(e.getByText('Ece Özçınar')).toBeTruthy());
    expect(e.getByText('Bavulum')).not.toHaveStyle({ position: 'absolute' });
    expect(e.queryByTestId('profil-sekme-kalip-cantam', { includeHiddenElements: true })).toBeNull();
  });

  it('KK4: görünürlük hapında "Değiştirmek için dokun" ipucu', async () => {
    const e = ciz(kendi);
    await waitFor(() => expect(e.getByTestId('profil-gizlilik')).toBeTruthy());
    expect(e.getByTestId('profil-gizlilik').props.accessibilityHint).toBe('Değiştirmek için dokun');
  });
});

describe('#869 KK3 Geziler sekmesi', () => {
  it('"Gezilerin" Özet\'te yok; satırlar Geziler sekmesinde', async () => {
    const e = ciz(kendi);
    await waitFor(() => expect(e.getByTestId('profil-ozet')).toBeTruthy());
    expect(e.queryByText('Gezilerin')).toBeNull();
    expect(e.queryByTestId('gezi-g1')).toBeNull();
    await act(async () => {
      fireEvent.press(e.getByTestId('profil-sekme-geziler'));
    });
    expect(e.getByTestId('gezi-g1')).toBeTruthy();
    expect(e.getByTestId('gezi-g2')).toBeTruthy();
  });
});

describe('#869 KK6 Eşya listem profil sekmesinde', () => {
  it('"Eşya listeme git" (ve eski /esya-listem) profili Çantam sekmesiyle açar; açık profil de Çantam\'a geçer, seçim hatırlanır', async () => {
    const { router } = jest.requireMock<{ router: Record<'navigate' | 'replace', jest.Mock> }>('expo-router');
    const e = ciz(kendi);
    await waitFor(() => expect(e.getByTestId('profil-ozet')).toBeTruthy());
    await act(async () => {
      cantamaGit('ece');
    });
    expect(router.navigate).toHaveBeenLastCalledWith('/(tabs)/profil');
    expect(e.getByTestId('profil-sekme-cantam').props.accessibilityState).toEqual({ selected: true });
    expect(e.getByText('esya-listem')).toBeTruthy();
    await waitFor(async () => expect(await AsyncStorage.getItem(profilSekmeAnahtari('ece'))).toBe('cantam'));
    await act(async () => {
      cantamaGit('ece', { yerine: true });
    });
    expect(router.replace).toHaveBeenLastCalledWith('/(tabs)/profil');
  });

  it('başka kullanıcının seçimi açık profili değiştirmez', async () => {
    const e = ciz(kendi);
    await waitFor(() => expect(e.getByTestId('profil-ozet')).toBeTruthy());
    await act(async () => {
      cantamaGit('baskasi');
    });
    expect(e.getByTestId('profil-sekme-ozet').props.accessibilityState).toEqual({ selected: true });
  });
});

describe('#898 KK1 çantadan itilen profil', () => {
  it('itilen ekran Çantam ile açılır; alttaki açık profilin sekmesi ve son sekme kaydı değişmez', async () => {
    const { router } = jest.requireMock<{ router: Record<'push', jest.Mock> }>('expo-router');
    const alttaki = ciz(kendi);
    await waitFor(() => expect(alttaki.getByTestId('profil-ozet')).toBeTruthy());
    await act(async () => {
      cantamaGit('ece', { it: true });
    });
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/kisi/[id]', params: { id: 'ece', sekme: 'cantam' } });
    expect(alttaki.getByTestId('profil-sekme-ozet').props.accessibilityState).toEqual({ selected: true });
    expect(await AsyncStorage.getItem(profilSekmeAnahtari('ece'))).toBeNull();
    // İtilen ekran (`/kisi/[id]?sekme=cantam`).
    const itilen = render(
      <QueryClientProvider client={istemci!}>
        <ProfilV12 kisi="ece" ilkSekme="cantam" />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(itilen.getByTestId('profil-sekme-cantam').props.accessibilityState).toEqual({ selected: true }));
    expect(itilen.getByText('esya-listem')).toBeTruthy();
    expect(alttaki.getByTestId('profil-sekme-ozet').props.accessibilityState).toEqual({ selected: true });
  });
});

describe('#934 KK1 itilen profilde sekme değiştirmek kaydı değiştirmez', () => {
  it("itilen profilde Geziler'e geçilir; geri dönünce alttaki Profil sekmesi önceki sekmesinde (Özet) açılır", async () => {
    const alttaki = ciz(kendi);
    await waitFor(() => expect(alttaki.getByTestId('profil-ozet')).toBeTruthy());
    const itilen = render(
      <QueryClientProvider client={istemci!}>
        <ProfilV12 kisi="ece" ilkSekme="cantam" />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(itilen.getByTestId('profil-sekme-cantam').props.accessibilityState).toEqual({ selected: true }));
    await act(async () => {
      fireEvent.press(itilen.getByTestId('profil-sekme-geziler'));
    });
    expect(itilen.getByTestId('profil-sekme-geziler').props.accessibilityState).toEqual({ selected: true });
    expect(alttaki.getByTestId('profil-sekme-ozet').props.accessibilityState).toEqual({ selected: true });
    expect(await AsyncStorage.getItem(profilSekmeAnahtari('ece'))).toBeNull();
    // Geri: itilen kapanır; Profil sekmesi yeniden açılınca kayıttan (yoksa Özet) gelir.
    itilen.unmount();
    alttaki.unmount();
    const yeniden = ciz(kendi);
    await waitFor(() => expect(yeniden.getByTestId('profil-sekme-ozet').props.accessibilityState).toEqual({ selected: true }));
  });

  it('alttaki Profil sekmesinde seçim hâlâ kaydedilir', async () => {
    const e = ciz(kendi);
    await waitFor(() => expect(e.getByTestId('profil-ozet')).toBeTruthy());
    await act(async () => {
      fireEvent.press(e.getByTestId('profil-sekme-geziler'));
    });
    await waitFor(async () => expect(await AsyncStorage.getItem(profilSekmeAnahtari('ece'))).toBe('geziler'));
  });
});
