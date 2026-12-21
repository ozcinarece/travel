// #882 KK3–KK4: BO kapak önerileri — saf kurallar (sorgular `kapakOneriSorgulari`, görünüm `components/yonetim/OnerilenKapak`).
// Öneri dosyası özel `kapak-aday` kovasında; onaylanınca `icerik/kapak/oneri/<aynı yol>`a kopyalanır ve kapak olur.
import type { KapakAtfi } from '@/features/icerik/kapakAtfi';
import { icerikFotoUrl } from '@/lib/markdown';

import { ty } from './metin';

export type KapakHedefi = 'gezi' | 'sehir';

export type KapakOnerisi = {
  id: string;
  sira: number;
  yol: string;
  /** #1574 B2c: `openverse` yalnız yer fotoğrafı adaylarında (Flickr). */
  kaynak: 'commons' | 'pexels' | 'openverse';
  sayfa_url: string;
  lisans: string;
  yazar: string;
  atif: string;
  created_at: string;
};

/** "Kapak bekleyenler"in bir satırı: kapağı olmayan ya da önerisi bekleyen gezi / şehir. */
export type KapakBekleyen = {
  hedef: KapakHedefi;
  id: string;
  ad: string;
  yayin: boolean;
  kapak_url: string | null;
  oneriler: KapakOnerisi[];
};

export const ADAY_KOVA = 'kapak-aday';

/**
 * #1574 B2c (kanvas BO_v54_Yerler, BO_v54_Onaylar): adayın kaynak etiketi anahtarı (`ilCalisma.kaynak.<anahtar>`).
 * Openverse'ün Flickr fotoğrafı "Flickr", diğer Openverse fotoğrafı "Openverse"; Commons ve Pexels kendi adıyla. Saf; testli.
 */
export function kaynakEtiketi(o: Pick<KapakOnerisi, 'kaynak' | 'sayfa_url'>): 'commons' | 'pexels' | 'openverse' | 'flickr' {
  if (o.kaynak !== 'openverse') return o.kaynak;
  return /^https:\/\/www\.flickr\.com\/photos\//.test(o.sayfa_url) ? 'flickr' : 'openverse';
}

/** Onaylanan önerinin `icerik` kovasındaki yolu. DB (`kapak_onerisi_onayla`) kapak adresinin bu yoldan türediğini denetler. */
export function onayYolu(yol: string): string {
  return `kapak/oneri/${yol}`;
}

export function onayKapakUrl(yol: string): string {
  return icerikFotoUrl(onayYolu(yol));
}

/** BO atıf satırı (`KapakAtifSatiri`) için: kaynak sayfası lisansı da gösterir. */
export function oneriAtfi(o: KapakOnerisi): KapakAtfi {
  return { yazar: o.yazar, lisans: o.lisans, kaynak_url: o.sayfa_url };
}

/** Önce plandaki sıra, sonra ekleniş. */
export function oneriSirasi(oneriler: KapakOnerisi[]): KapakOnerisi[] {
  return [...oneriler].sort((a, b) => a.sira - b.sira || a.created_at.localeCompare(b.created_at));
}

/** "Başkasını göster": sıradaki öneri; sonda başa döner. */
export function sonrakiOneri(indeks: number, adet: number): number {
  return adet ? (indeks + 1) % adet : 0;
}

type Satir = { id: string; yayin: boolean; kapak_url: string | null; kapak_onerileri?: KapakOnerisi[] | null };

/**
 * KK4: kapağı olmayan ya da önerisi bekleyen bütün gezi ve şehirler. Önerisi olan önce (tek dokunuşla biter), sonra
 * önerisi olmayan kapaksızlar; her grupta şehirler, sonra geziler; kendi içinde ada göre.
 */
export function kapakBekleyenler(geziler: (Satir & { baslik: string })[], sehirler: (Satir & { ad: string })[]): KapakBekleyen[] {
  const satir = (hedef: KapakHedefi, s: Satir, ad: string): KapakBekleyen => ({
    hedef,
    id: s.id,
    ad,
    yayin: s.yayin,
    kapak_url: s.kapak_url,
    oneriler: oneriSirasi(s.kapak_onerileri ?? []),
  });
  const hepsi = [...sehirler.map((s) => satir('sehir', s, s.ad)), ...geziler.map((g) => satir('gezi', g, g.baslik))].filter(
    (b) => !b.kapak_url || b.oneriler.length > 0,
  );
  const grup = (b: KapakBekleyen) => (b.oneriler.length ? 0 : 2) + (b.hedef === 'sehir' ? 0 : 1);
  return hepsi.sort((a, b) => grup(a) - grup(b) || a.ad.localeCompare(b.ad, 'tr'));
}

/** Düzenleme sayfasının adresi (BO). */
export function duzenlemeYolu(b: Pick<KapakBekleyen, 'hedef' | 'id'>): string {
  return `/yonetim/${b.hedef === 'gezi' ? 'geziler' : 'sehirler'}?id=${b.id}&sekme=fotolar`;
}

/** #891 KK3: "Hiçbiri" onayı; tek öneride "Bu öneri reddedilsin mi?". */
export function hicbiriOnayMetni(n: number): string {
  return n === 1 ? ty('kapakOneri.hicbiriOnayTek') : ty('kapakOneri.hicbiriOnay', { n });
}

const BIRLER = ['', 'inin', 'sinin', 'ünün', 'ünün', 'inin', 'sının', 'sinin', 'inin', 'unun'];
const ONLAR = ['', 'unun', 'sinin', 'unun', 'ının', 'sinin', 'ının', 'inin', 'inin', 'ının'];

/**
 * #891 KK2: sayının tamlayan + iyelik eki, okunuşunun son kelimesine göre (5'inin, 2'sinin, 3'ünün, 10'unun, 40'ının,
 * 100'ünün). Negatif ya da kesirli değerde mutlak değerin tam kısmı.
 */
export function sayiIyelikEki(n: number): string {
  const s = Math.floor(Math.abs(n));
  if (s === 0) return "'ının";
  if (s % 10) return `'${BIRLER[s % 10]}`;
  if (s % 100) return `'${ONLAR[(s % 100) / 10]}`;
  if (s % 1000) return "'ünün"; // yüz
  if (s % 1e6) return "'inin"; // bin
  if (s % 1e9) return "'unun"; // milyon
  return "'ının"; // milyar
}

/** #891 KK2: toplu sayfa sayacı — "12 kapak bekliyor · 5'inin önerisi var" (önerisi olan yoksa yalnız ilk kısım). */
export function topluSayac(liste: Pick<KapakBekleyen, 'oneriler'>[]): string {
  const bekleyen = ty('kapakOneri.toplu.sayac', { n: liste.length });
  const onerili = liste.filter((b) => b.oneriler.length > 0).length;
  return onerili ? `${bekleyen} · ${ty('kapakOneri.toplu.sayacOnerili', { n: onerili, ek: sayiIyelikEki(onerili) })}` : bekleyen;
}
