// #321 KK5: Google içeriği (ad, puan, saat, yorum, foto referansı) hiçbir Edge Function'ın belleğinde istekler arasında kalmaz.
// İki yolla sınanır (Google'a gidilmez, gerçek veri yok):
//  1. Durum: Google çağıran her Edge Function'ın (`_shared/google.ts`'i içe aktaranlar) ve Places yardımcılarının modül
//     düzeyinde istekler arası durum tutacak bir değişkeni yok — `let` / `var` ya da boş açılan `new Map()` / `new Set()` / `[]`.
//     Bilinçli istisnalar aşağıda, her biri Google içeriği taşımayan kendi sayacımız / ayarımız.
//  2. Davranış: Places okuma yardımcıları durumsuz — aynı kimlik ikinci kez istenince yine Google'a (sahte uca) gidilir.
import { describe, expect, it } from '@jest/globals';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

import { tekOku, topluOku } from '../../../../supabase/functions/_shared/oturum';

const FONKSIYONLAR = path.resolve(__dirname, '../../../../supabase/functions');

/** Modül düzeyinde izinli durum: `dosya:ad` → gerekçe (Google içeriği yok). */
const ISTISNALAR: Record<string, string> = {
  // #142 KK3: yorum kotası — yalnız bizim sayaçlarımız (kullanılan / sınır), yorum yok.
  'places-reviews/index.ts:kota': 'yorum kotası sayısı',
  'places-reviews/index.ts:kotaSonrasi': 'yorum kotası sayısı',
};

/** Google çağıran fonksiyonlar (google.ts'i içe aktaranlar) + Places yardımcıları. */
function taranacaklar(): string[] {
  const fonksiyonlar = readdirSync(FONKSIYONLAR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== '_shared')
    .map((d) => `${d.name}/index.ts`)
    .filter((f) => {
      try {
        return /from '\.\.\/_shared\/google\.ts'/.test(readFileSync(path.join(FONKSIYONLAR, f), 'utf8'));
      } catch {
        return false;
      }
    });
  return [...fonksiyonlar, '_shared/google.ts', '_shared/oturum.ts', '_shared/fotoAtfi.ts'];
}

/** Modül düzeyinde istekler arası durum olabilecek bildirimler: `dosya:ad`. */
function modulDurumu(dosya: string): string[] {
  const kaynak = ts.createSourceFile(dosya, readFileSync(path.join(FONKSIYONLAR, dosya), 'utf8'), ts.ScriptTarget.Latest, true);
  const bulunan: string[] = [];
  for (const deyim of kaynak.statements) {
    if (!ts.isVariableStatement(deyim)) continue;
    const sabit = (deyim.declarationList.flags & ts.NodeFlags.Const) !== 0;
    for (const b of deyim.declarationList.declarations) {
      const ad = b.name.getText(kaynak);
      const ilk = b.initializer;
      const bosKap =
        !!ilk &&
        ((ts.isNewExpression(ilk) && /^(Map|Set|WeakMap|Array)$/.test(ilk.expression.getText(kaynak)) && (ilk.arguments?.length ?? 0) === 0) ||
          (ts.isArrayLiteralExpression(ilk) && ilk.elements.length === 0));
      if (!sabit || bosKap) bulunan.push(`${dosya}:${ad}`);
    }
  }
  return bulunan;
}

describe('#321 KK5: sunucuda Google içeriği önbelleği yok', () => {
  it('taranan dosyalar places-full, places-light, places-nearby, places-reviews ve places-photo\'yu kapsar', () => {
    const t = taranacaklar();
    for (const f of ['places-full', 'places-light', 'places-nearby', 'places-reviews', 'places-photo']) expect(t).toContain(`${f}/index.ts`);
  });

  it('Google çağıran fonksiyonlarda modül düzeyinde istekler arası durum yok (istisnalar dışında)', () => {
    const ihlaller = taranacaklar()
      .flatMap(modulDurumu)
      .filter((x) => !(x in ISTISNALAR));
    expect(ihlaller).toEqual([]);
  });

  it('istisna listesi güncel: listedeki her durum hâlâ var (kalkınca listeden de silinmeli)', () => {
    const hepsi = new Set(taranacaklar().flatMap(modulDurumu));
    for (const x of Object.keys(ISTISNALAR)) expect(hepsi.has(x)).toBe(true);
  });

  it('places-light: aynı kimlik ikinci istekte yine Google\'a gider (önceki cevap saklanmaz)', async () => {
    const giden: string[] = [];
    const detay = async (id: string) => {
      giden.push(id);
      return { place_id: id, ad: `ad-${giden.length}` };
    };
    const ilk = await topluOku(['p1'], undefined, detay);
    const ikinci = await topluOku(['p1'], undefined, detay);
    expect(giden).toEqual(['p1', 'p1']);
    // İkinci cevap birincinin kopyası değil, yeni Google cevabı.
    expect(ilk[0].ad).toBe('ad-1');
    expect(ikinci[0].ad).toBe('ad-2');
  });

  it('places-full: aynı yer ikinci istekte yine Google\'a gider ve sınırdan yine düşer (KK4)', async () => {
    let giden = 0;
    let sayilan = 0;
    const oku = () =>
      tekOku<{ ad: string }, string>({
        oturum: undefined,
        sinir: async () => {
          sayilan += 1;
          return null;
        },
        detay: async () => ({ ad: `ad-${++giden}` }),
      });
    expect(await oku()).toEqual({ deger: { ad: 'ad-1' } });
    expect(await oku()).toEqual({ deger: { ad: 'ad-2' } });
    expect(sayilan).toBe(2);
  });
});
