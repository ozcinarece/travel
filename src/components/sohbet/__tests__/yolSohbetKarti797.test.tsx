// #797 (#796 takibi): sohbetteki yol kartı — oylar okunamazsa "Oylar yüklenemedi" (KK1), ekran okuyucu etiketi diğer mesajlar gibi
// ad ve saatle, oy alan bütün seçeneklerle (KK2), kendi kartında dokunma ipucu uzun bas (silme) ipucuyla birlikte (KK3). KK4: testler.
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { sohbetYolOzeti, type YolOyu } from '@/features/yol/hesap';
import { t } from '@/i18n';

import { MesajBalonu } from '../MesajParcalari';
import { YolSohbetKarti, yolKartiErisim } from '../YolSohbetKarti';

const oy = (user_id: string, secenek: YolOyu['secenek'], dk: number): YolOyu => ({ user_id, secenek, updated_at: `2026-11-30T08:${String(dk).padStart(2, '0')}:00Z` });
const k = { renk: () => '#C4C9D4' };

describe('#797 KK1: oylar okunamazsa', () => {
  it('alt satırın solunda "Oylar yüklenemedi", "Henüz oy yok" ile aynı yer ve stil; "Seçeneklere bak" yerinde', () => {
    const hata = render(<YolSohbetKarti ozet={null} k={k} hata />);
    const altHata = hata.getByTestId('yol-sohbet-alt');
    expect(altHata.props.children).toBe('Oylar yüklenemedi');
    expect(hata.getByText(t('yol.sohbetKarti.bak'))).toBeTruthy();

    const bos = render(<YolSohbetKarti ozet={sohbetYolOzeti([], ['a'])} k={k} />);
    const altBos = bos.getByTestId('yol-sohbet-alt');
    expect(altBos.props.children).toBe(t('yol.oyYok'));
    expect(altHata.props.style).toEqual(altBos.props.style);
  });

  it('henüz okunmadıysa (hata yok) alt satır boş kalır', () => {
    const r = render(<YolSohbetKarti ozet={null} k={k} />);
    expect(r.getByTestId('yol-sohbet-alt').props.children).toBe('');
  });
});

describe('#797 KK2: ekran okuyucu etiketi', () => {
  it('"{ad}: Nasıl gidelim? …, {saat}"; dört seçenek de okunur, ekranda 3 satır', () => {
    const oz = sohbetYolOzeti([oy('a', 'araba', 1), oy('b', 'araba', 2), oy('c', 'tren', 3), oy('d', 'otobus', 4), oy('e', 'ucak', 5)], ['a', 'b', 'c', 'd', 'e']);
    expect(oz.satirlar).toHaveLength(3);
    expect(yolKartiErisim(oz, 'Mert', '14:05')).toBe(`Mert: Nasıl gidelim? ${t('yol.ad.araba')} 2 oy, ${t('yol.ad.tren')} 1 oy, ${t('yol.ad.otobus')} 1 oy, ${t('yol.ad.ucak')} 1 oy, 14:05`);
  });

  it('oy yoksa "Henüz oy yok"; okunamadıysa "Oylar yüklenemedi"; yüklenirken yalnız ad, başlık ve saat', () => {
    expect(yolKartiErisim(sohbetYolOzeti([], ['a']), 'Ece', '09:30')).toBe('Ece: Nasıl gidelim? Henüz oy yok, 09:30');
    expect(yolKartiErisim(null, 'Ece', '09:30', true)).toBe('Ece: Nasıl gidelim? Oylar yüklenemedi, 09:30');
    expect(yolKartiErisim(null, 'Ece', '09:30')).toBe('Ece: Nasıl gidelim? 09:30');
  });
});

describe('#797 KK3: kendi yol kartında birleşik ipucu', () => {
  const balon = (benim: boolean, onUzunBas?: () => void) => (
    <MesajBalonu
      benim={benim}
      ad="Ece"
      avatarRenk="#000"
      foto={null}
      ust
      metin=""
      silindi={false}
      saat="12:00"
      okundu={false}
      onPress={() => {}}
      onUzunBas={onUzunBas}
      ipucu={t('yol.sohbetKartiIpucu')}
      etiket="Ece: Nasıl gidelim? Henüz oy yok, 12:00"
    />
  );

  it('uzun basılabilen kendi kartında yol ipucu ve silme ipucu birlikte okunur', () => {
    const r = render(balon(true, () => {}));
    expect(r.getByRole('button').props.accessibilityHint).toBe(`${t('yol.sohbetKartiIpucu')}. ${t('sohbet.uzunBas')}`);
  });

  it('başkasının kartında yalnız yol ipucu; ipucu verilmeyen kendi mesajında yalnız silme ipucu', () => {
    expect(render(balon(false)).getByRole('button').props.accessibilityHint).toBe(t('yol.sohbetKartiIpucu'));
    const duz = render(<MesajBalonu benim ad="Ece" avatarRenk="#000" foto={null} ust metin="Selam" silindi={false} saat="12:00" okundu={false} onUzunBas={() => {}} />);
    const dugum = duz.UNSAFE_root.findAll((n) => n.props.accessibilityHint !== undefined && typeof n.props.onLongPress === 'function');
    expect(dugum.map((n) => n.props.accessibilityHint)).toContain(t('sohbet.uzunBas'));
    expect(dugum.map((n) => n.props.accessibilityHint)).not.toContain(t('yol.sohbetKartiIpucu'));
  });
});
