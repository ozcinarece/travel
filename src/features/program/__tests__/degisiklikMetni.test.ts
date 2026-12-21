import { describe, expect, it } from '@jest/globals';

import type { Degisiklik } from '@/lib/tipler';

import { degisiklikGruplari, degisiklikMetni, degisiklikYok, geriAlinabilir, geriAlmaYetkisi, grupMetni, zamanMetni } from '../degisiklikMetni';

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

describe('#1531 kesinleştirme kaydı geri alınmaz', () => {
  // Sürücünün kesinleştirmesi (harcama_kesinlestir) tek işlemde alan kayıtları yazar; aralarında `taslak` satırı vardır.
  const an = '2026-10-13T11:00:00Z';
  const kesinlestirme = degisiklikGruplari([
    d(1, { entity: 'harcamalar', entity_id: 'h1', user_id: 'mert', at: an, field: 'tl_kurus', old: 120000, new: 135000 }),
    d(2, { entity: 'harcamalar', entity_id: 'h1', user_id: 'mert', at: an, field: 'taslak', old: true, new: false }),
    d(3, { entity: 'harcamalar', entity_id: 'h1', user_id: 'mert', at: an, field: 'updated_at', old: '2026-10-13T09:00:00Z', new: an }),
  ]);

  it('KK1: kesinleştirme grubu tek grup ve geri alınamaz; sürücü de sahip de düğmeyi görmez', () => {
    expect(kesinlestirme).toHaveLength(1);
    // Düzeltmeden önce burada true dönüyordu ve geriAlmaYetkisi sürücüye (g.kim) evet diyordu: düğme göründü, sunucu 22023 verdi.
    expect(geriAlmaYetkisi(kesinlestirme[0], 'mert', false)).toBe(true);
    expect(geriAlinabilir(kesinlestirme[0])).toBe(false);
    const yalnizTaslak = degisiklikGruplari([d(3, { entity: 'harcamalar', entity_id: 'h2', user_id: 'mert', field: 'taslak', old: true, new: false })])[0];
    expect(geriAlinabilir(yalnizTaslak)).toBe(false);
  });

  it('KK2: öteki harcama kayıtları (ekleme, silme, alan düzenleme) geri alınabilir kalır', () => {
    const satir = { aciklama: 'Yemek', tl_kurus: 9000, olusturan: 'ayse', odeyen_id: 'ayse', taslak: false };
    const ekleme = degisiklikGruplari([d(4, { entity: 'harcamalar', entity_id: 'h4', user_id: 'ayse', new: satir })])[0];
    const silme = degisiklikGruplari([d(5, { entity: 'harcamalar', entity_id: 'h5', user_id: 'ayse', old: satir })])[0];
    const taslakSilme = degisiklikGruplari([d(6, { entity: 'harcamalar', entity_id: 'h6', user_id: 'ayse', old: { ...satir, taslak: true } })])[0];
    const duzenleme = degisiklikGruplari([
      d(7, { entity: 'harcamalar', entity_id: 'h7', user_id: 'ayse', at: an, field: 'tl_kurus', old: 9000, new: 12000 }),
      d(8, { entity: 'harcamalar', entity_id: 'h7', user_id: 'ayse', at: an, field: 'aciklama', old: 'Yemek', new: 'Akşam yemeği' }),
    ])[0];
    for (const g of [ekleme, silme, taslakSilme, duzenleme]) expect(geriAlinabilir(g)).toBe(true);
  });
});

describe('#1532 kesin harcama metinleri', () => {
  const ad = () => '…';
  it('KK2: adsız ekleme "bir harcama ekledi"; silme ve değiştirme aynı kalır', () => {
    expect(degisiklikMetni(d(1, { entity: 'harcamalar', new: { aciklama: '  ' } }), ad)).toBe('bir harcama ekledi');
    expect(degisiklikMetni(d(2, { entity: 'harcamalar', new: { tl_kurus: 9000 } }), ad)).toBe('bir harcama ekledi · 90 ₺');
    expect(degisiklikMetni(d(3, { entity: 'harcamalar', old: { tl_kurus: 9000 } }), ad)).toBe('bir harcamayı sildi');
    expect(degisiklikMetni(d(4, { entity: 'harcamalar', field: 'tl_kurus', old: 9000, new: 12000 }), ad)).toBe('bir harcamayı değiştirdi');
  });
  it('KK2: adlı ekleme ve silme aynı kalır', () => {
    expect(degisiklikMetni(d(5, { entity: 'harcamalar', new: { aciklama: 'Tramvay', tl_kurus: 9000 } }), ad)).toBe('"Tramvay" harcamasını ekledi · 90 ₺');
    expect(degisiklikMetni(d(6, { entity: 'harcamalar', old: { aciklama: 'Tramvay' } }), ad)).toBe('"Tramvay" harcamasını sildi');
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

describe('#1549 değişiklik metinleri tr.json\'da', () => {
  const ad = (id: string | null | undefined) => (id === 'p1' ? 'Sazova Parkı' : '…');
  // Alan satırlarında `old` dolu; geri alma dallarında ikisi de boş. Boş `old`/`new`'li alan kayıtları #1553 bloğunda.
  const m = (ek: Partial<Degisiklik>) => degisiklikMetni(d(1, ek), ad);
  it('KK1: her dalın cümlesi bugünküyle aynı', () => {
    expect([
      m({ entity: 'places', entity_id: 'p1', new: {} }),
      m({ entity: 'places', old: {} }),
      m({ entity: 'places', entity_id: 'p1', field: 'note', old: 'a', new: 'b' }),
      m({ entity: 'places', entity_id: 'p1', field: 'default_minutes', old: 30, new: 45 }),
      m({ entity: 'places', entity_id: 'p1', field: 'kategori', old: 'a', new: 'b' }),
      m({ new: { place_ref: 'p1' } }),
      m({ old: { place_ref: 'p1' } }),
      m({ field: 'arrived_at', old: 'önceki', new: '2026-10-13T08:00:00Z' }),
      m({ field: 'arrived_at', old: null, new: null }),
      m({ field: 'completed_at', old: 'önceki', new: '2026-10-13T08:00:00Z' }),
      m({ field: 'completed_at', old: null, new: null }),
      m({ field: 'skipped', old: 'önceki', new: true }),
      m({ field: 'skipped', old: null, new: null }),
      m({ field: 'day_id', old: 'g1', new: 'g2' }),
      m({ field: 'order_key', old: 'a0', new: 'b0' }),
      m({ field: 'minutes', old: 30, new: 50 }),
      m({ field: 'note', old: 'a', new: 'b' }),
      m({ entity: 'days', new: {} }),
      m({ entity: 'days', old: {} }),
      m({ entity: 'days', field: 'start_time', old: '09:00:00', new: '08:30:00' }),
      m({ entity: 'days', field: 'order_manual', old: 'önceki', new: true }),
      m({ entity: 'days', field: 'order_manual', old: null, new: null }),
      m({ entity: 'days', field: 'start_stay_id', old: 'k0', new: 'k1' }),
      m({ entity: 'days', field: 'end_stay_id', old: 'k0', new: 'k1' }),
      m({ entity: 'days', field: 'note', old: 'a', new: 'b' }),
      m({ entity: 'stays', new: {} }),
      m({ entity: 'stays', old: {} }),
      m({ entity: 'stays', field: 'name', old: 'a', new: 'b' }),
      m({ entity: 'members', new: {} }),
      m({ entity: 'members', old: {} }),
      m({ entity: 'members', field: 'role', old: 'member', new: 'owner' }),
      m({ entity: 'trips', field: 'hotel_place_id', old: 'w', new: 'x' }),
      m({ entity: 'trips', field: 'title', old: 'a', new: 'b' }),
      m({ entity: 'trips', field: null, old: null, new: null }),
      m({ entity: 'dagit', new: { mekan: 4 } }),
      m({ entity: 'dagit', new: { mekan: 4, kisalt: true, uzat: true } }),
      m({ entity: 'dagit', new: null }),
      m({ entity: 'dagit_geri', new: {} }),
      m({ entity: 'odesmeler', new: { tl_kurus: 15000 } }),
      m({ entity: 'odesmeler', new: {} }),
      m({ entity: 'odesmeler', old: {} }),
      m({ entity: 'odesmeler', field: 'tl_kurus', old: 1, new: 2 }),
      m({ entity: 'bilinmeyen' }),
    ]).toEqual([
      'Sazova Parkı ekledi',
      'bir mekanı listeden çıkardı',
      'Sazova Parkı için not yazdı',
      'Sazova Parkı süresini 45 dk yaptı',
      'Sazova Parkı bilgisini değiştirdi',
      'Sazova Parkı mekanını bir güne ekledi',
      'bir durağı günden çıkardı',
      'bir durağa vardı',
      'varış işaretini geri aldı',
      'bir durağı tamamladı',
      'tamamlamayı geri aldı',
      'bir durağı atladı',
      'atlamayı geri aldı',
      'bir durağı başka güne aldı',
      'sırayı değiştirdi',
      'bir durağın süresini 50 dk yaptı',
      'bir durağı değiştirdi',
      'gün ekledi',
      'bir günü sildi',
      'gün başlangıcını 08:30 yaptı',
      'sırayı elle düzenledi',
      'en kısa rotaya dizdi',
      'günün otelini değiştirdi',
      'günün otelini değiştirdi',
      'günü değiştirdi',
      'bir otel ekledi',
      'bir oteli kaldırdı',
      'bir oteli değiştirdi',
      'katıldı',
      'ayrıldı',
      'üyeliği değişti',
      'oteli değiştirdi',
      'seyahati değiştirdi',
      'seyahati değiştirdi',
      '4 mekanı günlere dağıttı',
      '4 mekanı günlere dağıttı · süreleri kısalttı · günleri uzattı',
      '0 mekanı günlere dağıttı',
      'günlere dağıtımı geri aldı',
      'bir ödeşmeyi işaretledi · 150 ₺',
      'bir ödeşmeyi işaretledi',
      'bir ödeşmeyi geri aldı',
      'bir ödeşmeyi değiştirdi',
      'bir değişiklik yaptı',
    ]);
  });
  it('KK1: taşıma cümlesi ve zaman metni aynı', () => {
    const tasi = (gun: number | null) =>
      grupMetni(degisiklikGruplari([d(1, { field: 'day_id', old: 'g1', new: 'g2' })])[0], { mekanAdi: ad, gunNo: () => gun, durakMekani: () => 'p1' });
    expect(tasi(2)).toBe('Sazova Parkı mekanını 2. güne taşıdı');
    expect(tasi(null)).toBe('Sazova Parkı mekanını başka güne aldı');
    const simdi = Date.parse('2026-10-13T10:00:00Z');
    expect(['2026-10-13T10:00:20Z', '2026-10-13T09:45:00Z', '2026-10-13T07:00:00Z', '2026-10-10T10:00:00Z'].map((x) => zamanMetni(x, simdi))).toEqual([
      'şimdi',
      '15 dk önce',
      '3 sa önce',
      '3 gün önce',
    ]);
  });
});

describe('#1549 KK2 adlı harcama değişikliği', () => {
  const ad = () => '…';
  const liste: Record<string, { aciklama: string; taslak?: boolean }> = { h1: { aciklama: 'Tramvay' }, h2: { aciklama: '  ' }, h3: { aciklama: 'Benzin', taslak: true } };
  const harcama = (id: string) => liste[id];
  const degisti = (id: string) => d(1, { entity: 'harcamalar', entity_id: id, field: 'tl_kurus', old: 9000, new: 12000 });
  it('KK3: açıklaması olan kesin harcama adıyla, tırnakla', () => {
    expect(degisiklikMetni(degisti('h1'), ad, harcama)).toBe('"Tramvay" harcamasını değiştirdi');
    const g = degisiklikGruplari([degisti('h1'), d(2, { entity: 'harcamalar', entity_id: 'h1', field: 'updated_at', old: 'a', new: 'b' })])[0];
    expect(grupMetni(g, { mekanAdi: ad, gunNo: () => null, durakMekani: () => null, harcama })).toBe('"Tramvay" harcamasını değiştirdi');
  });
  it('KK3: adsız, taslak, listede olmayan ya da kaynak verilmeyen harcama "bir harcamayı değiştirdi"', () => {
    for (const id of ['h2', 'h3', 'yok']) expect(degisiklikMetni(degisti(id), ad, harcama)).toBe('bir harcamayı değiştirdi');
    expect(degisiklikMetni(degisti('h1'), ad)).toBe('bir harcamayı değiştirdi');
  });
});

describe('#1553 alan kaydında boş old/new ekleme ya da silme sayılmaz', () => {
  const ad = (id: string | null | undefined) => (id === 'p1' ? 'Sazova Parkı' : '…');
  const m = (ek: Partial<Degisiklik>, harcama?: Parameters<typeof degisiklikMetni>[2]) => degisiklikMetni(d(1, ek), ad, harcama);
  const an = '2026-10-13T08:00:00Z';

  it('KK2: durak ve gün alan kayıtları kendi cümlesini verir', () => {
    expect(m({ field: 'arrived_at', old: null, new: an })).toBe('bir durağa vardı');
    expect(m({ field: 'arrived_at', old: an, new: null })).toBe('varış işaretini geri aldı');
    expect(m({ field: 'completed_at', old: null, new: an })).toBe('bir durağı tamamladı');
    expect(m({ field: 'completed_at', old: an, new: null })).toBe('tamamlamayı geri aldı');
    expect(m({ field: 'skipped', old: false, new: true })).toBe('bir durağı atladı');
    expect(m({ field: 'skipped', old: true, new: false })).toBe('atlamayı geri aldı');
    expect(m({ entity: 'days', field: 'order_manual', old: true, new: false })).toBe('en kısa rotaya dizdi');
    expect(m({ entity: 'days', field: 'order_manual', old: false, new: true })).toBe('sırayı elle düzenledi');
    expect(m({ entity: 'days', field: 'start_stay_id', old: null, new: 'k1' })).toBe('günün otelini değiştirdi');
    expect(m({ entity: 'days', field: 'end_stay_id', old: 'k1', new: null })).toBe('günün otelini değiştirdi');
    expect(m({ entity: 'places', entity_id: 'p1', field: 'note', old: null, new: 'a' })).toBe('Sazova Parkı için not yazdı');
    expect(m({ entity: 'members', field: 'role', old: null, new: 'owner' })).toBe('üyeliği değişti');
    expect(m({ entity: 'odesmeler', field: 'tl_kurus', old: null, new: 2 })).toBe('bir ödeşmeyi değiştirdi');
  });

  it('KK2: varış grubu (arrived_at + arrived_by) "bir durağa vardı"', () => {
    const g = degisiklikGruplari([
      d(1, { field: 'arrived_at', old: null, new: an, at: an }),
      d(2, { field: 'arrived_by', old: null, new: 'u1', at: an }),
    ]);
    expect(g).toHaveLength(1);
    expect(grupMetni(g[0], { mekanAdi: ad, gunNo: () => null, durakMekani: () => 'p1' })).toBe('bir durağa vardı');
  });

  it('KK3: harcama alan kaydı boştan doluya değiştirme cümlesi verir; adlıda tırnaklı kalıp', () => {
    const harcama = (id: string) => (id === 'h1' ? { aciklama: 'Tramvay' } : undefined);
    for (const field of ['stop_id', 'fis_yolu', 'aciklama']) {
      expect(m({ entity: 'harcamalar', entity_id: 'h1', field, old: null, new: 'x' }, harcama)).toBe('"Tramvay" harcamasını değiştirdi');
      expect(m({ entity: 'harcamalar', entity_id: 'h9', field, old: null, new: 'x' }, harcama)).toBe('bir harcamayı değiştirdi');
      expect(m({ entity: 'harcamalar', entity_id: 'h1', field, old: 'x', new: null }, harcama)).toBe('"Tramvay" harcamasını değiştirdi');
    }
  });
});

describe('#1544 limitle bölünen kesinleştirme grubu', () => {
  // Kesinleştirme (#1531) tek işlemde üç alan satırı yazar; `taslak` satırı en küçük id'liyse limitin dışında kalabilir.
  const an = '2026-10-13T11:00:00Z';
  const yeni = d(20, { entity: 'stops', entity_id: 's9', at: '2026-10-13T12:00:00Z', field: 'start_time', old: '09:00', new: '10:00' });
  const kesik = [
    yeni,
    d(13, { entity: 'harcamalar', entity_id: 'h1', user_id: 'mert', at: an, field: 'updated_at', old: '2026-10-13T09:00:00Z', new: an }),
    d(12, { entity: 'harcamalar', entity_id: 'h1', user_id: 'mert', at: an, field: 'tl_kurus', old: 120000, new: 135000 }),
    // d(11, field: 'taslak') limitin dışında.
  ];

  it('KK3: limit dolu ve en alttaki grup kesilmiş: geri alınamaz (taslak satırı görünmese de)', () => {
    const g = degisiklikGruplari(kesik, kesik.length);
    expect(g).toHaveLength(2);
    expect(g[1].satirlar.map((x) => x.id)).toEqual([13, 12]);
    expect(g[1].eksik).toBe(true);
    // Düzeltmeden önce burada true dönüyordu: düğme göründü, sunucu 22023 verdi.
    expect(geriAlinabilir(g[1])).toBe(false);
    // Üstteki tam grup etkilenmez.
    expect(g[0].eksik).toBeUndefined();
    expect(geriAlinabilir(g[0])).toBe(true);
  });

  it('limit dolmadıysa en alttaki grup tam sayılır; sınır verilmezse eski davranış', () => {
    const tam = degisiklikGruplari(kesik, 10);
    expect(tam[1].eksik).toBeUndefined();
    expect(geriAlinabilir(tam[1])).toBe(true);
    expect(degisiklikGruplari(kesik)[1].eksik).toBeUndefined();
    expect(degisiklikGruplari([], 0)).toEqual([]);
  });
});

describe('#1544 akışta görünmeyen son satır', () => {
  it('en alttaki ham satır görünmüyorsa (ad değişikliği) üstteki tam grup eksik sayılmaz', () => {
    const liste = [
      d(5, { field: 'start_time', old: '09:00', new: '10:00' }),
      d(4, { entity: 'members', entity_id: 'm1', field: 'display_name', old: 'A', new: 'B', at: '2026-10-13T09:00:00Z' }),
    ];
    const g = degisiklikGruplari(liste, liste.length);
    expect(g).toHaveLength(1);
    expect(g[0].eksik).toBeUndefined();
  });
});
