import { describe, expect, it } from '@jest/globals';

import { harcamaOzeti, kesinler, netBakiyeler, sadelestir, type Harcama } from '../hesap';

// #737 KK14: taslak harcama (araba yolu tahmini) bakiyeye, hesaplaşmaya ve toplamlara girmez (sunucuda seyahat_net ile aynı).
const harcama = (id: string, odeyen_id: string, tl_kurus: number, paylar: [string, number][], taslak?: boolean): Harcama => ({
  id,
  trip_id: 't',
  aciklama: '',
  tutar_kurus: tl_kurus,
  para_birimi: 'TRY',
  tl_kurus,
  kategori: 'ulasim',
  odeyen_id,
  stop_id: null,
  fis_yolu: null,
  olusturan: odeyen_id,
  created_at: '2026-12-05T09:00:00Z',
  updated_at: '2026-12-05T09:00:00Z',
  taslak,
  harcama_paylari: paylar.map(([user_id, pay_kurus]) => ({ user_id, pay_kurus })),
});

const kahve = harcama('k', 'ece', 3000, [
  ['ece', 1500],
  ['mert', 1500],
]);
const yol = harcama(
  'y',
  'mert',
  400000,
  [
    ['ece', 133333],
    ['mert', 133334],
    ['deniz', 133333],
  ],
  true,
);

describe('#737 KK14 taslak harcama', () => {
  it('kesinler: taslak çıkar, alanı olmayan eski kayıt kalır', () => {
    expect(kesinler([kahve, yol]).map((h) => h.id)).toEqual(['k']);
  });

  it('bakiye ve hesaplaşma taslağı saymaz', () => {
    const net = netBakiyeler([kahve, yol], []);
    expect(Object.fromEntries(net)).toEqual({ ece: 1500, mert: -1500 });
    expect(sadelestir(net)).toEqual([{ kimden: 'mert', kime: 'ece', tutar: 1500 }]);
  });

  it('kesinleşince bakiyeye girer', () => {
    const net = netBakiyeler([kahve, { ...yol, taslak: false }], []);
    expect(net.get('mert')).toBe(-1500 + 400000 - 133334);
  });

  it('özet toplamı ve bugünün harcamaları taslaksız', () => {
    const ozet = harcamaOzeti({ harcamalar: [yol, kahve], odesmeler: [], benId: 'ece', bugun: '2026-12-05', gununTarihi: (iso) => iso.slice(0, 10) });
    expect(ozet.toplam).toBe(3000);
    expect(ozet.bugunToplam).toBe(3000);
    expect(ozet.sonBugun?.id).toBe('k');
    expect(ozet.benimNet).toBe(1500);
  });
});
