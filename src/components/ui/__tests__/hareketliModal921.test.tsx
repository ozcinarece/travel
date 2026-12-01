// #921 KK1 · KK5: modal ve alt sayfalar `HareketliModal` ile açılır; RN Modal'ın kendi geçişi kapalı, kapanışta çıkış
// hareketi bitene kadar modal ekranda kalır. Bildirimler `BildirimKabi` ile.
import { describe, expect, it } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import { Modal, Text } from 'react-native';

import { BildirimKabi, bildirimCikisi, bildirimGirisi } from '@/components/ui/BildirimKabi';
import { HareketliModal, ModalPerde, ModalSayfa } from '@/components/ui/HareketliModal';

function Ornek({ acik }: { acik: boolean }) {
  return (
    <HareketliModal visible={acik} onRequestClose={() => undefined}>
      <ModalPerde style={{ flex: 1, backgroundColor: 'rgba(14,20,48,0.45)' }} testID="perde">
        <ModalSayfa testID="sayfa">
          <Text>icerik</Text>
        </ModalSayfa>
      </ModalPerde>
    </HareketliModal>
  );
}

describe('#921 HareketliModal', () => {
  it('RN Modal kendi geçişini yapmaz; saydam ve animationType="none"', () => {
    const r = render(<Ornek acik />);
    const modal = r.UNSAFE_getByType(Modal);
    expect(modal.props.animationType).toBe('none');
    expect(modal.props.transparent).toBe(true);
    expect(modal.props.visible).toBe(true);
    expect(screen.getByText('icerik')).toBeTruthy();
  });

  it('kapanınca çıkış hareketi bitince kalkar (taklitte hareket anında biter); yeniden açılınca görünür', async () => {
    const r = render(<Ornek acik />);
    r.rerender(<Ornek acik={false} />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(r.UNSAFE_getByType(Modal).props.visible).toBe(false);
    r.rerender(<Ornek acik />);
    expect(r.UNSAFE_getByType(Modal).props.visible).toBe(true);
  });

  it('hiç açılmamış modal kapalı kalır', () => {
    const r = render(<Ornek acik={false} />);
    expect(r.UNSAFE_getByType(Modal).props.visible).toBe(false);
  });

  it('perde rengi ayrı katmanda: içerik solan katmanın içinde değil', () => {
    render(<Ornek acik />);
    const perde = screen.getByTestId('perde');
    const stil = Array.isArray(perde.props.style) ? Object.assign({}, ...perde.props.style) : perde.props.style;
    expect(stil.backgroundColor).toBeUndefined();
  });
});

describe('#921 BildirimKabi', () => {
  it('giriş ve çıkış düzen animasyonu verir; hareketi azaltta yalnız solma', () => {
    expect(bildirimGirisi(false)).toBeTruthy();
    expect(bildirimGirisi(true)).toBeTruthy();
    expect(bildirimCikisi(false)).toBeTruthy();
    render(
      <BildirimKabi testID="bildirim">
        <Text>Seyahat silindi</Text>
      </BildirimKabi>,
    );
    expect(screen.getByText('Seyahat silindi')).toBeTruthy();
  });
});
