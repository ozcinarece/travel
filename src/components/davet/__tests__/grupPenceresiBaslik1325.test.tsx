// #1325 KK3: #1072 KK1'in çizim testi. Grup penceresi 3 üyeyle çizilir: başlık "Gezidekiler · 3", pencerede
// (metin ya da erişilebilirlik etiketi) "Seyahat" geçmez. Kancalar sahte; yalnız pencerenin metni denenir.
import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactNode } from 'react';
import { Text } from 'react-native';

import { t } from '@/i18n';
import type { Mekan, Seyahat, Uye } from '@/lib/tipler';

import { GrupPenceresi } from '../GrupPenceresi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));
jest.mock('expo-router', () => ({ router: { navigate: jest.fn(), push: jest.fn(), dismissTo: jest.fn() } }));
jest.mock('@/components/ui/AltPencere', () => ({ AltPencere: ({ children }: { children: ReactNode }) => children }));
jest.mock('../ProfilOnayi', () => ({ ProfilOnayi: () => null }));
jest.mock('@/features/program/sorgular', () => ({ useDegisiklikler: () => ({ data: [], isPending: false }) }));
jest.mock('@/features/gunler/sorgular', () => ({ useDuraklar: () => ({ data: [] }), useGunler: () => ({ data: [] }) }));
jest.mock('@/features/harcama/sorgular', () => ({ useHarcamalar: () => ({ data: [] }) }));
jest.mock('@/features/listem/sorgular', () => ({ useDegisikligiGeriAl: () => ({ mutateAsync: jest.fn(), isPending: false }) }));
jest.mock('@/features/program/useProgram', () => ({ useSimdi: () => new Date('2026-12-10T12:00:00Z') }));
jest.mock('@/features/seyahatler/sorgular', () => ({ useSeyahatSil: () => ({ mutateAsync: jest.fn(), isPending: false }) }));
jest.mock('@/features/davet/sorgular', () => ({ useSeyahattenAyril: () => ({ mutateAsync: jest.fn(), isPending: false }) }));
jest.mock('@/features/davet/paylas', () => ({ useDavetPaylas: () => ({ paylas: jest.fn(), onayAcik: false }) }));
jest.mock('@/features/yerler/api', () => ({ useHafifYerler: () => ({ data: {} }) }));

const seyahat = { id: 't1', name: 'Bolu hafta sonu', city_label: 'Bolu' } as unknown as Seyahat;
const uye = (user_id: string, display_name: string, role: 'owner' | 'member') =>
  ({ trip_id: 't1', user_id, guest: false, display_name, role, joined_at: '2026-12-01T00:00:00Z', photo_url: null }) as unknown as Uye;

/** Penceredeki bütün düz metinler (iç içe `Text` dahil) ve erişilebilirlik etiketleri. */
const gorunenler = () => {
  const metinler = screen.UNSAFE_getAllByType(Text).flatMap((n) => {
    const c = n.props.children;
    return (Array.isArray(c) ? c : [c]).filter((x): x is string => typeof x === 'string');
  });
  const etiketler = screen.UNSAFE_root.findAll((n) => typeof n.props.accessibilityLabel === 'string').map((n) => n.props.accessibilityLabel as string);
  return [...metinler, ...etiketler];
};

describe('#1325 KK3 grup penceresi: tek terim "Gezidekiler"', () => {
  it.each<[string, 'owner' | 'member']>([
    ['sahip', 'owner'],
    ['üye', 'member'],
  ])('%s gözüyle: başlık "Gezidekiler · 3", pencerede "Seyahat" geçmez', (_ad, rol) => {
    const uyeler = [uye('ben', 'Ece', rol), uye('ayse', 'Ayşe', rol === 'owner' ? 'member' : 'owner'), uye('mert', 'Mert', 'member')];
    render(<GrupPenceresi acik onKapat={() => undefined} seyahat={seyahat} uyeler={uyeler} mekanlar={[] as Mekan[]} />);
    expect(screen.getByText('Gezidekiler · 3')).toBeTruthy();
    const hepsi = gorunenler();
    expect(hepsi.length).toBeGreaterThan(5);
    expect(hepsi.filter((m) => /seyahat/i.test(m))).toEqual([]);
  });
});

describe('#1325 KK1–KK2 metinler', () => {
  it('pencereyi açan etiketler "Gezidekiler" der; gri pin etiketi listeyle aynı "· Google" dilinde', () => {
    expect(t('seyahatV7.seyahattekiler', { n: 3 })).toBe('Gezidekiler, 3 kişi');
    expect(t('sohbet.konumlar')).toBe('Gezidekiler ve konumlar');
    expect(t('kesfet.v40.googleYeriEtiket', { ad: 'Deneme Pideci' })).toBe('Deneme Pideci, yakındaki diğer yer, Google');
  });
});

// #1343 KK1–KK4: grup penceresini açan bütün düğmeler (Program, Listem, Plan, Sohbet, Harcama, Gezi) aynı ortak anahtarı
// kullanır; ekran okuyucu "Gezidekiler, {n} kişi" der. Ekranlar ağır olduğu için kaynak taranır (Program ve Plan ayrıca
// `geziModuUst871` ve `planSekmesi` testlerinde etiketle bulunur). Eski "Grup" ve ölü anahtarlar tr.json'da yok.
describe('#1343 grup penceresini açan düğmeler tek terim', () => {
  const kok = join(__dirname, '..', '..', '..');
  // Sınır: düzenli ifade `onPress`'in `accessibilityLabel`'dan hemen sonra gelmesini bekler; sıra değişirse sayı tutmaz, test
  // sessizce geçmez, kırılır.
  // #1352: kişi sayılı etiket `gezidekilerEtiketi(n)` yardımcısından gelir; eşleşme ortak anahtarın adını döner.
  const ACAN = /accessibilityLabel=\{(?:t\('([\w.]+)'(?:, \{ n: [^}]+\})?\)|(gezidekilerEtiketi)\([^)]*\))\}\s+onPress=\{(?:\(\) => setGrupAcik\(true\)|p\.onYuzler|\(\) => setAcik\('grup'\))\}/g;
  const dosyalar: [string, number][] = [
    ['app/seyahat/[id]/(sekmeler)/program.tsx', 1],
    ['app/seyahat/[id]/listem.tsx', 1],
    ['components/plan/PlanV13.tsx', 1],
    ['app/seyahat/[id]/(sekmeler)/sohbet.tsx', 2],
    ['app/seyahat/[id]/(sekmeler)/harcama.tsx', 1],
    ['components/gezi/SeyahatV7.tsx', 1],
  ];

  it.each(dosyalar)('%s: pencereyi açan düğmenin etiketi "Gezidekiler" ile başlar', (dosya, beklenen) => {
    const kaynak = readFileSync(join(kok, dosya), 'utf8');
    const anahtarlar = [...kaynak.matchAll(ACAN)].map((m) => m[1] ?? (m[2] ? 'seyahatV7.seyahattekiler' : ''));
    expect(anahtarlar).toHaveLength(beklenen);
    for (const a of anahtarlar) expect(t(a, { n: 3 })).toMatch(/^Gezidekiler/);
    // Kişi sayılı yüz düğmesi ortak anahtardan gelir (Sohbet'teki ikinci düğme "Gezidekiler ve konumlar").
    expect(anahtarlar).toContain('seyahatV7.seyahattekiler');
    // #1352: ortak anahtar doğrudan `t(...)` ile kullanılmaz; sayısız hali yardımcı seçer ("0 kişi" denmesin).
    expect(kaynak).not.toContain("t('seyahatV7.seyahattekiler'");
  });

  it('ortak anahtar "Gezidekiler, {n} kişi"; eski ve ölü anahtarlar silindi', () => {
    expect(t('seyahatV7.seyahattekiler', { n: 4 })).toBe('Gezidekiler, 4 kişi');
    const tr = JSON.parse(readFileSync(join(kok, 'i18n', 'tr.json'), 'utf8')) as Record<string, Record<string, unknown>>;
    expect((tr.seyahat.grup as Record<string, unknown>).baslik).toBeUndefined();
    expect(tr.geziSayfasi.seyahattekiler).toBeUndefined();
    expect(tr.harcama.seyahattekiler).toBeUndefined();
  });
});
