// #939: koşullu sayfaların kapanışı (KK1), kapanırken içerik boşalmaz (KK2), bildirimler üst üste binmez (KK3), harita
// çekirdeği yüzey sayısı (KK4) ve katman sınırı (KK5).
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, renderHook, screen } from '@testing-library/react-native';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import { Text } from 'react-native';

import { EN_COK_KATMAN, HaritaCekirdegi } from '@/components/harita/HaritaCekirdegi';
import { useKapanisTutucu } from '@/components/ui/HareketliModal';
import { GunMenusuSayfasi } from '@/components/plan/GunMenusuSayfasi';
import { GunOteliSayfasi } from '@/components/program/GunOteliSayfasi';
import { SehirDegisimSayfasi } from '@/components/sihirbaz/SehirDegisimSayfasi';
import { BildirimKatmani, bildirimGecikmesi } from '@/components/ui/KisaBildirim';
import { t } from '@/i18n';
import type { Gun, Seyahat } from '@/lib/tipler';
import * as hareket from '@/ui/hareket';
import { SURE } from '@/ui/hareket';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useFocusEffect: () => undefined }));
const mockHaritaPinleri: unknown[][] = [];
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: { pinler: unknown[] }) => {
    mockHaritaPinleri.push(p.pinler);
    return null;
  },
}));
jest.mock('@/features/yerler/api', () => ({
  useOtelOnerileri: () => ({ data: [], isFetching: false }),
  hafifYerler: jest.fn(),
  linkCoz: jest.fn(),
  linkGibiMi: () => false,
  yeniOturumJetonu: () => 'jeton',
  placesHatasi: (_: unknown, yedek: string) => yedek,
}));

const reanimated = jest.requireMock<{ withTiming: (v: number, c: unknown, cb?: (b: boolean) => void) => number }>('react-native-reanimated');

/** Kapanış solmasını (0'a giden `withTiming`) bekletir; `bitir()` hareketi bitirir. */
function kapanisiBeklet() {
  let bitir: ((b: boolean) => void) | undefined;
  const asil = reanimated.withTiming;
  const casus = jest.spyOn(reanimated, 'withTiming').mockImplementation((v, c, cb) => {
    if (v === 0 && cb) {
      bitir = cb;
      return v;
    }
    return asil(v, c, cb);
  });
  return {
    bitir: () => act(() => bitir?.(true)),
    birak: () => casus.mockRestore(),
  };
}

const seyahat = { id: 's1', start_date: '2027-01-07', end_date: '2027-01-09', city_lat: 39.77, city_lng: 30.52, tz: 'Europe/Istanbul' } as unknown as Seyahat;
const gun = { id: 'g1', index: 1, date: '2027-01-07', start_stay_id: null, end_stay_id: null } as unknown as Gun;

describe('#939 KK1 gün oteli sayfası solarak kapanır', () => {
  it('acik=false olunca kapanış süresince çizili kalır, hareket bitince kalkar', () => {
    const k = kapanisiBeklet();
    try {
      const ozellik = { seyahat, gun, gunler: [gun], konaklamalar: [], referans: null, onKapat: jest.fn(), onKaydet: jest.fn<() => Promise<void>>() };
      const r = render(<GunOteliSayfasi acik {...ozellik} />);
      const baslik = t('gunOteli.baslik', { gun: 'Per 7 Oca' }).split(' ')[0];
      expect(r.getAllByText(new RegExp(baslik)).length).toBeGreaterThan(0);
      r.rerender(<GunOteliSayfasi acik={false} {...ozellik} />);
      // Hareket sürüyor: sayfa bir anda kaybolmaz.
      expect(r.getAllByText(new RegExp(baslik)).length).toBeGreaterThan(0);
      k.bitir();
      expect(r.queryAllByText(new RegExp(baslik))).toHaveLength(0);
    } finally {
      k.birak();
    }
  });

  it('Plan ekranı puan ve gün oteli sayfalarını kapanış tutucusuyla çizer', () => {
    const kaynak = readFileSync(join(__dirname, '..', '..', '..', 'app', 'seyahat', '[id]', '(sekmeler)', 'program.tsx'), 'utf8');
    // Koşullu çizim tutucunun son değerine bağlı; `acik` tutucudan gelir (kapanırken sayfa çizili kalır, solarak gider).
    expect(kaynak).toMatch(/\{puanTutucu\.son \? \(\s*<PuanSayfasi[\s\S]*?acik=\{puanTutucu\.acik\}/);
    expect(kaynak).toMatch(/\{otelTutucu\.son \? \(\s*<GunOteliSayfasi[\s\S]*?acik=\{otelTutucu\.acik\}/);
    // Eski koşullu çizim (kapanışta anında kalkan) yok.
    expect(kaynak).not.toMatch(/\{puanDurak && puanMekan && puanSatir \? \(/);
    expect(kaynak).not.toMatch(/\{otelSayfasi && gun \? \(/);
  });
});

describe('#939 KK2 gün menüsü kapanırken boş günle çizilmez', () => {
  it('çağıran günü boşaltınca son günün başlığı, durak sayısı ve metni kalır', () => {
    const k = kapanisiBeklet();
    try {
      const ortak = { onTasi: jest.fn(), onKaldir: jest.fn(), onKapat: jest.fn() };
      const r = render(<GunMenusuSayfasi acik baslik="2. gün · Cum 8 Oca" renkNokta="#123456" durakSayisi={4} aciklama="Açıklama" tasiPasif={false} kaldirPasif={false} {...ortak} />);
      // Program'ın kapanışta verdiği hal: gün yok → boş başlık, 0 durak, tek gün metni.
      r.rerender(<GunMenusuSayfasi acik={false} baslik="" renkNokta="#000000" durakSayisi={0} aciklama="" tasiPasif kaldirPasif {...ortak} />);
      expect(r.getByText('2. gün · Cum 8 Oca')).toBeTruthy();
      expect(r.getByText(t('gunMenusu.durakSayisi', { n: 4 }))).toBeTruthy();
      expect(r.getByText('Açıklama')).toBeTruthy();
      k.bitir();
      expect(r.queryByText('2. gün · Cum 8 Oca')).toBeNull();
      // Yeniden açılış yeni günle çizilir.
      r.rerender(<GunMenusuSayfasi acik baslik="3. gün · Cmt 9 Oca" renkNokta="#654321" durakSayisi={1} aciklama="Yeni" tasiPasif={false} kaldirPasif={false} {...ortak} />);
      expect(r.getByText('3. gün · Cmt 9 Oca')).toBeTruthy();
    } finally {
      k.birak();
    }
  });
});

describe('#939 KK2 şehir değişimi sayfası kapanırken son metni gösterir', () => {
  it('kapanırken "0 yer" değil son sayı ve şehir kalır', () => {
    const k = kapanisiBeklet();
    try {
      const r = render(<SehirDegisimSayfasi yerSayisi={3} sehir="Kars" onDevam={jest.fn()} onVazgec={jest.fn()} />);
      expect(r.getByText(t('sihirbaz.nereye.sehirDegisti', { n: 3 }))).toBeTruthy();
      r.rerender(<SehirDegisimSayfasi yerSayisi={null} sehir="Bolu" onDevam={jest.fn()} onVazgec={jest.fn()} />);
      expect(r.getByText(t('sihirbaz.nereye.sehirDegisti', { n: 3 }))).toBeTruthy();
      expect(r.queryByText(t('sihirbaz.nereye.sehirDegisti', { n: 0 }))).toBeNull();
      expect(r.getByText(t('sihirbaz.nereye.sehirDegistiBaslik', { sehir: 'Kars' }))).toBeTruthy();
      k.bitir();
      expect(r.queryByText(t('sihirbaz.nereye.sehirDegisti', { n: 3 }))).toBeNull();
    } finally {
      k.birak();
    }
  });
});

describe('#939 KK3 bildirimler üst üste binmez', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('çizili bildirim yokken yeni bildirim hemen girer', () => {
    jest.useFakeTimers();
    jest.advanceTimersByTime(SURE.bildirimCikis + 1);
    expect(bildirimGecikmesi()).toBe(0);
  });

  it('eski bildirim kalkarken gelen yenisi eskisinin çıkışı bitince girer', () => {
    jest.useFakeTimers();
    const Bant = ({ hangi }: { hangi: 'a' | 'b' }) => (
      <BildirimKatmani key={hangi}>
        <Text>{hangi}</Text>
      </BildirimKatmani>
    );
    const giris = jest.spyOn(hareket, 'bildirimGirisi');
    const r = render(<Bant hangi="a" />);
    // İlk bildirim beklemeden girer.
    expect(giris).toHaveBeenLastCalledWith(false, 0);
    // A çiziliyken yenisi (aynı çizimde A'nın yerine geçen B) bir çıkış süresi bekler.
    expect(bildirimGecikmesi()).toBe(SURE.bildirimCikis);
    r.rerender(<Bant hangi="b" />);
    expect(screen.getByText('b')).toBeTruthy();
    // Gecikme giriş hareketine geçer: B, A'nın 180 ms çıkışı bitince girer.
    expect(giris).toHaveBeenLastCalledWith(false, SURE.bildirimCikis);
    giris.mockRestore();
    r.unmount();
    // B az önce kalktı: kalan çıkış süresi kadar beklenir, süre dolunca beklenmez.
    expect(bildirimGecikmesi()).toBeGreaterThan(0);
    expect(bildirimGecikmesi()).toBeLessThanOrEqual(SURE.bildirimCikis);
    jest.advanceTimersByTime(SURE.bildirimCikis);
    expect(bildirimGecikmesi()).toBe(0);
  });
});

/** Kaynak dosyalarındaki `katmanlar={[ … ]}` / `katmanlar: [ … ]` dizilerinin üst düzey öğe sayıları. */
function katmanDizileri(): { yer: string; sayi: number }[] {
  const kok = join(__dirname, '..', '..', '..');
  const dosyalar = (dizin: string): string[] =>
    readdirSync(dizin).flatMap((ad) => {
      const yol = join(dizin, ad);
      if (statSync(yol).isDirectory()) return ad === '__tests__' ? [] : dosyalar(yol);
      return /\.tsx?$/.test(ad) ? [yol] : [];
    });
  const sonuc: { yer: string; sayi: number }[] = [];
  for (const f of dosyalar(kok)) {
    const metin = readFileSync(f, 'utf8');
    const desen = /katmanlar(?:=\{|: )\[/g;
    let m: RegExpExecArray | null;
    while ((m = desen.exec(metin))) {
      let derinlik = 0;
      let oge = 0;
      let doluMu = false;
      let i = m.index + m[0].length;
      for (; i < metin.length; i++) {
        const c = metin[i];
        if (c === '/' && metin[i + 1] === '/') {
          i = metin.indexOf('\n', i);
          continue;
        }
        if (c === "'" || c === '"' || c === '`') {
          i = metin.indexOf(c, i + 1);
          doluMu = true;
          continue;
        }
        if ('([{'.includes(c)) derinlik++;
        else if (')]}'.includes(c)) {
          if (derinlik === 0) break;
          derinlik--;
        } else if (c === ',' && derinlik === 0) {
          if (doluMu) oge++;
          doluMu = false;
          continue;
        }
        if (!/\s/.test(c)) doluMu = true;
      }
      if (doluMu) oge++;
      const satir = metin.slice(0, m.index).split('\n').length;
      sonuc.push({ yer: `${relative(kok, f)}:${satir}`, sayi: oge });
    }
  }
  return sonuc;
}

describe('#939 KK5 harita katman sınırı', () => {
  it(`her yüzey en çok ${EN_COK_KATMAN} katman verir (fazlası çekirdekte birleşmez)`, () => {
    const diziler = katmanDizileri();
    // Katmanları elle yazılan yedi dizi (yüzeyler ve kabuklarını çağıranlar): sayım boş kalırsa test bir şey korumuyor demektir.
    expect(diziler.length).toBeGreaterThanOrEqual(7);
    expect(diziler.filter((d) => d.sayi > EN_COK_KATMAN)).toEqual([]);
    expect(diziler.every((d) => d.sayi >= 1)).toBe(true);
  });
});

describe('#939 KK5 çekirdek sınırdaki katmanların hepsini birleştirir', () => {
  it(`${EN_COK_KATMAN} katmanın her biri haritaya ulaşır (sabit yuvalar sınırla aynı)`, () => {
    mockHaritaPinleri.length = 0;
    const katmanlar = Array.from({ length: EN_COK_KATMAN }, (_, i) => ({ ad: `k${i}`, pinler: [{ id: `p${i}`, konum: { lat: 39 + i / 100, lng: 30 } }] }));
    render(<HaritaCekirdegi merkez={{ lat: 39, lng: 30 }} katmanlar={katmanlar as never} />);
    expect(mockHaritaPinleri.at(-1)).toHaveLength(EN_COK_KATMAN);
  });
});

describe('#939 öz-inceleme: kapanış tutucusu kapanış bitince bırakır', () => {
  it('birak: kapanıştan sonra son değer düşer; yeniden açılış yeni anahtarla gelir', () => {
    jest.useFakeTimers();
    try {
      const h = renderHook(({ d }: { d: string | null }) => useKapanisTutucu(d, { birak: true }), { initialProps: { d: 'a' as string | null } });
      const ilk = h.result.current.anahtar;
      h.rerender({ d: null });
      expect(h.result.current.son).toBe('a');
      act(() => jest.advanceTimersByTime(SURE.kapanis + 150));
      expect(h.result.current.son).toBeNull();
      h.rerender({ d: 'b' });
      expect(h.result.current).toEqual({ son: 'b', acik: true, anahtar: ilk + 1 });
    } finally {
      jest.useRealTimers();
    }
  });

  it('kapanırken yeniden açılırsa bırakmaz', () => {
    jest.useFakeTimers();
    try {
      const h = renderHook(({ d }: { d: string | null }) => useKapanisTutucu(d, { birak: true }), { initialProps: { d: 'a' as string | null } });
      h.rerender({ d: null });
      h.rerender({ d: 'a' });
      act(() => jest.advanceTimersByTime(SURE.kapanis + 150));
      expect(h.result.current.son).toBe('a');
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('#939 KK4 harita çekirdeği yorumları', () => {
  it('yüzey sayısı yedi', () => {
    const harita = join(__dirname, '..', '..', 'harita');
    for (const f of ['HaritaCekirdegi.tsx', join('cekirdek', 'pinler.ts')]) {
      const ilk = readFileSync(join(harita, f), 'utf8').split('\n')[0];
      expect(ilk).toMatch(/Yedi harita ekranı/);
      expect(ilk).not.toMatch(/[Ss]ekiz/);
    }
  });
});
