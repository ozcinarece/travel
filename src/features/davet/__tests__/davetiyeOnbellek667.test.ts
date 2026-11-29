// #667 KK2 (Ürün incelemesi madde 3): davetiye-gorsel JWT'siz; kapak inmediğinde her istek Commons'a gidip yeniden çizmesin.
//   - Kapak inmediyse yer tutuculu görsel kısa süreli önbelleğe yazılır; o sürede Commons'a gidilmez, çizilmez.
//   - Commons'tan yalnız küçük resim (`/thumb/…/<genişlik>px-…`) indirilir; özgün dosya adresinde kart kapaksız çizilir.
//   - Eşzamanlı ilk çizimde eski kartın isteği yeni kartın görselini silmez.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { COMMONS_THUMB_EN_GENIS, kapakAdresiUygun, kapakIndirilebilir, kartModeli, type OzetGirdisi } from '../../../../supabase/functions/_shared/davetiyeKarti';
import {
  davetiyeGorseli,
  ESKI_SILME_PAYI_MS,
  KAPAKSIZ_ONBELLEK_SURESI_S,
  KAPAKSIZ_SURESI_MS,
  ONBELLEK_SURESI_S,
  silinecekler,
  type DepoNesnesi,
  type OnbellekDeposu,
} from '../../../../supabase/functions/_shared/davetiyeOnbellek';

const DEPO = 'https://xwqeobelyeuzoxyuvauw.supabase.co';
const TRIP = '11111111-2222-4333-8444-555555555555';
const THUMB = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Izmir_Saat_Kulesi.jpg/1280px-Izmir_Saat_Kulesi.jpg';

/** Bellekte sahte kova: dosya → (veri, yazılma zamanı). Zaman testten sürülür. */
function sahteDepo() {
  let saat = Date.UTC(2026, 10, 29, 10, 0, 0);
  const dosyalar = new Map<string, { veri: Uint8Array; zaman: number }>();
  const depo: OnbellekDeposu = {
    indir: jest.fn(async (yol: string) => dosyalar.get(yol)?.veri ?? null),
    yukle: jest.fn(async (yol: string, veri: Uint8Array) => {
      dosyalar.set(yol, { veri, zaman: saat });
      return true;
    }),
    listele: jest.fn(async (klasor: string): Promise<DepoNesnesi[]> =>
      [...dosyalar.entries()].filter(([y]) => y.startsWith(`${klasor}/`)).map(([y, d]) => ({ name: y.slice(klasor.length + 1), updated_at: new Date(d.zaman).toISOString() })),
    ),
    sil: jest.fn(async (yollar: string[]) => {
      for (const y of yollar) dosyalar.delete(y);
    }),
  };
  return {
    depo,
    dosyalar,
    get saat() {
      return saat;
    },
    ilerle: (ms: number) => (saat += ms),
  };
}

describe('#667 KK2 davetiye-gorsel önbelleği', () => {
  let d: ReturnType<typeof sahteDepo>;
  const kapakIndir = jest.fn(async (): Promise<string | null> => null);
  const ciz = jest.fn(async (k: string | null) => new TextEncoder().encode(k ? 'kapakli' : 'kapaksiz'));
  const iste = (ek: Partial<Parameters<typeof davetiyeGorseli>[0]> = {}) =>
    davetiyeGorseli({ tripId: TRIP, anahtar: 'a1', kapakBekleniyor: true, depo: d.depo, kapakIndir, ciz, simdi: d.saat, ...ek });

  beforeEach(() => {
    d = sahteDepo();
    kapakIndir.mockReset().mockResolvedValue(null);
    ciz.mockClear();
  });

  it('kapak inmediyse yer tutuculu görsel kısa önbelleğe yazılır; tekrar isteklerde Commons\'a gidilmez ve çizilmez', async () => {
    const ilk = await iste();
    expect(ilk.sure).toBe(KAPAKSIZ_ONBELLEK_SURESI_S);
    expect(new TextDecoder().decode(ilk.veri as Uint8Array)).toBe('kapaksiz');
    expect(kapakIndir).toHaveBeenCalledTimes(1);
    expect(ciz).toHaveBeenCalledTimes(1);
    expect([...d.dosyalar.keys()]).toEqual([expect.stringMatching(new RegExp(`^${TRIP}/a1\\.kapaksiz-\\d+\\.png$`))]);

    for (let i = 0; i < 20; i++) {
      const tekrar = await iste({ simdi: d.saat + i * 1000 });
      expect(tekrar.sure).toBe(KAPAKSIZ_ONBELLEK_SURESI_S);
    }
    expect(kapakIndir).toHaveBeenCalledTimes(1);
    expect(ciz).toHaveBeenCalledTimes(1);
  });

  it('kısa süre dolunca kapak bir kez yeniden denenir; inerse kapaklı görsel kalıcı yazılır, kapaksız silinir', async () => {
    await iste();
    d.ilerle(KAPAKSIZ_SURESI_MS);
    kapakIndir.mockResolvedValue('data:image/jpeg;base64,AAAA');
    const ikinci = await iste({ simdi: d.saat });
    expect(ikinci.sure).toBe(ONBELLEK_SURESI_S);
    expect(kapakIndir).toHaveBeenCalledTimes(2);
    expect([...d.dosyalar.keys()]).toEqual([`${TRIP}/a1.png`]);
    // Artık kalıcı önbellekten: indirme ve çizim yok.
    await iste({ simdi: d.saat + KAPAKSIZ_SURESI_MS * 3 });
    expect(kapakIndir).toHaveBeenCalledTimes(2);
    expect(ciz).toHaveBeenCalledTimes(2);
  });

  it('kapak beklenmiyorsa (adres yok ya da indirilemez) kalıcı önbelleğe yazılır, kapak istenmez', async () => {
    const r = await iste({ kapakBekleniyor: false });
    expect(r.sure).toBe(ONBELLEK_SURESI_S);
    await iste({ kapakBekleniyor: false, simdi: d.saat + KAPAKSIZ_SURESI_MS * 5 });
    expect(kapakIndir).not.toHaveBeenCalled();
    expect(ciz).toHaveBeenCalledTimes(1);
    expect([...d.dosyalar.keys()]).toEqual([`${TRIP}/a1.png`]);
  });

  it('kapak bozuksa (çizilemiyor) yer tutucuyla çizilir ve kısa önbelleğe yazılır', async () => {
    kapakIndir.mockResolvedValue('data:image/jpeg;base64,BOZUK');
    ciz.mockImplementationOnce(async () => {
      throw new Error('çözülemedi');
    });
    const r = await iste();
    expect(r.sure).toBe(KAPAKSIZ_ONBELLEK_SURESI_S);
    await iste();
    expect(kapakIndir).toHaveBeenCalledTimes(1);
  });

  it('eşzamanlı ilk çizimde eski kartın isteği yeni kartın görselini silmez; eski görseller paydan sonra silinir', async () => {
    await iste({ anahtar: 'yeni', kapakBekleniyor: false });
    d.ilerle(3000);
    // Eski kartla gelen istek (özet yeni kart yazılmadan okundu) birkaç saniye sonra yazıyor.
    await iste({ anahtar: 'eski', kapakBekleniyor: false, simdi: d.saat });
    expect([...d.dosyalar.keys()].sort()).toEqual([`${TRIP}/eski.png`, `${TRIP}/yeni.png`]);
    // Kart yeniden değişince (paydan sonra) eskiler temizlenir.
    d.ilerle(ESKI_SILME_PAYI_MS);
    await iste({ anahtar: 'son', kapakBekleniyor: false, simdi: d.saat });
    expect([...d.dosyalar.keys()]).toEqual([`${TRIP}/son.png`]);
  });

  it('silinecekler: yazılan dosya listede yoksa ya da zamanı okunamazsa hiçbir şey silinmez; PNG olmayan dosyalara dokunulmaz', () => {
    const z = (ms: number) => new Date(Date.UTC(2026, 0, 1) + ms).toISOString();
    expect(silinecekler(TRIP, [{ name: 'x.png', updated_at: z(0) }], 'biz.png')).toEqual([]);
    expect(silinecekler(TRIP, [{ name: 'x.png', updated_at: z(0) }, { name: 'biz.png', updated_at: null }], 'biz.png')).toEqual([]);
    expect(
      silinecekler(
        TRIP,
        [
          { name: 'x.png', updated_at: z(0) },
          { name: '.emptyFolderPlaceholder', updated_at: z(0) },
          { name: 'biz.png', updated_at: z(ESKI_SILME_PAYI_MS) },
        ],
        'biz.png',
      ),
    ).toEqual([`${TRIP}/x.png`]);
  });
});

describe('#667 KK2 Commons yalnız küçük resim', () => {
  const ozet = (kapak_url: string): OzetGirdisi => ({
    trip_id: TRIP,
    name: 'İzmir',
    city_label: 'İzmir',
    start_date: null,
    end_date: null,
    day_count: 2,
    gunler: [],
    kart: null,
    kapak_url,
    kapak_atif: { yazar: 'Ahmet' },
  });

  it('thumb adresi (en çok 1280 px) indirilir; özgün dosya, çok geniş thumb ve izin listesi dışı indirilmez (kart kapaksız)', () => {
    const uygun = [
      THUMB,
      'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Plan.tif/lossy-page1-1280px-Plan.tif.jpg',
      `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/${COMMONS_THUMB_EN_GENIS}px-X.jpg`,
      `${DEPO}/storage/v1/object/public/icerik/kapak/a.jpg`,
    ];
    const uygunDegil = [
      'https://upload.wikimedia.org/wikipedia/commons/a/ab/Izmir_Saat_Kulesi.jpg',
      'https://upload.wikimedia.org/wikipedia/commons/a/ab/Buyuk.webp',
      `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/${COMMONS_THUMB_EN_GENIS + 1}px-X.jpg`,
      'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/2560px-X.jpg',
      'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg',
      'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1280px-X.jpg/ek',
      'https://upload.wikimedia.org/wikipedia/en/thumb/a/ab/X.jpg/1280px-X.jpg',
      'https://lh3.googleusercontent.com/p/abc',
    ];
    expect(COMMONS_THUMB_EN_GENIS).toBe(1280);
    for (const a of uygun) expect([a, kapakIndirilebilir(a, DEPO)]).toEqual([a, true]);
    for (const a of uygunDegil) expect([a, kapakIndirilebilir(a, DEPO)]).toEqual([a, false]);
    // İzin listesinden daha dar: indirilebilen her adres izinli.
    for (const a of [...uygun, ...uygunDegil]) if (kapakIndirilebilir(a, DEPO)) expect(kapakAdresiUygun(a, DEPO)).toBe(true);

    expect(kartModeli(ozet(THUMB), DEPO).kapak).toEqual({ url: THUMB, atif: 'Foto: Ahmet' });
    expect(kartModeli(ozet('https://upload.wikimedia.org/wikipedia/commons/a/ab/Izmir_Saat_Kulesi.jpg'), DEPO).kapak).toBeNull();
  });
});
