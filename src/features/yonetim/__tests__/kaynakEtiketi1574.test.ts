// #1574 B2c (kanvas BO_v54_Yerler, BO_v54_Onaylar): adayın kaynak etiketi.
import { describe, expect, it } from '@jest/globals';

import tr from '@/i18n/yonetim.json';

import { kaynakEtiketi } from '../kapakOneri';

describe('kaynakEtiketi', () => {
  it('Openverse Flickr fotoğrafı "Flickr", diğerleri kendi adıyla', () => {
    expect(kaynakEtiketi({ kaynak: 'openverse', sayfa_url: 'https://www.flickr.com/photos/x/53000000001/' })).toBe('flickr');
    expect(kaynakEtiketi({ kaynak: 'openverse', sayfa_url: 'https://openverse.org/image/x' })).toBe('openverse');
    expect(kaynakEtiketi({ kaynak: 'commons', sayfa_url: 'https://commons.wikimedia.org/wiki/File:X.jpg' })).toBe('commons');
    expect(kaynakEtiketi({ kaynak: 'pexels', sayfa_url: 'https://www.pexels.com/photo/x' })).toBe('pexels');
  });
  it('her etiketin metni var', () => {
    const k = (tr as unknown as { ilCalisma: { kaynak: Record<string, string> } }).ilCalisma.kaynak;
    expect(k).toMatchObject({ commons: 'Commons', pexels: 'Pexels', openverse: 'Openverse', flickr: 'Flickr' });
  });
});
