// #882 KK2: kapak önerisini uzun kenarı ≤ 1600 px WebP'ye çevirir. `kapakOneri.mjs` `webpYap` bunu ORTAMSIZ bir alt süreçte
// çalıştırır (secret'lar sharp'a ulaşmaz). Girdi stdin, çıktı stdout. Argümanlar: <sharp'ın kurulu olduğu dizin> <kenar>.
// sharp uygulama paketine girmez: iş akışının ayrı adımında `npm install --ignore-scripts` ile geçici dizine kurulur.
const { createRequire } = require('node:module');
const path = require('node:path');

async function main() {
  const [dizin, kenarMetni] = process.argv.slice(2);
  const kenar = Number(kenarMetni);
  if (!dizin || !Number.isInteger(kenar) || kenar < 100 || kenar > 4000) process.exit(2);
  const sharp = createRequire(path.join(path.resolve(dizin), 'x.js'))('sharp');
  const parcalar = [];
  for await (const p of process.stdin) parcalar.push(p);
  const { data, info } = await sharp(Buffer.concat(parcalar), { limitInputPixels: 100_000_000 })
    .rotate() // EXIF yönü uygulanır; meta veri (konum dahil) çıktıya yazılmaz
    .resize({ width: kenar, height: kenar, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer({ resolveWithObject: true });
  if (info.format !== 'webp' || Math.max(info.width, info.height) > kenar) process.exit(3);
  process.stdout.write(data);
}

main().catch(() => process.exit(1));
