import { describe, expect, it } from '@jest/globals';
import { join, relative } from 'path';
import ts from 'typescript';

import { BASLANGIC, ETIKETLER, SECICI_KATEGORILERI } from '@/features/canta/canta';
import { AKIS_AMACLARI } from '@/features/icerik/amaclar';
import { BOLUM_TURLERI } from '@/features/yonetim/anaSayfa';

import tr from '../tr.json';
import yonetim from '../yonetim.json';

// #315 KK3: koddaki `t('…')` / `ty('…')` anahtarlarının hepsi sözlükte olmalı; yoksa kullanıcı ham anahtarı görür
// ("yerler.atif" 6 ekranda böyle göründü).
// #343: düzenli ifade yalnız ilk belirteci sabit metin olan çağrıları görüyordu. Artık kaynak TypeScript derleyicisiyle
// ayrıştırılır.
// Hangi çağrı çevirmen çağrısı: çağrılanın sembolü (içe aktarma takma adı çözülerek) src/i18n `t` ya da yonetim/metin `ty`
// bildirimine varıyorsa. Ara yollar da izlenir:
// - `const cv = t; cv('x')` → değişkenin ilk değeri izlenir.
// - `function f(metin: (a: string, …) => string) { metin('x') }` → çevirmen biçimli (ilk parametresi string, string
//   döndüren) bir parametrenin sözlüğü, `f`'nin taranan dosyalardaki çağrılarında o sıraya geçilen argümanlardan bulunur
//   (`f(b, ty)` → ty sözlüğü). Farklı çağrılar farklı çevirmen geçiyorsa anahtar hepsinin sözlüğünde olmalı.
//   Doğrudan çağrısı bulunamayan (yalnız değer olarak geçilen ya da yalnız testte çağrılan) çevirmen biçimli parametre
//   "kaynağı bulunamadı" sayılır ve sınama başarısız olur: hangi sözlüğe bakılacağı bilinmeden geçmek en güvensiz yol.
//   Çevirmen olmayan argümanlarla çağrılan aynı biçimli parametreler (biçimlendirici geri çağrılar) sayılmaz.
// Sınır: nesne alanı (`o.metin(…)`, bileşen propu) üzerinden geçen çevirmen izlenmez.
// Çevirmen çağrısının İLK argümanı (ikincisi yer tutucu değerleri) yapraklarına kadar inilir:
// - Koşul (`a ? 'x.y' : 'x.z'`), `||`/`??` (iki yan) ve `&&` (sağ yan) dalları ayrı ayrı yaprak sayılır (KK1).
// - Sabit metin yaprağı ('x.y') → sözlükte metin olmalı (KK1).
// - Şablon yaprağı (`a.${b}`) → sabit öneki (son noktaya kadar) sözlükte bir düğüm olmalı; `${…}` ifadelerinin türü
//   sonlu bir metin/sayı birleşimiyse ('a' | 'b') değerler türden çıkarılır, her birleşimin tam anahtarı sözlükte olmalı
//   (KK2). Değer listesi kodla birlikte değiştiği için elle kopyalanmaz; tür genişlerse sınama da kendiliğinden genişler.
//   Sabit öneki olmayan şablon (`${a}.b`) önek sınamasına girmez; değerleri türden ya da ACIK_DEGERLER'den gelmelidir.
// - Değişken/çağrı yaprağı (`t(rozet)`) → türü sonlu metin birleşimiyse aynı şekilde sınanır.
// - Türü sonlu olmayan (`string`) şablon ya da değişken yaprakları ACIK_DEGERLER'de değerleriyle yazılmalı; yazılmamışsa
//   sınama başarısız olur, böylece yeni bir sınanamayan çağrı sessizce geçmez. Türü gerçek değerlerden geniş olan
//   (ulaşılamayan değeri içeren) yapraklar da orada daraltılır.
// Sınır: değerler türden gelir; kod `as` ile türü zorlar ya da sunucudan türün dışında bir değer gelirse bu sınama
// göremez (çalışma anında `t()` ham anahtarı döndürür).
type Dugum = { [k: string]: string | Dugum };
type Fonk = 't' | 'ty';
const KOK = join(__dirname, '..', '..');
const PROJE = join(KOK, '..');
const SOZLUK: Record<Fonk, Dugum> = { t: tr as Dugum, ty: yonetim as Dugum };
const TANIM: Record<Fonk, string> = { t: join(KOK, 'i18n', 'index.ts'), ty: join(KOK, 'features', 'yonetim', 'metin.ts') };

/**
 * Türden değeri çıkarılamayan ya da türü gerçek değerlerden geniş olan yapraklar: `dosya → ilk argümanın metni → olası tam
 * anahtarlar`. Buradaki satır türden çıkarılanın yerine geçer. Değerler kodun sabitlerinden alınır; sabiti olmayanlar
 * kaynağı yorumda yazılı olarak elle.
 */
const ACIK_DEGERLER: Record<string, Record<string, readonly string[]>> = {
  // `string` döner; src/features/auth/giris.ts girisHataAnahtari: `${yer}.gomuluTarayici`, `${yer}.depolamaYok`, 'giris.hata'.
  'app/(auth)/giris.tsx': {
    "girisHataAnahtari(e, 'giris')": ['giris.gomuluTarayici', 'giris.depolamaYok', 'giris.hata'],
  },
  'app/r/[token].tsx': {
    "girisHataAnahtari(e, 'davet')": ['davet.gomuluTarayici', 'davet.depolamaYok', 'giris.hata'],
  },
  'features/yonetim/anaSayfa.ts': {
    // `i.amac` veritabanından gelen `string`; olası değerler AKIS_AMACLARI.
    '`kesfetAkisi.amac.${i.amac}`': AKIS_AMACLARI.map((a) => `kesfetAkisi.amac.${a}`),
    // bolumOzeti: `b.tur` BolumTuru, ama banner/raf yukarıda v6Ozeti'ne gider, karşılama satırı ise BolumSatiri'nde hiç
    // çizilmez (ana-sayfa/index.tsx `b.tur === 'karsilama' ? null`; kendi bileşeni KarsilamaGorselleri). Kalan türler
    // BOLUM_TURLERI.
    '`anaSayfa.otomatik.${b.tur}`': BOLUM_TURLERI.map((x) => `anaSayfa.otomatik.${x}`),
  },
  // BOLUM_TURLERI `BolumTuru[]` diye yazılı ama karşılama/banner/raf'ı içermez; değerler sabitin kendisi.
  'components/yonetim/anaSayfa/BolumSatiri.tsx': {
    '`anaSayfa.turAd.${t}`': BOLUM_TURLERI.map((x) => `anaSayfa.turAd.${x}`),
  },
  // fotoHataAnahtari 'kucuk' da döndürebilir, ama 'foto_kucuk' yalnız webpUret'ten (şehir ve ana sayfa görseli) gelir;
  // gezi/yer yüklemesi (useFotoIslemleri yukle, tur ≠ 'sehir') fotoDenetle 'tur' | 'boyut' ya da yükleme hatası verir.
  // #1574 B2b: iyi aylar dizisi 12 öğeli (B1 denetimi), sıra 0–11.
  'components/yonetim/il/IlOnaylar.tsx': {
    '`ilCalisma.onaylar.ay.${i}`': Array.from({ length: 12 }, (_, i) => `ilCalisma.onaylar.ay.${i}`),
  },
  'components/yonetim/gezi/GeziEditoru.tsx': {
    '`gezi.fotoHata.${fotoHataAnahtari(e)}`': ['tur', 'boyut', 'yukleme'].map((x) => `gezi.fotoHata.${x}`),
  },
  'components/yonetim/yer/YerEditoru.tsx': {
    '`gezi.fotoHata.${fotoHataAnahtari(e)}`': ['tur', 'boyut', 'yukleme'].map((x) => `gezi.fotoHata.${x}`),
  },
  // #800: kategori ve etiket anahtarları veritabanından gelen `string`; olası değerler `canta_kategorileri()` /
  // `canta_etiketleri()` ile aynı sabitler (CHECK kısıtı başkasını yazdırmaz). Başlangıç adları BASLANGIC'ten.
  'features/canta/canta.ts': {
    '`canta.baslangic.${e.ad}`': BASLANGIC.map((e) => `canta.baslangic.${e.ad}`),
    '`canta.etiketler.${e}`': ETIKETLER.map((e) => `canta.etiketler.${e}`),
    '`canta.etiketKisa.${e}`': ETIKETLER.map((e) => `canta.etiketKisa.${e}`),
    '`canta.kategoriler.${k.kategori}`': SECICI_KATEGORILERI.map((k) => `canta.kategoriler.${k}`),
  },
  // #932 KK13: artının ekran okuyucu etiketi; öntanımlı kategori anahtarları (kullanıcının kategorisinde ayrı anahtar).
  'components/canta/KategoriyeEkle.tsx': {
    '`canta.v36.kategoriyeEkle.${k.kategori}`': SECICI_KATEGORILERI.map((k) => `canta.v36.kategoriyeEkle.${k}`),
  },
};

function dugum(sozluk: Dugum, anahtar: string): string | Dugum | undefined {
  let d: string | Dugum | undefined = sozluk;
  for (const p of anahtar.split('.')) d = typeof d === 'object' ? d[p] : undefined;
  return d;
}

const metinMi = (s: Dugum, a: string) => typeof dugum(s, a) === 'string';
const nesneMi = (s: Dugum, a: string) => typeof dugum(s, a) === 'object';

type Bulgu = { dosya: string; cagri: string; fonklar: Fonk[]; ifade: string };
type Tarama = {
  sabit: (Bulgu & { anahtar: string })[];
  sablon: (Bulgu & { onek: string; anahtarlar: string[] | null })[];
  degisken: (Bulgu & { anahtarlar: string[] | null })[];
  /** Çevirmen biçimli parametre üzerinden yapılan, sözlüğü bulunamayan çağrılar. */
  kaynaksiz: string[];
};

/** Bir çağrılanın vardığı çevirmenler; `belirsiz`: sözlüğü bulunamayan çevirmen biçimli parametre. */
type Kok = { fonklar: Set<Fonk>; belirsiz: boolean };
const BOS: Kok = { fonklar: new Set(), belirsiz: false };

/** Türün sonlu metin/sayı birleşimi değerleri (`1 | 7 | 30` şablonda '1', '7', '30'); sonlu değilse (string…) null. */
function metinDegerleri(tur: ts.Type): string[] | null {
  const parcalar = tur.isUnion() ? tur.types : [tur];
  const sonuc: string[] = [];
  for (const p of parcalar) {
    if (!p.isStringLiteral() && !p.isNumberLiteral()) return null;
    sonuc.push(String(p.value));
  }
  return sonuc;
}

function sar(d: ts.Expression): ts.Expression {
  return ts.isParenthesizedExpression(d) || ts.isAsExpression(d) || ts.isNonNullExpression(d) || ts.isSatisfiesExpression(d) ? sar(d.expression) : d;
}

function tara(): Tarama {
  const ayar = ts.getParsedCommandLineOfConfigFile(join(PROJE, 'tsconfig.json'), {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (d) => {
      throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
    },
  });
  if (!ayar) throw new Error('tsconfig.json okunamadı');
  const dosyalar = ayar.fileNames.filter((f) => f.startsWith(KOK + '/') && !f.includes('/__tests__/'));
  const program = ts.createProgram(dosyalar, { ...ayar.options, noEmit: true });
  const denetci = program.getTypeChecker();
  const istenen = new Set(dosyalar);
  const kaynaklar = program.getSourceFiles().filter((k) => istenen.has(k.fileName));
  const sonuc: Tarama = { sabit: [], sablon: [], degisken: [], kaynaksiz: [] };

  const sembol = (d: ts.Expression): ts.Symbol | undefined => {
    const s = denetci.getSymbolAtLocation(ts.isPropertyAccessExpression(d) ? d.name : d);
    return s && s.flags & ts.SymbolFlags.Alias ? denetci.getAliasedSymbol(s) : s;
  };

  // İşlev bildirimi → taranan dosyalardaki doğrudan çağrıları (parametreye geçen çevirmeni bulmak için).
  const cagrilar = new Map<ts.Node, ts.CallExpression[]>();
  const islevi = (bildirim: ts.Declaration): ts.Node | undefined => {
    if (ts.isFunctionDeclaration(bildirim) || ts.isMethodDeclaration(bildirim)) return bildirim;
    if (ts.isVariableDeclaration(bildirim) && bildirim.initializer) {
      const i = sar(bildirim.initializer);
      if (ts.isArrowFunction(i) || ts.isFunctionExpression(i)) return i;
    }
    return undefined;
  };
  for (const kaynak of kaynaklar) {
    const gez = (n: ts.Node): void => {
      if (ts.isCallExpression(n)) {
        for (const b of sembol(n.expression)?.declarations ?? []) {
          const f = islevi(b);
          if (f) cagrilar.set(f, [...(cagrilar.get(f) ?? []), n]);
        }
      }
      ts.forEachChild(n, gez);
    };
    gez(kaynak);
  }

  const cevirmenBicimli = (p: ts.ParameterDeclaration) =>
    denetci.getSignaturesOfType(denetci.getTypeAtLocation(p), ts.SignatureKind.Call).some((imza) => {
      const ilk = imza.getParameters()[0];
      const donus = denetci.getReturnTypeOfSignature(imza);
      return !!ilk && !!(denetci.getTypeOfSymbol(ilk).flags & ts.TypeFlags.String) && !!(donus.flags & ts.TypeFlags.String);
    });

  const parametreBellek = new Map<ts.Node, Kok>();
  const birlestir = (a: Kok, b: Kok): Kok => ({ fonklar: new Set([...a.fonklar, ...b.fonklar]), belirsiz: a.belirsiz || b.belirsiz });

  const cevirmen = (ifade: ts.Expression, gorulen: Set<ts.Node>): Kok => {
    const d = sar(ifade);
    if (!ts.isIdentifier(d) && !ts.isPropertyAccessExpression(d)) return BOS;
    let k = BOS;
    for (const b of sembol(d)?.declarations ?? []) {
      if (gorulen.has(b)) continue;
      const g = new Set(gorulen).add(b);
      if (ts.isFunctionDeclaration(b) && b.name) {
        const ad = b.name.text;
        if ((ad === 't' || ad === 'ty') && b.getSourceFile().fileName === TANIM[ad]) k = birlestir(k, { fonklar: new Set([ad]), belirsiz: false });
      } else if (ts.isVariableDeclaration(b) && b.initializer) {
        k = birlestir(k, cevirmen(b.initializer, g));
      } else if (ts.isParameter(b)) {
        k = birlestir(k, parametre(b, g));
      }
    }
    return k;
  };

  const parametre = (p: ts.ParameterDeclaration, gorulen: Set<ts.Node>): Kok => {
    const bellek = parametreBellek.get(p);
    if (bellek) return bellek;
    if (!cevirmenBicimli(p)) return BOS;
    const sira = p.parent.parameters.indexOf(p);
    const yerler = cagrilar.get(p.parent) ?? [];
    let k: Kok = { fonklar: new Set(), belirsiz: yerler.length === 0 };
    let cevirmenDisi = false;
    for (const c of yerler) {
      const arg = c.arguments[sira];
      const a = arg ? cevirmen(arg, gorulen) : BOS;
      if (!a.fonklar.size && !a.belirsiz) cevirmenDisi = true;
      k = birlestir(k, a);
    }
    // Yalnız çevirmen olmayan argümanlarla çağrılan parametre: biçimlendirici bir geri çağrı, çevirmen değil.
    if (yerler.length && cevirmenDisi && !k.fonklar.size && !k.belirsiz) k = BOS;
    parametreBellek.set(p, k);
    return k;
  };

  for (const kaynak of kaynaklar) {
    const dosya = relative(KOK, kaynak.fileName);

    const yaprak = (taban: Omit<Bulgu, 'ifade'>, ham: ts.Expression): void => {
      const d = sar(ham);
      if (ts.isConditionalExpression(d)) {
        yaprak(taban, d.whenTrue);
        return yaprak(taban, d.whenFalse);
      }
      if (ts.isBinaryExpression(d)) {
        const op = d.operatorToken.kind;
        if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) {
          yaprak(taban, d.left);
          return yaprak(taban, d.right);
        }
        if (op === ts.SyntaxKind.AmpersandAmpersandToken) return yaprak(taban, d.right);
      }
      const b = { ...taban, ifade: d.getText(kaynak) };
      if (ts.isStringLiteralLike(d)) {
        sonuc.sabit.push({ ...b, anahtar: d.text });
      } else if (ts.isTemplateExpression(d)) {
        // `a.b${x}` → sabit önek son noktaya kadar ('a'); `a.${x}` → 'a'; `${x}.b` → '' (önek sınamasına girmez).
        const bas = d.head.text;
        const onek = bas.includes('.') ? bas.slice(0, bas.lastIndexOf('.')) : '';
        let anahtarlar: string[] | null = [bas];
        for (const aralik of d.templateSpans) {
          const degerler = metinDegerleri(denetci.getTypeAtLocation(aralik.expression));
          anahtarlar = degerler && anahtarlar ? anahtarlar.flatMap((a) => degerler.map((v) => a + v + aralik.literal.text)) : null;
        }
        sonuc.sablon.push({ ...b, onek, anahtarlar });
      } else {
        sonuc.degisken.push({ ...b, anahtarlar: metinDegerleri(denetci.getTypeAtLocation(d)) });
      }
    };

    const gez = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && n.arguments[0]) {
        const k = cevirmen(n.expression, new Set());
        const cagri = n.expression.getText(kaynak);
        if (k.belirsiz) sonuc.kaynaksiz.push(`${dosya}: ${cagri}(${n.arguments[0].getText(kaynak)})`);
        if (k.fonklar.size) yaprak({ dosya, cagri, fonklar: [...k.fonklar] }, n.arguments[0]);
      }
      ts.forEachChild(n, gez);
    };
    gez(kaynak);
  }
  return sonuc;
}

const tarama = tara();
const etiket = (b: Bulgu) => `${b.dosya}: ${b.cagri}(${b.ifade})`;

describe('i18n anahtarları (#315 KK3, #343)', () => {
  it('tarama çağrıları buluyor (ayrıştırıcı boş dönmüyor)', () => {
    expect(tarama.sabit.length).toBeGreaterThan(500);
    expect(tarama.sablon.length).toBeGreaterThan(50);
    // #343'te anılan iki örnek: koşullu ve şablonlu çağrı.
    expect(tarama.sabit.some((b) => b.anahtar === 'genel.hataMetinWeb')).toBe(true);
    expect(tarama.sablon.some((b) => b.dosya === 'components/mekan/MekanPaneli.tsx')).toBe(true);
    // Öz-inceleme: parametreyle geçen çevirmen (bolumOzeti'ne `ty`, `metin` adıyla) yonetim sözlüğüyle taranır.
    expect(tarama.sabit.some((b) => b.cagri === 'metin' && b.anahtar === 'anaSayfa.secilmedi' && b.fonklar.join() === 'ty')).toBe(true);
  });

  it('çevirmen biçimli her parametrenin sözlüğü çağrı yerlerinden bulunuyor', () => {
    expect(tarama.kaynaksiz).toEqual([]);
  });

  it.each(['t', 'ty'] as const)("koddaki her sabit %s('…') anahtarı (koşul dalları dahil) sözlükte var (#343 KK1)", (fonk) => {
    const eksik = tarama.sabit.filter((b) => b.fonklar.includes(fonk) && !metinMi(SOZLUK[fonk], b.anahtar)).map(etiket);
    expect(eksik).toEqual([]);
  });

  it.each(['t', 'ty'] as const)('şablonlu %s(`a.${b}`) anahtarlarının öneki sözlükte bir düğüm (#343 KK2)', (fonk) => {
    const eksik = tarama.sablon
      .filter((b) => b.fonklar.includes(fonk) && b.onek !== '' && !nesneMi(SOZLUK[fonk], b.onek))
      .map((b) => `${etiket(b)} → ${b.onek}`);
    expect(eksik).toEqual([]);
  });

  it.each(['t', 'ty'] as const)('şablon ve değişken %s() anahtarlarının her olası değeri sözlükte var (#343 KK2)', (fonk) => {
    const eksik: string[] = [];
    const sinanamayan: string[] = [];
    for (const b of [...tarama.sablon, ...tarama.degisken]) {
      if (!b.fonklar.includes(fonk)) continue;
      const anahtarlar = ACIK_DEGERLER[b.dosya]?.[b.ifade] ?? b.anahtarlar;
      if (!anahtarlar) sinanamayan.push(etiket(b));
      for (const a of anahtarlar ?? []) if (!metinMi(SOZLUK[fonk], a)) eksik.push(`${etiket(b)} → ${a}`);
    }
    expect(eksik).toEqual([]);
    // Türü `string` olan yeni bir çağrı: değerlerini ACIK_DEGERLER'e yaz (ya da türünü birleşime daralt).
    expect(sinanamayan).toEqual([]);
  });

  it('ACIK_DEGERLER satırlarının hepsi koddaki bir çağrıya karşılık geliyor (eskimiş satır yok)', () => {
    const bulunan = new Set([...tarama.sablon, ...tarama.degisken].map((b) => `${b.dosya} ${b.ifade}`));
    const eskimis = Object.entries(ACIK_DEGERLER).flatMap(([dosya, satirlar]) =>
      Object.keys(satirlar)
        .map((ifade) => `${dosya} ${ifade}`)
        .filter((s) => !bulunan.has(s)),
    );
    expect(eskimis).toEqual([]);
  });
});
