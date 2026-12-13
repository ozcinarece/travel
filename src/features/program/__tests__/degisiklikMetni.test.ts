import { describe, expect, it } from '@jest/globals';

import type { Degisiklik } from '@/lib/tipler';

import { degisiklikGruplari, degisiklikMetni, degisiklikYok, geriAlinabilir, geriAlmaYetkisi, grupMetni } from '../degisiklikMetni';

const d = (id: number, ek: Partial<Degisiklik>): Degisiklik => ({ id, user_id: 'u1', entity: 'stops', entity_id: 's1', field: null, old: null, new: null, at: '2026-10-13T10:00:00Z', ...ek });

describe('Son değişiklikler (#141 KK6)', () => {
  const liste = [
    d(9, { field: 'day_id', old: 'g1', new: 'g2' }),
    d(8, { field: 'order_key', old: 'a0', new: 'b0' }),
    d(7, { entity: 'places', entity_id: 'p2', new: { place_id: 'x' }, at: '2026-10-13T09:00:00Z', user_id: 'u2' }),
    d(6, { field: 'completed_at', new: '2026-10-13T08:00:00Z', at: '2026-10-13T08:00:00Z' }),
  ];
  const k = { mekanAdi: (id: string | null | undefined) => (id === 'p1' ? 'Kurşunlu Külliyesi' : id === 'p2' ? 'Sazova Parkı' : '…'), gunNo: (g: string) => (g === 'g2' ? 2 : null), durakMekani: () => 'p1' };

  it('aynı an + kişi + satır tek grup; taşıma cümlesi gün numarasıyla', () => {
    const g = degisiklikGruplari(liste);
    expect(g.map((x) => [x.id, x.satirlar.length])).toEqual([
      [9, 2],
      [7, 1],
      [6, 1],
    ]);
    expect(grupMetni(g[0], k)).toBe('Kurşunlu Külliyesi mekanını 2. güne taşıdı');
    expect(grupMetni(g[1], k)).toBe('Sazova Parkı ekledi');
  });

  it('geri alınabilir: plan verisi evet, otomatik tamamlanma / üyelik hayır', () => {
    const g = degisiklikGruplari(liste);
    expect(geriAlinabilir(g[0])).toBe(true);
    expect(geriAlinabilir(g[1])).toBe(true);
    expect(geriAlinabilir(g[2])).toBe(false);
    expect(geriAlinabilir(degisiklikGruplari([d(1, { entity: 'members', entity_id: 'u3', new: {} })])[0])).toBe(false);
    expect(geriAlinabilir(degisiklikGruplari([d(1, { entity: 'days', entity_id: 'g1', field: 'start_time', old: '09:00', new: '10:00' })])[0])).toBe(true);
  });

  it('#183 harcama ve ödeşme: cümle, geri alma düğmesi yalnız yetkiliye (ekleyen / sahip; ödeşmede iki taraf)', () => {
    const ekleme = degisiklikGruplari([d(1, { entity: 'harcamalar', entity_id: 'h1', user_id: 'ayse', new: { aciklama: 'Tramvay', tl_kurus: 9000, olusturan: 'ayse' } })])[0];
    expect(grupMetni(ekleme, k)).toBe('"Tramvay" harcamasını ekledi · 90 ₺');
    expect(geriAlinabilir(ekleme)).toBe(true);
    expect(geriAlmaYetkisi(ekleme, 'ayse', false)).toBe(true);
    expect(geriAlmaYetkisi(ekleme, 'mert', false)).toBe(false);
    expect(geriAlmaYetkisi(ekleme, 'mert', true)).toBe(true);
    const odesme = degisiklikGruplari([d(2, { entity: 'odesmeler', entity_id: 'o1', user_id: 'ayse', new: { kimden: 'ayse', kime: 'ben', tl_kurus: 21333 } })])[0];
    expect(grupMetni(odesme, k)).toBe('bir ödeşmeyi işaretledi · 213,33 ₺');
    expect(geriAlmaYetkisi(odesme, 'ben', false)).toBe(true);
    expect(geriAlmaYetkisi(odesme, 'mert', true)).toBe(false);
    // Düzenleme (alan satırı) — değişikliği yapan ya da sahip.
    const duzenleme = degisiklikGruplari([d(3, { entity: 'harcamalar', entity_id: 'h1', user_id: 'ayse', field: 'tl_kurus', old: 9000, new: 12000 })])[0];
    expect(grupMetni(duzenleme, k)).toBe('bir harcamayı değiştirdi');
    expect(geriAlmaYetkisi(duzenleme, 'ayse', false)).toBe(true);
    expect(geriAlmaYetkisi(duzenleme, 'mert', false)).toBe(false);
  });
});

describe('#1522 taslak harcama satırı ve Geri al yetkisi', () => {
  const k = { mekanAdi: () => '…', gunNo: () => null, durakMekani: () => null };
  const taslak = { aciklama: 'Araba', tl_kurus: 120000, olusturan: 'ayse', odeyen_id: 'mert', taslak: true };

  it('KK2: silinen ya da eklenen taslak "taslak" der; kesin harcama aynı kalır', () => {
    const sil = degisiklikGruplari([d(1, { entity: 'harcamalar', entity_id: 'h1', user_id: 'mert', old: taslak })])[0];
    expect(grupMetni(sil, k)).toBe('"Araba" taslağını sildi');
    const ekle = degisiklikGruplari([d(2, { entity: 'harcamalar', entity_id: 'h1', user_id: 'ayse', new: taslak })])[0];
    expect(grupMetni(ekle, k)).toBe('"Araba" taslağını ekledi · 1.200 ₺');
    const adsiz = degisiklikGruplari([d(3, { entity: 'harcamalar', entity_id: 'h2', user_id: 'mert', old: { ...taslak, aciklama: ' ' } })])[0];
    expect(grupMetni(adsiz, k)).toBe('bir taslağı sildi');
    const kesin = degisiklikGruplari([d(4, { entity: 'harcamalar', entity_id: 'h3', user_id: 'mert', old: { ...taslak, taslak: false } })])[0];
    expect(grupMetni(kesin, k)).toBe('"Araba" harcamasını sildi');
  });

  it('KK3: taslağı silen sürücü ekleyen ya da sahip değilse Geri al görmez (sunucu 42501 verir)', () => {
    const sil = degisiklikGruplari([d(1, { entity: 'harcamalar', entity_id: 'h1', user_id: 'mert', old: taslak })])[0];
    expect(geriAlmaYetkisi(sil, 'mert', false)).toBe(false);
    expect(geriAlmaYetkisi(sil, 'ayse', false)).toBe(true);
    expect(geriAlmaYetkisi(sil, 'mert', true)).toBe(true);
    // Ekleyenin hesabı silinmişse (olusturan boş) sunucu yalnız sahibe izin verir.
    const sahipsiz = degisiklikGruplari([d(2, { entity: 'harcamalar', entity_id: 'h2', user_id: 'mert', old: { ...taslak, olusturan: null } })])[0];
    expect(geriAlmaYetkisi(sahipsiz, 'mert', false)).toBe(false);
    expect(geriAlmaYetkisi(sahipsiz, 'mert', true)).toBe(true);
  });
});

describe('#200 Günlere dağıt tek kayıt', () => {
  const k = { mekanAdi: () => '…', gunNo: () => null, durakMekani: () => null };
  it('cümle: kaç mekan, süre kısaltma ve gün uzatma; geri alınabilir, geri alması geri alınmaz', () => {
    const dagit = degisiklikGruplari([d(1, { entity: 'dagit', entity_id: 't1', new: { mekan: 12, kisalt: true, uzat: false } })])[0];
    expect(grupMetni(dagit, k)).toBe('12 mekanı günlere dağıttı · süreleri kısalttı');
    expect(grupMetni(degisiklikGruplari([d(2, { entity: 'dagit', entity_id: 't1', new: { mekan: 9, kisalt: false, uzat: true } })])[0], k)).toBe('9 mekanı günlere dağıttı · günleri uzattı');
    expect(geriAlinabilir(dagit)).toBe(true);
    const geri = degisiklikGruplari([d(3, { entity: 'dagit_geri', entity_id: 't1', old: { mekan: 12 } })])[0];
    expect(grupMetni(geri, k)).toBe('günlere dağıtımı geri aldı');
    expect(geriAlinabilir(geri)).toBe(false);
  });
});

describe('#160 KK1: ad değişikliği akışa düşmez', () => {
  const k = { mekanAdi: () => '…', gunNo: () => null, durakMekani: () => null };
  it('yalnız display_name değişen üyelik kaydı görünmez; katıldı, ayrıldı, rol bugünkü gibi', () => {
    const g = degisiklikGruplari([
      d(5, { entity: 'members', entity_id: 'u3', field: 'display_name', old: 'Mert', new: 'Mert K.', at: '2026-10-13T12:00:00Z' }),
      d(4, { entity: 'members', entity_id: 'u3', field: 'role', old: 'editor', new: 'viewer', at: '2026-10-13T11:00:00Z' }),
      d(3, { entity: 'members', entity_id: 'u4', new: { user_id: 'u4' }, at: '2026-10-13T10:00:00Z' }),
      d(2, { entity: 'members', entity_id: 'u5', old: { user_id: 'u5' }, at: '2026-10-13T09:00:00Z' }),
    ]);
    expect(g.map((x) => x.id)).toEqual([4, 3, 2]);
    expect(g.map((x) => grupMetni(x, k))).toEqual(['üyeliği değişti', 'katıldı', 'ayrıldı']);
  });

  it('aynı anda ad ve rol değişirse grup rol satırıyla kalır', () => {
    const g = degisiklikGruplari([
      d(7, { entity: 'members', entity_id: 'u3', field: 'display_name', old: 'Mert', new: 'Mert K.' }),
      d(6, { entity: 'members', entity_id: 'u3', field: 'role', old: 'editor', new: 'viewer' }),
    ]);
    expect(g).toHaveLength(1);
    expect(g[0].satirlar.map((x) => x.field)).toEqual(['role']);
  });
});

describe('#160 (#354 inceleme): boş hal', () => {
  it('yükleniyorken gösterilmez; kayıt yoksa ya da hepsi ad değişikliğiyse "değişiklik yok"', () => {
    expect(degisiklikYok(undefined)).toBe(false);
    expect(degisiklikYok([])).toBe(true);
    expect(degisiklikYok([d(9, { entity: 'members', entity_id: 'u3', field: 'display_name', old: 'Mert', new: 'Mert K.' })])).toBe(true);
    expect(degisiklikYok([d(9, { entity: 'members', entity_id: 'u3', field: 'display_name' }), d(8, { entity: 'members', entity_id: 'u3', field: 'role' })])).toBe(false);
  });
});

describe('#517 KK1: paylaşım linki kaydı', () => {
  const ad = () => '…';
  it('link oluşunca ve kapanınca gri satır cümlesi; geri alınamaz', () => {
    const acildi = d(1, { entity: 'gezi_paylasim', entity_id: 'g1', field: 'acik', old: null, new: true });
    const kapandi = d(2, { entity: 'gezi_paylasim', entity_id: 'g1', field: 'acik', old: true, new: false });
    expect(degisiklikMetni(acildi, ad)).toBe('geziyi linkle paylaştı');
    expect(degisiklikMetni(kapandi, ad)).toBe('paylaşım linkini kapattı');
    expect(geriAlinabilir(degisiklikGruplari([acildi])[0])).toBe(false);
    expect(geriAlinabilir(degisiklikGruplari([kapandi])[0])).toBe(false);
  });
});
