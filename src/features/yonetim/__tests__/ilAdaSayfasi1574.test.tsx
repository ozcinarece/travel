/**
 * @jest-environment jsdom
 */
import { describe, expect, it } from '@jest/globals';

// #1574 B6: BO'daki ada iframe'i yalıtılmış (allow-same-origin yok): sayfa betiği yönetici oturumuna erişemez.
describe('#1574 B6 IlAdaSayfasi (web)', () => {
  it('sandbox: betik ve dış bağlantı açık, aynı köken kapalı', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { IlAdaSayfasi } = require('@/components/yonetim/il/IlAdaSayfasi.web') as typeof import('@/components/yonetim/il/IlAdaSayfasi.web');
    const el = IlAdaSayfasi({ adres: '/ada/bolu.html', baslik: 'Bolu 3B ada sayfası', zemin: '#1E4A58' });
    expect(el.props.src).toBe('/ada/bolu.html');
    expect(el.props.title).toBe('Bolu 3B ada sayfası');
    expect(el.props.sandbox.split(' ')).not.toContain('allow-same-origin');
    expect(el.props.sandbox.split(' ')).toContain('allow-scripts');
  });

  it('#1574 B6b: kovadan gelen sayfa srcdoc ile aynı yalıtımda açılır (src yok)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { IlAdaSayfasi } = require('@/components/yonetim/il/IlAdaSayfasi.web') as typeof import('@/components/yonetim/il/IlAdaSayfasi.web');
    const el = IlAdaSayfasi({ html: '<p>ada</p>', baslik: 'Bitlis 3B ada sayfası', zemin: '#1E4A58' });
    expect(el.props.srcDoc).toBe('<p>ada</p>');
    expect(el.props.src).toBeUndefined();
    expect(el.props.sandbox.split(' ')).not.toContain('allow-same-origin');
  });
});
