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

export type RafBasligiDuzeni = { metin: string; boyut: number; satirYuksekligi: number };

function duzen(metin: string, boyut: number): RafBasligiDuzeni {
  // Kanvas: 16/19, 14/17 (oran tam piksele yuvarlanır).
  return { metin, boyut, satirYuksekligi: Math.round(boyut * SATIR_ORANI) };
}

export function rafBasligiDuzeni(baslik: string, fontScale = 1): RafBasligiDuzeni {
  const olcek = Math.min(fontScale, rafBasligiYaziCarpani(baslik));
  const sigar = (kelime: string, boyut: number) => ekstraGenislik(kelime, boyut * olcek) <= RAF_BASLIK_ALANI;
  const kelimeler = baslik.trim().split(/\s+/).filter(Boolean);
  if (kelimeler.every((k) => sigar(k, RAF_BASLIK_BOYUT))) return duzen(baslik, RAF_BASLIK_BOYUT);
  const boyut = RAF_BASLIK_KUCUK;
  if (kelimeler.every((k) => sigar(k, boyut))) return duzen(baslik, boyut);

  // İlk sığmayan kelimeden önce kes; "…" son kelimeye yapışık, o da satıra sığmalı.
  const ilkSigmayan = kelimeler.findIndex((k) => !sigar(k, boyut));
  const kalan = kelimeler.slice(0, ilkSigmayan);
  while (kalan.length > 0 && !sigar(kalan[kalan.length - 1] + UC_NOKTA, boyut)) kalan.pop();
  if (kalan.length > 0) return duzen(kalan.join(' ') + UC_NOKTA, boyut);

  // İlk kelime tek başına sığmıyor: kelime sınırı yok, sığan harflerde "…".
  const harfler = Array.from(kelimeler[0]);
  while (harfler.length > 1 && !sigar(harfler.join('') + UC_NOKTA, boyut)) harfler.pop();
  return duzen(harfler.join('') + UC_NOKTA, boyut);
}
