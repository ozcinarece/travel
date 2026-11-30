import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import type { Genel, OlcumHunisi, PaylasimHunisi } from '@/features/yonetim/genelBakis';

import { GoogleKarti, GostergeKarti, IcerikSagligi, OlcumSatirlari, PaylasimSatiri } from '../genel/GenelKartlar';
import { yRenk } from '../tema';

jest.mock('expo-router', () => ({ Link: ({ children }: { children: ReactNode }) => children }));

const google: Genel['google'] = { mekan: 120, foto: 300, rota: 200, yorum: 96, butce: 10, fiyat: { mekan: 17, foto: 7, rota: 5, yorum: 20 }, yorum_sinir: 300 };

// #157 KK7: olay yoksa "veri bekleniyor" (sıfır gösterilmez); KK4 Google kartı; KK6 içerik sağlığı.
describe('Genel bakış kartları (#157)', () => {
  it('olay yoksa değer yerine "veri bekleniyor"', () => {
    const { getByText, queryByText } = render(<GostergeKarti baslik="Kurulan plan" deger="0" bekleniyor />);
    expect(getByText('veri bekleniyor')).toBeTruthy();
    expect(queryByText('0')).toBeNull();
    expect(getByText('KURULAN PLAN')).toBeTruthy();
  });

  it('Google kartı: tahmini harcama / bütçe, kalemler, yorum n / sınır; sınır ayarı yoksa veri bekleniyor', () => {
    const { getByText, rerender } = render(<GoogleKarti google={google} />);
    expect(getByText('$7,06')).toBeTruthy();
    expect(getByText('/ günlük bütçe $10')).toBeTruthy();
    expect(getByText('Mekan bilgisi')).toBeTruthy();
    expect(getByText('96 / 300 · günlük sınır')).toBeTruthy();
    expect(getByText('Sınırları düzenle ›')).toBeTruthy();
    rerender(<GoogleKarti google={{ ...google, yorum_sinir: null }} />);
    expect(getByText('veri bekleniyor')).toBeTruthy();
  });

  it('içerik sağlığı: tamam özeti ve ilk eksik', () => {
    const { getByText } = render(
      <IcerikSagligi
        sehirler={[
          { id: 'a', ad: 'Eskişehir', kapak: true, genis_kapak: true, bolum: 5, bos_bolum: 0, mekan: 8, gezi: 2 },
          { id: 'b', ad: 'Bursa', kapak: true, genis_kapak: true, bolum: 4, bos_bolum: 2, mekan: 3, gezi: 1 },
          { id: 'c', ad: 'Kapadokya', kapak: true, genis_kapak: false, bolum: 3, bos_bolum: 0, mekan: 2, gezi: 1 },
        ]}
      />,
    );
    expect(getByText('Rehber 5 bölüm · 8 mekan · 2 hazır gezi')).toBeTruthy();
    expect(getByText('Rehberde 2 bölüm boş')).toBeTruthy();
    expect(getByText('Geniş kapak fotoğrafı yok')).toBeTruthy();
  });
});

// #518 paylaşım hunisi satırı: KK1 metin, KK2 kurulan plan kartının kıyas biçimi, KK3 tekrar sayısı ipucunda.
describe('Paylaşım hunisi satırı (#518)', () => {
  const huni: PaylasimHunisi = { donem: 7, olay_var: true, link: 4, tekrar: 5, acilis: 1250, alinan: 3, alinan_onceki: 2 };

  it('KK1–KK3: link · açılış · Seyahatime al, önceki haftaya göre değişim; tekrar ipucunda, link sayısında değil', () => {
    const { getByText, UNSAFE_getByType } = render(<PaylasimSatiri huni={huni} />);
    expect(getByText(/^Paylaşım: 4 link · 1\.250 açılış · 3 Seyahatime al · /)).toBeTruthy();
    expect(StyleSheet.flatten(getByText('+%50').props.style).color).toBe(yRenk.basariMetin);
    expect(getByText(/geçen haftaya göre/)).toBeTruthy();
    const kap = UNSAFE_getByType('div' as never);
    expect(kap.props.title).toMatch(/yeniden gönderimi: 5/);
    expect(kap.props.title).toMatch(/eski linklerden gelenler sayılmaz/);
    // Klavye ve ekran okuyucu: odaklanır, ipucu gizli açıklama olarak bağlı.
    expect(kap.props.tabIndex).toBe(0);
    const aciklama = UNSAFE_getByType('span' as never);
    expect(aciklama.props.hidden).toBe(true);
    expect(aciklama.props.id).toBe(kap.props['aria-describedby']);
  });

  it('düşüşte kırmızı; önceki dönem yoksa kıyas yok; hiç link yoksa veri bekleniyor', () => {
    const { getByText, queryByText, rerender } = render(<PaylasimSatiri huni={{ ...huni, donem: 30, alinan: 1 }} />);
    expect(StyleSheet.flatten(getByText('−%50').props.style).color).toBe(yRenk.hata);
    expect(getByText(/önceki 30 güne göre/)).toBeTruthy();
    rerender(<PaylasimSatiri huni={{ ...huni, alinan_onceki: 0 }} />);
    expect(getByText('Paylaşım: 4 link · 1.250 açılış · 3 Seyahatime al')).toBeTruthy();
    expect(queryByText(/göre/)).toBeNull();
    rerender(<PaylasimSatiri huni={{ ...huni, olay_var: false }} />);
    expect(getByText('Paylaşım: veri bekleniyor')).toBeTruthy();
  });
});

// #795 KK4: iki ölçüm satırı, yalnız toplam (kişi ya da seyahat adı yok).
describe('Ölçüm satırları (#795)', () => {
  const huni: OlcumHunisi = {
    donem: 7,
    ilk_acilis: { olay_var: true, n: 8, medyan_sn: 160, alti: 5 },
    yol: { olay_var: true, acildi: 1200, oy: 40, taslak: 3 },
  };

  it('ilk açılıştan plana: ortanca, 3 dk altı oranı; yol: açıldı → oy → taslak', () => {
    const { getByText } = render(<OlcumSatirlari huni={huni} />);
    expect(getByText('İlk açılıştan plana · ortanca 2 dk 40 sn · 3 dk altı %63 · 8 kişi')).toBeTruthy();
    expect(getByText('Yol: 1.200 açıldı → 40 oy → 3 taslak')).toBeTruthy();
  });

  it('olay yoksa veri bekleniyor; dönemde yoksa "bu dönemde yok" (sıfır oran gösterilmez)', () => {
    const { getByText, rerender } = render(<OlcumSatirlari huni={{ ...huni, ilk_acilis: { olay_var: false, n: 0, medyan_sn: null, alti: 0 }, yol: { olay_var: false, acildi: 0, oy: 0, taslak: 0 } }} />);
    expect(getByText('İlk açılıştan plana · veri bekleniyor')).toBeTruthy();
    expect(getByText('Yol: veri bekleniyor')).toBeTruthy();
    rerender(<OlcumSatirlari huni={{ ...huni, ilk_acilis: { olay_var: true, n: 0, medyan_sn: null, alti: 0 } }} />);
    expect(getByText('İlk açılıştan plana · bu dönemde yok')).toBeTruthy();
  });
});

// #801 KK5–KK7: yol satırı dönemde yoksa "bu dönemde yok"; açılış olayı yokken "açılış bekleniyor"; olay sayısı ipucunda.
describe('Yol satırı (#801)', () => {
  const huni: OlcumHunisi = {
    donem: 7,
    ilk_acilis: { olay_var: true, n: 8, medyan_sn: 160, alti: 5 },
    yol: { olay_var: true, acildi: 12, oy: 5, taslak: 2 },
  };

  it('dönemde olay yoksa "bu dönemde yok"', () => {
    const { getByText } = render(<OlcumSatirlari huni={{ ...huni, yol: { olay_var: true, acildi: 0, oy: 0, taslak: 0 } }} />);
    expect(getByText('Yol · bu dönemde yok')).toBeTruthy();
  });

  it('açılış yokken oy varsa "açılış bekleniyor"', () => {
    const { getByText } = render(<OlcumSatirlari huni={{ ...huni, yol: { olay_var: true, acildi: 0, oy: 5, taslak: 2 } }} />);
    expect(getByText('Yol: açılış bekleniyor → 5 oy → 2 taslak')).toBeTruthy();
  });

  it('ipucu: olay sayısı, tekrar açılış ve oy değişikliği de sayılır', () => {
    const { UNSAFE_getByType } = render(<OlcumSatirlari huni={huni} />);
    const kap = UNSAFE_getByType('div' as never);
    expect(kap.props.title).toBe('Olay sayısı; tekrar açılış ve oy değişikliği de sayılır.');
    expect(kap.props.tabIndex).toBe(0);
    const aciklama = UNSAFE_getByType('span' as never);
    expect(aciklama.props.hidden).toBe(true);
    expect(aciklama.props.id).toBe(kap.props['aria-describedby']);
  });
});
