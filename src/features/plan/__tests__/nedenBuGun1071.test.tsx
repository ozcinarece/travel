// #1071: otomatik planın kapalılık yüzünden başka güne aldığı yerde "neden bu gün" satırı (kanvas `Plan_v40_NedenBuGun`).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { DurakSatirlari, durakEtiketi, type PlanSatirGorunumu } from '@/components/plan/PlanListesi';
import { gerekceleriKaydet, gunImzasi, nedenBuGun, nedenBuGunTemizle, otomatikSirayiIsle } from '@/features/plan/nedenBuGun';
import { gerekceMetni, planKur, type KonumluMekan, type PlanGunu, type PlanSonucu } from '@/features/sihirbaz/planKur';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));

const m = (id: string, lat: number, lng: number, dakika = 60, ek: Partial<KonumluMekan> = {}): KonumluMekan => ({ id, lat, lng, dakika, ...ek });
const gunler = (n: number, haftaGunleri: number[]): PlanGunu[] => Array.from({ length: n }, (_, i) => ({ id: `g${i + 1}`, index: i + 1, haftaGunu: haftaGunleri[i] }));

/** planUygula'nın yazdığı gibi: her günün yerleri sırayla, artan sıra anahtarıyla. */
function yazilanDuraklar(p: PlanSonucu): { day_id: string; place_ref: string; order_key: string }[] {
  return p.gunler.flatMap((g) => g.mekanlar.map((x, i) => ({ day_id: g.gunId, place_ref: x.id, order_key: `a${i}` })));
}
const gunun = (d: ReturnType<typeof yazilanDuraklar>, gunId: string) => d.filter((x) => x.day_id === gunId);
const gunuBul = (p: PlanSonucu, id: string) => p.gunler.find((g) => g.mekanlar.some((x) => x.id === id))!.gunId;

beforeEach(() => nedenBuGunTemizle());

describe('#1071 KK1 · KK2 · KK4: gerekçe yalnız gerçek kapalılık atlamasında', () => {
  it('kapalılıkla taşınan yerde satır var; komşusuz metin "Kapalı olduğu için bu güne alındı"', () => {
    // k Pazartesi (1. gün) kapalı → 2. güne; l kapalı değil.
    const p = planKur([m('k', 40.7, 31.6, 60, { kapaliGunler: [1] }), m('l', 40.75, 31.6)], gunler(2, [1, 2]));
    const d = yazilanDuraklar(p);
    gerekceleriKaydet('s1', p, d);
    const gk = gunuBul(p, 'k');
    expect(gk).toBe('g2');
    const g = nedenBuGun('s1', 'k', gk, gunun(d, gk));
    expect(g).not.toBeNull();
    expect(gerekceMetni(g!, () => null)).toBe('Kapalı olduğu için bu güne alındı');
    const gl = gunuBul(p, 'l');
    expect(nedenBuGun('s1', 'l', gl, gunun(d, gl))).toBeNull();
  });

  it('kota yüzünden taşınan yerde satır yok', () => {
    // 4 uzak yer / 2 gün; hepsi yalnız Çarşamba kapalı, gezide Çarşamba yok → 2. güne kota yüzünden gidenler.
    const uzak = [0, 2, 4, 6].map((km, i) => m(`u${i}`, 40.7 + km / 111.2, 31.6, 60, { kapaliGunler: [3] }));
    const p = planKur(uzak, gunler(2, [1, 2]));
    const d = yazilanDuraklar(p);
    gerekceleriKaydet('s1', p, d);
    const ikinci = p.gunler.find((g) => g.gunId === 'g2')!.mekanlar;
    expect(ikinci.length).toBeGreaterThan(0);
    for (const x of p.gunler.flatMap((g) => g.mekanlar)) expect(nedenBuGun('s1', x.id, gunuBul(p, x.id), gunun(d, gunuBul(p, x.id)))).toBeNull();
  });

  it('komşuyla birlikte taşınınca komşunun adı yazılır', () => {
    // Müze Pazartesi kapalı; dip dibe Ulu Camii onunla 2. güne gider (#1059).
    const muze = m('muze', 40.734, 31.605, 60, { kapaliGunler: [1] });
    const ulucami = m('ulucami', 40.7355, 31.6078);
    const p = planKur([muze, ulucami, m('kuzey', 40.7445, 31.6078)], gunler(2, [1, 2]));
    const d = yazilanDuraklar(p);
    gerekceleriKaydet('s1', p, d);
    const g = nedenBuGun('s1', 'muze', gunuBul(p, 'muze'), gunun(d, gunuBul(p, 'muze')));
    expect(g?.yakinlar).toEqual(['ulucami']);
    expect(gerekceMetni(g!, (id) => (id === 'ulucami' ? 'Kubbealtı' : null))).toBe('Kapalı olduğu için bu güne alındı, yakınındaki Kubbealtı ile');
  });
});

describe('#1071 KK3: elle taşınınca ya da gün düzenlenince satır kaybolur', () => {
  const p = (): PlanSonucu => planKur([m('k', 40.7, 31.6, 60, { kapaliGunler: [1] }), m('l', 40.75, 31.6)], gunler(2, [1, 2]));

  it('durak elle başka güne taşınırsa yok', () => {
    const plan = p();
    const d = yazilanDuraklar(plan);
    gerekceleriKaydet('s1', plan, d);
    const tasindi = d.map((x) => (x.place_ref === 'k' ? { ...x, day_id: 'g1', order_key: 'b0' } : x));
    expect(nedenBuGun('s1', 'k', 'g1', gunun(tasindi, 'g1'))).toBeNull();
  });

  it('güne durak eklenir, çıkarılır ya da sıra değişirse yok', () => {
    const plan = p();
    const d = yazilanDuraklar(plan);
    gerekceleriKaydet('s1', plan, d);
    const g2 = gunun(d, 'g2');
    expect(nedenBuGun('s1', 'k', 'g2', g2)).not.toBeNull();
    expect(nedenBuGun('s1', 'k', 'g2', [...g2, { day_id: 'g2', place_ref: 'yeni', order_key: 'z' }])).toBeNull();
    const ikili = [...g2, { day_id: 'g2', place_ref: 'x', order_key: 'a5' }];
    gerekceleriKaydet('s2', { gunler: [{ gunId: 'g2', index: 2, mekanlar: [{ id: 'k', lat: 0, lng: 0, dakika: 60 }], ziyaretDk: 60, yolDk: 0, arabaBacagi: 0 }], gerekceler: new Map([['k', { tur: 'kapali', gunIndex: 2, yakinlar: [] }]]) }, ikili);
    expect(nedenBuGun('s2', 'k', 'g2', ikili)).not.toBeNull();
    // Sıra değişti (x öne alındı).
    const yeniSira = ikili.map((x) => (x.place_ref === 'x' ? { ...x, order_key: '0' } : x));
    expect(nedenBuGun('s2', 'k', 'g2', yeniSira)).toBeNull();
    // Durak çıkarıldı.
    expect(nedenBuGun('s2', 'k', 'g2', ikili.filter((x) => x.place_ref === 'k'))).toBeNull();
  });

  it('yeni "Planı kur" aynı güne yer eklerse o günün eski gerekçesi düşer; başka günün gerekçesi kalır', () => {
    const plan = p();
    const d = yazilanDuraklar(plan);
    gerekceleriKaydet('s1', plan, d);
    const ek = { gunId: 'g2', index: 2, mekanlar: [{ id: 'n', lat: 0, lng: 0, dakika: 60 }], ziyaretDk: 60, yolDk: 0, arabaBacagi: 0 };
    const d2 = [...d, { day_id: 'g2', place_ref: 'n', order_key: 'a9' }];
    gerekceleriKaydet('s1', { gunler: [ek], gerekceler: new Map() }, d2);
    expect(nedenBuGun('s1', 'k', 'g2', gunun(d2, 'g2'))).toBeNull();
  });

  it('haritanın otomatik sıra yazımı (T7) düzenleme sayılmaz: satır kalır; sonra elle sıra değişirse kaybolur', () => {
    const ikili = [
      { day_id: 'g2', place_ref: 'k', order_key: 'a0' },
      { day_id: 'g2', place_ref: 'x', order_key: 'a1' },
    ];
    gerekceleriKaydet('s3', { gunler: [{ gunId: 'g2', index: 2, mekanlar: [{ id: 'k', lat: 0, lng: 0, dakika: 60 }], ziyaretDk: 60, yolDk: 0, arabaBacagi: 0 }], gerekceler: new Map([['k', { tur: 'kapali', gunIndex: 2, yakinlar: [] }]]) }, ikili);
    const t7 = [
      { day_id: 'g2', place_ref: 'k', order_key: 'b1' },
      { day_id: 'g2', place_ref: 'x', order_key: 'b0' },
    ];
    otomatikSirayiIsle('s3', 'g2', ikili, t7);
    expect(nedenBuGun('s3', 'k', 'g2', t7)).not.toBeNull();
    const elle = t7.map((x) => (x.place_ref === 'k' ? { ...x, order_key: 'a' } : x));
    expect(nedenBuGun('s3', 'k', 'g2', elle)).toBeNull();
  });

  it('başka seyahatin kaydı karışmaz; gün imzası sıraya bakar', () => {
    const plan = p();
    const d = yazilanDuraklar(plan);
    gerekceleriKaydet('s1', plan, d);
    expect(nedenBuGun('baska', 'k', 'g2', gunun(d, 'g2'))).toBeNull();
    expect(gunImzasi([{ place_ref: 'b', order_key: '2' }, { place_ref: 'a', order_key: '1' }])).toBe('a|b');
  });
});

describe('#1071 KK1 · KK5: durak satırı (kanvas `Plan_v40_NedenBuGun`)', () => {
  const satir = (id: string, ek: Partial<PlanSatirGorunumu> = {}): PlanSatirGorunumu => ({
    id,
    mekanId: `m-${id}`,
    numara: Number(id),
    numaraRengi: '#7A3FC0',
    saat: '12:20',
    ad: 'Bolu Müzesi',
    alt: 'Müze · 1 sa',
    gelis: null,
    vurgulu: false,
    buradasin: false,
    gecildi: false,
    atlandi: false,
    ...ek,
  });
  const metin = 'Kapalı olduğu için bu güne alındı, yakınındaki Kubbealtı ile';

  it('alt satırın altında, alt satırla aynı stil, en çok 2 satır; ekran okuyucu da okur', () => {
    const ekran = render(<DurakSatirlari bugun={false} onDurak={() => undefined} onDurakUzunBas={() => undefined} satirlar={[satir('2', { neden: metin }), satir('3')]} />);
    const n = ekran.getByTestId('nedenBuGun:2');
    expect(n.props.children).toBe(metin);
    expect(n.props.numberOfLines).toBe(2);
    const stil = Object.assign({}, ...[n.props.style].flat(3).filter(Boolean)) as Record<string, unknown>;
    const alt = ekran.getAllByText('Müze · 1 sa')[0];
    expect(stil).toEqual(Object.assign({}, ...[alt.props.style].flat(3).filter(Boolean)));
    expect(stil).toMatchObject({ fontSize: 13, lineHeight: 18 });
    expect(String(stil.color).toLowerCase()).toBe('#5b6178');
    expect(ekran.queryByTestId('nedenBuGun:3')).toBeNull();
    expect(durakEtiketi({ saat: '12:20', ad: 'Bolu Müzesi', alt: 'Müze · 1 sa', vurgulu: false, neden: metin })).toContain(metin);
  });
});
