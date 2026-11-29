import { describe, expect, it } from '@jest/globals';
import { join, relative } from 'path';
import ts from 'typescript';

import tr from '../tr.json';
import yonetim from '../yonetim.json';

// #315 KK3: koddaki `t('…')` / `ty('…')` anahtarlarının hepsi sözlükte olmalı; yoksa kullanıcı ham anahtarı görür
// ("yerler.atif" 6 ekranda böyle göründü).
// #343: düzenli ifade yalnız ilk belirteci sabit metin olan çağrıları görüyordu. Artık kaynak TypeScript derleyicisiyle
// ayrıştırılır ve her `t(`/`ty(` çağrısının İLK argümanı (ikincisi yer tutucu değerleri) yapraklarına kadar inilir:
// - Koşul (`a ? 'x.y' : 'x.z'`), `||`/`??` (iki yan) ve `&&` (sağ yan) dalları ayrı ayrı yaprak sayılır (KK1).
// - Sabit metin yaprağı ('x.y') → sözlükte metin olmalı (KK1).
// - Şablon yaprağı (`a.${b}`) → sabit öneki (son noktaya kadar) sözlükte bir düğüm olmalı; `${…}` ifadelerinin türü
//   sonlu bir metin birleşimiyse ('a' | 'b') değerler türden çıkarılır, her birleşimin tam anahtarı sözlükte olmalı (KK2).
//   Değer listesi kodla birlikte değiştiği için elle kopyalanmaz; tür genişlerse sınama da kendiliğinden genişler.
// - Değişken/çağrı yaprağı (`t(rozet)`) → türü sonlu metin birleşimiyse aynı şekilde sınanır.
// - Türü sonlu olmayan (`string`) şablon ya da değişken yaprakları ACIK_DEGERLER'de değerleriyle tek tek yazılmalı;
//   yazılmamışsa sınama başarısız olur, böylece yeni bir sınanamayan çağrı sessizce geçmez. Türü gerçek değerlerden
//   geniş olan (ulaşılamayan değeri içeren) yapraklar da orada daraltılır.
// Sınır: değerler türden gelir; kod `as` ile türü zorlar ya da sunucudan türün dışında bir değer gelirse bu sınama
// göremez (çalışma anında `t()` ham anahtarı döndürür). ACIK_DEGERLER'deki listeler de elle güncel tutulur.
type Dugum = { [k: string]: string | Dugum };
type Fonk = 't' | 'ty';
const KOK = join(__dirname, '..', '..');
const PROJE = join(KOK, '..');
const SOZLUK: Record<Fonk, Dugum> = { t: tr as Dugum, ty: yonetim as Dugum };

/**
 * Türden değeri çıkarılamayan ya da türü gerçek değerlerden geniş olan yapraklar: `dosya → ifade metni → olası tam
 * anahtarlar`. Buradaki satır türden çıkarılanın yerine geçer. Değerler ifadenin üretildiği yerden elle yazılır (yorumdaki
 * kaynak gibi); kaynak değişirse buradaki liste de güncellenmeli.
 */
const ACIK_DEGERLER: Record<string, Record<string, readonly string[]>> = {
  // `string` döner; src/features/auth/giris.ts girisHataAnahtari: `${yer}.gomuluTarayici`, `${yer}.depolamaYok`, 'giris.hata'.
  'app/(auth)/giris.tsx': {
    "girisHataAnahtari(e, 'giris')": ['giris.gomuluTarayici', 'giris.depolamaYok', 'giris.hata'],
  },
  'app/r/[token].tsx': {
    "girisHataAnahtari(e, 'davet')": ['davet.gomuluTarayici', 'davet.depolamaYok', 'giris.hata'],
  },
  // `i.amac` veritabanından gelen `string`; olası değerler src/features/icerik/amaclar.ts AKIS_AMACLARI.
  'features/yonetim/anaSayfa.ts': {
    '`kesfetAkisi.amac.${i.amac}`': ['kultur_tarih', 'lezzet', 'doga', 'yavas', 'gece', 'cocuklu'].map((a) => `kesfetAkisi.amac.${a}`),
  },
  // BOLUM_TURLERI `BolumTuru[]` diye yazılı ama karşılama/banner/raf'ı içermez (src/features/yonetim/anaSayfa.ts).
  'components/yonetim/anaSayfa/BolumSatiri.tsx': {
    '`anaSayfa.turAd.${t}`': ['serit', 'mozaik', 'tek_kart', 'sehir_seckisi'].map((x) => `anaSayfa.turAd.${x}`),
  },
  // fotoHataAnahtari 'kucuk' da döndürebilir, ama 'foto_kucuk' yalnız webpUret'ten (şehir ve ana sayfa görseli) gelir;
  // gezi/yer yüklemesi (useFotoIslemleri yukle, tur ≠ 'sehir') yalnız fotoDenetle 'tur' | 'boyut' ya da yükleme hatası verir.
  'components/yonetim/gezi/GeziEditoru.tsx': {
    '`gezi.fotoHata.${fotoHataAnahtari(e)}`': ['tur', 'boyut', 'yukleme'].map((x) => `gezi.fotoHata.${x}`),
  },
  'components/yonetim/yer/YerEditoru.tsx': {
    '`gezi.fotoHata.${fotoHataAnahtari(e)}`': ['tur', 'boyut', 'yukleme'].map((x) => `gezi.fotoHata.${x}`),
  },
};

function dugum(sozluk: Dugum, anahtar: string): string | Dugum | undefined {
  let d: string | Dugum | undefined = sozluk;
  for (const p of anahtar.split('.')) d = typeof d === 'object' ? d[p] : undefined;
  return d;
}

const metinMi = (s: Dugum, a: string) => typeof dugum(s, a) === 'string';
const nesneMi = (s: Dugum, a: string) => typeof dugum(s, a) === 'object';

type Bulgu = { dosya: string; fonk: Fonk; ifade: string };
type Tarama = {
  sabit: (Bulgu & { anahtar: string })[];
  sablon: (Bulgu & { onek: string; anahtarlar: string[] | null })[];
  degisken: (Bulgu & { anahtarlar: string[] | null })[];
};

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
  const sonuc: Tarama = { sabit: [], sablon: [], degisken: [] };
  const istenen = new Set(dosyalar);

  for (const kaynak of program.getSourceFiles()) {
    if (!istenen.has(kaynak.fileName)) continue;
    const dosya = relative(KOK, kaynak.fileName);

    const yaprak = (fonk: Fonk, d: ts.Expression): void => {
      if (ts.isParenthesizedExpression(d) || ts.isAsExpression(d) || ts.isNonNullExpression(d) || ts.isSatisfiesExpression(d)) {
        return yaprak(fonk, d.expression);
      }
      if (ts.isConditionalExpression(d)) {
        yaprak(fonk, d.whenTrue);
        return yaprak(fonk, d.whenFalse);
      }
      if (ts.isBinaryExpression(d)) {
        const op = d.operatorToken.kind;
        if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) {
          yaprak(fonk, d.left);
          return yaprak(fonk, d.right);
        }
        if (op === ts.SyntaxKind.AmpersandAmpersandToken) return yaprak(fonk, d.right);
      }
      const ifade = d.getText(kaynak);
      if (ts.isStringLiteralLike(d)) {
        sonuc.sabit.push({ dosya, fonk, ifade, anahtar: d.text });
      } else if (ts.isTemplateExpression(d)) {
        // `a.b${x}` → sabit önek son noktaya kadar ('a'); `a.${x}` → 'a'. Bu önek sözlükte bir düğüm olmalı.
        const bas = d.head.text;
        const onek = bas.includes('.') ? bas.slice(0, bas.lastIndexOf('.')) : bas;
        let anahtarlar: string[] | null = [bas];
        for (const aralik of d.templateSpans) {
          const degerler = metinDegerleri(denetci.getTypeAtLocation(aralik.expression));
          anahtarlar = degerler && anahtarlar ? anahtarlar.flatMap((a) => degerler.map((v) => a + v + aralik.literal.text)) : null;
        }
        sonuc.sablon.push({ dosya, fonk, ifade, onek, anahtarlar });
      } else {
        sonuc.degisken.push({ dosya, fonk, ifade, anahtarlar: metinDegerleri(denetci.getTypeAtLocation(d)) });
      }
    };

    const gez = (n: ts.Node): void => {
      // Yalnız çıplak `t(`/`ty(`: `i18n.t(`, `x.t(` başka işlevler (eski düzenli ifadenin `(?<![\w.$])` kuralı).
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && (n.expression.text === 't' || n.expression.text === 'ty')) {
        const ilk = n.arguments[0];
        if (ilk) yaprak(n.expression.text, ilk);
      }
      ts.forEachChild(n, gez);
    };
    gez(kaynak);
  }
  return sonuc;
}

const tarama = tara();
const etiket = (b: Bulgu) => `${b.dosya}: ${b.fonk}(${b.ifade})`;

describe('i18n anahtarları (#315 KK3, #343)', () => {
  it('tarama çağrıları buluyor (ayrıştırıcı boş dönmüyor)', () => {
    expect(tarama.sabit.length).toBeGreaterThan(500);
    expect(tarama.sablon.length).toBeGreaterThan(50);
    // #343'te anılan iki örnek: koşullu ve şablonlu çağrı.
    expect(tarama.sabit.some((b) => b.anahtar === 'genel.hataMetinWeb')).toBe(true);
    expect(tarama.sablon.some((b) => b.dosya === 'components/mekan/MekanPaneli.tsx')).toBe(true);
  });

  it.each(['t', 'ty'] as const)("koddaki her sabit %s('…') anahtarı (koşul dalları dahil) sözlükte var (#343 KK1)", (fonk) => {
    const eksik = tarama.sabit.filter((b) => b.fonk === fonk && !metinMi(SOZLUK[fonk], b.anahtar)).map(etiket);
    expect(eksik).toEqual([]);
  });

  it.each(['t', 'ty'] as const)('şablonlu %s(`a.${b}`) anahtarlarının öneki sözlükte bir düğüm (#343 KK2)', (fonk) => {
    const eksik = tarama.sablon.filter((b) => b.fonk === fonk && !nesneMi(SOZLUK[fonk], b.onek)).map((b) => `${etiket(b)} → ${b.onek}`);
    expect(eksik).toEqual([]);
  });

  it.each(['t', 'ty'] as const)('şablon ve değişken %s() anahtarlarının her olası değeri sözlükte var (#343 KK2)', (fonk) => {
    const eksik: string[] = [];
    const sinanamayan: string[] = [];
    for (const b of [...tarama.sablon, ...tarama.degisken]) {
      if (b.fonk !== fonk) continue;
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
