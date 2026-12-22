// #1614 Bavul v55 (UX önerileri kanvası r58 `Bavul_v55_*`, not `nBavul55`): bavul ekranının ve "+ Eşya ekle" sayfasının saf
// hesapları. Tablo ve kod adları (`canta_*`) değişmedi; yalnız kullanıcının gördüğü ad "Bavul".
import { t } from '@/i18n';
import { yalinBelirtmeEkli } from '@/lib/ek';
import { AYLAR, tarihAraligi } from '@/lib/takvim';

import { adAnahtari, adaGoreTekil, baslangicListesi, ETIKETLER, etiketKisaAdi, trBuyuk, type CantaMaddesi, type Esya } from './canta';

/** Bavul başlığının alt satırı: "Kazdağları Hafta Sonu · 12–14 Ara · kamp" (gezi adı, tarih aralığı, türler küçük harfle). */
export function bavulAltSatiri(geziAdi: string, seyahat: { start_date: string | null; end_date: string | null }, turler: readonly string[]): string {
  const tarih = seyahat.start_date && seyahat.end_date ? [tarihAraligi(seyahat.start_date, seyahat.end_date)] : [];
  const tur = ETIKETLER.filter((e) => turler.includes(e)).map((e) => etiketKisaAdi(e).toLocaleLowerCase('tr'));
  return [geziAdi, ...tarih, ...tur].join(t('canta.v28.ayrac'));
}

/** Gezinin başladığı ay (1–12); tarihsiz gezide null. */
export function geziAyi(seyahat: { start_date: string | null }): number | null {
  if (!seyahat.start_date) return null;
  const ay = Number(seyahat.start_date.slice(5, 7));
  return ay >= 1 && ay <= 12 ? ay : null;
}

/** KK4 mevsim: Aralık–Şubat arası başlayan gezide kış eşyaları da önerilir (`kis` etiketi). */
export function mevsimEtiketleri(ay: number | null): string[] {
  return ay === 12 || ay === 1 || ay === 2 ? ['kis'] : [];
}

export type Oneri = { ad: string; kategori: string; etiketler: string[] };

/**
 * KK4 "BU GEZİ İÇİN ÖNERİ": başlangıç eşyalarından gezinin türüne ya da mevsimine uyanlar (etiketi tür ∪ mevsimle kesişen). Profil
 * listesinde ya da bu gezide aynı adlı eşya olan öneri gelmez (listedeki zaten "Listenden" bölümünde).
 */
export function bavulOnerileri(turler: readonly string[], ay: number | null, esyalar: readonly { ad: string }[], mevcutAdlar: readonly string[]): Oneri[] {
  const uyan = new Set([...turler, ...mevsimEtiketleri(ay)]);
  const dolu = new Set([...esyalar.map((e) => adAnahtari(e.ad)), ...mevcutAdlar.map(adAnahtari)]);
  return baslangicListesi().filter((o) => o.etiketler.some((e) => uyan.has(e)) && !dolu.has(adAnahtari(o.ad)));
}

/** Öneri bölümünün başlığındaki neden: "KAMP, ARALIK" (türler kısa adla ve gezinin ayı); ikisi de yoksa null. */
export function oneriNedeni(turler: readonly string[], ay: number | null): string | null {
  const parcalar = [...ETIKETLER.filter((e) => turler.includes(e)).map(etiketKisaAdi), ...(ay ? [AYLAR[ay - 1]] : [])];
  return parcalar.length ? trBuyuk(parcalar.join(', ')) : null;
}

/** KK4 "LİSTENDEN · BU GEZİDE YOK": profil listesindeki, bu gezide aynı adla bulunmayan eşyalar (ada göre tekil). */
export function listedenAdaylar(esyalar: readonly Esya[], mevcutAdlar: readonly string[]): Esya[] {
  const dolu = new Set(mevcutAdlar.map(adAnahtari));
  return adaGoreTekil(esyalar.filter((e) => !dolu.has(adAnahtari(e.ad))));
}

/** Yazılan metne göre süzme (Türkçe küçük harf, boşluk farkı yok sayılır). */
export function adIceriyor(ad: string, sorgu: string): boolean {
  const s = adAnahtari(sorgu);
  return s === '' || adAnahtari(ad).includes(s);
}

/**
 * KK4 alttaki düğme: ne yapacağını söyler. Tek eşyada "Çadır’ı bavuluma ekle" (belirtme eki kurulamazsa "Çadır · bavuluma ekle"),
 * birden çokta "3 eşyayı bavuluma ekle"; seçim yoksa düz "Bavuluma ekle" (pasif). Ortak bölümünden açıldıysa "ortak listeye".
 */
export function ekleDugmesi(kip: 'benim' | 'ortak', adlar: readonly string[]): string {
  const o = kip === 'ortak' ? 'Ortak' : '';
  if (adlar.length === 0) return t(`bavul.ekle.dugme${o}Bos`);
  if (adlar.length > 1) return t(`bavul.ekle.dugme${o}Cok`, { n: adlar.length });
  const ad = adlar[0]!;
  // #890: eşya adı tamlama sezgisine girmez ("Spor ayakkabı’yı"); değişiklik Ürün kararıyla.
  const adi = yalinBelirtmeEkli(ad);
  return adi ? t(`bavul.ekle.dugme${o}Tek`, { adi: adi.replace("'", '’') }) : t(`bavul.ekle.dugme${o}TekEksiz`, { ad });
}

/** KK3 "8 / 12 bavulda": benim bavulumdaki kişisel eşyalar ve getirdiğim ortak eşyalar. */
export function bavulSayaci(maddeler: readonly CantaMaddesi[]): { n: number; m: number } {
  return { n: maddeler.filter((x) => x.cantada).length, m: maddeler.length };
}
