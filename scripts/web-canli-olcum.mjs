// #542 KK2 ve #537 KK3 (sunucu yarısı): web yayınından sonra canlı sitede iki ölçüm.
//   1. Fontlar: `/r/{uydurma}` sayfası mobil Chromium'da açılır; her font adresi (.ttf/.otf/.woff/.woff2) bir kez
//      değerlendirilir ve 200 ile font türüyle (`font/*`, `application/font-*`, `application/x-font-*` ya da
//      `application/octet-stream`) dönmeli. Aynı adrese 200'den sonra gelen 304 geçer. En az bir font isteği beklenir
//      (hiç yoksa ölçüm geçersiz sayılır).
//   2. Android App Links: `/.well-known/assetlinks.json` 200, JSON ve içinde beklenen paket adı ile SHA-256 parmak izi var.
//      (Telefondaki doğrulama ayrıca APK'nın imzasına bağlıdır; bu betik yalnız sitenin yarısını ölçer.)
// Loglara yalnız yol, durum kodu ve içerik türü yazılır; token gerçek değil, sabit bir uydurmadır.
// Kullanım: node scripts/web-canli-olcum.mjs https://<alan-adi>   (ANDROID_PACKAGE, ANDROID_SHA256 ortamdan)
// Çıktı: Markdown tablo (stdout; iş akışı adım özetine ekler). Bir ölçüm geçmezse çıkış kodu 1.
import { fileURLToPath } from "node:url";

export const UYDURMA_TOKEN = "olcum542olcum542olcum542";
const FONT_UZANTI = /\.(ttf|otf|woff2?)(?:[?#]|$)/i;
const FONT_TURU =
  /^(font\/|application\/(x-)?font-|application\/octet-stream)/i;

/** Bir URL font dosyası mı (uzantıya göre). */
export function fontMu(url) {
  try {
    return FONT_UZANTI.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

/**
 * Font yanıtlarını değerlendirir: [{ yol, durum, tur }] → { gecti, satirlar, neden }.
 * Her adres bir kez değerlendirilir (tek satır). Aynı adrese daha önce font türüyle 200 dönmüşse sonraki 304
 * (önbellekten yeniden kullan) geçti sayılır; önünde 200 olmayan 304'ün içeriği doğrulanamadığı için geçmez.
 * Tekrar isteklerden biri geçmezse o adresin satırı o yanıtla düşer; ilk hata satırda kalır.
 */
export function fontlariDegerlendir(yanitlar) {
  if (yanitlar.length === 0) {
    return { gecti: false, satirlar: [], neden: "hiç font isteği görülmedi" };
  }
  const adresler = new Map();
  for (const y of yanitlar) {
    const tur = (y.tur ?? "").split(";")[0].trim();
    const onceki = adresler.get(y.yol);
    if (!onceki) {
      adresler.set(y.yol, {
        ...y,
        tur: y.durum === 304 ? "önünde 200 yok" : tur,
        gecti: y.durum === 200 && FONT_TURU.test(tur),
      });
      continue;
    }
    if (!onceki.gecti) continue;
    const gecti = y.durum === 304 || (y.durum === 200 && FONT_TURU.test(tur));
    if (!gecti) adresler.set(y.yol, { ...y, tur, gecti: false });
  }
  const satirlar = [...adresler.values()];
  const kalan = satirlar.filter((s) => !s.gecti).length;
  return {
    gecti: kalan === 0,
    satirlar,
    neden: kalan ? `${kalan} font adresi geçmedi` : "",
  };
}

const parmakIzi = (s) =>
  String(s ?? "")
    .replace(/[^0-9a-f]/gi, "")
    .toUpperCase();

/** assetlinks.json yanıtını değerlendirir. */
export function assetlinksDegerlendir(
  { durum, tur, govde },
  { paket, sha256 },
) {
  if (durum !== 200) return { gecti: false, neden: `durum ${durum}` };
  if (!/json/i.test(tur ?? ""))
    return { gecti: false, neden: `içerik türü ${tur || "yok"} (JSON değil)` };
  let liste;
  try {
    liste = JSON.parse(govde);
  } catch {
    return { gecti: false, neden: "JSON ayrıştırılamadı" };
  }
  if (!Array.isArray(liste)) return { gecti: false, neden: "dizi değil" };
  const hedef = liste.find(
    (k) =>
      Array.isArray(k?.relation) &&
      k.relation.includes("delegate_permission/common.handle_all_urls") &&
      k?.target?.namespace === "android_app" &&
      k.target.package_name === paket,
  );
  if (!hedef)
    return {
      gecti: false,
      neden: `paket ${paket} için handle_all_urls kaydı yok`,
    };
  const izler = (hedef.target.sha256_cert_fingerprints ?? []).map(parmakIzi);
  if (!izler.includes(parmakIzi(sha256)))
    return { gecti: false, neden: "beklenen SHA-256 parmak izi yok" };
  return { gecti: true, neden: "" };
}

/** Uzantıya göre sayım: "ttf 0 · woff2 5/5" (geçen/toplam). */
export function uzantiSayilari(satirlar) {
  return ["ttf", "otf", "woff", "woff2"]
    .map((u) => {
      const bu = satirlar.filter((s) =>
        s.yol.toLowerCase().split(/[?#]/)[0].endsWith(`.${u}`),
      );
      return bu.length
        ? `${u} ${bu.filter((s) => s.gecti).length}/${bu.length}`
        : u === "ttf"
          ? "ttf 0"
          : "";
    })
    .filter(Boolean)
    .join(" · ");
}

/** Ölçüm sonucunu Markdown'a çevirir. */
export function rapor(kok, font, assetlinks) {
  const isaret = (g) => (g ? "✅" : "❌");
  const satirlar = [
    `### Canlı ölçüm (${kok})`,
    "",
    `**Fontlar** (\`/r/{uydurma}\`, Pixel 7): ${isaret(font.gecti)} ${uzantiSayilari(font.satirlar)} ${font.neden}`.trimEnd(),
    "",
    "| Yol | Durum | İçerik türü |",
    "|---|---|---|",
    ...font.satirlar.map(
      (s) =>
        `| \`${s.yol}\` | ${s.durum} ${isaret(s.gecti)} | ${s.tur || "—"} |`,
    ),
    "",
    `**assetlinks.json:** ${isaret(assetlinks.gecti)} ${assetlinks.neden}`.trimEnd(),
  ];
  return satirlar.join("\n") + "\n";
}

export async function olc(kok, beklenen) {
  const { chromium, devices } = await import("@playwright/test");
  const tarayici = await chromium.launch();
  try {
    const baglam = await tarayici.newContext({ ...devices["Pixel 7"] });
    const sayfa = await baglam.newPage();
    const fontlar = [];
    sayfa.on("response", (y) => {
      if (fontMu(y.url())) {
        fontlar.push({
          yol: new URL(y.url()).pathname,
          durum: y.status(),
          tur: y.headers()["content-type"],
        });
      }
    });
    await sayfa.goto(`${kok}/r/${UYDURMA_TOKEN}`, {
      waitUntil: "load",
      timeout: 90_000,
    });
    // Fontlar ilk çizimden sonra da gelebilir.
    await sayfa.waitForTimeout(3_000);
    const al = await baglam.request.get(`${kok}/.well-known/assetlinks.json`, {
      maxRedirects: 0,
    });
    const assetlinks = assetlinksDegerlendir(
      {
        durum: al.status(),
        tur: al.headers()["content-type"],
        govde: await al.text(),
      },
      beklenen,
    );
    return { font: fontlariDegerlendir(fontlar), assetlinks };
  } finally {
    await tarayici.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const kok = (process.argv[2] ?? "").replace(/\/+$/, "");
  if (!/^https:\/\/[^/]+$/.test(kok)) {
    console.error(
      "kullanım: node scripts/web-canli-olcum.mjs https://<alan-adi>",
    );
    process.exit(2);
  }
  const beklenen = {
    paket: process.env.ANDROID_PACKAGE ?? "",
    sha256: process.env.ANDROID_SHA256 ?? "",
  };
  const { font, assetlinks } = await olc(kok, beklenen);
  process.stdout.write(rapor(kok, font, assetlinks));
  process.exit(font.gecti && assetlinks.gecti ? 0 : 1);
}
