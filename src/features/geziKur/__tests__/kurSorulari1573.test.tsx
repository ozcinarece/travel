// #1573 Kur v52 · P3 (UX önerileri kanvası r55 `Kur_v52_Soru1`, `Kur_v52_SoruTempo`, `Kur_v52_Soru2`, `Kur_v52_Soru3`; not
// `nKur52`; tempo ve mola #1573 Ürün yorumu 20 Aralık): "Planımı Tripmate hazırlasın" soruları.
// KK1 ilgi alanları (yer sayılı, 2'den az yeri olan çıkmaz, çoklu); KK2 Ne zaman 3/4; KK3 otel etiketleri ve üs; KK4 cevaplar
// seyahate, "Mutlaka" yerleri kurucuya; ek KK tempo ve molalar kaydedilir ve aynı okunur. Veri sentetik (elle yazılmış), Google değil.
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { AdimIlgi, AdimOtel, AdimTempo, SoruDugmesi, tempoOzeti } from '@/components/geziKur/KurSorulari';
import { AdimKabugu } from '@/components/sihirbaz/AdimKabugu';
import {
  degistir,
  gorunenUs,
  onerilenUsler,
  ilgiIkonu,
  ilgiSecenekleri,
  ilgiYeriIlYeri,
  mutlakaYerleri,
  ornekGun,
  tercihleriOku,
  varsayilanTercihler,
  type IlgiAlani,
  type IlgiYeri,
  otelEtiketleri,
} from '@/features/geziKur/kurTercihleri';
import { oncekiAdim, sonrakiAdim, TM_ADIMLARI } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});

const yer = (id: string, oncelik: IlgiYeri['oncelik'], kategori: IlgiYeri['kategori'] = 'tarih'): IlgiYeri => ({
  oneri_id: id,
  ad: `Deneme ${id}`,
  kategori,
  ilce: 'Merkez',
  oncelik,
  place_id: `test-${id}`,
  primary_type: null,
  lat: 38.4,
  lng: 42.1,
});

const RPC = [
  { id: 'a1', ad: 'Tarihi yapılar', aciklama: 'Kale, medrese', yer_sayisi: 3, yerler: [yer('y1', 'mutlaka'), yer('y2', 'tercihen'), yer('y3', 'mutlaka')] },
  { id: 'a2', ad: 'Göller ve doğa', aciklama: null, yer_sayisi: 2, yerler: [yer('y4', 'mutlaka', 'doga'), yer('y1', 'mutlaka')] },
  { id: 'a3', ad: 'Tek yerli', aciklama: 'x', yer_sayisi: 1, yerler: [yer('y5', 'mutlaka')] },
  { id: 'a4', ad: '  ', aciklama: null, yer_sayisi: 2, yerler: [yer('y6', 'mutlaka'), yer('y7', 'mutlaka')] },
];

describe('#1573 KK1 ilgi alanı seçenekleri', () => {
  it('sıra korunur; 2\'den az yeri olan ve adsız satır çıkar; bozuk dönüş boş liste', () => {
    const s = ilgiSecenekleri(RPC);
    expect(s.map((a) => a.id)).toEqual(['a1', 'a2']);
    expect(s[1].aciklama).toBeNull();
    expect(ilgiSecenekleri(null)).toEqual([]);
    expect(ilgiSecenekleri({})).toEqual([]);
  });

  it('ikon kanvastaki ikonlardan, yerlerin en sık kategorisine göre', () => {
    const [a1, a2] = ilgiSecenekleri(RPC);
    expect(ilgiIkonu(a1)).toBe('harita');
    expect(ilgiIkonu({ ...a2, yerler: [yer('z1', 'mutlaka', 'doga'), yer('z2', 'mutlaka', 'doga'), yer('z3', 'mutlaka', 'yemek')] })).toBe('yaprak');
    expect(ilgiIkonu({ ...a2, yerler: [] })).toBe('yildiz');
  });

  it('her seçenek "açıklama · N yer"; dokunuş çoklu seçim; veri yoksa boş hali', () => {
    const alanlar = ilgiSecenekleri(RPC);
    const onDegistir = jest.fn();
    const { rerender } = render(<AdimIlgi alanlar={alanlar} yukleniyor={false} secilen={['a1']} onDegistir={onDegistir} il="Deneme" />);
    expect(screen.getByText('Kale, medrese · 3 yer')).toBeTruthy();
    expect(screen.getByText('2 yer')).toBeTruthy();
    expect(screen.getByTestId('ilgi-a1').props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId('ilgi-a2').props.accessibilityState).toMatchObject({ checked: false });
    fireEvent.press(screen.getByTestId('ilgi-a2'));
    expect(onDegistir).toHaveBeenLastCalledWith('a2');
    expect(degistir(['a1'], 'a2')).toEqual(['a1', 'a2']);
    expect(degistir(['a1', 'a2'], 'a1')).toEqual(['a2']);
    rerender(<AdimIlgi alanlar={[]} yukleniyor={false} secilen={[]} onDegistir={onDegistir} il="Deneme" />);
    expect(screen.getByText(t('sihirbaz.kur.ilgi.bos', { il: 'Deneme' }))).toBeTruthy();
  });
});

describe('#1573 KK2 dört adım', () => {
  it('ilgi → tempo → Ne zaman → otel; kabukta 4 nokta ve "n/4"; ilk adımda geri oku (kapat değil)', () => {
    expect(sonrakiAdim('ilgi', TM_ADIMLARI)).toBe('tempo');
    expect(sonrakiAdim('tempo', TM_ADIMLARI)).toBe('nezaman');
    expect(sonrakiAdim('nezaman', TM_ADIMLARI)).toBe('otel');
    expect(sonrakiAdim('otel', TM_ADIMLARI)).toBeNull();
    expect(oncekiAdim('ilgi', TM_ADIMLARI)).toBeNull();
    // Bugünkü 3 adımlı dizi değişmedi.
    expect(sonrakiAdim('nezaman')).toBe('onerilenler');
    render(
      <AdimKabugu adim="nezaman" adimlar={TM_ADIMLARI} baslik="B" onGeri={jest.fn()}>
        <Text>içerik</Text>
      </AdimKabugu>,
    );
    expect(screen.getByText(t('sihirbaz.sayac', { n: 3, toplam: 4 }))).toBeTruthy();
    screen.unmount();
    render(
      <AdimKabugu adim="ilgi" adimlar={TM_ADIMLARI} baslik="B" onGeri={jest.fn()}>
        <Text>içerik</Text>
      </AdimKabugu>,
    );
    expect(screen.getByText(t('sihirbaz.sayac', { n: 1, toplam: 4 }))).toBeTruthy();
    expect(screen.getByLabelText(t('sihirbaz.geri'))).toBeTruthy();
    expect(screen.queryByLabelText(t('sihirbaz.kapat'))).toBeNull();
  });
});

describe('#1573 tempo ve molalar', () => {
  it('varsayılan dengeli ("önerilen") + kahve ve çay bahçesi; özet "Dengeli · 2 mola"', () => {
    const v = varsayilanTercihler('deneme');
    expect(v.tempo).toBe('dengeli');
    expect(v.molalar).toEqual(['kahve', 'cay_bahcesi']);
    expect(tempoOzeti(v.tempo, v.molalar)).toBe('Dengeli · 2 mola');
    expect(tempoOzeti('sakin', [])).toBe(t('sihirbaz.kur.tempo.ozetMolasiz', { tempo: 'Sakin' }));
  });

  it('örnek gün tempo kadar yer, Mutlaka önce; molalar araya; uzun kahvaltı başta; veri yoksa boş', () => {
    const alanlar = ilgiSecenekleri(RPC);
    const d = ornekGun(alanlar, [], 'dengeli', ['kahve', 'cay_bahcesi']);
    const yerler = d.filter((o) => o.tur === 'yer');
    // Benzersiz yer sayısı 4 (y1 iki alanda); dengeli en çok 5.
    expect(yerler.map((o) => (o.tur === 'yer' ? o.ad : ''))).toEqual(['Deneme y1', 'Deneme y3', 'Deneme y4', 'Deneme y2']);
    expect(d.filter((o) => o.tur === 'mola').map((o) => (o.tur === 'mola' ? o.mola : ''))).toEqual(['kahve', 'cay_bahcesi']);
    expect(d[0].saat).toBe('09:30');
    const sakin = ornekGun(alanlar, ['a1'], 'sakin', ['uzun_kahvalti']);
    expect(sakin[0]).toEqual({ saat: '10:00', tur: 'mola', mola: 'uzun_kahvalti' });
    expect(sakin.filter((o) => o.tur === 'yer')).toHaveLength(3);
    expect(ornekGun([], [], 'yogun', ['kahve'])).toEqual([]);
  });

  it('tempo tek seçim, mola çoklu; örnek gün kutusu yalnız veri varken', () => {
    const onTempo = jest.fn();
    const onMola = jest.fn();
    const ornek = ornekGun(ilgiSecenekleri(RPC), [], 'dengeli', ['kahve']);
    const { rerender } = render(<AdimTempo tempo="dengeli" onTempo={onTempo} molalar={['kahve']} onMola={onMola} ornek={ornek} />);
    expect(screen.getByTestId('tempo-dengeli').props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByText(t('sihirbaz.kur.tempo.onerilen'))).toBeTruthy();
    fireEvent.press(screen.getByTestId('tempo-yogun'));
    expect(onTempo).toHaveBeenLastCalledWith('yogun');
    expect(screen.getByTestId('mola-kahve').props.accessibilityState).toMatchObject({ checked: true });
    fireEvent.press(screen.getByTestId('mola-tatli'));
    expect(onMola).toHaveBeenLastCalledWith('tatli');
    expect(screen.getByTestId('ornek-gun')).toBeTruthy();
    expect(screen.getByText(t('sihirbaz.kur.tempo.ornekBaslik', { tempo: 'DENGELİ' }))).toBeTruthy();
    rerender(<AdimTempo tempo="dengeli" onTempo={onTempo} molalar={['kahve']} onMola={onMola} ornek={[]} />);
    expect(screen.queryByTestId('ornek-gun')).toBeNull();
  });
});

describe('#1573 KK3 otel', () => {
  it('Ürün kararı: "Göl manzaralı" yalnız ilin göl ilgi alanı varsa', () => {
    expect(otelEtiketleri([{ ad: 'Tarihi çarşı' }, { ad: 'Doğa yürüyüşü' }])).not.toContain('gol_manzarali');
    expect(otelEtiketleri([])).not.toContain('gol_manzarali');
    expect(otelEtiketleri([{ ad: 'Sapanca Gölü kıyısı' }])).toContain('gol_manzarali');
    expect(otelEtiketleri([{ ad: 'GÖLLER' }])).toContain('gol_manzarali');
    expect(otelEtiketleri([{ ad: 'Tarih' }])).toHaveLength(7);
    render(<AdimOtel otel={[]} onOtel={jest.fn()} us="merkez" onUs={jest.fn()} il="Deneme" etiketler={otelEtiketleri([{ ad: 'Tarih' }])} />);
    expect(screen.queryByTestId('otel-gol_manzarali')).toBeNull();
    expect(screen.getByTestId('otel-luks')).toBeTruthy();
  });
  it('etiketler çoklu, üs tek seçim (ilin merkezi ya da "Otelim var")', () => {
    const onOtel = jest.fn();
    const onUs = jest.fn();
    render(<AdimOtel otel={['luks']} onOtel={onOtel} us="merkez" onUs={onUs} il="Deneme" />);
    expect(screen.getByTestId('otel-luks').props.accessibilityState).toMatchObject({ checked: true });
    fireEvent.press(screen.getByTestId('otel-butce_dostu'));
    expect(onOtel).toHaveBeenLastCalledWith('butce_dostu');
    expect(screen.getByText(t('sihirbaz.kur.otel.us.merkez.ad', { il: 'Deneme' }))).toBeTruthy();
    expect(screen.getByTestId('us-merkez').props.accessibilityState).toMatchObject({ checked: true });
    fireEvent.press(screen.getByTestId('us-otelim_var'));
    expect(onUs).toHaveBeenLastCalledWith('otelim_var');
  });

  it('alt düğme özetle; pasifken dokunuş yok', () => {
    const onPress = jest.fn();
    const { rerender } = render(<SoruDugmesi baslik={t('sihirbaz.kur.otel.dugme')} ozet="Deneme · 3 gün · 2 ilgi alanı" onPress={onPress} testID="d" />);
    expect(screen.getByText('Deneme · 3 gün · 2 ilgi alanı')).toBeTruthy();
    fireEvent.press(screen.getByTestId('d'));
    expect(onPress).toHaveBeenCalledTimes(1);
    rerender(<SoruDugmesi baslik="Devam" onPress={onPress} pasif testID="d" />);
    fireEvent.press(screen.getByTestId('d'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('#1573 KK4 kayıt ve kurucu', () => {
  it('kaydedilen cevap aynı okunur (tempo, molalar dahil); bilinmeyen değer düşer', () => {
    const tercih = { il: 'deneme', ilgi_alanlari: ['a1', 'a2'], tempo: 'yogun' as const, molalar: ['tatli' as const], otel: ['luks' as const, 'butik' as const], us: 'otelim_var' as const };
    expect(tercihleriOku(JSON.parse(JSON.stringify(tercih)))).toEqual(tercih);
    expect(tercihleriOku({ il: 'x', tempo: 'hizli', molalar: ['kahve', 'yok', 'kahve'], otel: 3, us: 'ada' })).toEqual({ il: 'x', ilgi_alanlari: [], tempo: 'dengeli', molalar: ['kahve'], otel: [], us: 'merkez' });
    expect(tercihleriOku(null)).toBeNull();
    expect(tercihleriOku(['x'])).toBeNull();
  });

  it('seçilen ilgi alanlarının yalnız "Mutlaka" yerleri, aynı yer bir kez; il satırına çevrilir', () => {
    const alanlar: IlgiAlani[] = ilgiSecenekleri(RPC);
    expect(mutlakaYerleri(alanlar, ['a1', 'a2']).map((y) => y.oneri_id)).toEqual(['y1', 'y3', 'y4']);
    expect(mutlakaYerleri(alanlar, ['a2']).map((y) => y.oneri_id)).toEqual(['y4', 'y1']);
    expect(mutlakaYerleri(alanlar, [])).toEqual([]);
    const s = ilgiYeriIlYeri(yer('y9', 'mutlaka', 'doga'), 0);
    expect(s).toMatchObject({ id: 'y9', place_id: 'test-y9', kategori: 'doga', lat: 38.4, lng: 42.1 });
  });
});

describe('#1573 KK3 ilin önerdiği üsler (il_otel_usleri_oku, #1589)', () => {
  const U1 = '11111111-1111-4111-8111-111111111111';
  const U2 = '22222222-2222-4222-8222-222222222222';
  it('ad ilçe ya da metin; açıklama ayrıntıdan; bozuk ve yinelenen satır düşer', () => {
    const u = onerilenUsler([
      { id: U1, metin: 'Göle yakın', ayrinti: { ilce: 'Deneme ilçe', aciklama: 'Göl kıyısına yakın' } },
      { id: U2, metin: 'Deneme semt', ayrinti: null },
      { id: U1, metin: 'yinelenen', ayrinti: null },
      { id: 'kimlik-degil', metin: 'x', ayrinti: null },
      { id: '33333333-3333-4333-8333-333333333333', metin: '  ', ayrinti: {} },
    ]);
    expect(u).toEqual([
      { id: U1, ad: 'Deneme ilçe', aciklama: 'Göl kıyısına yakın' },
      { id: U2, ad: 'Deneme semt', aciklama: null },
    ]);
    expect(onerilenUsler([{ id: U1, metin: 'Deneme ilçe da olur', ayrinti: { ilce: 'Deneme ilçe' } }])[0].aciklama).toBe('Deneme ilçe da olur');
    expect(onerilenUsler(null)).toEqual([]);
  });
  it('seçilmediyse ilk öneri, öneri yoksa merkez; listede olmayan üs merkeze düşer', () => {
    const usler = onerilenUsler([{ id: U1, metin: 'A', ayrinti: null }]);
    expect(gorunenUs('merkez', false, usler)).toBe(U1);
    expect(gorunenUs('merkez', false, [])).toBe('merkez');
    expect(gorunenUs('otelim_var', true, usler)).toBe('otelim_var');
    expect(gorunenUs(U2, true, usler)).toBe('merkez');
    expect(gorunenUs(U1, true, usler)).toBe(U1);
  });
  it('üs kimliği kayıttan aynı okunur; bilinmeyen metin merkeze düşer', () => {
    expect(tercihleriOku({ ...varsayilanTercihler('deneme'), us: U1 })?.us).toBe(U1);
    expect(tercihleriOku({ ...varsayilanTercihler('deneme'), us: 'baska' })?.us).toBe('merkez');
  });
  it('önerilen üs en üstte, "· önerimiz" alt satırıyla; dokununca kimliği verir', () => {
    const onUs = jest.fn();
    const usler = onerilenUsler([{ id: U1, metin: 'x', ayrinti: { ilce: 'Deneme ilçe', aciklama: 'Göle yakın' } }, { id: U2, metin: 'Deneme semt', ayrinti: null }]);
    render(<AdimOtel otel={[]} onOtel={jest.fn()} us={U1} onUs={onUs} il="Deneme" usler={usler} />);
    const satirlar = screen.getAllByRole('radio');
    expect(satirlar.map((x) => x.props.testID)).toEqual([`us-oneri-${U1}`, `us-oneri-${U2}`, 'us-merkez', 'us-otelim_var']);
    expect(screen.getByText(t('sihirbaz.kur.otel.usOnerimizAciklama', { aciklama: 'Göle yakın' }))).toBeTruthy();
    expect(screen.getByText(t('sihirbaz.kur.otel.usOnerimiz'))).toBeTruthy();
    expect(screen.getByTestId(`us-oneri-${U1}`).props.accessibilityState).toMatchObject({ checked: true });
    fireEvent.press(screen.getByTestId(`us-oneri-${U2}`));
    expect(onUs).toHaveBeenCalledWith(U2);
  });
});
