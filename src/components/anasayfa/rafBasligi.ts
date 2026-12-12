// #1454 (kanvas `RafV9_UzunKelime`): dar raf kartının başlığı kelime ortasından bölünmez.
// - Bütün kelimeler 126 pt'ye 16 pt'de sığıyorsa bugünkü gibi 16 pt (KK3).
// - Bir kelime sığmıyorsa yazı bir kez 14 pt'ye iner; satır yüksekliği oranı (19/16) korunur (KK2).
// - 14 pt'de de sığmayan kelime varsa başlık ondan önceki kelime sınırında "…" ile biter (KK2).
// Ölçü fontun harf genişlik tablosundan; iOS, Android ve web'de aynı sonuç (KK1). Sistem yazı büyütmesi (`fontScale`)
// ölçüye girer ama başlığın kendi sınırında (`rafBasligiYaziCarpani`) durur; başlık `Text`'i de aynı sınırla büyür (#1465).
import { ekstraGenislik } from '@/lib/figtreeEkstraGenislik';

/** 150 pt kart − 2 × 12 pt iç boşluk. */
export const RAF_BASLIK_ALANI = 126;
export const RAF_BASLIK_BOYUT = 16;
export const RAF_BASLIK_KUCUK = 14;
const SATIR_ORANI = 19 / 16;
const UC_NOKTA = '…';
/** #1487: "…"dan önce kesilen metnin sonundan atılan noktalama (ve önündeki boşluk). */
const KESIM_SONU_NOKTALAMA = /[\s:,;—–]+$/u;
/**
 * #1465: başlığın en çok büyüdüğü sistem yazı çarpanı, en geniş durumda. Başlık başına sınır `rafBasligiYaziCarpani`'dır:
 * en uzun kelime 14 pt'de satıra sığdığı sürece büyür. İçerik koruması testi `icerik/geziler`deki bütün gezi başlıklarını
 * (`gezi.baslik`; gün başlıkları raf kartında görünmez) 1,0 ve 1,2'de tarar.
 */
export const RAF_BASLIK_EN_BUYUK_CARPAN = 1.2;

/**
 * KK1: 1,2 ile başlığın en uzun kelimesinin 14 pt'de tek satıra sığdığı en büyük çarpanın küçüğü (0,01'e aşağı yuvarlanır,
 * sınırda da sığar). Kelime 1,0'da bile sığmıyorsa 1: büyümez, başlık bugünkü gibi kelime sınırında "…" ile biter.
 */
export function rafBasligiYaziCarpani(baslik: string): number {
  const enGenis = Math.max(0, ...baslik.trim().split(/\s+/).filter(Boolean).map((k) => ekstraGenislik(k, RAF_BASLIK_KUCUK)));
  if (enGenis === 0) return RAF_BASLIK_EN_BUYUK_CARPAN;
  const sigan = Math.floor((RAF_BASLIK_ALANI / enGenis) * 100) / 100;
  return Math.max(1, Math.min(RAF_BASLIK_EN_BUYUK_CARPAN, sigan));
}

/** #1473: kartın başlık `Text`'i en çok bu kadar satır çizer (`RafV9` `numberOfLines`). */
export const RAF_BASLIK_SATIR = 3;
const BOSLUK = ' ';

export type RafBasligiDuzeni = { metin: string; boyut: number; satirYuksekligi: number; satirSayisi: number };

/**
 * #1473: kelimeleri soldan sağa satıra dizer (kelime sığmazsa yeni satır; boşluk satır sonunda sayılmaz).
 * Tek başına satırdan geniş kelime de kendi satırını alır; onu kesme kuralı `rafBasligiDuzeni`'nde.
 */
export function rafBasligiSatirlari(metin: string, pt: number): string[] {
  const satirlar: string[] = [];
  for (const k of metin.trim().split(/\s+/).filter(Boolean)) {
    const son = satirlar.length - 1;
    if (son >= 0 && ekstraGenislik(satirlar[son] + BOSLUK + k, pt) <= RAF_BASLIK_ALANI) satirlar[son] += BOSLUK + k;
    else satirlar.push(k);
  }
  return satirlar;
}

function duzen(metin: string, boyut: number, pt: number): RafBasligiDuzeni {
  // Kanvas: 16/19, 14/17 (oran tam piksele yuvarlanır).
  return { metin, boyut, satirYuksekligi: Math.round(boyut * SATIR_ORANI), satirSayisi: rafBasligiSatirlari(metin, pt).length };
}

/**
 * #1454 · #1473 (kanvas `RafV9_UzunKelime`): her kelime satıra ve başlık 3 satıra sığıyorsa 16 pt; değilse bir kez 14 pt;
 * 14 pt'de de sığmazsa en çok kelimeyle, kelime sınırında "…" ile biter ("…" son kelimeye yapışık, o da satıra ve 3 satıra sığar).
 */
export function rafBasligiDuzeni(baslik: string, fontScale = 1): RafBasligiDuzeni {
  const olcek = Math.min(fontScale, rafBasligiYaziCarpani(baslik));
  const pt = (boyut: number) => boyut * olcek;
  const kelimeler = baslik.trim().split(/\s+/).filter(Boolean);
  const sigar = (k: readonly string[], boyut: number) =>
    k.every((w) => ekstraGenislik(w, pt(boyut)) <= RAF_BASLIK_ALANI) && rafBasligiSatirlari(k.join(BOSLUK), pt(boyut)).length <= RAF_BASLIK_SATIR;

  if (sigar(kelimeler, RAF_BASLIK_BOYUT)) return duzen(baslik, RAF_BASLIK_BOYUT, pt(RAF_BASLIK_BOYUT));
  const boyut = RAF_BASLIK_KUCUK;
  if (sigar(kelimeler, boyut)) return duzen(baslik, boyut, pt(boyut));

  // Kelime sınırında kes: sığan en uzun baş kısım + "…". #1487: "…"dan önce sondaki `: , ; — –` (ve önündeki boşluk)
  // atılır ("gün:…" değil "gün…"); ölçü atılmış hâliyle yapılır. Atınca bir şey kalmıyorsa o kesim denenmez.
  for (let n = kelimeler.length - 1; n > 0; n--) {
    const bas = kelimeler.slice(0, n).join(BOSLUK).replace(KESIM_SONU_NOKTALAMA, '');
    if (!bas) continue;
    const kesik = bas + UC_NOKTA;
    if (sigar(kesik.split(BOSLUK), boyut)) return duzen(kesik, boyut, pt(boyut));
  }

  // Kelime sınırında kesim yok: ilk kelime tek başına satırdan geniş ya da (#1487 KK3) tek başına sığıyor ama "…" ile
  // sığmıyor. İkinci durumda da harf yedeğine düşülür ("Çatalhöyük'te…"): gerçek başlıklarda yok, bilerek değiştirilmedi.
  const harfler = Array.from(kelimeler[0] ?? '');
  while (harfler.length > 1 && ekstraGenislik(harfler.join('') + UC_NOKTA, pt(boyut)) > RAF_BASLIK_ALANI) harfler.pop();
  return duzen(harfler.join('') + UC_NOKTA, boyut, pt(boyut));
}
