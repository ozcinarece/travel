// #1184: #1180 takibi — atlanan durakta gizli, adı bilinen ilk komşu, imza yalnız başarılı otomatik sıra yazımında taşınır.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { DurakSatirlari, durakEtiketi, type PlanSatirGorunumu } from '@/components/plan/PlanListesi';
import { gerekceleriKaydet, nedenBuGun, nedenBuGunTemizle, otomatikSiraYaz } from '@/features/plan/nedenBuGun';
import { gerekceMetni, type PlanGerekcesi } from '@/features/sihirbaz/planKur';
import tr from '@/i18n/tr.json';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));

beforeEach(() => nedenBuGunTemizle());

const metin = 'Kapalı olduğu için bu güne alındı, yakınındaki Kubbealtı ile';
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
  neden: metin,
  ...ek,
});
const ciz = (r: PlanSatirGorunumu) => <DurakSatirlari bugun={false} onDurak={() => undefined} onDurakUzunBas={() => undefined} satirlar={[r]} />;

describe('#1184 KK1: atlanan durakta "neden bu gün" satırı görünmez', () => {
  it('atlanınca gizli, ekran okuyucu da okumaz; atlama geri alınınca satır geri gelir', () => {
    const ekran = render(ciz(satir('2', { atlandi: true })));
    expect(ekran.queryByTestId('nedenBuGun:2')).toBeNull();
    expect(durakEtiketi({ saat: '12:20', ad: 'Bolu Müzesi', alt: null, vurgulu: false, atlandi: true, neden: metin })).not.toContain('Kapalı olduğu');
    ekran.rerender(ciz(satir('2', { atlandi: false })));
    expect(ekran.getByTestId('nedenBuGun:2').props.children).toBe(metin);
    expect(durakEtiketi({ saat: '12:20', ad: 'Bolu Müzesi', alt: null, vurgulu: false, atlandi: false, neden: metin })).toContain(metin);
  });
});

describe('#1184 KK2 · KK3: adı bilinen ilk komşu; sayılı metin yok', () => {
  const g = (yakinlar: string[]): PlanGerekcesi => ({ tur: 'kapali', gunIndex: 2, yakinlar });
  const adlar: Record<string, string> = { b: 'Kubbealtı', c: 'Saat Kulesi' };
  const ad = (id: string) => adlar[id] ?? null;

  it('ilk komşunun adı yok, ikincininki var → ikincinin adı çıkar', () => {
    expect(gerekceMetni(g(['a', 'b']), ad)).toBe('Kapalı olduğu için bu güne alındı, yakınındaki Kubbealtı ve 1 yer ile');
    expect(gerekceMetni(g(['a', 'b', 'c']), ad)).toBe('Kapalı olduğu için bu güne alındı, yakınındaki Kubbealtı ve 2 yer ile');
    expect(gerekceMetni(g(['b']), ad)).toBe(metin);
  });

  it('adı bilinen komşu yoksa düz "kapalı" metni', () => {
    expect(gerekceMetni(g(['a', 'x']), ad)).toBe('Kapalı olduğu için bu güne alındı');
    expect(gerekceMetni(g([]), ad)).toBe('Kapalı olduğu için bu güne alındı');
  });

  it('`kapaliYakinSayi` tr.json\'dan kalktı', () => {
    expect(Object.keys(tr.plan.nedenBuGun).sort()).toEqual(['kapali', 'kapaliYakin', 'kapaliYakinlar']);
  });
});

describe('#1184 KK4: imza yalnız sıra yazımı başarıyla bitince taşınır', () => {
  const ikili = [
    { day_id: 'g2', place_ref: 'k', order_key: 'a0' },
    { day_id: 'g2', place_ref: 'x', order_key: 'a1' },
  ];
  const t7 = [
    { day_id: 'g2', place_ref: 'k', order_key: 'b1' },
    { day_id: 'g2', place_ref: 'x', order_key: 'b0' },
  ];
  const kaydet = () =>
    gerekceleriKaydet(
      's9',
      { gunler: [{ gunId: 'g2', index: 2, mekanlar: [{ id: 'k', lat: 0, lng: 0, dakika: 60 }], ziyaretDk: 60, yolDk: 0, arabaBacagi: 0 }], gerekceler: new Map([['k', { tur: 'kapali', gunIndex: 2, yakinlar: [] }]]) },
      ikili,
    );

  it('yazım sürerken eski ve yeni sıra (Realtime yankısı) ikisi de satırı tutar; başarıyla bitince yalnız yeni sıra', async () => {
    kaydet();
    let bitir!: () => void;
    const yazim = otomatikSiraYaz(() => new Promise<void>((r) => (bitir = r)), 's9', 'g2', ikili, t7);
    expect(nedenBuGun('s9', 'k', 'g2', ikili)).not.toBeNull();
    expect(nedenBuGun('s9', 'k', 'g2', t7)).not.toBeNull();
    bitir();
    await yazim;
    expect(nedenBuGun('s9', 'k', 'g2', t7)).not.toBeNull();
    expect(nedenBuGun('s9', 'k', 'g2', ikili)).toBeNull();
  });

  it('yazım hata verirse imza eski kalır, satır düşmez; hata çağırana geri atılır', async () => {
    kaydet();
    const yazim = otomatikSiraYaz(() => Promise.reject(new Error('ağ')), 's9', 'g2', ikili, t7);
    await expect(yazim).rejects.toThrow('ağ');
    expect(nedenBuGun('s9', 'k', 'g2', ikili)).not.toBeNull();
    expect(nedenBuGun('s9', 'k', 'g2', t7)).toBeNull();
  });
});
