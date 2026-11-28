// #667 KK1 (`Plan_v13_Hazir`): "Planın hazır" kartının saf hesapları.
import { describe, expect, it } from '@jest/globals';

import { bosGunMetni, cagiriyorMetni, cubukEtiketi, hazirCubuklari, hazirTarihSatiri } from '@/features/plan/planHazir';
import { planKur } from '@/features/sihirbaz/planKur';
import { gunRengi } from '@/theme';

const gun = (index: number) => ({ id: `g${index}`, index });

describe('#667 KK1 Planın hazır kartı', () => {
  it('çubuklar gün sırasıyla; dolgu = süre / 8 sa (kanvas 09:30–14:30 → "4 durak · 5 sa", %62); boş gün "Boş"', () => {
    const tempolar = new Map([
      ['g1', { durakSayisi: 4, baslangic: '09:30', bitis: '14:30' }],
      ['g2', { durakSayisi: 3, baslangic: '10:00', bitis: '13:30' }],
    ]);
    const toplam = (id: string) => (id === 'g3' ? 0 : id === 'g4' ? 2 : 1);
    const c = hazirCubuklari([gun(3), gun(1), gun(2), gun(4)], tempolar, toplam);
    expect(c.map((x) => x.etiket)).toEqual(['1. gün', '2. gün', '3. gün', '4. gün']);
    expect(c[0]).toMatchObject({ alt: '4 durak · 5 sa', oran: 5 / 8, renk: gunRengi(1), bos: false });
    expect(Math.round(c[0].oran * 100)).toBe(63);
    expect(c[1]).toMatchObject({ alt: '3 durak · 3,5 sa', bos: false });
    expect(c[2]).toMatchObject({ alt: 'Boş', oran: 0, bos: true });
    // Durakları olup hepsi atlanan gün boş sayılmaz.
    expect(c[3]).toMatchObject({ alt: 'Hepsi atlandı', oran: 0, bos: false });
    expect(cubukEtiketi(c[2])).toBe('3. gün, Boş');
  });

  it('KK6 (#665): "Planı kur" 4 gün / 7 durak → çubuklar 2-2-2-1, boş gün yok, "birlikte dolduralım" yok', () => {
    const yedi = Array.from({ length: 7 }, (_, i) => ({ id: `m${i}`, lat: 39.76 + i * 0.03, lng: 30.52, dakika: 60 }));
    const gunler = [1, 2, 3, 4].map(gun);
    const plan = planKur(yedi, gunler);
    expect(plan.atanmamis).toEqual([]);
    // Planı kur'un dağılımını Program'ın tempo biçimine çevir: n durak, 09:30'dan durak başı 1 saat.
    const say = new Map(plan.gunler.map((g) => [g.gunId, g.mekanlar.length]));
    const tempolar = new Map([...say].map(([id, n]) => [id, { durakSayisi: n, baslangic: '09:30', bitis: `${String(9 + n).padStart(2, '0')}:30` }]));
    const c = hazirCubuklari(gunler, tempolar, (id) => say.get(id) ?? 0);
    expect(c.map((x) => x.alt)).toEqual(['2 durak · 2 sa', '2 durak · 2 sa', '2 durak · 2 sa', '1 durak · 1 sa']);
    expect(c.map((x) => Math.round(x.oran * 100))).toEqual([25, 25, 25, 13]);
    expect(c.some((x) => x.bos)).toBe(false);
    expect(bosGunMetni(c)).toBeNull();
  });

  it('8 saati aşan gün dolu çubuk', () => {
    const [c] = hazirCubuklari([gun(1)], new Map([['g1', { durakSayisi: 6, baslangic: '08:00', bitis: '19:00' }]]), () => 6);
    expect(c.oran).toBe(1);
    expect(c.alt).toBe('6 durak · 11 sa');
  });

  it('"N. günü birlikte dolduralım": boş gün yoksa yok; birden çok boş gün sıralanır', () => {
    expect(bosGunMetni([{ index: 1, bos: false }])).toBeNull();
    expect(bosGunMetni([{ index: 1, bos: false }, { index: 3, bos: true }])).toBe('3. günü birlikte dolduralım');
    expect(bosGunMetni([{ index: 3, bos: true }, { index: 4, bos: true }])).toBe('3. ve 4. günü birlikte dolduralım');
    expect(bosGunMetni([{ index: 2, bos: true }, { index: 3, bos: true }, { index: 4, bos: true }])).toBe('2., 3. ve 4. günü birlikte dolduralım');
  });

  it('"tarih · N gün"; tarihsiz seyahatte yalnız gün sayısı', () => {
    expect(hazirTarihSatiri({ start_date: '2027-01-07', end_date: '2027-01-09' }, 3)).toBe('7–9 Ocak · 3 gün');
    expect(hazirTarihSatiri({ start_date: null, end_date: null }, 2)).toBe('2 gün');
  });

  it('"X seni {şehir}\'e çağırıyor" eki şehirden; şehir yoksa ek yok', () => {
    expect(cagiriyorMetni('Ece', 'İzmir')).toBe("Ece seni İzmir'e çağırıyor");
    expect(cagiriyorMetni('Ece', 'Bursa')).toBe("Ece seni Bursa'ya çağırıyor");
    expect(cagiriyorMetni('Ece', '')).toBe('Ece seni çağırıyor');
  });
});
