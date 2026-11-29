// #682 KK1: web davet girişinde (`WEB_GIRIS=davet`, src/davet-web) supabase-js'in realtime ve storage modülleri tembel
// karşılıklarına yönlenir (metro.config.js, src/lib/supabaseTembel). Sarmalayıcılar yalnız davet sayfalarının kullandığı
// API'leri karşılar; davet girişinin içe aktarma ağacına `.channel(`, `.storage`, `getPublicUrl` ya da realtime-js değer
// içe aktarımı girerse (girişte bunlar sessizce kırılır) bu test düşer.
// Ağaç: src/davet-web'deki her dosyadan başlayıp src içindeki statik ve dinamik içe aktarmalar (`import`, `export … from`,
// `import()`, `require`) web çözümlemesiyle (`.web.tsx` önce) izlenir. Yalnız tip içe aktarmaları pakete girmez, atlanır.
import { describe, expect, it, jest } from '@jest/globals';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const KOK = path.resolve(__dirname, '../../..');
const SRC = path.join(KOK, 'src');
const GIRIS = path.join(SRC, 'davet-web');
const UZANTILAR = ['.web.tsx', '.web.ts', '.tsx', '.ts', '.web.jsx', '.web.js', '.jsx', '.js', '.mjs'];

/** supabase-js'in realtime-js'ten (`export *`) ve storage-js'ten yeniden dışa aktardığı değerler: davet paketinde `undefined`. */
const REALTIME_ADLARI = new Set(Object.keys(jest.requireActual<Record<string, unknown>>('@supabase/realtime-js')));
const TEMBEL_SUPABASE_ADLARI = new Set([...REALTIME_ADLARI, 'StorageApiError']);

type Ihlal = { dosya: string; satir: number; neden: string };

function dosyalar(dizin: string): string[] {
  return readdirSync(dizin).flatMap((ad) => {
    const tam = path.join(dizin, ad);
    return statSync(tam).isDirectory() ? dosyalar(tam) : /\.(tsx?|jsx?)$/.test(ad) ? [tam] : [];
  });
}

function dosyaCoz(taban: string): string | null {
  if (existsSync(taban) && statSync(taban).isFile()) return taban;
  for (const u of UZANTILAR) if (existsSync(taban + u)) return taban + u;
  for (const u of UZANTILAR) if (existsSync(path.join(taban, `index${u}`))) return path.join(taban, `index${u}`);
  return null;
}

/** src içindeki bir içe aktarmayı dosyaya çözer; paketler (node_modules) için null. */
function coz(kimden: string, ad: string): string | null {
  if (ad.startsWith('@/assets/')) return null;
  if (ad.startsWith('@/')) return dosyaCoz(path.join(SRC, ad.slice(2)));
  if (ad.startsWith('.')) return dosyaCoz(path.resolve(path.dirname(kimden), ad));
  return null;
}

/** Yalnız tip mi? `import type {…}`, `import { type A, type B }`, `export type {…}`. */
function yalnizTip(dugum: ts.ImportDeclaration | ts.ExportDeclaration): boolean {
  if (ts.isExportDeclaration(dugum)) {
    if (dugum.isTypeOnly) return true;
    const e = dugum.exportClause;
    return !!e && ts.isNamedExports(e) && e.elements.length > 0 && e.elements.every((x) => x.isTypeOnly);
  }
  const c = dugum.importClause;
  if (!c) return false; // yan etkili içe aktarma
  if (c.isTypeOnly) return true;
  if (c.name) return false;
  const b = c.namedBindings;
  return !!b && ts.isNamedImports(b) && b.elements.length > 0 && b.elements.every((x) => x.isTypeOnly);
}

/** Değer olarak içe aktarılan adlar (tip olanlar hariç); `import * as X` için '*'. */
function degerAdlari(dugum: ts.ImportDeclaration | ts.ExportDeclaration): string[] {
  if (ts.isExportDeclaration(dugum)) {
    const e = dugum.exportClause;
    if (!e) return ['*'];
    if (ts.isNamespaceExport(e)) return ['*'];
    return e.elements.filter((x) => !x.isTypeOnly).map((x) => (x.propertyName ?? x.name).text);
  }
  const c = dugum.importClause;
  if (!c) return [];
  const adlar: string[] = c.name ? ['default'] : [];
  const b = c.namedBindings;
  if (b && ts.isNamespaceImport(b)) adlar.push('*');
  if (b && ts.isNamedImports(b)) adlar.push(...b.elements.filter((x) => !x.isTypeOnly).map((x) => (x.propertyName ?? x.name).text));
  return adlar;
}

/** Bir kaynak dosyadaki içe aktarmaları ve yasak kullanımları çıkarır. */
function incele(dosya: string, kaynak: string): { bagimliliklar: string[]; ihlaller: Ihlal[] } {
  const sf = ts.createSourceFile(dosya, kaynak, ts.ScriptTarget.Latest, true, dosya.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const bagimliliklar: string[] = [];
  const ihlaller: Ihlal[] = [];
  const goreli = path.relative(KOK, dosya);
  const ekle = (d: ts.Node, neden: string) =>
    ihlaller.push({ dosya: goreli, satir: sf.getLineAndCharacterOfPosition(d.getStart(sf)).line + 1, neden });

  const modul = (d: ts.ImportDeclaration | ts.ExportDeclaration, ad: string) => {
    if (yalnizTip(d)) return;
    bagimliliklar.push(ad);
    const degerler = degerAdlari(d);
    if (ad === '@supabase/realtime-js' && degerler.length > 0) ekle(d, `@supabase/realtime-js değer içe aktarımı: ${degerler.join(', ')}`);
    if (ad === '@supabase/supabase-js') {
      const yasak = degerler.filter((x) => x === '*' || TEMBEL_SUPABASE_ADLARI.has(x));
      if (yasak.length) ekle(d, `supabase-js'ten realtime/storage değeri: ${yasak.join(', ')}`);
    }
  };

  const gez = (d: ts.Node): void => {
    if ((ts.isImportDeclaration(d) || ts.isExportDeclaration(d)) && d.moduleSpecifier && ts.isStringLiteral(d.moduleSpecifier)) {
      modul(d, d.moduleSpecifier.text);
    } else if (ts.isCallExpression(d)) {
      const [ilk] = d.arguments;
      const dinamik = d.expression.kind === ts.SyntaxKind.ImportKeyword;
      const gerek = ts.isIdentifier(d.expression) && d.expression.text === 'require';
      if ((dinamik || gerek) && ilk && ts.isStringLiteralLike(ilk)) {
        bagimliliklar.push(ilk.text);
        if (ilk.text === '@supabase/realtime-js') ekle(d, '@supabase/realtime-js değer içe aktarımı');
      }
      if (ts.isPropertyAccessExpression(d.expression) && d.expression.name.text === 'channel') ekle(d, '.channel( çağrısı');
    } else if (ts.isPropertyAccessExpression(d) && d.name.text === 'channel' && !(ts.isCallExpression(d.parent) && d.parent.expression === d)) {
      ekle(d, '.channel referansı');
    } else if (ts.isBindingElement(d) && ['channel', 'storage'].includes(((d.propertyName ?? d.name) as ts.Identifier).text ?? '')) {
      ekle(d, `{ ${((d.propertyName ?? d.name) as ts.Identifier).text} } yapı bozma`);
    } else if (ts.isPropertyAccessExpression(d) && d.name.text === 'storage') {
      ekle(d, '.storage kullanımı');
    } else if (ts.isIdentifier(d) && d.text === 'getPublicUrl') {
      ekle(d, 'getPublicUrl kullanımı');
    } else if (ts.isStringLiteralLike(d) && d.text === 'getPublicUrl') {
      ekle(d, "'getPublicUrl' adıyla erişim");
    } else if (ts.isElementAccessExpression(d) && ts.isStringLiteralLike(d.argumentExpression) && ['channel', 'storage'].includes(d.argumentExpression.text)) {
      ekle(d, `['${d.argumentExpression.text}'] erişimi`);
    }
    ts.forEachChild(d, gez);
  };
  gez(sf);
  return { bagimliliklar, ihlaller };
}

/** Davet girişinin src içindeki içe aktarma ağacı (girişler dahil) ve ağaçtaki yasak kullanımlar. */
function davetAgaci(girisler: string[] = dosyalar(GIRIS)): { dosyalar: Set<string>; ihlaller: Ihlal[] } {
  const gorulen = new Set<string>();
  const ihlaller: Ihlal[] = [];
  const kuyruk = [...girisler];
  while (kuyruk.length) {
    const dosya = kuyruk.pop()!;
    if (gorulen.has(dosya)) continue;
    gorulen.add(dosya);
    const sonuc = incele(dosya, readFileSync(dosya, 'utf8'));
    ihlaller.push(...sonuc.ihlaller);
    for (const ad of sonuc.bagimliliklar) {
      const hedef = coz(dosya, ad);
      if (hedef && hedef.startsWith(SRC + path.sep) && /\.(tsx?|jsx?)$/.test(hedef) && !gorulen.has(hedef)) kuyruk.push(hedef);
    }
  }
  return { dosyalar: gorulen, ihlaller };
}

/**
 * İncelenmiş, sarmalayıcının karşıladığı kullanımlar (dosya → neden → adet). Adet değişirse (yeni kullanım ya da kaldırılan)
 * test düşer: yeni kullanımı sarmalayıcının "Sınırlar" notuna göre inceleyip buraya gerekçesiyle ekle ya da kaldır.
 */
const INCELENMIS: Record<string, { gerekce: string; adet: Record<string, number> }> = {
  'src/features/profil/sorgular.ts': {
    // `avatarYukle`: önce `upload` (Promise, modülü indirir), sonra `getPublicUrl` (modül inmiş). `hesabiSil`: `remove` (Promise).
    gerekce: 'profil fotoğrafı yükleme ve hesap silme; yalnız Promise dönen yöntemler, getPublicUrl yüklemeden sonra',
    adet: { '.storage kullanımı': 3, 'getPublicUrl kullanımı': 1 },
  },
};

describe('#682 davet girişi tembel supabase koruması', () => {
  it('davet girişinin içe aktarma ağacında .channel(, .storage, getPublicUrl ya da realtime-js değeri yok', () => {
    const { dosyalar: agac, ihlaller } = davetAgaci();
    // Ağaç gerçekten izleniyor: davet ekranı ve supabase istemcisi içinde.
    expect(agac.has(path.join(SRC, 'app/r/[token].tsx'))).toBe(true);
    expect(agac.has(path.join(SRC, 'lib/supabase.ts'))).toBe(true);
    const incelenmemis = ihlaller.filter((i) => !INCELENMIS[i.dosya]);
    expect(incelenmemis.map((i) => `${i.dosya}:${i.satir} ${i.neden}`)).toEqual([]);
    for (const [dosya, { adet }] of Object.entries(INCELENMIS)) {
      const bulunan: Record<string, number> = {};
      for (const i of ihlaller.filter((x) => x.dosya === dosya)) bulunan[i.neden] = (bulunan[i.neden] ?? 0) + 1;
      expect({ dosya, adet: bulunan }).toEqual({ dosya, adet });
    }
  });

  it('yasak kullanımları yakalar, tip içe aktarmalarını ve yorumları saymaz', () => {
    const kaynak = [
      "import type { RealtimeChannel } from '@supabase/realtime-js';",
      "import { type RealtimeChannel as K, createClient } from '@supabase/supabase-js';",
      '// supabase.channel("x") ve x.storage yorumda sayılmaz',
      "const s = 'supabase.storage metinde sayılmaz';",
      "import { REALTIME_SUBSCRIBE_STATES } from '@supabase/realtime-js';",
      "import { REALTIME_LISTEN_TYPES, StorageApiError } from '@supabase/supabase-js';",
      "export * from '@supabase/supabase-js';",
      "supabase.channel('oda').on('x', () => {}).subscribe();",
      "supabase.storage.from('kova').getPublicUrl('a.jpg');",
      "supabase['channel']('oda');",
      "const m = require('@supabase/realtime-js');",
      'const { storage, channel: k } = supabase;',
      'const c = supabase.channel;',
    ].join('\n');
    const { ihlaller } = incele(path.join(SRC, 'ornek.ts'), kaynak);
    expect(ihlaller.map((i) => `${i.satir} ${i.neden}`)).toEqual([
      '5 @supabase/realtime-js değer içe aktarımı: REALTIME_SUBSCRIBE_STATES',
      "6 supabase-js'ten realtime/storage değeri: REALTIME_LISTEN_TYPES, StorageApiError",
      "7 supabase-js'ten realtime/storage değeri: *",
      '8 .channel( çağrısı',
      '9 .storage kullanımı',
      '9 getPublicUrl kullanımı',
      "10 ['channel'] erişimi",
      '11 @supabase/realtime-js değer içe aktarımı',
      '12 { storage } yapı bozma',
      '12 { channel } yapı bozma',
      '13 .channel referansı',
    ]);
  });

  it('src içindeki dinamik içe aktarmayı da izler', () => {
    const { bagimliliklar } = incele(path.join(SRC, 'ornek.tsx'), "const E = () => import('@/lib/supabase');\nimport type { X } from './tip';");
    expect(bagimliliklar).toEqual(['@/lib/supabase']);
  });
});
