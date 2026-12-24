// #199 KK1 · KK3 · KK4: önerilen gezi ekranı üç yayınlı geziyle (gerçek yapı: iki gezi repo JSON'undan — eskisehirde-uc-gun,
// odunpazarindan-sazovaya-uc-gun, 7/6/7 durak; eskisehir-iki-gun DB'deki biçimiyle 6/5 durak, place_id'siz) iki sekmede açılır.
// Supabase sahte; `geziler` sorgusu PostgREST gibi davranır: şema #192 sonrası haliyle (gezi_rota_onbellek iki tabloya anahtarlı)
// ipuçsuz `gezi_duraklari(…)` gömmesi PGRST201 döner — 14 Ekim akşamı telefonda olan buydu.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import fs from 'fs';
import path from 'path';
import { AccessibilityInfo, Linking, ScrollView, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { router } from 'expo-router';

import { t } from '@/i18n';
import * as erisimOdagiModulu from '@/lib/erisimOdagi';
import type { GeziDetay } from '@/lib/tipler';

import GeziEkrani, { ErrorBoundary } from '@/app/gezi/[slug]';
import { MekanPaneli } from '@/components/mekan/MekanPaneli';
import { InceEkle } from '@/components/ortak/YerSatiri';
import { Foto } from '@/components/ui/Foto';

type Satir = Record<string, unknown>;
const mockDurum = {
  slug: '',
  /** #809 KK+2: `link=1` linkten açılış (`hazirGeziHedefi`). */
  parametreler: {} as Record<string, string>,
  geziler: {} as Record<string, GeziDetay>,
  /** #192 sonrası prod şeması: ipuçsuz gezi_gunleri → gezi_duraklari gömmesi belirsiz. */
  belirsizSema: true,
  /** Sonraki N gezi sorgusu ağ hatası döner. */
  hataVer: 0,
  /** #809 KK+3: gezi sorgusu hiç dönmez (yavaş ağ). */
  askida: false,
  secimler: [] as string[],
  olaylar: [] as Satir[],
  haritaPatlasin: false,
  yaziPatlasin: false,
  haritaCizgileri: 0,
  /** Haritaya giden pinlerin etiketleri (durak numarası). */
  haritaPinleri: [] as string[],
  /** #408: haritaya giden pinler (renk, opaklık) ve çizgi renkleri. */
  haritaPinDetay: [] as { etiket?: string; renk: string; opaklik?: number }[],
  haritaCizgiRenkleri: [] as string[],
  /** #408 KK2: places-light durak fotoğrafı döner (Google). */
  fotolu: false,
  cevrimdisi: false,
  /** #1550: Edge Function çağrıları (ad + `input`); places-autocomplete = adla Google kimlik çözümü. */
  cagrilar: [] as { ad: string; input?: string }[],
};

const mockGezinme = { getState: jest.fn((): unknown => undefined), dispatch: jest.fn() };
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({
  // #809 KK+2: hazır gezi ekranı yığını okur ("Hazır gezilere bak").
  useNavigation: () => mockGezinme,
  useRoute: () => ({ key: 'gezi', name: 'gezi/[slug]' }),
  router: { back: jest.fn(), push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => false) },
  useLocalSearchParams: () => ({ slug: mockDurum.slug, ...mockDurum.parametreler }),
}));
jest.mock('@/lib/baglanti', () => ({
  ...jest.requireActual<object>('@/lib/baglanti'),
  useCevrimdisi: () => mockDurum.cevrimdisi,
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
// Harita yerel modül ister; yerine koordinatları denetleyen basit bileşen (KK2: NaN koordinat haritaya gitmez).
jest.mock('@/components/harita/Harita', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const R = jest.requireActual<typeof import('react')>('react');
  return {
    Harita: (p: { pinler?: { konum: { lat: number; lng: number }; etiket?: string; renk: string; opaklik?: number }[]; cizgiler?: { noktalar: { lat: number; lng: number }[]; renk: string }[] }) => {
      if (mockDurum.haritaPatlasin) throw new Error('harita bozuk');
      for (const k of [...(p.pinler ?? []).map((x) => x.konum), ...(p.cizgiler ?? []).flatMap((c) => c.noktalar)]) {
        if (!Number.isFinite(k.lat) || !Number.isFinite(k.lng)) throw new Error('NaN koordinat');
      }
      mockDurum.haritaCizgileri = p.cizgiler?.length ?? 0;
      mockDurum.haritaPinleri = (p.pinler ?? []).map((x) => x.etiket ?? '');
      mockDurum.haritaPinDetay = (p.pinler ?? []).map((x) => ({ etiket: x.etiket, renk: x.renk, opaklik: x.opaklik }));
      mockDurum.haritaCizgiRenkleri = (p.cizgiler ?? []).map((c) => c.renk);
      return R.createElement(View, { testID: 'harita' });
    },
  };
});
jest.mock('@/components/icerik/MdYazi', () => {
  const R = jest.requireActual<typeof import('react')>('react');
  const { MdYazi: Gercek } = jest.requireActual<{ MdYazi: (p: object) => null }>('@/components/icerik/MdYazi');
  return {
    MdYazi: (p: object) => {
      if (mockDurum.yaziPatlasin) throw new Error('yazı bozuk');
      return R.createElement(Gercek, p);
    },
  };
});
jest.mock('@/lib/supabase', () => {
  const sorgu = (tablo: string) => {
    let secim = '';
    const filtre: Record<string, unknown> = {};
    let tek = false;
    let kati = false;
    let yazma: Satir | null = null;
    const z: Record<string, unknown> = {};
    for (const k of ['order', 'in', 'or', 'gte', 'not', 'limit', 'match', 'delete', 'is', 'neq', 'gt', 'lt']) z[k] = () => z;
    z.select = (s = '') => ((secim = s), z);
    z.insert = (r: Satir) => ((yazma = r), z);
    z.eq = (k: string, v: unknown) => ((filtre[k] = v), z);
    z.single = () => ((tek = true), (kati = true), z);
    z.maybeSingle = () => ((tek = true), z);
    z.then = (coz: (v: unknown) => unknown, red: (e: unknown) => unknown) => {
      const cevap = (v: unknown) => Promise.resolve(v).then(coz, red);
      if (yazma) {
        if (tablo === 'olaylar') mockDurum.olaylar.push(yazma);
        return cevap({ data: null, error: null });
      }
      if (tablo === 'geziler' && tek) {
        mockDurum.secimler.push(secim);
        if (mockDurum.askida) return new Promise(() => {});
        if (mockDurum.hataVer > 0) {
          mockDurum.hataVer--;
          return cevap({ data: null, error: { code: 'PGRST201', message: "Could not embed because more than one relationship was found for 'gezi_gunleri' and 'gezi_duraklari'" } });
        }
        if (mockDurum.belirsizSema && /gezi_duraklari\(/.test(secim)) {
          return cevap({ data: null, error: { code: 'PGRST201', message: "Could not embed because more than one relationship was found for 'gezi_gunleri' and 'gezi_duraklari'" } });
        }
        const g = mockDurum.geziler[filtre.slug as string];
        // `.single()` satır bulamazsa PostgREST PGRST116 döner (bulunmayan ya da yayından kalkmış gezi, #809).
        if (!g && kati) return cevap({ data: null, error: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' } });
        return cevap({ data: g ?? null, error: null });
      }
      return cevap({ data: tek ? null : [], error: null });
    };
    return z;
  };
  return {
    supabase: {
      from: sorgu,
      rpc: async (ad: string) => ({ data: ad === 'gezi_alinma_sayisi' ? 2 : [], error: null }),
      functions: {
        // gezi-rota: sunucu gibi günün bacakları (biri araç, biri yolu boş — KK2); diğer fonksiyonlar (Google) kapalı.
        invoke: async (ad: string, { body }: { body: { gezi_gun_id?: string; ids?: string[]; input?: string } }) => {
          mockDurum.cagrilar.push({ ad, input: body.input });
          // #408 KK2: durak fotoğrafı (Google) — kapağa gerilmez, yalnız 52 px satırda.
          if (ad === 'places-light' && mockDurum.fotolu) {
            return { data: { yerler: (body.ids ?? []).map((id) => ({ place_id: id, ad: id, lat: 39.7, lng: 30.5, primary_type: null, tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: null, foto_uri: `https://foto.test/${id}.jpg`, foto_yazar: 'Biri' })) }, error: null };
          }
          if (ad !== 'gezi-rota') return { data: null, error: new Error('kapalı') };
          const gun = Object.values(mockDurum.geziler)
            .flatMap((g) => g.gezi_gunleri)
            .find((g) => g.id === body.gezi_gun_id);
          const d = gun?.gezi_duraklari ?? [];
          const bacaklar = d.slice(1).map((b, i) => ({
            kimden_durak_id: d[i].id,
            kime_durak_id: b.id,
            mod: i === 2 ? 'DRIVE' : 'WALK',
            polyline: i === 1 ? '' : '_p~iF~ps|U_ulLnnqC',
            saniye: i === 2 ? 3000 : 540,
            metre: 700,
            arac_saniye: i === 2 ? 600 : null,
            arac_metre: null,
            arac_polyline: null,
            fetched_at: new Date().toISOString(),
          }));
          return { data: { bacaklar }, error: null };
        },
      },
    },
  };
});

// ---------------------------------------------------------------- KK1 verisi

const KATEGORILER = ['mosque', 'historical_landmark', 'shopping_mall', 'restaurant', 'art_museum', 'museum', 'park', 'zoo', 'bakery', 'kebab_shop', 'amusement_center', 'tourist_attraction'];
type JsonGezi = { gezi: { baslik: string; yazi_md: string; yazar_ad?: string }; gunler: { baslik: string; duraklar: { place_id: string | null; ad: string; sure_dk: number }[] }[] };

function geziKur(slug: string, j: JsonGezi): GeziDetay {
  let n = 0;
  const gunler = j.gunler.map((g, gi) => ({
    id: `${slug}:G${gi + 1}`,
    gezi_id: slug,
    sira: gi + 1,
    baslik: g.baslik,
    gezi_duraklari: g.duraklar.map((d, di) => {
      n += 1;
      return { id: `${slug}:D${n}`, gezi_gun_id: `${slug}:G${gi + 1}`, sira: di + 1, place_id: d.place_id, ad: d.ad, kategori: KATEGORILER[n % KATEGORILER.length], sure_dk: d.sure_dk, lat: 39.76 + n / 500, lng: 30.5 + di / 400 };
    }),
  }));
  return {
    id: slug,
    sehir_id: 'eskisehir',
    baslik: j.gezi.baslik,
    slug,
    kapak_url: null,
    ozet: 'özet',
    yazi_md: j.gezi.yazi_md,
    yazar_ad: j.gezi.yazar_ad ?? 'Editör',
    gun_sayisi: gunler.length,
    mekan_sayisi: n,
    sira: null,
    created_at: '2026-10-14T17:00:00Z',
    sehirler: { ad: 'Eskişehir', slug: 'eskisehir', kapak_url: null },
    gezi_gunleri: gunler,
  } as unknown as GeziDetay;
}

const dosya = (slug: string) => JSON.parse(fs.readFileSync(path.join(__dirname, '../../../../icerik/geziler', `${slug}.json`), 'utf8')) as JsonGezi;
// eskisehir-iki-gun repoda yok; DB'deki biçimi (#199 tanı: 2 gün 6 + 5 durak, place_id'lerin hepsi boş, alıntılı kısa yazı).
const IKI_GUN: JsonGezi = {
  gezi: { baslik: 'Eskişehir’de iki gün', yazi_md: '## Birinci gün\n\nOdunpazarı sokakları.\n\n> Porsuk kıyısında akşam.\n\n## İkinci gün\n\nSazova.' },
  gunler: [
    { baslik: 'Odunpazarı', duraklar: ['Kurşunlu', 'Odunpazarı Evleri', 'Atlıhan', 'Kahve', 'OMM', 'Seyir terası'].map((ad) => ({ place_id: null, ad, sure_dk: 45 })) },
    { baslik: 'Porsuk', duraklar: ['Sazova', 'Masal Şatosu', 'Lokanta', 'Kent Park', 'Köprü'].map((ad) => ({ place_id: null, ad, sure_dk: 60 })) },
  ],
};
const GEZILER: Record<string, JsonGezi> = {
  'odunpazarindan-sazovaya-uc-gun': dosya('odunpazarindan-sazovaya-uc-gun'),
  'eskisehirde-uc-gun': dosya('eskisehirde-uc-gun'),
  'eskisehir-iki-gun': IKI_GUN,
};

const istemciler: QueryClient[] = [];
afterEach(() => istemciler.splice(0).forEach((qc) => qc.clear()));

function ac(slug: string, retry: number | false = false) {
  mockDurum.slug = slug;
  // `useGezi` kendi yeniden deneme kuralını taşır; testte bekleme olmasın.
  const qc = new QueryClient({ defaultOptions: { queries: { retry, retryDelay: 0, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  istemciler.push(qc);
  return render(
    <QueryClientProvider client={qc}>
      <GeziEkrani />
    </QueryClientProvider>,
  );
}
const bekle = () => act(async () => new Promise((r) => setTimeout(r, 30)));

describe('#199 önerilen gezi ekranı', () => {
  let konsol: ReturnType<typeof jest.spyOn>;
  beforeEach(() => {
    mockDurum.geziler = Object.fromEntries(Object.entries(GEZILER).map(([slug, j]) => [slug, geziKur(slug, j)]));
    mockDurum.belirsizSema = true;
    mockDurum.hataVer = 0;
    mockDurum.secimler = [];
    mockDurum.olaylar = [];
    mockDurum.haritaPatlasin = false;
    mockDurum.yaziPatlasin = false;
    mockDurum.cevrimdisi = false;
    mockDurum.fotolu = false;
    mockDurum.parametreler = {};
    mockDurum.askida = false;
    mockGezinme.getState.mockReset().mockReturnValue(undefined);
    mockGezinme.dispatch.mockReset();
    jest.mocked(router.replace).mockClear();
    jest.mocked(router.back).mockClear();
    // Hata sınırı testlerinde React'in beklenen hata günlüğü.
    konsol = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => konsol.mockRestore());

  for (const slug of Object.keys(GEZILER)) {
    it(`KK1/KK4: ${slug} — Plan (bütün günler, gün düğmeleri) ve Yazı açılır, görüntülenme yazılır`, async () => {
      const g = mockDurum.geziler[slug];
      ac(slug);
      expect(await screen.findByText(g.baslik)).toBeTruthy();
      // #408: bütün günlerin durakları alt alta; harita üstte; gerçek yol gelir (gezi-rota), bozuk / boş yollu bacak kuş uçuşunda.
      for (const gun of g.gezi_gunleri) expect(screen.getAllByText(gun.gezi_duraklari[gun.gezi_duraklari.length - 1].ad).length).toBeGreaterThan(0);
      expect(screen.getByTestId('harita')).toBeTruthy();
      await waitFor(() => expect(screen.getAllByText(/dk araçla/).length).toBeGreaterThan(0));
      for (const gun of g.gezi_gunleri.slice(1)) {
        // Gün düğmesi haritada o günü öne çıkarır: numaralı pinler ve rotası o günün.
        fireEvent.press(screen.getByRole('tab', { name: `${gun.sira}. gün` }));
        await waitFor(() => expect(mockDurum.haritaPinleri.filter(Boolean)).toHaveLength(gun.gezi_duraklari.length));
        expect(mockDurum.haritaCizgileri).toBe(gun.gezi_duraklari.length - 1);
      }
      fireEvent.press(screen.getByText('Yazı'));
      await bekle();
      expect(screen.getAllByText(/dk okuma/).length).toBeGreaterThan(0);
      expect(screen.queryByTestId(/^bolum-hata/)).toBeNull();
      // #291 KK5 (Ekran 17): yazar logosu 18×11, kesik çizgi. #325 KK4: süs, etiketsiz; yazar satırında aranır.
      const logo = within(screen.getByTestId('gezi-yazar-satiri')).UNSAFE_getByType(Svg);
      expect([logo?.props.width, logo?.props.height]).toEqual([18, 10.8]);
      expect(logo?.findByType(Path).props.strokeDasharray).toBe('7 4.5');
      expect(mockDurum.olaylar).toEqual([expect.objectContaining({ tur: 'gezi_goruntulendi', hedef_id: g.id })]);
    });
  }

  it('kök neden: #192 şemasında gezi sorgusu durakları AÇIK ilişkiyle gömer (ipuçsuz gömme PGRST201)', async () => {
    ac('odunpazarindan-sazovaya-uc-gun');
    expect(await screen.findByText(mockDurum.geziler['odunpazarindan-sazovaya-uc-gun'].baslik)).toBeTruthy();
    expect(mockDurum.secimler[0]).toContain('gezi_duraklari!gezi_duraklari_gezi_gun_id_fkey(');
    expect(mockDurum.secimler[0]).not.toMatch(/gezi_duraklari\(/);
  });

  it('#809 KK+4: gezi yüklenemezse ham kod yerine "Bağlanamadık" (AgHatasi); sebep hata raporunda; "Tekrar dene" sayfayı açar', async () => {
    // İlk deneme ve 3 yeniden deneme düşer (`useGezi` ağ / sunucu hatasında yeniden dener).
    mockDurum.hataVer = 4;
    ac('eskisehirde-uc-gun');
    expect(await screen.findByText(t('paylasim.agBaslik'))).toBeTruthy();
    expect(screen.getByText(t('paylasim.agMetin'))).toBeTruthy();
    expect(screen.queryByText(/PGRST201/)).toBeNull();
    expect(screen.queryByText(t('gezi.hata'))).toBeNull();
    expect(konsol).toHaveBeenCalledWith('gezi-yukle', expect.objectContaining({ code: 'PGRST201' }));
    fireEvent.press(screen.getByText(t('paylasim.tekrarDene')));
    expect(await screen.findByText(mockDurum.geziler['eskisehirde-uc-gun'].baslik)).toBeTruthy();
  });

  it('#809 KK2 · KK+1: linkten açılan kapalı gezi "Bu link açılmıyor", doğru sebeple; hata kodu ve "Tekrar dene" yok', async () => {
    mockDurum.parametreler = { link: '1', paylasim: '1' };
    ac('yayindan-kalkmis-gezi');
    expect(await screen.findByText(t('paylasim.gecersizBaslik'))).toBeTruthy();
    expect(screen.getByText('Gezi yayından kaldırılmış ya da link hatalı olabilir.')).toBeTruthy();
    expect(screen.queryByText(t('paylasim.gecersizMetin'))).toBeNull();
    expect(screen.queryByText(t('genel.tekrarDene'))).toBeNull();
    expect(screen.queryByText(/PGRST116/)).toBeNull();
    fireEvent.press(screen.getByText(t('paylasim.hazirGeziler')));
    expect(router.replace).toHaveBeenCalledWith('/geziler');
    expect(mockGezinme.dispatch).not.toHaveBeenCalled();
  });

  it('#809 KK+2: uygulama içinden açılan kapalı gezi "Bu gezi açılmıyor"; yığında `geziler` varsa ona geri döner, ikincisi açılmaz', async () => {
    mockGezinme.getState.mockReturnValue({
      key: 'kok',
      routes: [
        { key: 'sekmeler', name: '(tabs)' },
        { key: 'liste', name: 'geziler' },
        { key: 'ara', name: 'ara' },
        { key: 'gezi', name: 'gezi/[slug]' },
      ],
    });
    ac('yayindan-kalkmis-gezi');
    expect(await screen.findByText('Bu gezi açılmıyor')).toBeTruthy();
    expect(screen.getByText(t('hazirGezi.kapaliMetin'))).toBeTruthy();
    expect(screen.queryByText(t('paylasim.gecersizBaslik'))).toBeNull();
    fireEvent.press(screen.getByText(t('paylasim.hazirGeziler')));
    expect(mockGezinme.dispatch).toHaveBeenCalledWith({ type: 'POP', payload: { count: 2 }, source: 'gezi', target: 'kok' });
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('#809 KK+2: uygulama içinden açılan kapalı gezi, yığında `geziler` yoksa listeyi bu ekranın yerine açar', async () => {
    mockGezinme.getState.mockReturnValue({ key: 'kok', routes: [{ key: 'sekmeler', name: '(tabs)' }, { key: 'gezi', name: 'gezi/[slug]' }] });
    ac('yayindan-kalkmis-gezi');
    fireEvent.press(await screen.findByText(t('paylasim.hazirGeziler')));
    expect(router.replace).toHaveBeenCalledWith('/geziler');
    expect(mockGezinme.dispatch).not.toHaveBeenCalled();
  });

  it('#809 KK2: kayıt yoksa yeniden denenmez (tek istek)', async () => {
    ac('yayindan-kalkmis-gezi', 3);
    expect(await screen.findByText('Bu gezi açılmıyor')).toBeTruthy();
    await bekle();
    expect(mockDurum.secimler).toHaveLength(1);
  });

  it('#809 KK2: ağ / sunucu hatası yeniden denenir (`useGezi` kuralı); ikinci denemede sayfa açılır', async () => {
    mockDurum.hataVer = 1;
    ac('eskisehirde-uc-gun', 3);
    expect(await screen.findByText(mockDurum.geziler['eskisehirde-uc-gun'].baslik)).toBeTruthy();
    expect(mockDurum.secimler).toHaveLength(2);
    expect(screen.queryByText(t('paylasim.agBaslik'))).toBeNull();
  });

  it('#809 KK+3: 8 sn\'den uzun yüklenirse spinner\'ın altında web katmanındaki "Biraz uzun sürüyor" notu (aynı metin)', () => {
    jest.useFakeTimers();
    try {
      mockDurum.askida = true;
      ac('eskisehirde-uc-gun');
      const uzun = t('davet.webAcilis.uzun');
      act(() => jest.advanceTimersByTime(7900));
      expect(screen.queryByText(uzun)).toBeNull();
      const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
      act(() => jest.advanceTimersByTime(200));
      const not = screen.getByText(uzun);
      expect(duyur).toHaveBeenCalledWith(uzun);
      duyur.mockRestore();
      expect(uzun).toMatch(/^Biraz uzun sürüyor/);
      // Kanvas 3e-B: Buz zemin, 16 px köşe, 14×16 iç boşluk, 14/700 Lacivert.
      const kutu = StyleSheet.flatten(not.parent?.parent?.props.style);
      expect(kutu).toMatchObject({ backgroundColor: '#eef2ff', borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, maxWidth: 326 });
      expect(StyleSheet.flatten(not.props.style)).toMatchObject({ fontSize: 14, color: '#0e1430' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('#809 KK+4: hata sınırındaki "Geri" yığın boşken (web\'de doğrudan açılış) ana sayfaya gider; yığın varsa geri döner', () => {
    render(<ErrorBoundary error={new Error('çöktü')} retry={async () => {}} />);
    fireEvent.press(screen.getByText(t('genel.geri')));
    expect(router.replace).toHaveBeenCalledWith('/(tabs)');
    expect(router.back).not.toHaveBeenCalled();
    jest.mocked(router.canGoBack).mockReturnValueOnce(true);
    fireEvent.press(screen.getByText(t('genel.geri')));
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('KK3: harita hata verirse yalnız harita bölümü kart olur; başlık, geri, gün düğmeleri ve duraklar çalışır', async () => {
    mockDurum.haritaPatlasin = true;
    const g = mockDurum.geziler['odunpazarindan-sazovaya-uc-gun'];
    ac(g.slug);
    expect(await screen.findByTestId('bolum-hata:gezi-harita')).toBeTruthy();
    expect(screen.getByText('harita bozuk')).toBeTruthy();
    expect(screen.getByText(g.baslik)).toBeTruthy();
    // #351 KK4: kapak başlığı en çok 2 satır, taşan kısım "…" ile biter.
    expect(screen.getByText(g.baslik).props.numberOfLines).toBe(2);
    expect(screen.getByText(g.baslik).props.ellipsizeMode).toBe('tail');
    expect(screen.getByText(g.gezi_gunleri[0].gezi_duraklari[6].ad)).toBeTruthy();
    expect(screen.getByText('Seyahatime al')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Geri' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: '2. gün' })).toBeTruthy();
    // Harita düzelince "Tekrar dene" (#403) bölümü geri getirir.
    mockDurum.haritaPatlasin = false;
    fireEvent.press(within(screen.getByTestId('bolum-hata:gezi-harita')).getByText(t('genel.tekrarDene')));
    expect(await screen.findByTestId('harita')).toBeTruthy();
  });

  it('KK3: gezi yazısı hata verirse yalnız yazı bölümü kart olur; Plan sekmesi çalışır', async () => {
    mockDurum.yaziPatlasin = true;
    const g = mockDurum.geziler['eskisehirde-uc-gun'];
    ac(g.slug);
    await screen.findByText(g.baslik);
    fireEvent.press(screen.getByText('Yazı'));
    expect(await screen.findByTestId('bolum-hata:gezi-yazi')).toBeTruthy();
    expect(screen.getByText(g.baslik)).toBeTruthy();
    fireEvent.press(screen.getByText('Plan'));
    expect(await screen.findByText(g.gezi_gunleri[0].gezi_duraklari[0].ad)).toBeTruthy();
    expect(screen.queryByTestId('bolum-hata:gezi-plan')).toBeNull();
  });

  it('KK2: konumu bozuk durak haritaya girmez, sayfa açılır', async () => {
    const g = mockDurum.geziler['eskisehir-iki-gun'];
    g.gezi_gunleri[0].gezi_duraklari[2] = { ...g.gezi_gunleri[0].gezi_duraklari[2], lat: Number.NaN };
    ac(g.slug);
    expect(await screen.findByText(g.gezi_gunleri[0].gezi_duraklari[2].ad)).toBeTruthy();
    expect(screen.getByTestId('harita')).toBeTruthy();
    expect(screen.queryByTestId(/^bolum-hata/)).toBeNull();
  });
  it('#205 Parça 1 KK2: konumu boşalmış durak (lat/lng null) haritaya girmez, listede numarasıyla kalır; yol tarifi adla açılır', async () => {
    const g = geziKur('konumsuz-gezi', {
      gezi: { baslik: 'Konumsuz gezi', yazi_md: 'Kaleye çık.' },
      gunler: [
        {
          baslik: 'Gün',
          duraklar: [
            { place_id: 'ChIJkaleTest01', ad: 'Kale', sure_dk: 45 },
            { place_id: 'ChIJcarsiTest01', ad: 'Çarşı', sure_dk: 30 },
            { place_id: 'ChIJparkTest001', ad: 'Park', sure_dk: 30 },
          ],
        },
      ],
    });
    const d = g.gezi_gunleri[0].gezi_duraklari;
    d[1] = { ...d[1], lat: null, lng: null };
    mockDurum.geziler = { 'konumsuz-gezi': g };
    const ac2 = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    ac('konumsuz-gezi');
    expect(await screen.findByText('Çarşı')).toBeTruthy();
    await bekle();
    // Harita açılır; konumsuz 2. durağın pini ve iki yanındaki bacağın çizgisi yok, öbür duraklar numaralarını korur.
    expect(screen.getByTestId('harita')).toBeTruthy();
    expect(mockDurum.haritaPinleri).toEqual(['1', '3']);
    expect(mockDurum.haritaCizgileri).toBe(0);
    expect(screen.getByText('Kale')).toBeTruthy();
    expect(screen.getByText('Park')).toBeTruthy();
    expect(screen.queryByTestId(/^bolum-hata/)).toBeNull();
    // Durağa dokununca panel açılır; yol tarifi koordinat yerine adla (place_id ayrıca) gider, "null,null" olmaz.
    fireEvent.press(screen.getByText('Çarşı'));
    await bekle();
    const panelKok = screen.UNSAFE_getByType(MekanPaneli).findAll((n) => typeof (n.props as { onLayout?: unknown }).onLayout === 'function')[0];
    act(() => (panelKok.props as { onLayout: (e: unknown) => void }).onLayout({ nativeEvent: { layout: { width: 400, height: 800 } } }));
    fireEvent.press(screen.getByText('Yol tarifi'));
    expect(ac2).toHaveBeenCalledWith(expect.stringContaining(`destination=${encodeURIComponent('Çarşı')}&destination_place_id=ChIJcarsiTest01`));
    expect(String(ac2.mock.calls[0][0])).not.toContain('null');
    ac2.mockRestore();
  });
  it('#205 Parça 1: konumsuz uçlu bacak "Yol süresi bilinmiyor" (kanvas 24b-A); gerçek yollu bacak süresiyle', async () => {
    const duraklar = [
      { place_id: 'ChIJkaleTest01', ad: 'Kale', sure_dk: 45 },
      { place_id: 'ChIJcarsiTest01', ad: 'Çarşı', sure_dk: 30 },
      { place_id: 'ChIJparkTest001', ad: 'Park', sure_dk: 30 },
      { place_id: 'ChIJkopruTest01', ad: 'Köprü', sure_dk: 20 },
    ];
    const g = geziKur('yarim-konumsuz', { gezi: { baslik: 'Yarım konumsuz', yazi_md: 'x' }, gunler: [{ baslik: 'Gün', duraklar }] });
    const d = g.gezi_gunleri[0].gezi_duraklari;
    // 3. durağın konumu boşaldı; sahte gezi-rota önbellekte o bacakların eski yolunu yine döndürür (kullanılmamalı).
    d[2] = { ...d[2], lat: null, lng: null };
    const h = geziKur('hep-konumsuz', { gezi: { baslik: 'Hep konumsuz', yazi_md: 'x' }, gunler: [{ baslik: 'Gün', duraklar: duraklar.slice(0, 3) }] });
    h.gezi_gunleri[0].gezi_duraklari = h.gezi_gunleri[0].gezi_duraklari.map((x) => ({ ...x, lat: null, lng: null }));
    mockDurum.geziler = { 'yarim-konumsuz': g, 'hep-konumsuz': h };

    const r1 = ac('yarim-konumsuz');
    expect(await screen.findByText('Köprü')).toBeTruthy();
    await bekle();
    // 1→2 gerçek yol (9 dk · 700 m); 2→3 ve 3→4 bilinmiyor: "1 dk yürüyüş" yok, süre ve mesafeye eklenmez.
    expect(screen.getAllByText('Yol süresi bilinmiyor')).toHaveLength(2);
    expect(screen.getAllByTestId('gezi-bacak-bilinmiyor')).toHaveLength(2);
    expect(screen.getByText('9 dk yürüyüş')).toBeTruthy();
    expect(screen.queryByText(/^1 dk /)).toBeNull();
    expect(screen.queryByText(/dk araç/)).toBeNull();
    // #408 (kanvas v6): gün özeti satırı yok.
    expect(screen.queryByText(/700 m yürüyüş/)).toBeNull();
    r1.unmount();

    ac('hep-konumsuz');
    expect(await screen.findByText('Park')).toBeTruthy();
    await bekle();
    expect(screen.getAllByText('Yol süresi bilinmiyor')).toHaveLength(2);
    // Bütün duraklar konumsuz: yürüyüş süresi hiç yok.
    expect(screen.queryByText(/yürüyüş/)).toBeNull();
  });
  it('#388 KK5: çevrimdışıyken Gezi yazısındaki mekan kartı ve mekan panelindeki ekleme düğmesi pasif, ipucu var', async () => {
    const g = geziKur('cevrimdisi-gezi', {
      gezi: { baslik: 'Çevrimdışı gezi', yazi_md: 'Kaleye çık.\n\n::mekan[ChIJkaleTest01]' },
      gunler: [{ baslik: 'Gün', duraklar: [{ place_id: 'ChIJkaleTest01', ad: 'Kale', sure_dk: 45 }, { place_id: null, ad: 'Çarşı', sure_dk: 30 }] }],
    });
    mockDurum.geziler = { 'cevrimdisi-gezi': g };
    mockDurum.cevrimdisi = true;
    ac('cevrimdisi-gezi');
    expect(await screen.findByText('Çevrimdışı gezi')).toBeTruthy();
    fireEvent.press(screen.getByText('Yazı'));
    await bekle();
    const ipucu = 'Bağlantı yok; bağlanınca eklenebilir.';
    const kartDugmesi = screen.getAllByHintText(ipucu).find((d) => d.props.accessibilityLabel === 'Listeye ekle');
    expect(kartDugmesi?.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    // Karta dokununca mekan paneli açılır; ana eylemi de pasif ve ipuçlu.
    const once = screen.getAllByHintText(ipucu).length;
    fireEvent.press(screen.getAllByText('Kale').at(-1)!);
    await bekle();
    // Panel gövdesi yerleşim ölçülünce çizilir (MekanPaneli onLayout).
    const panelKok = screen.UNSAFE_getByType(MekanPaneli).findAll((n) => typeof (n.props as { onLayout?: unknown }).onLayout === 'function')[0];
    act(() => (panelKok.props as { onLayout: (e: unknown) => void }).onLayout({ nativeEvent: { layout: { width: 400, height: 800 } } }));
    expect(screen.getByText('Yol tarifi')).toBeTruthy();
    const sonra = screen.getAllByHintText(ipucu);
    expect(sonra.length).toBe(once + 1);
    // #681 KK3: Yazı satırı da ipucunu taşır ama dokununca paneli açar (pasif değil); düğmeler pasif.
    expect(sonra.filter((d) => d.props.testID !== 'gezi-yazi-mekan').every((d) => d.props.accessibilityState?.disabled === true)).toBe(true);
    // #403 (#399 KK-ek1): nedeni panelin içinde de görünür: düğmelerin altında tek satır.
    expect(within(screen.UNSAFE_getByType(MekanPaneli)).getByText(ipucu)).toBeTruthy();
  });
  it('#1550 KK3: kimliksiz (yalnız OSM konumlu) durak Plan\'da OSM konumuyla satır ve pin olur; Yazı\'da boş kart yok, çökme yok', async () => {
    // Yüklemenin yazdığı biçim: place_id null, lat/lng OSM'den. Yazıda eski (kaldırılmış) kimliğin kartı kalmış olabilir.
    const g = geziKur('kimliksiz-gezi', {
      gezi: { baslik: 'Kimliksiz gezi', yazi_md: 'Kaleye çık, sonra göle in.\n\n::mekan[ChIJkaleTest01]\n\nGöl kıyısı.\n\n::mekan[ChIJeskiYanlis01]\n\n[Göl](mekan:ChIJeskiYanlis01) akşamüstü.' },
      gunler: [
        {
          baslik: 'Gün',
          duraklar: [
            { place_id: 'ChIJkaleTest01', ad: 'Kale', sure_dk: 45 },
            { place_id: null, ad: 'Yedigöller', sure_dk: 90 },
            { place_id: 'ChIJparkTest001', ad: 'Park', sure_dk: 30 },
            // OSM'siz eski kimliksiz durak (#106 yolu): adla çözüm sürer.
            { place_id: null, ad: 'Çarşı', sure_dk: 30 },
          ],
        },
      ],
    });
    const kimliksiz = { ...g.gezi_gunleri[0].gezi_duraklari[1], osm_id: 'way/155001' };
    g.gezi_gunleri[0].gezi_duraklari[1] = kimliksiz;
    mockDurum.geziler = { 'kimliksiz-gezi': g };
    mockDurum.cagrilar = [];
    ac('kimliksiz-gezi');
    expect(await screen.findByText('Yedigöller')).toBeTruthy();
    await bekle();
    // Plan: satır DB'deki ad ve "tür · süre" ile; harita pini OSM konumundan, numarası sırasıyla.
    expect(screen.getByLabelText(new RegExp(`^Yedigöller, .+ · 1 sa 30 dk$`))).toBeTruthy();
    expect(Number.isFinite(kimliksiz.lat) && Number.isFinite(kimliksiz.lng)).toBe(true);
    expect(mockDurum.haritaPinleri).toEqual(['1', '2', '3', '4']);
    expect(screen.queryByTestId(/^bolum-hata/)).toBeNull();
    // Kimliği bilerek kaldırılmış OSM'li durak adla Google'da aranmaz (yanlış kimlik geri gelmesin); OSM'siz olan aranır.
    const arananlar = mockDurum.cagrilar.filter((c) => c.ad === 'places-autocomplete').map((c) => c.input ?? '');
    expect(arananlar.some((x) => x.includes('Yedigöller'))).toBe(false);
    expect(arananlar.some((x) => x.startsWith('Çarşı'))).toBe(true);
    // Yazı: yalnız kimliği olan mekanın satırı; eski kimliğin kartı boş çizilmez, bağlantısı düz metin kalır.
    fireEvent.press(screen.getByText('Yazı'));
    await bekle();
    expect(screen.getAllByTestId('gezi-yazi-mekan')).toHaveLength(1);
    expect(within(screen.getByTestId('gezi-yazi-mekan')).getByText('Kale')).toBeTruthy();
    expect(screen.getByText(/Göl kıyısı/)).toBeTruthy();
    expect(screen.queryByTestId(/^bolum-hata/)).toBeNull();
  });
});

// #403 KK1 · KK2 · KK4: yayında (`__DEV__ = false`) hazır gezinin yükleme hatası ve rota hata sınırı `Error.message`'ı
// göstermez; sebep hata raporunda (Sentry; testte `console.error`). KK3: hata iki platformda da duyurulur.
describe('#403 hazır gezi: ham hata metni yalnız Sentry\'de ve __DEV__\'de', () => {
  const g = globalThis as unknown as { __DEV__: boolean };
  let konsol: ReturnType<typeof jest.spyOn>;
  let duyur: jest.SpiedFunction<typeof AccessibilityInfo.announceForAccessibility>;
  beforeEach(() => {
    mockDurum.geziler = Object.fromEntries(Object.entries(GEZILER).map(([slug, j]) => [slug, geziKur(slug, j)]));
    mockDurum.belirsizSema = true;
    mockDurum.hataVer = 0;
    mockDurum.cevrimdisi = false;
    mockDurum.parametreler = {};
    mockDurum.askida = false;
    konsol = jest.spyOn(console, 'error').mockImplementation(() => {});
    duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    duyur.mockClear();
    g.__DEV__ = false;
  });
  afterEach(() => {
    g.__DEV__ = true;
    konsol.mockRestore();
    duyur.mockRestore();
  });

  it('KK1 · KK4: yükleme hatasında "Bağlanamadık" + "Tekrar dene"; kod ve özet ekranda yok, hata raporunda; ekran duyurulur', async () => {
    mockDurum.hataVer = 4;
    ac('eskisehirde-uc-gun');
    expect(await screen.findByText(t('paylasim.agBaslik'))).toBeTruthy();
    expect(screen.queryByText(/PGRST201/)).toBeNull();
    expect(konsol).toHaveBeenCalledWith('gezi-yukle', expect.objectContaining({ code: 'PGRST201' }));
    expect(duyur).toHaveBeenCalledWith(`${t('paylasim.agBaslik')}. ${t('paylasim.agMetin')}`);
    // KK3: "Tekrar dene" 52 pt (44'ten büyük).
    const dugme = screen.getByRole('button', { name: t('paylasim.tekrarDene') });
    expect(StyleSheet.flatten(typeof dugme.props.style === 'function' ? dugme.props.style({ pressed: false }) : dugme.props.style).height).toBeGreaterThanOrEqual(44);
  });

  it('küçük 8: "Tekrar dene" yine düşerse hata yeniden duyurulur', async () => {
    mockDurum.hataVer = 100;
    ac('eskisehirde-uc-gun');
    expect(await screen.findByText(t('paylasim.agBaslik'))).toBeTruthy();
    const metin = `${t('paylasim.agBaslik')}. ${t('paylasim.agMetin')}`;
    await waitFor(() => expect(duyur.mock.calls.filter(([m]) => m === metin)).toHaveLength(1));
    fireEvent.press(screen.getByText(t('paylasim.tekrarDene')));
    await waitFor(() => expect(duyur.mock.calls.filter(([m]) => m === metin)).toHaveLength(2), { timeout: 8000 });
    // #850 KK6: aynı ekran oturumunda hata raporu bir kez gider (her "Tekrar dene" yeni olay doğurmaz).
    expect(konsol.mock.calls.filter((c: unknown[]) => c[0] === 'gezi-yukle')).toHaveLength(1);
  }, 15000);

  it('#874 KK3: aynı ekran örneğinde slug değişince ikinci gezinin hatası da hata raporuna bir kez gider', async () => {
    mockDurum.hataVer = 100;
    const { rerender } = ac('eskisehirde-uc-gun');
    expect(await screen.findByText(t('paylasim.agBaslik'))).toBeTruthy();
    await waitFor(() => expect(konsol.mock.calls.filter((c: unknown[]) => c[0] === 'gezi-yukle')).toHaveLength(1));
    mockDurum.slug = 'eskisehir-iki-gun';
    const qc = istemciler[istemciler.length - 1];
    rerender(
      <QueryClientProvider client={qc}>
        <GeziEkrani />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(konsol.mock.calls.filter((c: unknown[]) => c[0] === 'gezi-yukle')).toHaveLength(2));
    await bekle();
    expect(konsol.mock.calls.filter((c: unknown[]) => c[0] === 'gezi-yukle')).toHaveLength(2);
  });

  it('KK2 · KK4: rota hata sınırı yalnız genel metin ve "Tekrar dene"; message yok, Sentry\'ye gider, duyurulur', () => {
    const retry = jest.fn(async () => {});
    render(<ErrorBoundary error={new Error('gizli-ham-metin PGRST999')} retry={retry} />);
    expect(screen.getByText(t('gezi.hata'))).toBeTruthy();
    expect(screen.queryByText(/gizli-ham-metin/)).toBeNull();
    expect(screen.queryByTestId('gezi-hata-kodu')).toBeNull();
    expect(konsol).toHaveBeenCalledWith('gezi-rota', expect.objectContaining({ message: 'gizli-ham-metin PGRST999' }));
    expect(duyur).toHaveBeenCalledWith(t('gezi.hata'));
    fireEvent.press(screen.getByText(t('genel.tekrarDene')));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('KK2 · KK4: harita bölümü patlarsa kartta message yok', async () => {
    mockDurum.haritaPatlasin = true;
    const gz = mockDurum.geziler['odunpazarindan-sazovaya-uc-gun'];
    ac(gz.slug);
    expect(await screen.findByTestId('bolum-hata:gezi-harita')).toBeTruthy();
    expect(screen.queryByText('harita bozuk')).toBeNull();
    expect(within(screen.getByTestId('bolum-hata:gezi-harita')).getByText(t('genel.bolumHata'))).toBeTruthy();
    mockDurum.haritaPatlasin = false;
  });

  it('__DEV__\'de rota hata sınırı özeti gösterir (geliştirici için)', () => {
    g.__DEV__ = true;
    render(<ErrorBoundary error={new Error('geliştirici görsün')} retry={async () => {}} />);
    expect(screen.getByTestId('gezi-hata-kodu')).toBeTruthy();
    expect(screen.getByText(/geliştirici görsün/)).toBeTruthy();
  });
});

describe('#408 hazır gezi v6 (kanvas Sayfa_v6_HazirGezi_Harita · Sayfa_v5_HazirGezi_Kayik)', () => {
  const SLUG = 'odunpazarindan-sazovaya-uc-gun';
  beforeEach(() => {
    mockDurum.geziler = Object.fromEntries(Object.entries(GEZILER).map(([slug, j]) => [slug, geziKur(slug, j)]));
    mockDurum.belirsizSema = true;
    mockDurum.hataVer = 0;
    mockDurum.haritaPatlasin = false;
    mockDurum.yaziPatlasin = false;
    mockDurum.cevrimdisi = false;
    mockDurum.fotolu = false;
  });

  it('KK1: harita üstte; bütün günler pinli, seçili gün numaralı ve yeni gün renginde, diğerleri soluk; gün düğmesi seçimi değiştirir', async () => {
    const g = mockDurum.geziler[SLUG];
    ac(SLUG);
    await screen.findByText(g.baslik);
    await waitFor(() => expect(mockDurum.haritaCizgiRenkleri.length).toBeGreaterThan(0));
    const toplam = g.gezi_gunleri.reduce((n, x) => n + x.gezi_duraklari.length, 0);
    expect(mockDurum.haritaPinDetay).toHaveLength(toplam);
    const secili = mockDurum.haritaPinDetay.filter((p) => p.etiket);
    expect(secili).toHaveLength(g.gezi_gunleri[0].gezi_duraklari.length);
    // #310 yeni gün renkleri: 1 #2350c4 · 2 #7a3fc0 · 3 #b3305e; pin ve rota aynı renk.
    expect(new Set(secili.map((p) => p.renk))).toEqual(new Set(['#2350c4']));
    expect(new Set(mockDurum.haritaCizgiRenkleri)).toEqual(new Set(['#2350c4']));
    expect(mockDurum.haritaPinDetay.filter((p) => !p.etiket).every((p) => p.opaklik === 0.45)).toBe(true);
    expect(screen.getByRole('button', { name: 'Geri' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Paylaş' })).toBeTruthy();
    expect(screen.getByRole('togglebutton', { name: 'Kaydet' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: '1. gün' }).props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    fireEvent.press(screen.getByRole('tab', { name: '2. gün' }));
    await waitFor(() => expect(new Set(mockDurum.haritaPinDetay.filter((p) => p.etiket).map((p) => p.renk))).toEqual(new Set(['#7a3fc0'])));
    expect(new Set(mockDurum.haritaCizgiRenkleri)).toEqual(new Set(['#7a3fc0']));
    expect(screen.getByRole('tab', { name: '2. gün' }).props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
  });

  it('KK2: kapak yoksa amacın kapağı; Google durak fotoğrafı kapağa gerilmez, yalnız satırda; ad ve iki gri satır', async () => {
    mockDurum.fotolu = true;
    const g = mockDurum.geziler[SLUG];
    ac(SLUG);
    await screen.findByText(g.baslik);
    const ilkFoto = `https://foto.test/${g.gezi_gunleri[0].gezi_duraklari[0].place_id}.jpg`;
    const fotolar = () => screen.UNSAFE_root.findAll((n) => n.type === Foto && (n.props as { source?: { uri?: string } }).source?.uri === ilkFoto);
    await waitFor(() => expect(fotolar().length).toBeGreaterThan(0), { timeout: 3000 });
    expect(screen.getByTestId('amac-kapagi-yok', { includeHiddenElements: true })).toBeTruthy();
    // Durak fotoğrafı yalnız kendi satırında (kapak, yedek olarak ilk durağın fotoğrafını almaz).
    expect(fotolar()).toHaveLength(1);
    expect(screen.queryByText(/Google Maps/)).toBeNull();
    const durak = g.gezi_gunleri.reduce((n, x) => n + x.gezi_duraklari.length, 0);
    expect(screen.getByText('özet')).toBeTruthy();
    expect(screen.getByText(`${g.gezi_gunleri.length} gün · ${durak} durak · Tripmate rehberi`)).toBeTruthy();
  });

  it('KK3: alt çizgili Plan · Yazı; günler alt alta (#680 KK1: ilk gün de başlıklı); "tür · süre", ince "+"; rozet ve kesikli bağlam kutusu yok', async () => {
    const g = mockDurum.geziler[SLUG];
    ac(SLUG);
    await screen.findByText(g.baslik);
    expect(screen.getByRole('tab', { name: 'Plan' }).props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    expect(screen.getByRole('tab', { name: 'Yazı' })).toBeTruthy();
    for (const gun of g.gezi_gunleri) {
      expect(screen.getByText(`${gun.sira}. gün · ${gun.baslik}`)).toBeTruthy();
    }
    expect(screen.getAllByText(`${g.gezi_gunleri[1].gezi_duraklari.length} durak`).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getAllByText(/^\d+ dk yürüyüş$/).length).toBeGreaterThan(0));
    expect(screen.getAllByText(/ · \d+ (dk|sa)/).length).toBeGreaterThan(0);
    expect(screen.UNSAFE_getAllByType(InceEkle)).toHaveLength(g.gezi_gunleri.reduce((n, x) => n + x.gezi_duraklari.length, 0));
    expect(screen.queryByText(/GÜNLÜK GEZİ/)).toBeNull();
    expect(screen.queryByText(/listene göre/)).toBeNull();
    expect(screen.queryByText('Değiştir')).toBeNull();
  });

  it('KK4: kaydırınca üstte sabit satır (geri, kapak, ad, "N gün · N durak", paylaş, ♥) ve sekmeler', async () => {
    const g = mockDurum.geziler[SLUG];
    ac(SLUG);
    await screen.findByText(g.baslik);
    expect(screen.queryByTestId('gezi-yapisik')).toBeNull();
    // Sekmelerin yeri ölçülür (420), sonra sayfa sekmeler sabit satırın altına gelene kadar kaydırılır.
    let olcen = screen.getByRole('tab', { name: 'Plan' }).parent;
    while (olcen && typeof olcen.props.onLayout !== 'function') olcen = olcen.parent;
    fireEvent(olcen!, 'layout', { nativeEvent: { layout: { x: 0, y: 420, width: 390, height: 43 } } });
    const sayfa = screen.UNSAFE_getAllByType(ScrollView)[0];
    fireEvent.scroll(sayfa, { nativeEvent: { contentOffset: { x: 0, y: 380 } } });
    const ust = await screen.findByTestId('gezi-yapisik');
    const durak = g.gezi_gunleri.reduce((n, x) => n + x.gezi_duraklari.length, 0);
    expect(within(ust).getByText(g.baslik)).toBeTruthy();
    expect(within(ust).getByText(`${g.gezi_gunleri.length} gün · ${durak} durak`)).toBeTruthy();
    expect(within(ust).getByRole('button', { name: 'Geri' })).toBeTruthy();
    expect(within(ust).getByRole('button', { name: 'Paylaş' })).toBeTruthy();
    expect(within(ust).getByRole('togglebutton', { name: 'Kaydet' })).toBeTruthy();
    expect(within(ust).getByRole('tab', { name: 'Plan' })).toBeTruthy();
    fireEvent.scroll(sayfa, { nativeEvent: { contentOffset: { x: 0, y: 0 } } });
    await waitFor(() => expect(screen.queryByTestId('gezi-yapisik')).toBeNull());
  });

  it('inceleme 1: kendi kapağın atfı (Commons) başlık bloğunun altında mevcut kutuyla; kapaksızda atıf yok', async () => {
    const g = mockDurum.geziler[SLUG];
    mockDurum.geziler[SLUG] = { ...g, kapak_url: 'https://upload.wikimedia.org/k.jpg', kapak_atif: { yazar: 'Zeynep K.', lisans: 'CC BY-SA 4.0' } } as GeziDetay;
    const r1 = ac(SLUG);
    await screen.findByText(g.baslik);
    expect(screen.getByLabelText('Fotoğraf: Zeynep K., lisans CC BY-SA 4.0')).toBeTruthy();
    r1.unmount();
    mockDurum.geziler[SLUG] = { ...g, kapak_url: null, kapak_atif: { yazar: 'Zeynep K.' } } as GeziDetay;
    ac(SLUG);
    await screen.findByText(g.baslik);
    expect(screen.queryByLabelText(/Zeynep K\./)).toBeNull();
  });

  it('inceleme 2: durak satırı adı ve "tür · süre" ile okunur; ekle / çıkar satırın erişilebilirlik eylemi; kimlik yoksa eylem yok ama satır açık', async () => {
    const g = geziKur('erisim-gezi', {
      gezi: { baslik: 'Erişim gezi', yazi_md: '' },
      gunler: [{ baslik: 'Gün', duraklar: [{ place_id: 'ChIJkaleTest01', ad: 'Kale', sure_dk: 45 }, { place_id: null, ad: 'Çarşı', sure_dk: 30 }] }],
    });
    mockDurum.geziler = { 'erisim-gezi': g };
    ac('erisim-gezi');
    await screen.findByText('Erişim gezi');
    const kale = await screen.findByRole('button', { name: /^Kale, / });
    await waitFor(() => expect(kale.props.accessibilityActions).toEqual([{ name: 'ekle', label: 'Listeye ekle' }]));
    const carsi = screen.getByRole('button', { name: /^Çarşı, / });
    expect(carsi.props.accessibilityActions).toBeUndefined();
    expect(carsi.props.accessibilityState?.disabled).toBeFalsy();
  });

  it('inceleme 3 · 6: ♥ panonun yolu; yazısız gezide sabit satırın altında ayraç', async () => {
    const tek = geziKur('yazisiz', { gezi: { baslik: 'Yazısız', yazi_md: '' }, gunler: [{ baslik: 'Gün', duraklar: [{ place_id: 'ChIJkaleTest01', ad: 'Kale', sure_dk: 45 }] }] });
    mockDurum.geziler = { yazisiz: tek };
    ac('yazisiz');
    await screen.findByText('Yazısız');
    const yollar = screen.UNSAFE_getAllByType(Path).map((x) => x.props.d);
    expect(yollar).toContain('M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z');
    // Sekmelerin (burada boş) yer tutucusu: stilsiz, onLayout'lu görünüm.
    const marker = screen.UNSAFE_root.findAll((n) => typeof (n.props as { onLayout?: unknown }).onLayout === 'function' && (n.type as unknown) === 'View' && !(n.props as { style?: unknown }).style);
    fireEvent(marker[0], 'layout', { nativeEvent: { layout: { x: 0, y: 420, width: 390, height: 0 } } });
    fireEvent.scroll(screen.UNSAFE_getAllByType(ScrollView)[0], { nativeEvent: { contentOffset: { x: 0, y: 400 } } });
    const ust = await screen.findByTestId('gezi-yapisik');
    const satir = ust.children[0] as unknown as { props: { style: unknown } };
    expect(StyleSheet.flatten(satir.props.style as never)).toEqual(expect.objectContaining({ borderBottomWidth: 1, borderBottomColor: '#E4E7EE' }));
  });

  it('#680 KK1: gün hapı listeyi o günün başlığına, sabit satırın ve sekmelerin altına kaydırır; Yazı sekmesindeyken kaydırmaz', async () => {
    const g = mockDurum.geziler[SLUG];
    ac(SLUG);
    await screen.findByText(g.baslik);
    const sayfa = screen.UNSAFE_getAllByType(ScrollView)[0];
    const kaydir = jest.fn();
    (sayfa.instance as { scrollTo: unknown }).scrollTo = kaydir;
    // Plan bölümü sayfada 520'de; günler planın içinde 8 / 400 / 900'de.
    const olcenUst = (n: ReturnType<typeof screen.getByText>) => {
      // Bileşen ve yerel View aynı onLayout'u taşır; bir üstteki farklı ölçücüye çıkılır.
      let x = n.parent;
      while (x && (typeof x.props.onLayout !== 'function' || x.props.onLayout === n.props.onLayout)) x = x.parent;
      return x!;
    };
    const gunBasliklari = g.gezi_gunleri.map((gun) => screen.getByText(`${gun.sira}. gün · ${gun.baslik}`));
    const gunKaplari = gunBasliklari.map(olcenUst);
    const plan = olcenUst(gunKaplari[0]);
    fireEvent(plan, 'layout', { nativeEvent: { layout: { x: 0, y: 520, width: 390, height: 1400 } } });
    [8, 400, 900].forEach((y, i) => fireEvent(gunKaplari[i], 'layout', { nativeEvent: { layout: { x: 0, y, width: 358, height: 380 } } }));
    fireEvent.press(screen.getByRole('tab', { name: '2. gün' }));
    // 520 + 400 − (güvenli alan 0 + sabit satır 52 + sekmeler 43).
    expect(kaydir).toHaveBeenLastCalledWith({ y: 520 + 400 - 52 - 43, animated: true });
    fireEvent.press(screen.getByRole('tab', { name: '1. gün' }));
    expect(kaydir).toHaveBeenLastCalledWith({ y: 520 + 8 - 52 - 43, animated: true });
    expect(screen.getByRole('tab', { name: '1. gün' }).props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    // Yazı sekmesinde liste yok: hap yalnız haritadaki günü değiştirir.
    kaydir.mockClear();
    fireEvent.press(screen.getByRole('tab', { name: 'Yazı' }));
    fireEvent.press(screen.getByRole('tab', { name: '3. gün' }));
    expect(kaydir).not.toHaveBeenCalledWith(expect.objectContaining({ animated: true }));
    expect(screen.getByRole('tab', { name: '3. gün' }).props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
  });

  it('#702: başlık zaten görünüyorsa gün hapı kaydırmaz; ekran okuyucu odağı günün başlığına geçer', async () => {
    const g = mockDurum.geziler[SLUG];
    ac(SLUG);
    await screen.findByText(g.baslik);
    const sayfa = screen.UNSAFE_getAllByType(ScrollView)[0];
    const kaydir = jest.fn();
    (sayfa.instance as { scrollTo: unknown }).scrollTo = kaydir;
    const odak = jest.spyOn(erisimOdagiModulu, 'erisimOdagi').mockImplementation(() => undefined);
    const olcenUst = (n: ReturnType<typeof screen.getByText>) => {
      let x = n.parent;
      while (x && (typeof x.props.onLayout !== 'function' || x.props.onLayout === n.props.onLayout)) x = x.parent;
      return x!;
    };
    const gunBasliklari = g.gezi_gunleri.map((gun) => screen.getByText(`${gun.sira}. gün · ${gun.baslik}`));
    const gunKaplari = gunBasliklari.map(olcenUst);
    fireEvent(olcenUst(gunKaplari[0]), 'layout', { nativeEvent: { layout: { x: 0, y: 520, width: 390, height: 1400 } } });
    [8, 400, 900].forEach((y, i) => fireEvent(gunKaplari[i], 'layout', { nativeEvent: { layout: { x: 0, y, width: 358, height: 380 } } }));
    fireEvent(sayfa, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 800 } } });
    fireEvent(sayfa, 'contentSizeChange', 390, 2400);
    // Sayfa başında: 1. günün başlığı 528'de, ekranın içinde → kaydırma yok, odak hemen başlıkta.
    fireEvent.press(screen.getByRole('tab', { name: '1. gün' }));
    expect(kaydir).not.toHaveBeenCalled();
    await waitFor(() => expect(odak).toHaveBeenCalledTimes(1));
    expect(screen.UNSAFE_queryAllByProps({ accessibilityRole: 'header' }).some((n) => n.instance === odak.mock.calls[0][0])).toBe(true);
    // 2. gün ekranın dışında (920): kaydırır, odak yay oturunca 2. günün başlığına.
    fireEvent.press(screen.getByRole('tab', { name: '2. gün' }));
    expect(kaydir).toHaveBeenLastCalledWith({ y: 520 + 400 - 52 - 43, animated: true });
    await waitFor(() => expect(odak).toHaveBeenCalledTimes(2), { timeout: 1500 });
    odak.mockRestore();
  });

  it('#680 KK2: alt çubuğun alt boşluğu güvenli alan dahil 30 px', async () => {
    const g = mockDurum.geziler[SLUG];
    ac(SLUG);
    await screen.findByText(g.baslik);
    let cubuk = screen.getByRole('button', { name: 'Seyahatime al' }).parent;
    while (cubuk && typeof cubuk.props.onLayout !== 'function') cubuk = cubuk.parent;
    expect(StyleSheet.flatten(cubuk!.props.style).paddingBottom).toBe(30);
  });

  it('KK5: alt çubukta "Tek bir gününü de alabilirsin" ve turuncu "Seyahatime al"; tek günlük gezide yalnız düğme', async () => {
    const g = mockDurum.geziler[SLUG];
    const r1 = ac(SLUG);
    await screen.findByText(g.baslik);
    expect(screen.getByText('Tek bir gününü de alabilirsin')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Seyahatime al' })).toBeTruthy();
    r1.unmount();
    const tek = geziKur('tek-gun', { gezi: { baslik: 'Tek gün', yazi_md: '' }, gunler: [{ baslik: 'Gün', duraklar: [{ place_id: 'ChIJkaleTest01', ad: 'Kale', sure_dk: 45 }] }] });
    mockDurum.geziler = { 'tek-gun': tek };
    ac('tek-gun');
    await screen.findByText('Tek gün');
    expect(screen.queryByText('Tek bir gününü de alabilirsin')).toBeNull();
    expect(screen.getByRole('button', { name: 'Seyahatime al' })).toBeTruthy();
    // Yazısız gezide sekme yok.
    expect(screen.queryByRole('tab', { name: 'Yazı' })).toBeNull();
  });
});
