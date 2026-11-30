// #737 Parça 2: "Nasıl gidelim?" saf hesapları (kanvas `Yol_v15_Karsilastir` · `Yol_v15_Taslak`).
import { describe, expect, it, jest } from '@jest/globals';

import { gunGruplari, taslakYetkisi } from '@/features/harcama/hesap';
import type { YolAyarlari, YolCifti } from '@/features/yonetim/yolFiyat';

import { yolGirisi } from '../giris';
import {
  aralikMetni,
  arabaAltSatiri,
  arabaKarti,
  ciftBul,
  dugmeMetni,
  farkliSehir,
  gidiyoruzMetni,
  guncellemeMetni,
  kisiSiniri,
  ondeki,
  oyOzeti,
  sehirAnahtari,
  sureSatiri,
  taslakHesabi,
  varsayilanSurucu,
  vermeyenlerMetni,
  yakitKurusu,
  yolListesi,
  type YolOyu,
} from '../hesap';
import { evSehriCoz, yolHazirMi, yolTablosuYok } from '../sorgular';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: null }) }));

const ayarlar: YolAyarlari = { benzin_kurus: 5500, tuketim_l_100km: 7, guncellendi: '2026-11-29' };

const bos = {
  kopru_otoyol_kurus: null,
  tren_min_kurus: null,
  tren_max_kurus: null,
  tren_dakika: null,
  tren_alt: null,
  otobus_min_kurus: null,
  otobus_max_kurus: null,
  otobus_dakika: null,
  otobus_alt: null,
  ucak_min_kurus: null,
  ucak_max_kurus: null,
  ucak_dakika: null,
  ucak_alt: null,
};

const eskisehir: YolCifti = {
  ...bos,
  id: 'c1',
  ad_a: 'Eskişehir',
  ad_b: 'İstanbul',
  kopru_otoyol_kurus: 90000,
  tren_min_kurus: 50000,
  tren_max_kurus: 60000,
  tren_dakika: 205,
  tren_alt: 'Söğütlüçeşme → Eskişehir, standart bilet',
  otobus_min_kurus: 55000,
  otobus_max_kurus: 65000,
  otobus_dakika: 290,
  guncellendi: '2026-11-25',
};

describe('şehir', () => {
  it('anahtar veritabanındaki yol_sehir_anahtari ile aynı', () => {
    expect(sehirAnahtari('  İstanbul ')).toBe('istanbul');
    expect(sehirAnahtari('ESKİŞEHİR')).toBe('eskisehir');
    expect(sehirAnahtari('Afyon Karahisar')).toBe('afyon-karahisar');
    expect(sehirAnahtari('  ')).toBeNull();
  });

  it('çift yönsüz bulunur', () => {
    expect(ciftBul([eskisehir], 'İstanbul', 'Eskişehir')?.id).toBe('c1');
    expect(ciftBul([eskisehir], 'Eskişehir', 'istanbul')?.id).toBe('c1');
    expect(ciftBul([eskisehir], 'İstanbul', 'Bursa')).toBeNull();
    expect(ciftBul([eskisehir], 'İstanbul', 'İstanbul')).toBeNull();
  });

  it('KK1: aynı şehirde gizli (aynı place_id ya da aynı ad); kalkış bilinmiyorsa görünür', () => {
    const seyahat = { city_place_id: 'ChIJ-eskisehir', city_label: 'Eskişehir, Türkiye' };
    expect(farkliSehir({ place_id: 'ChIJ-istanbul', ad: 'İstanbul' }, seyahat)).toBe(true);
    expect(farkliSehir({ place_id: 'ChIJ-eskisehir', ad: 'Eskisehir' }, seyahat)).toBe(false);
    expect(farkliSehir({ place_id: 'ChIJ-baska-kimlik', ad: 'ESKİŞEHİR' }, seyahat)).toBe(false);
    expect(farkliSehir(null, seyahat)).toBe(true);
  });
});

describe('kartlar (KK4–KK7)', () => {
  const mesafe = { metre: 330_000, saniye: 13_200 };

  it('KK5: araba — yakıt = km × L/100 km × benzin; kişi başı aralık ±%10; süre Routes', () => {
    expect(yakitKurusu(330_000, ayarlar)).toBe(127_050); // 330 km × 7/100 × 55 ₺ = 1.270,50 ₺
    const k = arabaKarti({ ayarlar, cift: eskisehir, mesafe, kisi: 4, yon: 'gidisDonus' });
    expect(k.yakitKurus).toBe(254_100);
    expect(k.kopruKurus).toBe(180_000);
    expect(k.toplamKurus).toBe(434_100);
    // 4.341 ₺ / 4 = 1.085,25 → 977 … 1.194 → 10 ₺'ye yuvarlı.
    expect(k.minKurus).toBe(98_000);
    expect(k.maxKurus).toBe(119_000);
    expect(aralikMetni(k)).toBe('980–1.190 ₺');
    expect(sureSatiri(k)).toBe('3 sa 40 dk');
    expect(arabaAltSatiri(k, 4)).toBe("Yakıt ~2.540 ₺ · köprü ve otoyol ~1.800 ₺, 4'e bölünür");
  });

  it('KK5: köprü/otoyol girilmemişse "köprü ve otoyol hariç"', () => {
    const k = arabaKarti({ ayarlar, cift: { ...eskisehir, kopru_otoyol_kurus: null }, mesafe, kisi: 3, yon: 'gidisDonus' });
    expect(k.kopruKurus).toBeNull();
    expect(arabaAltSatiri(k, 3)).toBe("Yakıt ~2.540 ₺ · köprü ve otoyol hariç, 3'e bölünür");
  });

  it('KK4: tek yön bütün tutarları yarıya indirir', () => {
    const gd = yolListesi({ ayarlar, cift: eskisehir, mesafe, kisi: 4, yon: 'gidisDonus' });
    const ty = yolListesi({ ayarlar, cift: eskisehir, mesafe, kisi: 4, yon: 'tekYon' });
    const tren = (l: typeof gd) => l.kartlar.find((x) => x.tur === 'tren')!;
    expect(aralikMetni(tren(gd))).toBe('1.000–1.200 ₺');
    expect(aralikMetni(tren(ty))).toBe('500–600 ₺');
    expect(ty.kartlar[0].toplamKurus! * 2).toBe(gd.kartlar[0].toplamKurus);
  });

  it('KK6: kayıt olmayan tür çıkmaz; uçak yoksa "uçuş yok"; KK7 en eski güncelleme tarihi', () => {
    const l = yolListesi({ ayarlar, cift: eskisehir, mesafe, kisi: 4, yon: 'gidisDonus' });
    expect(l.kartlar.map((k) => k.tur)).toEqual(['araba', 'tren', 'otobus']);
    expect(l.ucusYok).toBe(true);
    expect(l.guncelleme).toBe('2026-11-25');
    expect(guncellemeMetni(l.guncelleme)).toBe('25 Kasım');
    expect(sureSatiri(l.kartlar[1])).toBe('3 sa 25 dk · istasyon yolları dahil');
    expect(sureSatiri(l.kartlar[2])).toBe('4 sa 50 dk · otogar yolları dahil');
    expect(l.kartlar[1].alt).toBe('Söğütlüçeşme → Eskişehir, standart bilet');
  });

  it('mesafe yoksa araba kartı yok; çift yoksa yalnız araba', () => {
    expect(yolListesi({ ayarlar, cift: eskisehir, mesafe: null, kisi: 4, yon: 'gidisDonus' }).kartlar.map((k) => k.tur)).toEqual(['tren', 'otobus']);
    const yalniz = yolListesi({ ayarlar, cift: null, mesafe, kisi: 2, yon: 'gidisDonus' });
    expect(yalniz.kartlar.map((k) => k.tur)).toEqual(['araba']);
    expect(yalniz.guncelleme).toBe('2026-11-29');
  });

  it('KK2: kişi 1–12', () => {
    expect(kisiSiniri(0)).toBe(1);
    expect(kisiSiniri(13)).toBe(12);
    expect(kisiSiniri(4)).toBe(4);
  });
});

describe('oylar (KK8–KK11)', () => {
  const uyeler = ['mert', 'ben', 'ayse', 'deniz'];
  const oy = (user_id: string, secenek: YolOyu['secenek'], dk: number): YolOyu => ({ user_id, secenek, updated_at: `2026-11-30T10:${String(dk).padStart(2, '0')}:00Z` });

  it('kart başına oy verenler (oy sırasıyla), tek lider, benim oyum, oy vermeyenler (ben hariç); ayrılan üyenin oyu sayılmaz', () => {
    const o = oyOzeti([oy('ben', 'araba', 2), oy('mert', 'araba', 1), oy('ayse', 'tren', 3), oy('gitti', 'tren', 0)], uyeler, 'ben', ['araba', 'tren', 'otobus']);
    expect(o.verenler.araba).toEqual(['mert', 'ben']);
    expect(o.verenler.tren).toEqual(['ayse']);
    expect(o.lider).toBe('araba');
    expect(o.benimOyum).toBe('araba');
    expect(o.vermeyenler).toEqual(['deniz']);
  });

  it('eşitlik ya da oy yoksa lider yok; düğme seçili karta göre', () => {
    const o = oyOzeti([oy('mert', 'araba', 1), oy('ayse', 'tren', 2)], uyeler, 'ben', ['araba', 'tren']);
    expect(o.lider).toBeNull();
    expect(ondeki(o.lider, 'tren', ['araba', 'tren'])).toBe('tren');
    expect(ondeki(null, null, ['araba', 'tren'])).toBe('araba');
    expect(ondeki(null, 'ucak', ['araba', 'tren'])).toBe('araba');
    expect(ondeki('tren', 'araba', ['araba', 'tren'])).toBe('tren');
  });

  it('görünmeyen kartın oyu lider seçmez', () => {
    const o = oyOzeti([oy('mert', 'ucak', 1), oy('ayse', 'ucak', 2), oy('ben', 'araba', 3)], uyeler, 'ben', ['araba', 'tren']);
    expect(o.lider).toBe('araba');
  });

  it('KK9: oy vermeyenler satırı', () => {
    expect(vermeyenlerMetni([])).toBeNull();
    expect(vermeyenlerMetni(['Deniz'])).toBe('Deniz henüz oy vermedi');
    expect(vermeyenlerMetni(['Deniz', 'Ayşe'])).toBe('Deniz ve Ayşe henüz oy vermedi');
    expect(vermeyenlerMetni(['Deniz', 'Ayşe', 'Mert'])).toBe('3 kişi henüz oy vermedi');
  });

  it('KK11: düğme ve sohbet metinleri', () => {
    expect(dugmeMetni('araba')).toBe('Arabayla devam et');
    expect(dugmeMetni('tren')).toBe('Trenle devam et');
    expect(dugmeMetni('otobus')).toBe('Otobüsle devam et');
    expect(gidiyoruzMetni('tren')).toBe('Trenle gidiyoruz');
    expect(gidiyoruzMetni('ucak')).toBe('Uçakla gidiyoruz');
  });
});

describe('taslak (KK12–KK13)', () => {
  it('toplam arabadakilere bölünür (10 ₺ yuvarlı): kanvastaki ~4.000 ₺ / 3 → ~1.330 ₺', () => {
    expect(taslakHesabi({ toplamKurus: 400_000 }, 3)).toEqual({ toplamKurus: 400_000, kisiBasiKurus: 133_000 });
    expect(taslakHesabi({ toplamKurus: 434_100 }, 4)).toEqual({ toplamKurus: 434_000, kisiBasiKurus: 109_000 });
    expect(taslakHesabi({ toplamKurus: 400_000 }, 0).kisiBasiKurus).toBe(400_000);
  });

  it('sürücü: arabaya oy verenlerden arabada olan ilki; yoksa arabadakilerin ilki', () => {
    expect(varsayilanSurucu(['ayse', 'mert'], ['mert', 'ben', 'ayse'])).toBe('ayse');
    expect(varsayilanSurucu(['deniz'], ['mert', 'ben'])).toBe('mert');
    expect(varsayilanSurucu([], [])).toBeNull();
  });
});

describe('harcama listesinde taslak (KK14–KK15)', () => {
  it('taslak gün toplamına girmez; alanı olmayan kayıt kesin sayılır', () => {
    const g = gunGruplari(
      [
        { created_at: '2026-11-30T10:00:00Z', tl_kurus: 1000 },
        { created_at: '2026-11-30T11:00:00Z', tl_kurus: 400_000, taslak: true },
        { created_at: '2026-11-30T12:00:00Z', tl_kurus: 500, taslak: false },
      ],
      (iso) => iso.slice(0, 10),
    );
    expect(g).toHaveLength(1);
    expect(g[0].toplam).toBe(1500);
    expect(g[0].harcamalar).toHaveLength(3);
  });

  it('yalnız sürücü kesinleştirir; sürücü ya da ekleyen siler; kesin harcamada taslak yetkisi yok', () => {
    const h = { odeyen_id: 'mert', olusturan: 'ayse', taslak: true };
    expect(taslakYetkisi(h, 'mert')).toEqual({ kesinlestirir: true, siler: true });
    expect(taslakYetkisi(h, 'ayse')).toEqual({ kesinlestirir: false, siler: true });
    expect(taslakYetkisi(h, 'deniz')).toEqual({ kesinlestirir: false, siler: false });
    expect(taslakYetkisi({ odeyen_id: 'mert', olusturan: 'mert' }, 'mert')).toEqual({ kesinlestirir: false, siler: false });
  });
});

describe('yayın güvenliği: migration canlıya gitmeden', () => {
  it('tablo yoksa (42P01 / PGRST205) giriş gizli; ağ hatası ya da satır yoksa da elde değer yoksa gizli', () => {
    expect(yolTablosuYok({ code: 'PGRST205' })).toBe(true);
    expect(yolTablosuYok({ code: '42P01' })).toBe(true);
    expect(yolTablosuYok({ code: '42501' })).toBe(false);
    expect(yolHazirMi({ data: undefined, isError: true, error: { code: 'PGRST205' } })).toBe(false);
    expect(yolHazirMi({ data: ayarlar, isError: true, error: { code: 'PGRST205' } })).toBe(false);
    expect(yolHazirMi({ data: undefined, isError: true, error: new TypeError('Network request failed') })).toBe(false);
    expect(yolHazirMi({ data: null, isError: false, error: null })).toBe(false);
    expect(yolHazirMi({ data: ayarlar, isError: false, error: null })).toBe(true);
    // Çevrimdışı: önceki değer elde ise giriş kalır (son değerler gösterilir).
    expect(yolHazirMi({ data: ayarlar, isError: true, error: new TypeError('Network request failed') })).toBe(true);
  });

  it('KK1 giriş: hazır değilse ya da aynı şehirse görünmez', () => {
    const seyahat = { city_place_id: 'ChIJ-eskisehir', city_label: 'Eskişehir' };
    const ist = { place_id: 'ChIJ-istanbul-1', ad: 'İstanbul' };
    expect(yolGirisi({ hazir: false, evYuklendi: true, evSehri: ist, seyahat }).gorunur).toBe(false);
    expect(yolGirisi({ hazir: true, evYuklendi: false, evSehri: null, seyahat }).gorunur).toBe(false);
    expect(yolGirisi({ hazir: true, evYuklendi: true, evSehri: ist, seyahat }).gorunur).toBe(true);
    expect(yolGirisi({ hazir: true, evYuklendi: true, evSehri: null, seyahat }).gorunur).toBe(true);
    expect(yolGirisi({ hazir: true, evYuklendi: true, evSehri: { place_id: 'ChIJ-eskisehir', ad: 'Eskişehir' }, seyahat }).gorunur).toBe(false);
  });

  it('ev şehri kaydı bozuksa yok sayılır', () => {
    expect(evSehriCoz(null)).toBeNull();
    expect(evSehriCoz('{')).toBeNull();
    expect(evSehriCoz(JSON.stringify({ place_id: 'kisa', ad: 'X' }))).toBeNull();
    expect(evSehriCoz(JSON.stringify({ place_id: 'ChIJ-istanbul-1', ad: ' İstanbul ' }))).toEqual({ place_id: 'ChIJ-istanbul-1', ad: 'İstanbul' });
  });
});
