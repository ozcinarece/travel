// #1377 (#1369 takibi; UX önerileri kanvası `Davet_v2_Gonderildi`, görsel değişiklik yok):
// KK1: Gönderildi çekmecesinde tikin çizgi kalınlığı 2.8, tik ile yazı arası 4, fotoğraflı avatar Gelemiyor halinde %50 soluk.
// KK2: kişi adında yönelme eki iyelik kuralına girmez ("Ali Demirci'ye"); gezi ve yer adlarında bugünkü kural kalır.
import { describe, expect, it, jest } from '@jest/globals';
import { render, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { kisiYonelmeEki, yonelmeEki } from '@/features/davet/katilim';
import { gittiMetni, gonderildiOzeti, type GosterilenDurum } from '@/features/davet/uygulamaIci';

import { DavetGonderildi } from '../DavetGonderildi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const stil = (el: { props: { style?: unknown } }) => (StyleSheet.flatten(el.props.style as never) ?? {}) as Record<string, unknown>;
const k = (ad: string, durum: GosterilenDurum, foto?: string) => ({ id: ad.toLowerCase(), ad, durum, foto });

describe('#1377 KK1 · Gönderildi ölçüleri', () => {
  const ekran = () =>
    render(
      <DavetGonderildi
        acik
        gezi="Urla bağ rotası"
        kisiler={[k('Mert', 'katildi'), k('Ayşe', 'reddetti', 'https://ornek.test/ayse.jpg'), k('Can', 'katildi', 'https://ornek.test/can.jpg')]}
        onGeziyeGit={() => {}}
        onLinkiPaylas={() => {}}
        onKapat={() => {}}
      />,
    );

  it('tikin çizgi kalınlığı 2.8, tik ile "Katıldı" arası 4', () => {
    const kutu = ekran().getByTestId('gonderilen-katildi-mert');
    const [tik] = kutu.props.children as { props: Record<string, unknown> }[];
    expect(tik.props.strokeWidth).toBe(2.8);
    expect(stil(kutu).gap).toBe(4);
  });

  it('fotoğraflı avatar Gelemiyor halinde %50 soluk; Katıldı halinde soluk değil', () => {
    const e = ekran();
    // Fotoğraflı dal: soluk kutunun içinde baş harf değil, fotoğraf (Avatar `url`) var.
    expect(within(e.getByTestId('gonderilen-yuz-ayşe')).queryByText('A')).toBeNull();
    expect(within(e.getByTestId('gonderilen-yuz-ayşe')).getByLabelText('Ayşe')).toBeTruthy();
    expect(stil(e.getByTestId('gonderilen-yuz-ayşe')).opacity).toBe(0.5);
    expect(stil(e.getByTestId('gonderilen-yuz-can')).opacity).toBeUndefined();
  });
});

describe('#1377 KK2 · kişi adına yönelme eki', () => {
  it('kişi adları iyelik kuralına girmez', () => {
    expect(kisiYonelmeEki('Ali Demirci')).toBe("Ali Demirci'ye");
    expect(kisiYonelmeEki('Elif Su')).toBe("Elif Su'ya");
    expect(kisiYonelmeEki('Kaan')).toBe("Kaan'a");
    expect(kisiYonelmeEki('Deniz')).toBe("Deniz'e");
  });

  it('gezi ve yer adlarında bugünkü kural değişmez', () => {
    expect(yonelmeEki('Roma Turu')).toBe("Roma Turu'na");
    expect(yonelmeEki('Salda Gölü')).toBe("Salda Gölü'ne");
    expect(yonelmeEki('Kapadokya Gezisi')).toBe("Kapadokya Gezisi'ne");
    expect(yonelmeEki('Denizli')).toBe("Denizli'ye");
  });

  it('davet gitti cümlesi: "Ali Demirci\'ye", "Mert ve Deniz\'e", "Kaan\'a"', () => {
    expect(gittiMetni(['Ali Demirci'])).toBe("Ali Demirci'ye davet gitti.");
    expect(gittiMetni(['Mert', 'Deniz'])).toBe("Mert ve Deniz'e davet gitti.");
    expect(gittiMetni(['Kaan'])).toBe("Kaan'a davet gitti.");
    expect(gonderildiOzeti([k('Mert', 'bekliyor'), k('Ali Demirci', 'bekliyor')])).toBe("Mert ve Ali Demirci'ye davet gitti.");
  });
});
