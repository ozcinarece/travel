// #1039 KK3: odak çerçevesi yalnız web'de ve yalnız klavyeyle gelen odakta (web davranışı e2e/kesfetKur1039.spec.ts'te).
import { describe, expect, it } from '@jest/globals';

import { klavyeIleOdak } from '../klavyeOdagi';

describe('#1039 KK3 klavyeIleOdak', () => {
  it('yerelde (iOS, Android) hep false: çerçeve yok', () => {
    expect(klavyeIleOdak()).toBe(false);
  });
});
