// #882 KK2 · adım (b): indirilen kapak önerilerini uzun kenarı ≤ 1600 px WebP'ye çevirir. icerik.yml'de SECRET'SIZ adımda ve
// ayrı bir kullanıcıyla (nobody) çalışır; adım bitince o kullanıcının bütün süreçleri öldürülür. Böylece üçüncü parti kod
// (sharp) secret'lı adımın ortamını okuyamaz. sharp `scripts/icerik/sharp/` kilit dosyasıyla (integrity) `npm ci
// --ignore-scripts` ile kurulur; uygulama paketine girmez.
// Argümanlar: <sharp'ın kurulu olduğu dizin> <ham dizini> <webp dizini> [uzun kenar, px]. Loga yalnız dosya adı (slug + özet)
// yazılır. #1318: yer fotoğrafı adayları 1200 px ile çağrılır; verilmezse kapak için 1600.
const { createRequire } = require('node:module');
const fs = require('node:fs');
const path = require('node:path');

const VARSAYILAN_KENAR = 1600;
const EN_BUYUK = 5 * 1024 * 1024;

async function main() {
  const [sharpDizin, ham, webp] = process.argv.slice(2, 5).map((d) => path.resolve(d ?? ''));
  const istenen = Number(process.argv[5]);
  const KENAR = Number.isInteger(istenen) && istenen >= 320 && istenen <= VARSAYILAN_KENAR ? istenen : VARSAYILAN_KENAR;
  const sharp = createRequire(path.join(sharpDizin, 'x.js'))('sharp');
  fs.mkdirSync(webp, { recursive: true });
  let tamam = 0;
  const dosyalar = fs.existsSync(ham) ? fs.readdirSync(ham).filter((d) => /^[a-z0-9_-]+\.bin$/.test(d)) : [];
  for (const d of dosyalar) {
    try {
      const { data, info } = await sharp(fs.readFileSync(path.join(ham, d)), { limitInputPixels: 100_000_000 })
        .rotate() // EXIF yönü uygulanır; meta veri (konum dahil) çıktıya yazılmaz
        .resize({ width: KENAR, height: KENAR, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer({ resolveWithObject: true });
      if (info.format !== 'webp' || Math.max(info.width, info.height) > KENAR || data.length > EN_BUYUK) throw new Error('boyut');
      fs.writeFileSync(path.join(webp, d.replace(/\.bin$/, '.webp')), data);
      tamam++;
    } catch {
      console.log(`::warning title=Kapak önerisi çevirme::${d} çevrilemedi`);
    }
  }
  console.log(`::notice title=Kapak önerisi çevirme::${tamam}/${dosyalar.length} WebP (≤ ${KENAR} px)`);
}

main().catch(() => process.exit(1));
