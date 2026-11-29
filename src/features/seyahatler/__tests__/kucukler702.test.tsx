// #702 KK3–KK6: #701 ve #699 incelemesinden kalan küçükler. KK1–KK2 (Gezi'de güne atama hatası) bugunGeriAl539.test.tsx'te.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { YeniSeyahatFormu, type Form } from '@/components/icerik/SeyahatimeAl';
import { BugunBosV7 } from '@/components/gezi/SeyahatV7';
import { TarihSecici } from '@/components/ui/TarihSecici';
import { t } from '@/i18n';
import { ayAdi, kisaTarih } from '@/lib/takvim';

import { gecmisAltV14 } from '../gezilerim';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn(), navigate: jest.fn() } }));

/** Saat ilerletmeden yalnız "şimdi"yi sabitler. */
const simdi = (iso: string) =>
  jest.useFakeTimers({ now: new Date(iso), doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame'] });
afterEach(() => {
  jest.useRealTimers();
});

describe('#702 KK3 "bugüne eklendi" etiketi bant metniyle aynı', () => {
  it('virgül yok; eklenen satırın ✓ düğmesi bant metnini okur', () => {
    expect(t('seyahatV7.bugunEklendi', { ad: 'Kale' })).toBe(t('kesfet.bugunEklendi', { ad: 'Kale' }));
    expect(t('seyahatV7.bugunEklendi', { ad: 'Kale' })).toBe('Kale bugüne eklendi');
    render(<BugunBosV7 yerler={[{ id: 'p1', ad: 'Kale', foto: null, alt: '' }]} eklenenler={new Set(['p1'])} onEkle={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Kale bugüne eklendi' })).toBeTruthy();
  });
});

describe('#702 KK4 Seyahatime al: geç gelen `tz` seçimi şeridin dışında bırakmaz', () => {
  function Sarmal({ tz, ilk }: { tz: string | null; ilk: Form }) {
    const [form, setForm] = useState<Form>(ilk);
    return (
      <>
        <YeniSeyahatFormu sehirAdi="Honolulu" form={form} setForm={setForm} tz={tz} />
        <Sonuc form={form} />
      </>
    );
  }
  const Sonuc = ({ form }: { form: Form }) => {
    const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
    return <Text testID="baslangic">{form.baslangic ?? 'yok'}</Text>;
  };

  it('dilim bir gün geride gelirse İstanbul\'a göre seçilen gün şeritte kalır, seçim korunur', () => {
    // UTC 01:00 → İstanbul 15 Ocak, Honolulu 14 Ocak.
    simdi('2027-01-15T01:00:00Z');
    const r = render(<Sarmal tz={null} ilk={{ gunSayisi: 2, baslangic: null, tarihsiz: false }} />);
    fireEvent.press(screen.getByLabelText(kisaTarih('2027-01-15')));
    expect(screen.getByTestId('baslangic').props.children).toBe('2027-01-15');
    // Dilim gelince şerit 14 Ocak'tan başlar; 15 Ocak şeridin içinde, seçim kalır.
    r.rerender(<Sarmal tz="Pacific/Honolulu" ilk={{ gunSayisi: 2, baslangic: null, tarihsiz: false }} />);
    expect(screen.getByTestId('baslangic').props.children).toBe('2027-01-15');
  });

  it('dilim ileri kayınca dünkü seçim (şerit dışı) temizlenir; şerit içindeki seçim kalır', () => {
    // UTC 23:30 → UTC'de 14 Ocak, İstanbul'da 15 Ocak.
    simdi('2027-01-14T23:30:00Z');
    const r = render(<Sarmal tz="UTC" ilk={{ gunSayisi: 2, baslangic: null, tarihsiz: false }} />);
    fireEvent.press(screen.getByLabelText(kisaTarih('2027-01-14')));
    expect(screen.getByTestId('baslangic').props.children).toBe('2027-01-14');
    r.rerender(<Sarmal tz="Europe/Istanbul" ilk={{ gunSayisi: 2, baslangic: null, tarihsiz: false }} />);
    expect(screen.getByTestId('baslangic').props.children).toBe('yok');
    expect(screen.queryByLabelText(kisaTarih('2027-01-14'))).toBeNull();
  });
});

describe('#702 KK5 TarihSecici gün etiketi', () => {
  it('ISO tarih okunmaz; sihirbazdaki biçim, başka yılın günü yıllı', () => {
    simdi('2026-12-20T10:00:00Z');
    render(<TarihSecici acik deger={{ gidis: '2026-12-30', donus: '2026-12-31' }} onKapat={jest.fn()} onSec={jest.fn()} />);
    expect(screen.queryByLabelText('2026-12-30')).toBeNull();
    expect(screen.getByLabelText('30 Aralık Çarşamba').props.accessibilityState).toMatchObject({ selected: true });
    fireEvent.press(screen.getByLabelText(t('takvim.sonrakiAy')));
    expect(screen.getByLabelText('14 Ocak 2027 Perşembe')).toBeTruthy();
  });
});

describe('#702 KK6 ayAdi: "bu yıl" seyahatin diliminden', () => {
  it('cihaz UTC\'de yılbaşından önceyken İstanbul\'da yeni yıl: geçen yılın ayı yıllı okunur', () => {
    // UTC 31 Aralık 2026 22:30 → İstanbul 1 Ocak 2027.
    simdi('2026-12-31T22:30:00Z');
    expect(ayAdi('2026-11-10', 'Europe/Istanbul')).toBe('Kasım 2026');
    expect(ayAdi('2026-11-10', 'UTC')).toBe('Kasım');
    expect(gecmisAltV14({ start_date: '2026-11-05', end_date: '2026-11-10', tz: 'Europe/Istanbul' })).toBe('Kasım 2026 · 6 gün');
  });

  it('verilen yıl dilimden önce gelir', () => {
    expect(ayAdi('2025-09-01', 'Europe/Istanbul', 2025)).toBe('Eylül');
  });
});
