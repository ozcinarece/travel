// #432 KK4: paylaşım linkinin önizleme metni (Cloudflare worker, scripts/web-paylasim-og.mjs) uygulamanın paylaşım mesajıyla
// aynı: başlık `paylasimBasligi` ("Ayşe'nin Eskişehir gezisi"), açıklama `paylasimOzeti` ("3 gün · 12 durak · 3 kişi gezdi").
// Worker TypeScript ve `t` kullanamadığı için ek ve metin kuralı orada kopya; bu test kopyanın ayrışmadığını denetler.
import { describe, expect, it, jest } from '@jest/globals';

import { hazirAyari, hazirMetni, ilgiEkli as workerIlgiEkli, onizlemeMetni, paylasimAyari } from '../../../../scripts/web-paylasim-og.mjs';
import { paylasimBasligi } from '@/components/paylasim/PaylasimCekmecesi';
import { paylasimOzeti, type KisiKipi } from '@/features/paylasim/baslik';
import tr from '@/i18n/tr.json';
import { ilgiEkli } from '@/lib/ek';

// Çekmecenin sorguları Supabase istemcisi kurar; burada yalnız saf başlık fonksiyonu kullanılır.
jest.mock('@/features/paylasim/sorgular', () => ({}));

const P = paylasimAyari(tr, { url: 'https://ornek.supabase.co', anahtar: 'x' });
const H = hazirAyari(tr, { url: 'https://ornek.supabase.co', anahtar: 'x' });

describe('paylaşım önizlemesi (#432 KK4)', () => {
  it('ilgi eki worker kopyasında aynı', () => {
    for (const ad of ['Ayşe', 'Mert', 'Okan', 'Ümit', 'Gül', 'Su', 'Ali', 'Deniz', 'Ece', 'Öykü', 'Işıl', 'Utku', 'İpek', 'Ozan', 'Ela', 'Bora', 'Zoë', 'Ece2', 'X', 'Nur']) {
      expect(workerIlgiEkli(ad)).toBe(ilgiEkli(ad));
    }
  });

  it('başlık ve açıklama uygulamanın mesajıyla aynı', () => {
    const kipler: KisiKipi[] = ['gidiyor', 'geziyor', 'gezdi'];
    for (const paylasan of ['Ayşe', 'Mert', null, 'Ece2'])
      for (const kip of kipler)
        for (const kisi of [1, 2, 5]) {
          const m = onizlemeMetni({ paylasan, sehir: 'Eskişehir', gun_sayisi: 3, durak_sayisi: 12, kisi_sayisi: kisi, kisi_kip: kip }, P.metin);
          expect(m?.baslik).toBe(paylasimBasligi(paylasan, 'Eskişehir'));
          expect(m?.aciklama).toBe(paylasimOzeti(3, 12, kisi, kip));
        }
  });

  // #808 KK2: hazır gezinin önizleme açıklaması girişsiz alıcı ekranının özet satırıyla aynı (kişi yok: "3 gün · 12 durak").
  it('hazır gezi açıklaması uygulamanın özet satırıyla aynı (#808)', () => {
    for (const [gun, durak] of [[1, 0], [1, 4], [3, 12], [7, 31]]) {
      const m = hazirMetni({ baslik: 'Eskişehir’de bir gün', sehir: 'Eskişehir', gun_sayisi: gun, durak_sayisi: durak }, H.metin);
      expect(m?.aciklama).toBe(paylasimOzeti(gun, durak, 0, 'gezdi'));
      expect(m?.baslik).toBe('Eskişehir’de bir gün');
    }
  });
});
