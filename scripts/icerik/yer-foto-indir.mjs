// #1318 KK1 · adım (a): il önerilerinin fotoğraf adaylarını bulur ve indirir. icerik.yml'de SECRET'SIZ adımda çalışır
// (Supabase'e ve Google'a gitmez): konum OSM'den (Overpass), arama ve bilgi Commons API'den; #1574 B2c: ikinci kaynak
// Openverse (yalnız metinle aranır, konum gönderilmez; yalnız Flickr). Dosyalar yalnız Commons ve Flickr'ın açık
// sunucularından (≤ 5 MB, yönlendirme yok) `KAPAK_DIZIN/ham/`a, başlık/kimlik listesi `KAPAK_DIZIN/yer-foto.json`a yazılır.
// Openverse düşerse adaylar yalnız Commons'tan gelir (uyarı).
// Adım (b) `gorsel-isle.cjs` ayrı kullanıcıyla ≤ 1200 px WebP yapar; adım (c) hat.mjs bilgiyi Commons'tan yeniden alır,
// veritabanında bilinenleri atlar, en çok 3'ünü kovaya koyar. Loga yalnız il slug'ı, sıra ve sayı yazılır.
// Ortam: DOSYA (icerik/iller/<il>.json), KATEGORI (virgüllü; boşsa doga,manzara), KAPAK_DIZIN.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { ilOsmIdleri } from './il.mjs';
import { kapakIndir } from './kapak.mjs';
import { dosyaAdi } from './kapakOneri.mjs';
import { osmKonumlariOku } from './konum.mjs';
import { havuzBirlestir, openverseAdaylariBul, openverseIndirmeUygun, OPENVERSE_ARASI_MS } from './openverse.mjs';
import { adayAnahtari, adaylariBul, HAVUZ, hedefYerler, ISTEK_ARASI_MS, kategorileriAl, manifest, yerFotoYolu } from './yerFoto.mjs';

const kacis = (x) => String(x).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const duyuru = (tur, baslik, satirlar) => satirlar.length && console.log(`::${tur} title=${baslik}::${kacis(satirlar.join('\n'))}`);

const dosya = (process.env.DOSYA ?? '').trim();
const dizin = process.env.KAPAK_DIZIN ?? '';
const { kategoriler, hata } = kategorileriAl(process.env.KATEGORI);
if (!/^icerik\/iller\/[a-z0-9-]{2,60}\.json$/.test(dosya) || !dizin || hata) {
  duyuru('error', 'Yer fotoğrafı indirme', [hata ?? 'DOSYA (icerik/iller/<il>.json) ve KAPAK_DIZIN gerekli']);
  process.exit(1);
}
const veri = JSON.parse(await readFile(dosya, 'utf8'));
const il = path.basename(dosya, '.json');
if (veri?.slug !== il) {
  duyuru('error', 'Yer fotoğrafı indirme', ['il dosyasının slug alanı dosya adıyla aynı olmalı']);
  process.exit(1);
}
await mkdir(path.join(dizin, 'ham'), { recursive: true });
const yerler = hedefYerler(veri, kategoriler);
const osmIdleri = ilOsmIdleri({ oneriler: yerler });
let konumlar = new Map();
try {
  konumlar = await osmKonumlariOku(osmIdleri);
} catch {
  // OSM düşerse yerler yalnız adla aranır (Google konumu kullanılmaz).
  duyuru('warning', 'Yer fotoğrafı · OSM', ['OSM konumları okunamadı; yerler yalnız adla aranıyor']);
}
let bulunan;
try {
  bulunan = await adaylariBul(yerler, { il: veri.il, konumlar });
} catch (e) {
  duyuru('error', 'Yer fotoğrafı arama', [`Commons araması düştü (${e.message.slice(0, 120)})`]);
  process.exit(1);
}
let ovSayi = 0;
{
  const { adaylar: ov, hata: ovHata } = await openverseAdaylariBul(yerler, { il: veri.il });
  bulunan = bulunan.map((y) => {
    const ek = ov.get(y.sira) ?? [];
    ovSayi += ek.length;
    return { ...y, adaylar: havuzBirlestir(y.adaylar, ek, HAVUZ) };
  });
  if (ovHata) duyuru('warning', 'Yer fotoğrafı · Openverse', [`Openverse araması yarıda kaldı: ${ovHata}; kalan yerler yalnız Commons'tan`]);
}
const FLICKR_HATA = 'adres izinli değil (yalnız live|farmN.staticflickr.com)';
const inen = new Set();
let sorun = 0;
for (const y of bulunan) {
  for (const a of y.adaylar) {
    try {
      // Hız sınırı (KK7): indirmeler de sıralı ve aralıklı.
      const ovMu = a.kaynak === 'openverse';
      await new Promise((r) => setTimeout(r, ovMu ? OPENVERSE_ARASI_MS : ISTEK_ARASI_MS));
      const govde = ovMu ? await kapakIndir(a.indir, { uygun: openverseIndirmeUygun, hata: FLICKR_HATA }) : await kapakIndir(a.indir);
      await writeFile(path.join(dizin, 'ham', `${dosyaAdi(yerFotoYolu(il, a.kaynak_url))}.bin`), govde);
      inen.add(adayAnahtari(a));
    } catch {
      sorun++;
    }
  }
}
await writeFile(path.join(dizin, 'yer-foto.json'), JSON.stringify(manifest(il, bulunan, inen)));
duyuru(sorun ? 'warning' : 'notice', `Yer fotoğrafı indirme · ${il}`, [
  `${yerler.length} yer (${kategoriler.join(', ')}) · ${konumlar.size} OSM konumu · ${ovSayi} Openverse adayı · ${inen.size} aday indirildi · ${sorun} indirilemedi`,
  ...bulunan.map((y) => `sıra ${y.sira}: ${y.adaylar.length} aday`),
]);
