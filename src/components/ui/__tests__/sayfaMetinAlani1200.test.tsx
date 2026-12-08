// #1200 KK7: salt-okunur (düzenlenemez) metin alanı web'de fareyle tıklanınca odak alır; sayfa çekişi kilitlenmemeli
// (sayfaCekme.tsx `SayfaMetinAlani`). Düzenlenebilir alan #166'daki gibi odakta kilitler.
import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';

import { SayfaCekmeSaglayici, SayfaMetinAlani } from '@/components/ui/sayfaCekme';

function ciz(editable?: boolean) {
  const kilitle = jest.fn();
  const deger = { onScroll: () => {}, jest: null, kilitle, baglandi: () => {} } as never;
  const r = render(
    <SayfaCekmeSaglayici deger={deger}>
      <SayfaMetinAlani editable={editable} accessibilityLabel="Alan" />
    </SayfaCekmeSaglayici>,
  );
  return { kilitle, alan: r.getByLabelText('Alan') };
}

describe('#1200 KK7 SayfaMetinAlani: düzenlenemez alan sayfa çekişini kilitlemez', () => {
  it('salt-okunur (editable=false) alana fareyle tıklanınca (web odağı) kilit devreye girmez', () => {
    const { kilitle, alan } = ciz(false);
    // fireEvent düzenlenemez alanda focus'u yutar; web'de tarayıcı yine odak verir, işleyici doğrudan çağrılır.
    act(() => (alan.props.onFocus as (e: unknown) => void)({}));
    expect(kilitle).not.toHaveBeenCalledWith(true);
    act(() => (alan.props.onBlur as (e: unknown) => void)({}));
    expect(kilitle).not.toHaveBeenCalledWith(true);
  });

  it('düzenlenebilir alan odakta kilitler, odak gidince açar (#166 aynen)', () => {
    const { kilitle, alan } = ciz();
    fireEvent(alan, 'focus');
    expect(kilitle).toHaveBeenLastCalledWith(true);
    fireEvent(alan, 'blur');
    expect(kilitle).toHaveBeenLastCalledWith(false);
  });
});
