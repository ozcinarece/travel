// #920 Harita v33 (kanvas `Harita_v33_Buyuk` · `Harita_v33_Yarim` · `Harita_v33_Secili`): üç yükseklikli alt sayfanın saf
// kuralları — yükseklikler (KK2), en yakın yüksekliğe oturma ve fırlatma (KK3), başlığa dokunma (KK3), yer kartını aşağı çekip
// kapatma ve Android geri (KK5), klavye (KK8), ekran okuyucu metni (KK9), sayfa başlığı ve kartın alt metni; açık / kapalı
// sorgusunun cihaza yazılmaması (KK6, PRD §7).
import { describe, expect, it } from '@jest/globals';

import {
  basliktaDokun,
  FIRLATMA_HIZI,
  geriTusu33,
  halSirasi,
  KART_KAPATMA_YOLU,
  kartAltMetni,
  kartKapanirMi,
  klavyeAcilincaHal,
  komsuHal,
  oturmaHali33,
  sayfaBasligi,
  sinirla33,
  tutamakErisimi,
  YARIM_ORAN,
  yukseklikler33,
} from '@/features/yerler/haritaV33';
import { saklanabilir } from '@/lib/kaliciOnbellek';

// Kanvas: 844 pt ekran, alt menü 84 → alan 760; kısa 96; arama satırının altı (50 + 48) + 8.
const Y = yukseklikler33({ alan: 760, kisa: 96, ustPay: 106 });

describe('KK2 · yükseklikler', () => {
  it('kanvas ölçüleri: kısa 96, yarım ≈ 350 (alanın %46\'sı), tam = alan − arama satırı', () => {
    expect(Y).toEqual({ kisa: 96, yarim: Math.round(760 * YARIM_ORAN), tam: 654 });
    expect(Y.yarim).toBe(350);
    // Kısa sayfada harita ekranın yaklaşık %75'i (alt menü dahil 844 pt ekranda).
    expect((844 - 84 - Y.kisa) / 844).toBeGreaterThan(0.75);
  });

  it('küçük alanda üç yükseklik birbirine binmez (kısa < yarım < tam)', () => {
    const k = yukseklikler33({ alan: 300, kisa: 150, ustPay: 120 });
    expect(k.kisa).toBeLessThan(k.yarim);
    expect(k.yarim).toBeLessThan(k.tam);
  });

  it('sürüklenen sayfa kısa ile tam arasında kalır (hedefi geçmez)', () => {
    expect(sinirla33(20, Y)).toBe(Y.kisa);
    expect(sinirla33(900, Y)).toBe(Y.tam);
    expect(sinirla33(300, Y)).toBe(300);
  });
});

describe('KK3 · bırakınca oturma', () => {
  it('yavaş bırakışta en yakın yükseklik', () => {
    expect(oturmaHali33(120, 0, Y)).toBe('kisa');
    expect(oturmaHali33(240, 0, Y)).toBe('yarim');
    expect(oturmaHali33(330, -200, Y)).toBe('yarim');
    expect(oturmaHali33(520, 100, Y)).toBe('tam');
    expect(oturmaHali33(Y.tam, 0, Y)).toBe('tam');
  });

  it('hızlı yukarı fırlatma bir üst yüksekliğe (kısa → yarım, yarım → tam); yarımı atlamaz', () => {
    expect(oturmaHali33(Y.kisa + 10, FIRLATMA_HIZI, Y)).toBe('yarim');
    expect(oturmaHali33(Y.yarim, FIRLATMA_HIZI + 500, Y)).toBe('tam');
    expect(oturmaHali33(Y.yarim + 20, FIRLATMA_HIZI, Y)).toBe('tam');
  });

  it('hızlı aşağı fırlatma bir alt yüksekliğe (tam → yarım, yarım → kısa)', () => {
    expect(oturmaHali33(Y.tam - 10, -FIRLATMA_HIZI, Y)).toBe('yarim');
    expect(oturmaHali33(Y.yarim, -FIRLATMA_HIZI, Y)).toBe('kisa');
    expect(oturmaHali33(Y.kisa, -3000, Y)).toBe('kisa');
  });

  it('fırlatma eşiğinin hemen altı fırlatma sayılmaz (en yakın)', () => {
    expect(oturmaHali33(Y.kisa + 10, FIRLATMA_HIZI - 1, Y)).toBe('kisa');
  });

  it('başlığa dokunma: kısa → yarım → tam → yarım', () => {
    expect(basliktaDokun('kisa')).toBe('yarim');
    expect(basliktaDokun('yarim')).toBe('tam');
    expect(basliktaDokun('tam')).toBe('yarim');
  });

  it('ekran okuyucu artır / azalt bir yükseklik; uçta yerinde', () => {
    expect(komsuHal('kisa', 1)).toBe('yarim');
    expect(komsuHal('tam', 1)).toBe('tam');
    expect(komsuHal('yarim', -1)).toBe('kisa');
    expect(komsuHal('kisa', -1)).toBe('kisa');
    expect([halSirasi('kisa'), halSirasi('yarim'), halSirasi('tam')]).toEqual([0, 1, 2]);
  });
});

describe('KK5 · yer kartı ve Android geri', () => {
  it('kart az çekilince yerine oturur; yeterince çekilince ya da aşağı fırlatılınca kapanır', () => {
    expect(kartKapanirMi(KART_KAPATMA_YOLU - 1, 0)).toBe(false);
    expect(kartKapanirMi(KART_KAPATMA_YOLU, 0)).toBe(true);
    expect(kartKapanirMi(10, FIRLATMA_HIZI)).toBe(true);
    expect(kartKapanirMi(10, -FIRLATMA_HIZI)).toBe(false);
  });

  it('geri: kart açıksa kart kapanır; sayfa büyükse kısaya iner; kısa ve kartsızken olağan geri', () => {
    expect(geriTusu33({ kartAcik: true, hal: 'tam' })).toBe('kartiKapat');
    expect(geriTusu33({ kartAcik: true, hal: 'kisa' })).toBe('kartiKapat');
    expect(geriTusu33({ kartAcik: false, hal: 'tam' })).toBe('kisalt');
    expect(geriTusu33({ kartAcik: false, hal: 'yarim' })).toBe('kisalt');
    expect(geriTusu33({ kartAcik: false, hal: 'kisa' })).toBeNull();
  });

  it('kartın alt metni: "kategori · otele km · süre" ve ulaşım biçimi (yakın: yürüyüş, uzak: araba)', () => {
    const otel = { lat: 40.735, lng: 31.607 };
    expect(kartAltMetni('Çarşı', { lat: 40.742, lng: 31.611 }, otel, null)).toMatch(/^Çarşı · otele .+ · ~\d+ dk yürüyüş$/);
    expect(kartAltMetni('Doğa', { lat: 40.61, lng: 31.28 }, otel, null)).toMatch(/^Doğa · otele \d+ km · ~.+ araba$/);
    // Otel yoksa satırla aynı ("merkeze X km", süre yok).
    expect(kartAltMetni('Doğa', { lat: 40.61, lng: 31.28 }, null, otel)).toMatch(/^Doğa · merkeze \d+ km$/);
    expect(kartAltMetni('Doğa', { lat: null, lng: null }, otel, null)).toBe('Doğa');
  });
});

describe('KK6 · açık / kapalı saklanmaz', () => {
  it('kartın sorgusu (tam-yer, Google Details) cihaz önbelleğine yazılmaz', () => {
    expect(saklanabilir(['tam-yer', 'ChIJ-x', 'Europe/Istanbul'])).toBe(false);
  });
});

describe('KK8 · KK9', () => {
  it('klavye açılınca sayfa kısaya iner', () => {
    expect(klavyeAcilincaHal('tam')).toBe('kisa');
    expect(klavyeAcilincaHal('yarim')).toBe('kisa');
  });

  it('tutamak "Liste, yarım açık, açmak için iki kez dokun" gibi okunur; tamken küçültmeyi söyler', () => {
    expect(tutamakErisimi('yarim')).toEqual({ etiket: 'Liste', deger: 'yarım açık', ipucu: 'Açmak için iki kez dokun.' });
    expect(tutamakErisimi('kisa').deger).toBe('kısa');
    // Sayfa başlığı da okunur.
    expect(tutamakErisimi('yarim', 'Merkezde 8 yer').etiket).toBe('Merkezde 8 yer, liste');
    expect(tutamakErisimi('tam')).toEqual({ etiket: 'Liste', deger: 'tam açık', ipucu: 'Küçültmek için iki kez dokun.' });
  });
});

describe('KK2 · sayfa başlığı', () => {
  it('"Merkezde 8 yer", bölge ve il adında bulunma eki, elle gezinmede "Bu alanda"', () => {
    expect(sayfaBasligi({ bolgeAdi: 'Merkez', merkez: true, sayi: 8 })).toBe('Merkezde 8 yer');
    expect(sayfaBasligi({ bolgeAdi: 'Gölcük', merkez: false, sayi: 4 })).toBe("Gölcük'te 4 yer");
    expect(sayfaBasligi({ bolgeAdi: 'Bolu', merkez: false, sayi: 23 })).toBe("Bolu'da 23 yer");
    expect(sayfaBasligi({ bolgeAdi: null, merkez: false, sayi: 3 })).toBe('Bu alanda 3 yer');
    expect(sayfaBasligi({ bolgeAdi: 'Bölge 7', merkez: false, sayi: 2 })).toBe('Bölge 7 · 2 yer');
  });
});
