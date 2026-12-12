// #1454 (kanvas `RafV9_UzunKelime`): dar raf kartının başlığı kelime ortasından bölünmez.
// - Bütün kelimeler 126 pt'ye 16 pt'de sığıyorsa bugünkü gibi 16 pt (KK3).
// - Bir kelime sığmıyorsa yazı bir kez 14 pt'ye iner; satır yüksekliği oranı (19/16) korunur (KK2).
// - 14 pt'de de sığmayan kelime varsa başlık ondan önceki kelime sınırında "…" ile biter (KK2).
// Ölçü fontun harf genişlik tablosundan; iOS, Android ve web'de aynı sonuç (KK1).
import { ekstraGenislik } from './figtreeEkstraGenislik';

/** 150 pt kart − 2 × 12 pt iç boşluk. */
export const RAF_BASLIK_ALANI = 126;
export const RAF_BASLIK_BOYUT = 16;
export const RAF_BASLIK_KUCUK = 14;
const SATIR_ORANI = 19 / 16;
const UC_NOKTA = '…';

export type RafBasligiDuzeni = { metin: string; boyut: number; satirYuksekligi: number };

function duzen(metin: string, boyut: number): RafBasligiDuzeni {
  return { metin, boyut, satirYuksekligi: boyut * SATIR_ORANI };
}

const sigar = (kelime: string, boyut: number) => ekstraGenislik(kelime, boyut) <= RAF_BASLIK_ALANI;

export function rafBasligiDuzeni(baslik: string): RafBasligiDuzeni {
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
