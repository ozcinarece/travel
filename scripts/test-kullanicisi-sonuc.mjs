// #1021 Test kullanıcısı sonuç dalı: push öncesi denetim (iş akışı `test-kullanicisi`, `sonuc-dali` işi).
//
//   node scripts/test-kullanicisi-sonuc.mjs denetle <klasör>   → sorun varsa çıkış 1 (dal push edilmez)
//   node scripts/test-kullanicisi-sonuc.mjs ozet <ozet.json>    → iş özeti (markdown; `test-kullanicisi` "Özet" adımı); #1396 KK3:
//                                                                önce `ozetDenetle`, sorun varsa hiçbir şey basılmaz, çıkış 1;
//                                                                #1400 KK1: o zaman ozet.json da silinir (artifact'a girmez)
//
// `test-kullanicisi-sonuc` dalı herkese açık depodadır. Dala yalnız şunlar girer (KK3):
// - `ozet.json`: Google içeriği olmayan adım özeti. Alanları sabit listededir; bilinmeyen alan, gizli değer biçimi (JWT, anahtar,
//   GitHub token'ı, Bearer, e-posta, token parametresi, davet / paylaşım kodu, fonksiyon yolundaki kimlik, sorgulu adres) ya da
//   hata, not ve konsol iletisinde testID dışında tırnaklı değer (yer adı, sunucu yanıtı) bulunursa reddedilir. #1029 KK5:
//   tırnaklı değer önce `"…"` ile maskelenir (`ozet` ve `denetle` dosyayı maskelenmiş haliyle yeniden yazar); dal yine push edilir.
// - `goruntuler.tar.gz.enc` (isteğe bağlı): şifreli görüntü arşivi. openssl `-salt` başlığıyla (`Salted__`) başlamalıdır;
//   düz tar, gzip, PNG ya da video reddedilir.
// Başka hiçbir dosya ya da klasör (düz ekran görüntüsü, video, log) kabul edilmez.
//
// Sorun iletileri yalnız dosya adı, alan yolu ve kural adı içerir; değerin kendisi loga yazılmaz.
import { Buffer } from 'node:buffer';
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const IZINLI_DOSYALAR = ['ozet.json', 'goruntuler.tar.gz.enc'];

const UST_ALANLAR = {
  senaryo: 'metin',
  sehir: 'metin',
  boyut: 'metin',
  kosu: 'metin',
  kosu_id: 'metin',
  sha: 'metin',
  dal: 'metin',
  baslangic: 'metin',
  toplam_ms: 'sayi',
  sonuc: 'nesne',
  google: 'nesne',
  adimlar: 'dizi',
};
const ADIM_ALANLARI = {
  no: 'sayi',
  senaryo: 'metin',
  adim: 'metin',
  durum: 'metin',
  sure_ms: 'sayi?',
  tamam_ms: 'sayi?',
  // #1375 KK1: gün haritası adımının ara süreleri (`tamam_ms` yerine).
  harita_ms: 'sayi?',
  bacak_ms: 'sayi?',
  // #1448 KK1: "Kur" adımında başlıktan harita zeminine (tilesloaded) kadar; `zemin`: zamaninda / gec.
  zemin_ms: 'sayi?',
  zemin: 'metin?',
  // #1504 KK1: "Şehri seç" adımında dokunuştan sihirbazın açılma çağrısına (`tamam_ms` yanında).
  cozum_ms: 'sayi?',
  // #1542 KK5: gün haritası adımında o adımda giden route-legs / route-matrix isteği (yalnız sayı).
  route_legs: 'sayi?',
  route_matrix: 'sayi?',
  hata: 'metin?',
  not: 'metin?',
  konsol_hatalari: 'dizi',
  ekran_goruntusu: 'metin?',
  // #1066 KK2: ölçüme girmeyen ek görüntünün adı (ör. 1. adımda `kesfet-yukleniyor`); görüntünün kendisi şifreli arşivde.
  ek_goruntu: 'metin?',
};
const SONUC_ALANLARI = ['tamam', 'hata', 'atlandi'];
const GOOGLE_ALANLARI = ['maps_js', 'places', 'rota', 'otomatik_tamamlama', 'diger_fonksiyon'];

/** Metinde gizli değer biçimi: [kural adı, desen]. */
const GIZLI = [
  ['jwt', /eyJ[\w-]{6,}\.[\w-]{6,}\.[\w-]+/],
  ['anahtar', /\bsb_(?:secret|publishable)_[\w-]+|\bAIza[\w-]{30,}/],
  ['github-token', /\b(?:gh[opsur]_[A-Za-z0-9]{16,}|github_pat_\w{20,})/],
  ['bearer', /\bBearer\s+(?!\*\*\*)[\w.~+/=-]{8,}/i],
  ['eposta', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/],
  ['token-parametresi', /(?:access_token|refresh_token|token_hash|token|apikey|key|code)=(?!\*\*\*)[^&\s"'#]+/i],
  ['davet-kodu', /\/r\/(?:g\/|h\/)?(?!\*\*\*)[A-Za-z0-9_-]{6,}/],
  // Fonksiyon yolundaki kimlik (`/functions/v1/places-details/<place_id>`): sorgusuz olsa da yazılmaz.
  ['fonksiyon-yolu', /\/functions\/v1\/[a-z0-9-]+\/(?!\*\*\*)[^\s"')]+/],
  ['sorgulu-adres', /https?:\/\/[^\s"')]+[?#]/],
];
/**
 * Tırnaklı değer (yer adı, sunucu yanıtı olabilir). `gizle(…, true)` bunları `"…"` yapar; yer tutucular önce silinir (iki yer
 * tutucunun arası, `"…" is not "…"`, değer sayılmaz). İzinli tek biçim testID'dir: küçük ASCII harf, rakam ve en az bir
 * tire (`'harita-kap'`, `"kimlerle-"`); yer adı bu biçimde olmaz. Aynı kural e2e/test-kullanicisi/kayit.ts `gizle`'de.
 */
const TIRNAKLI = /"([^"]{3,})"|'([^']{3,})'|“([^”]{3,})”/g;
const TEST_ID = /^[a-z0-9-]*-[a-z0-9-]*$/;

/** Metinde testID dışında tırnaklı değer var mı. Saf; test edilir. */
export function tirnakliDegerVar(metin) {
  for (const m of metin.replaceAll('"…"', '').matchAll(TIRNAKLI)) {
    if (!TEST_ID.test(m[1] ?? m[2] ?? m[3])) return true;
  }
  return false;
}

/**
 * #1029 KK5 (#1027): hata, not ve konsol iletisindeki tırnaklı değer (yer ya da şehir adı) reddedilmez, `"…"` ile maskelenir
 * (kayit.ts `gizle` ile aynı kural); dal yine push edilir. Maskeleme sonrası yeni bir tırnaklı değer oluşursa yeniden maskelenir;
 * kalırsa `ozetDenetle` reddeder. Saf; test edilir.
 */
export function tirnakMaskele(metin) {
  let m = metin;
  for (let i = 0; i < 5 && tirnakliDegerVar(m); i++) {
    m = m
      .split('"…"')
      .map((parca) => parca.replace(TIRNAKLI, (t, a, b, c) => (TEST_ID.test(a ?? b ?? c) ? t : '"…"')))
      .join('"…"');
  }
  return m;
}

/** #1029 KK5: ozet.json'daki adım metinleri maskelenmiş kopya ve maskelenen alan sayısı. Başka alana dokunmaz. Saf. */
export function ozetMaskele(ozet) {
  if (!tur(ozet, 'nesne') || !Array.isArray(ozet.adimlar)) return { ozet, sayi: 0 };
  let sayi = 0;
  const maskele = (d) => {
    if (typeof d !== 'string') return d;
    const m = tirnakMaskele(d);
    if (m !== d) sayi++;
    return m;
  };
  const adimlar = ozet.adimlar.map((a) => {
    if (!tur(a, 'nesne')) return a;
    const y = { ...a };
    for (const alan of ['hata', 'not']) if (alan in y) y[alan] = maskele(y[alan]);
    if (Array.isArray(y.konsol_hatalari)) y.konsol_hatalari = y.konsol_hatalari.map(maskele);
    return y;
  });
  return { ozet: sayi > 0 ? { ...ozet, adimlar } : ozet, sayi };
}

function tur(deger, beklenen) {
  const bos = beklenen.endsWith('?');
  const t = beklenen.replace('?', '');
  if (bos && deger === null) return true;
  if (t === 'metin') return typeof deger === 'string';
  if (t === 'sayi') return typeof deger === 'number' && Number.isFinite(deger);
  if (t === 'nesne') return deger !== null && typeof deger === 'object' && !Array.isArray(deger);
  if (t === 'dizi') return Array.isArray(deger);
  return false;
}

function metinDenetle(metin, yer, sorunlar, { tirnak = false } = {}) {
  for (const [ad, desen] of GIZLI) if (desen.test(metin)) sorunlar.push(`${yer}: ${ad}`);
  if (tirnak && tirnakliDegerVar(metin)) sorunlar.push(`${yer}: tırnaklı değer`);
}

/** ozet.json nesnesi: sorun listesi (boşsa temiz). Saf; test edilir. */
export function ozetDenetle(ozet) {
  const sorunlar = [];
  if (!tur(ozet, 'nesne')) return ['ozet.json: nesne değil'];
  for (const [alan, deger] of Object.entries(ozet)) {
    if (!(alan in UST_ALANLAR)) sorunlar.push('ozet.json: bilinmeyen üst alan');
    else if (!tur(deger, UST_ALANLAR[alan])) sorunlar.push(`ozet.json: ${alan} türü`);
    else if (typeof deger === 'string') metinDenetle(deger, `ozet.json ${alan}`, sorunlar);
  }
  for (const alan of ['kosu', 'sha', 'adimlar', 'sonuc']) if (!(alan in ozet)) sorunlar.push(`ozet.json: ${alan} yok`);
  if (typeof ozet.sha === 'string' && !/^[0-9a-f]{40}$/.test(ozet.sha)) sorunlar.push('ozet.json: sha biçimi');
  if (typeof ozet.kosu === 'string' && !/^\d+$/.test(ozet.kosu)) sorunlar.push('ozet.json: kosu biçimi');
  for (const [ad, liste] of [['sonuc', SONUC_ALANLARI], ['google', GOOGLE_ALANLARI]]) {
    if (!tur(ozet[ad], 'nesne')) continue;
    for (const [alan, deger] of Object.entries(ozet[ad])) {
      if (!liste.includes(alan) || !tur(deger, 'sayi')) sorunlar.push(`ozet.json ${ad}: alan ya da tür`);
    }
  }
  (Array.isArray(ozet.adimlar) ? ozet.adimlar : []).forEach((a, i) => {
    const yer = `ozet.json adimlar[${i}]`;
    if (!tur(a, 'nesne')) {
      sorunlar.push(`${yer}: nesne değil`);
      return;
    }
    for (const [alan, deger] of Object.entries(a)) {
      if (!(alan in ADIM_ALANLARI)) sorunlar.push(`${yer}: bilinmeyen alan`);
      else if (!tur(deger, ADIM_ALANLARI[alan])) sorunlar.push(`${yer}.${alan}: tür`);
      // hata ve not da tırnak denetiminden geçer (Playwright seçicisi ya da bizim iletimiz içinde yer adı olmasın).
      else if (typeof deger === 'string') metinDenetle(deger, `${yer}.${alan}`, sorunlar, { tirnak: alan === 'hata' || alan === 'not' });
    }
    if (a.durum !== undefined && !['tamam', 'hata', 'atlandi'].includes(a.durum)) sorunlar.push(`${yer}.durum: değer`);
    if (a.zemin !== undefined && !['zamaninda', 'gec'].includes(a.zemin)) sorunlar.push(`${yer}.zemin: değer`);
    for (const alan of ['ekran_goruntusu', 'ek_goruntu']) {
      if (typeof a[alan] === 'string' && !/^[\w.-]+\.png$/.test(a[alan])) sorunlar.push(`${yer}.${alan}: ad`);
    }
    (Array.isArray(a.konsol_hatalari) ? a.konsol_hatalari : []).forEach((m, j) => {
      if (typeof m !== 'string') sorunlar.push(`${yer}.konsol_hatalari[${j}]: tür`);
      else metinDenetle(m, `${yer}.konsol_hatalari[${j}]`, sorunlar, { tirnak: true });
    });
  });
  return sorunlar;
}

/** Şifreli arşiv: openssl `enc -salt` başlığı (`Salted__` + 8 bayt tuz) ve en az bir blok. */
export function sifreliMi(b) {
  return b.length >= 32 && b.subarray(0, 8).toString('latin1') === 'Salted__';
}

/** Klasör: yalnız izinli dosyalar, ozet.json temiz, arşiv şifreli. Sorun listesi döner. */
export function klasorDenetle(klasor) {
  const sorunlar = [];
  const girdiler = readdirSync(klasor, { withFileTypes: true });
  for (const g of girdiler) {
    // Dosya adı loga yazılmaz: denetim değeri değil kuralı söyler.
    if (!g.isFile() || !IZINLI_DOSYALAR.includes(g.name)) sorunlar.push(`izinsiz ${g.isDirectory() ? 'klasör' : 'dosya'}`);
  }
  const adlar = girdiler.filter((g) => g.isFile()).map((g) => g.name);
  if (!adlar.includes('ozet.json')) sorunlar.push('ozet.json yok');
  else {
    const ham = readFileSync(path.join(klasor, 'ozet.json'));
    if (ham.length > 1_000_000) sorunlar.push('ozet.json çok büyük');
    let ozet = null;
    try {
      ozet = JSON.parse(ham.toString('utf8'));
    } catch {
      sorunlar.push('ozet.json okunamadı');
    }
    if (ozet !== null) sorunlar.push(...ozetDenetle(ozet));
  }
  if (adlar.includes('goruntuler.tar.gz.enc') && !sifreliMi(readFileSync(path.join(klasor, 'goruntuler.tar.gz.enc')))) {
    sorunlar.push('goruntuler.tar.gz.enc şifreli değil');
  }
  return sorunlar;
}

const ms = (n) => (n == null ? '-' : `${n} ms`);
const adimAdi = (a) => `${a.no}. ${String(a.adim).replace(/\|/g, '/')}`;

/**
 * #1375 KK1: "en yavaş" satırı — sonuç (`tamam_ms`), harita (`harita_ms`) ve bacak (`bacak_ms`) ayrı ayrı; her biri en
 * yüksek değerli adımıyla. Ölçümü olmayan tür yazılmaz; hiçbiri yoksa null. Saf; test edilir.
 */
export function enYavasSatiri(adimlar) {
  const parcalar = [
    ['sonuç', 'tamam_ms'],
    ['harita', 'harita_ms'],
    ['bacak', 'bacak_ms'],
  ].flatMap(([ad, alan]) => {
    const enBuyuk = adimlar
      .filter((a) => typeof a[alan] === 'number')
      .reduce((b, a) => (b === null || a[alan] > b[alan] ? a : b), null);
    return enBuyuk ? [`${ad} ${ms(enBuyuk[alan])} (${adimAdi(enBuyuk)})`] : [];
  });
  return parcalar.length > 0 ? `- en yavaş: ${parcalar.join(' · ')}` : null;
}

/** İş özeti (GITHUB_STEP_SUMMARY markdown'ı). Saf; test edilir. */
export function ozetMetni(o) {
  const adimlar = Array.isArray(o.adimlar) ? o.adimlar : [];
  // Ara süreli adımda (#1375) sonuç sütununda iki süre.
  // #1448: zemin beklenen adımda sonucun yanında zemin süresi (geç ise "geç").
  const zemin = (a) => ('zemin' in a ? ` · zemin ${ms(a.zemin_ms)}${a.zemin === 'gec' ? ' (geç)' : ''}` : '');
  // #1504: sihirbaz adımında sonucun yanında çözüm süresi.
  const cozum = (a) => ('cozum_ms' in a ? ` · çözüm ${ms(a.cozum_ms)}` : '');
  // #1542 KK5: gün haritası adımında o adımda giden rota istekleri (sayı).
  const sayi = (n) => (n == null ? '-' : String(n));
  const rota = (a) => ('route_legs' in a || 'route_matrix' in a ? ` · route-legs ${sayi(a.route_legs)} · route-matrix ${sayi(a.route_matrix)}` : '');
  const sonuc = (a) => ('harita_ms' in a || 'bacak_ms' in a ? `harita ${ms(a.harita_ms)} · bacak ${ms(a.bacak_ms)}` : ms(a.tamam_ms)) + cozum(a) + zemin(a) + rota(a);
  const yavas = enYavasSatiri(adimlar);
  return [
    '### Test kullanıcısı (#995)',
    `- tamam ${o.sonuc.tamam} · hata ${o.sonuc.hata} · atlandı ${o.sonuc.atlandi} · ${Math.round(o.toplam_ms / 1000)} sn`,
    `- Google: Maps JS ${o.google.maps_js} · yer ${o.google.places} · otomatik tamamlama ${o.google.otomatik_tamamlama} · rota ${o.google.rota}`,
    ...(yavas ? [yavas] : []),
    '',
    '| # | senaryo | adım | durum | dokunuş → değişiklik | sonuç |',
    '|---|---|---|---|---|---|',
    ...adimlar.map((a) => `| ${a.no} | ${a.senaryo} | ${String(a.adim).replace(/\|/g, '/')} | ${a.durum} | ${ms(a.sure_ms)} | ${sonuc(a)} |`),
  ].join('\n');
}

/**
 * #1396 KK3: `ozet` komutu — herkese açık iş özetine (GITHUB_STEP_SUMMARY) basmadan önce `ozetDenetle`. Ham dosya içeriği
 * (Buffer ya da metin) → `{ metin }` (temiz) ya da `{ sorunlar }` (bozuk, çok büyük ya da denetimden geçmedi; hiçbir şey
 * basılmaz). Saf; test edilir.
 */
export function ozetCiktisi(ham) {
  const metin = Buffer.isBuffer(ham) ? ham.toString('utf8') : String(ham);
  if (Buffer.byteLength(metin) > 1_000_000) return { sorunlar: ['ozet.json çok büyük'] };
  let ozet;
  try {
    ozet = JSON.parse(metin);
  } catch {
    // JSON.parse iletisi içerikten parça taşır; loga yalnız kural adı.
    return { sorunlar: ['ozet.json okunamadı'] };
  }
  // #1029 KK5: tırnaklı değer önce maskelenir; `maskeli` verilirse çağıran dosyayı onunla yeniden yazar.
  const { ozet: temiz, sayi } = ozetMaskele(ozet);
  const sorunlar = ozetDenetle(temiz);
  if (sorunlar.length > 0) return { sorunlar };
  return sayi > 0 ? { metin: ozetMetni(temiz), maskeli: temiz, sayi } : { metin: ozetMetni(temiz) };
}

/** #1029 KK5: klasördeki ozet.json'un tırnaklı değerleri maskelenir ve dosya yeniden yazılır. Maskelenen alan sayısı döner. */
export function klasorMaskele(klasor) {
  const f = path.join(klasor, 'ozet.json');
  let ozet;
  try {
    ozet = JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return 0; // yok ya da bozuk: `klasorDenetle` söyler.
  }
  const { ozet: temiz, sayi } = ozetMaskele(ozet);
  if (sayi > 0) writeFileSync(f, JSON.stringify(temiz, null, 2));
  return sayi;
}

// Yalnız doğrudan çalıştırılınca (testler saf yardımcıları içe aktarır).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [komut, klasor] = process.argv.slice(2);
  if (komut === 'ozet' && klasor) {
    const c = ozetCiktisi(readFileSync(klasor));
    if (c.sorunlar) {
      // stdout iş özetine yönlenir: sorunlar yalnız stderr'e (kural adı; değer yazılmaz), özete hiçbir şey basılmaz.
      for (const s of c.sorunlar.slice(0, 50)) console.error(`::error::özet denetimi: ${s}`);
      // #1400 KK1: "Artifact" adımı (`if: always()`) bu adım düşse de çalışır; denetimden geçmeyen özet yüklenmesin diye silinir.
      // Ekran görüntüleri (şifreli arşiv) eskisi gibi yüklenir.
      rmSync(klasor, { force: true });
      console.error(`${c.sorunlar.length} sorun; özet basılmadı, ozet.json silindi (artifact'a girmez)`);
      process.exit(1);
    }
    // #1029 KK5: maskelenmiş hali artifact'a (ve sonuç dalına) girer; değer loga yazılmaz, yalnız sayı.
    if (c.maskeli) {
      writeFileSync(klasor, JSON.stringify(c.maskeli, null, 2));
      console.error(`özet: ${c.sayi} alanda tırnaklı değer "…" ile maskelendi`);
    }
    console.log(c.metin);
    process.exit(0);
  }
  if (komut !== 'denetle' || !klasor) {
    console.error('kullanım: node scripts/test-kullanicisi-sonuc.mjs denetle <klasör> | ozet <ozet.json>');
    process.exit(1);
  }
  // #1029 KK5: tırnaklı değer dalı reddettirmez; önce maskelenir, sonra denetlenir.
  const maskelenen = klasorMaskele(klasor);
  if (maskelenen > 0) console.log(`sonuç dalı: ${maskelenen} alanda tırnaklı değer "…" ile maskelendi`);
  const sorunlar = klasorDenetle(klasor);
  if (sorunlar.length > 0) {
    for (const s of sorunlar.slice(0, 50)) console.log(`::error::sonuç dalı denetimi: ${s}`);
    console.log(`${sorunlar.length} sorun; dal push edilmedi`);
    process.exit(1);
  }
  console.log(`sonuç dalı denetimi temiz: ${readdirSync(klasor).sort().join(', ')}`);
}
