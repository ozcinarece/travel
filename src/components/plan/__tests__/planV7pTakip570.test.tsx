// #570 (#567 sonrası, kanvas `Plan_v7p_Haller` sürüm 54): kayma cümlesi, numarasız atlanan durak, BURADASIN, son gün pasif.
import { describe, expect, it, jest } from '@jest/globals';
import { render, within } from '@testing-library/react-native';

import { durakEtiketi, durakOzeti, rozetAnahtari, type PlanSatirGorunumu } from '@/components/plan/PlanListesi';
import { PlanGunDetayi } from '@/components/plan/PlanV13';
import { SecimMenusu } from '@/components/program/SecimMenusu';
import { t } from '@/i18n';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/components/ui/Foto', () => ({ Foto: () => null }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));

const satir = (id: string, ek: Partial<PlanSatirGorunumu> = {}): PlanSatirGorunumu => ({
  id,
  mekanId: `m-${id}`,
  numara: Number(id),
  numaraRengi: '#16A06E',
  saat: '10:00',
  ad: `Durak ${id}`,
  alt: 'Müze · 1 sa',
  gelis: null,
  vurgulu: false,
  buradasin: false,
  gecildi: false,
  atlandi: false,
  ...ek,
});
const ciz = (ek: Partial<Parameters<typeof PlanGunDetayi>[0]>) =>
  render(
    <PlanGunDetayi
      baslik="5. gün · Cmt 28 Kasım"
      onGeri={() => undefined}
      onDuzenle={null}
      harita={null}
      ozet=""
      otel={null}
      bugun
      bosGun={null}
      satirlar={[]}
      onDurak={() => undefined}
      onDurakUzunBas={() => undefined}
      aksam={null}
      onDurakEkle={() => undefined}
      uyari={null}
      {...ek}
    />,
  );

describe('Plan v7p takip (#570)', () => {
  // KK1 (onay metni) #905'te kalktı: gün silme onayı yerine gün menüsü ve 5 sn Geri al (gunMenusu905.test.tsx).
  it('KK2: atlanan durağın kesik dairesi boş ("–" yok)', () => {
    const r = satir('9', { atlandi: true, numara: null, saat: null });
    const { getByLabelText } = ciz({ satirlar: [satir('1'), r, satir('2')] });
    const dugme = getByLabelText(durakEtiketi(r));
    expect(within(dugme).queryByText('–')).toBeNull();
    expect(within(dugme).queryByText(/^\d+$/)).toBeNull();
  });

  it('KK3: buradasın durağında BURADASIN, sıradakinde SIRADAKİ — yalnız biri; ekran okuyucu metni aynı', () => {
    expect(rozetAnahtari({ vurgulu: true, buradasin: true })).toBe('plan.buradasinRozet');
    expect(rozetAnahtari({ vurgulu: true, buradasin: false })).toBe('plan.siradakiRozet');
    expect(rozetAnahtari({ vurgulu: false, buradasin: false })).toBeNull();
    const b = ciz({ satirlar: [satir('1', { vurgulu: true, buradasin: true }), satir('2')] });
    expect(b.getAllByText('BURADASIN').length).toBe(1);
    expect(b.queryByText('SIRADAKİ')).toBeNull();
    expect(durakEtiketi({ ...satir('1'), vurgulu: true, buradasin: true })).toMatch(/, şu an buradasın$/);
  });

  it('KK4: son günde "Günü kaldır" pasif (0.4), dokunulmaz, devre dışı okunur ve sebebi ipucunda', () => {
    const sil = jest.fn();
    const { getByText } = render(
      <SecimMenusu
        acik
        gorunus="v7p"
        baslik="Cuma · 27 Kasım"
        secenekler={[{ etiket: t('gunler.gunuKaldir'), onPress: sil, tehlike: true, ayrac: true, pasif: true, ipucu: t('gunler.sonGun') }]}
        onKapat={() => undefined}
      />,
    );
    const satirEl = getByText(t('gunler.gunuKaldir')).parent!.parent!;
    expect(satirEl.props.accessibilityState).toMatchObject({ disabled: true });
    expect(t('gunler.sonGun')).toBe('Tek gün kaldırılamaz.');
    expect(satirEl.props.accessibilityHint).toBe('Tek gün kaldırılamaz.');
    expect(JSON.stringify(satirEl.props.style)).toContain('"opacity":0.4');
    expect(sil).not.toHaveBeenCalled();
  });

  // #674 KK5: Plan v13 gün detayında metni ekran seçer (Listem'de gün bekleyen yer var mı; `program.tsx`), bileşen gösterir.
  it('KK5: Listem boşken boş gün metni değişir; başlık header', () => {
    const baslik = t('plan.bosGunBaslik', { gun: 'Cumartesi' });
    const a = ciz({ bosGun: { baslik, metin: t('plan.bosGunMetinListemBos') } });
    expect(a.getByText('Yakındaki yerlerden seç; saatler kendiliğinden dizilir.')).toBeTruthy();
    expect(a.getByRole('header', { name: 'Cumartesi henüz boş' })).toBeTruthy();
    const b = ciz({ bosGun: { baslik, metin: t('plan.bosGunMetin') } });
    expect(b.getByText(t('plan.bosGunMetin'))).toBeTruthy();
  });

  it('KK6: hepsi atlandıysa alt başlıkta "Hepsi atlandı" ("0 durak" değil)', () => {
    expect(durakOzeti([satir('1', { atlandi: true, numara: null }), satir('2', { atlandi: true, numara: null })])).toBe('Hepsi atlandı');
    expect(durakOzeti([satir('1', { atlandi: true, numara: null }), satir('1')])).toBe('1 durak');
    expect(durakOzeti([satir('1'), satir('2')])).toBe('2 durak');
  });
});
