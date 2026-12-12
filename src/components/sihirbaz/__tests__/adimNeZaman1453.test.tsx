// #1453: "Ne zaman?" adımında dönüş beklenirken süre rozeti ("1 gün") görünmez; ipucuyla ("Dönüş günü?") çelişmez.
// KK4: rozet koşulu eski haline (`son = donus ?? gidis` ile her zaman rozet) döndürülünce bu testler düşer.
import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';

import { AdimNeZaman } from '@/components/sihirbaz/AdimNeZaman';
import { t } from '@/i18n';

const tekGun = t('sihirbaz.nezaman.tekGun');
const ucGun = t('sihirbaz.nezaman.gunGece', { gun: 3, gece: 2 });
const ipucu = t('sihirbaz.nezaman.donusIpucu', { n: 60 });

function ciz(aralik: { gidis: string; donus: string | null } | null, ek: { donusBekleniyor?: boolean } = {}) {
  return <AdimNeZaman aralik={aralik} onAralik={jest.fn()} tarihsizGun={null} onTarihsizGun={jest.fn()} {...ek} />;
}

describe('#1453 dönüş beklenirken süre rozeti', () => {
  it('KK1: yalnız gidiş seçiliyken rozet yok, ipucu var; özet kutusunda yalnız gidiş günü durur', () => {
    render(ciz({ gidis: '2099-10-16', donus: null }));
    expect(screen.getByText(ipucu)).toBeTruthy();
    expect(screen.queryByTestId('sure-rozeti')).toBeNull();
    expect(screen.queryByText(tekGun)).toBeNull();
    expect(screen.getByText('16 Ekim')).toBeTruthy();
    expect(screen.getByText('Cuma')).toBeTruthy();
  });

  it('KK1: ekran okuyucu süreyi okumaz (erişilebilirlik ağacında "1 gün" yok)', () => {
    render(ciz({ gidis: '2099-10-16', donus: null }));
    expect(screen.queryByText(tekGun, { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByLabelText(tekGun)).toBeNull();
  });

  it('KK1: çağıran "dönüş bekleniyor" derse koşul ondan gelir (ipucuyla aynı)', () => {
    render(ciz({ gidis: '2099-10-16', donus: '2099-10-18' }, { donusBekleniyor: true }));
    expect(screen.getByText(ipucu)).toBeTruthy();
    expect(screen.queryByTestId('sure-rozeti')).toBeNull();
  });

  it('KK2: dönüş seçilince rozet "3 gün · 2 gece" döner; ipucu kalkar', () => {
    const { rerender } = render(ciz({ gidis: '2099-10-16', donus: null }));
    expect(screen.queryByTestId('sure-rozeti')).toBeNull();
    rerender(ciz({ gidis: '2099-10-16', donus: '2099-10-18' }));
    expect(screen.getByTestId('sure-rozeti')).toBeTruthy();
    expect(screen.getByText(ucGun)).toBeTruthy();
    expect(screen.queryByText(ipucu)).toBeNull();
  });

  it('KK2: aynı gün gidiş ve dönüş seçildiyse "1 gün"', () => {
    render(ciz({ gidis: '2099-10-16', donus: '2099-10-16' }));
    expect(screen.getByText(tekGun)).toBeTruthy();
    expect(screen.queryByText(ipucu)).toBeNull();
  });

  it('KK2: tarihsiz yol değişmez (sayaç var, rozet yok)', () => {
    render(<AdimNeZaman aralik={null} onAralik={jest.fn()} tarihsizGun={3} onTarihsizGun={jest.fn()} />);
    expect(screen.getByText(t('sihirbaz.nezaman.gunSayisi', { n: 3 }))).toBeTruthy();
    expect(screen.queryByTestId('sure-rozeti')).toBeNull();
  });
});
