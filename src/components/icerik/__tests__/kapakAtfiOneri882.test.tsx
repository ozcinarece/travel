import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';

import { KapakAtfi } from '../KapakAtfi';

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'opened' })) }));

// #882 KK5: BO'da onaylanan önerinin atfı ({yazar, lisans, kaynak_url = sayfa_url}) hazır gezi sayfasında ve şehir rehberinde
// mevcut atıf satırıyla (#345 / #681, kanvas 29i) görünür: "Foto: {yazar} · {lisans}"; dokununca lisansın da yazdığı kaynak sayfası.
describe('#882 KK5 önerilen kapağın atfı', () => {
  it('Pexels: "Foto: yazar · Pexels"; Commons satırı yok; kaynak sayfası açılır', () => {
    const sayfa = 'https://www.pexels.com/photo/kale-123456/';
    render(<KapakAtfi satir atif={{ yazar: 'Can D.', lisans: 'Pexels', kaynak_url: sayfa }} />);
    expect(screen.getByText('Foto: Can D.')).toBeTruthy();
    expect(screen.getByText(' · Pexels')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Fotoğraf: Can D., lisans Pexels. Kaynağı aç'));
    expect(screen.queryByText(/Wikimedia Commons’tan/)).toBeNull();
    fireEvent.press(screen.getByText('Kaynak sayfasını aç'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(sayfa);
  });

  it('Commons CC BY-SA: kısa ad satırda, tam ad ekran okuyucuda', () => {
    render(<KapakAtfi atif={{ yazar: 'Ayşe Y.', lisans: 'CC BY-SA 4.0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:K.jpg' }} />);
    expect(screen.getByText('· CC BY-SA')).toBeTruthy();
    expect(screen.getByLabelText('Fotoğraf: Ayşe Y., lisans CC BY-SA 4.0. Kaynağı aç')).toBeTruthy();
  });
});
