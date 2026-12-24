// #674 (#672 takibi, kanvas `Plan_v13_Genel`): genel bakışa dönüşte kaydırma konumu, gün kartının ekran okuyucu ipucu, yüz
// yığınında "+N", tek satır lejant, Gezi üst haritasının genel bakış çizgisi ve detaydan ayrı sayfaya gidip dönüş.
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, within } from '@testing-library/react-native';
import { ScrollView, StyleSheet } from 'react-native';

import { rotaYuvaKatmanlari, ROTA_OLCU } from '@/components/harita/rota';
import { PlanGenel, PlanHaritasi, type YuzV13 } from '@/components/plan/PlanV13';
import { ustHaritaVerisi } from '@/features/gezi/ustHarita';
import { bosGunAciklamasi, gunDetayiOlayKarari, type GunDetayiOlayi } from '@/features/plan/genelBakis';
import { t } from '@/i18n';
import type { Durak, Gun, Mekan } from '@/lib/tipler';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/components/ui/Foto', () => ({ Foto: () => null }));
jest.mock('@/components/harita/HaritaCekirdegi', () => ({ HaritaCekirdegi: () => null }));

const yuz = (id: string): YuzV13 => ({ id, ad: `Üye ${id}`, url: null, zemin: '#FFE3CC', harf: '#0E1430' });
const kart = (id: string, bos = false) => ({ id, renk: '#2F6BFF', baslik: `${id}. gün · Per 7 Ocak`, alt: bos ? '' : '4 durak · 5 / 8 sa', oran: 0.6, bos });

const ciz = (ek: Partial<Parameters<typeof PlanGenel>[0]> = {}) =>
  render(
    <PlanGenel
      yuzler={[yuz('1'), yuz('2')]}
      onYuzler={() => undefined}
      onDaha={() => undefined}
      harita={null}
      gunsuz={0}
      onYerlestir={() => undefined}
      kartlar={[kart('1'), kart('2'), kart('3', true)]}
      onKart={() => undefined}
      onDoldur={() => undefined}
      uyari={null}
      {...ek}
    />,
  );

describe('Plan v13 küçükleri (#674)', () => {
  it('KK1: genel bakış kaydırma konumunu bildirir ve yeniden kurulunca o konumda açılır', () => {
    const scrollTo = jest.spyOn(ScrollView.prototype as unknown as { scrollTo: (o: unknown) => void }, 'scrollTo').mockImplementation(() => undefined);
    let konum = 0;
    const depo = { oku: () => konum, yaz: (y: number) => void (konum = y) };
    const ilk = ciz({ kaydirma: depo });
    fireEvent(ilk.getByTestId('planGenel'), 'contentSizeChange', 390, 1800);
    // İlk açılış baştan başlar: kaydırma isteği yok.
    expect(scrollTo).not.toHaveBeenCalled();
    fireEvent.scroll(ilk.getByTestId('planGenel'), { nativeEvent: { contentOffset: { x: 0, y: 640 } } });
    expect(konum).toBe(640);
    ilk.unmount();

    // Gün detayından ya da gün haritasından dönüş: genel bakış yeniden kurulur, aynı depoyla.
    const donus = ciz({ kaydirma: depo });
    fireEvent(donus.getByTestId('planGenel'), 'contentSizeChange', 390, 1800);
    expect(scrollTo).toHaveBeenCalledWith({ y: 640, animated: false });
    // Yalnız ilk boyutlanmada: sonraki içerik değişikliği (kart yüklendi) kullanıcının yeni konumunu ezmez.
    fireEvent(donus.getByTestId('planGenel'), 'contentSizeChange', 390, 1900);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    scrollTo.mockRestore();
  });

  it('KK2: gün kartında "Gün detayını açar" ipucunda, etikette değil; "+ Doldur" kısa', () => {
    const { getByLabelText } = ciz();
    const dolu = getByLabelText('1. gün · Per 7 Ocak, 4 durak · 5 / 8 sa');
    expect(dolu.props.accessibilityHint).toBe('Gün detayını açar');
    const bos = getByLabelText(`3. gün · Per 7 Ocak, ${t('planV13.bosGun')}`);
    expect(bos.props.accessibilityHint).toBe('Gün detayını açar');
    expect(t('planV13.kartEtiket', { baslik: 'a', alt: 'b' })).not.toContain('detay');
    const doldur = getByLabelText('3. gün · Per 7 Ocak boş, doldur');
    expect(doldur.props.accessibilityHint).toBe(t('planV13.doldurIpucu'));
  });

  it('KK5 (#553 KK1 yerine): gün kartlarının dokunma alanı ≥ 44 pt; boş gün metni Listem\'e göre (#570 KK5)', () => {
    const { getByLabelText } = ciz();
    const bos = StyleSheet.flatten(getByLabelText(`3. gün · Per 7 Ocak, ${t('planV13.bosGun')}`).props.style);
    expect(bos.minHeight).toBeGreaterThanOrEqual(44);
    // Dolu kart: 14 pt dolgu × 2 + 16 pt başlık satırı + 8 + 6 pt çubuk ≥ 44.
    const dolu = StyleSheet.flatten(getByLabelText('1. gün · Per 7 Ocak, 4 durak · 5 / 8 sa').props.style);
    expect((dolu.padding as number) * 2 + 16 + (dolu.gap as number) + 6).toBeGreaterThanOrEqual(44);
    expect(bosGunAciklamasi(2)).toBe(t('plan.bosGunMetin'));
    expect(bosGunAciklamasi(0)).toBe(t('plan.bosGunMetinListemBos'));
    expect(bosGunAciklamasi(0)).not.toMatch(/Listen/);
  });

  it('KK3: 4 ve üstü katılımcıda 3 yüz + "+N"; 3 katılımcıda sayaç yok', () => {
    const dort = ciz({ yuzler: ['1', '2', '3', '4', '5'].map(yuz) });
    const dugme = dort.getByLabelText(t('seyahatV7.seyahattekiler', { n: 5 }));
    expect(within(dugme).getAllByText(/^Ü$/, { includeHiddenElements: true })).toHaveLength(3);
    expect(within(dugme).getByText('+2', { includeHiddenElements: true })).toBeTruthy();
    expect(within(dugme).getByTestId('yuzFazla', { includeHiddenElements: true })).toBeTruthy();
    const uc = ciz({ yuzler: ['1', '2', '3'].map(yuz) });
    expect(uc.queryByTestId('yuzFazla', { includeHiddenElements: true })).toBeNull();
    const tam = ciz({ yuzler: ['1', '2', '3', '4'].map(yuz) });
    expect(tam.getByText('+1', { includeHiddenElements: true })).toBeTruthy();
  });

  it('KK4: lejant tek satır ve yatay kayar (sarmaz); günlerin hepsi şeritte', () => {
    const lejant = Array.from({ length: 6 }, (_, i) => ({ id: `g${i + 1}`, renk: '#2F6BFF', etiket: `${i + 1}. gün` }));
    const { getByTestId } = render(<PlanHaritasi boy={230} merkez={{ lat: 39, lng: 32 }} pinler={[]} cizgiler={[]} noktalar={[]} onPress={() => undefined} lejant={lejant} />);
    const kap = getByTestId('planLejant');
    expect(kap.props.horizontal).toBe(true);
    const ic = StyleSheet.flatten(kap.props.contentContainerStyle);
    expect(ic.flexDirection).toBe('row');
    expect(ic.flexWrap).toBeUndefined();
    const dis = StyleSheet.flatten(kap.props.style);
    expect(dis.flexWrap).toBeUndefined();
    // Şerit içerik kadar geniş: hapların sağındaki boşluk haritanın düğmesinde kalır.
    expect(dis.right).toBeUndefined();
    expect(dis.alignSelf).toBe('flex-start');
    expect(within(kap).getAllByText(/\. gün$/)).toHaveLength(6);
  });

  it('KK7: Gezi sayfası plan modu üst haritası genel bakış çizgisini kullanır (4 dp, tek katman, gölgesiz)', () => {
    const gun = { id: 'g1', index: 1 } as Gun;
    const mekanlar = [
      { id: 'a', lat: 39.7, lng: 30.5 },
      { id: 'b', lat: 39.8, lng: 30.5 },
    ] as unknown as Mekan[];
    const duraklar = [
      { id: '1', day_id: 'g1', place_ref: 'a', order_key: 'a', skipped: false },
      { id: '2', day_id: 'g1', place_ref: 'b', order_key: 'b', skipped: false },
    ] as unknown as Durak[];
    const v = ustHaritaVerisi({ hal: 'plan', gunler: [gun], duraklar, mekanlar, bugunGunId: null, konum: null, otel: null, oneriler: [], bugunCizgileri: [] });
    expect(v.cizgiler).toHaveLength(1);
    expect(v.cizgiler[0].genel).toBe(true);
    const dolu = rotaYuvaKatmanlari(v.cizgiler[0]).filter((k) => k.noktalar.length > 0);
    expect(dolu.map((k) => [k.ad, k.genislik])).toEqual([['renk', ROTA_OLCU.genel]]);
  });

  it('KK8: detaydan ayrı bir sayfaya ("Haritadan seç") gidip dönünce gün detayı açık kalır; bayrak sonra iner', () => {
    let bayrak = true; // gün oteli sayfasının "Haritadan seç"i (detaydan açıldı)
    const ol = (o: GunDetayiOlayi) => {
      const k = gunDetayiOlayKarari(o, bayrak);
      bayrak = k.bayrak;
      return k.kapat;
    };
    // Yığına yeni sayfa: Plan odaktan çıkar, sekme değişmez.
    expect(ol({ tur: 'cikis' })).toBe(false);
    // Geri: Plan yeniden odakta; detay açık, bayrak iner.
    expect(ol({ tur: 'odak' })).toBe(false);
    expect(bayrak).toBe(false);
    // Sonra sekmeden çıkılırsa detay eskisi gibi kapanır.
    expect(ol({ tur: 'cikis' })).toBe(true);
    // Yer ekle yolu (#672) aynı: Yer ekle'de bayrak korunur, Plan'a dönünce iner.
    bayrak = true;
    expect(ol({ tur: 'cikis' })).toBe(false);
    expect(ol({ tur: 'sekme', odakli: 'kesfet' })).toBe(false);
    expect(ol({ tur: 'sekme', odakli: 'program' })).toBe(false);
    expect(ol({ tur: 'odak' })).toBe(false);
    expect(bayrak).toBe(false);
  });
});
