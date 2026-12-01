// #907 KK1: tek harita bileşeni. Sekiz ekranın hepsi haritayı bunun üzerinden çizer (Plan günü / genel bakış, Gezi sayfası,
// Yer ekle ve sihirbaz, hazır gezi, paylaşılan gezi + web, tam ekran `HaritaEkrani`). Pin, çizgi ve kamera kuralları
// çekirdekte (`pinler.ts`, `cizgiler.ts`, `kamera.ts`); ekran yalnız hangi katmanları açacağını ve kadrajı verir.
//
// v33 (#920) için: bileşen yerleşimden bağımsızdır (ölçüsünü kabından alır); tam ekran harita + alt sayfa düzeni çekirdeğe
// dokunmadan bunun üstüne kurulabilir (`altBosluk`: alt sayfanın görünen yüksekliği, `odak`/`sigdir`: kamera istekleri).
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Harita } from '@/components/harita/Harita';
import type { HaritaProps, HaritaSigdirma } from '@/components/harita/tipler';

import { kadrajImzasi } from './kamera';
import { pinTurunuSinirla } from './pinler';

export type HaritaCekirdegiProps = HaritaProps & {
  /**
   * Önizleme kadrajı (`kadraj()` ile): noktalar ya da paylar DEĞİŞİNCE yeniden sığdırılır, her çizimde değil. Kullanıcının
   * bastığı kamera istekleri (Konumum, bölge hapı) her seferinde yeni nesne olan `sigdir` ile verilir; ikisi birlikteyse `sigdir`.
   */
  kadraj?: HaritaSigdirma;
  /** Önizleme haritası: dokunuşa kapalı (sayfa kaydırması haritada takılmaz; dokunuşu kap yakalar). */
  statik?: boolean;
};

export function HaritaCekirdegi({ kadraj, statik, pinler, sigdir, seciliId, ...harita }: HaritaCekirdegiProps) {
  // KK4: en çok üç pin türü (ekranların katmanları zaten sınır içinde; sınır güvence).
  const sinirli = useMemo(() => (pinler ? pinTurunuSinirla(pinler, seciliId ?? null) : pinler), [pinler, seciliId]);
  const imza = kadrajImzasi(kadraj);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- kadraj içerik imzasıyla tazelenir (yeni nesne ≠ yeni kadraj).
  const sabitKadraj = useMemo(() => kadraj, [imza]);
  const icerik = <Harita {...harita} pinler={sinirli} seciliId={seciliId} sigdir={sigdir ?? sabitKadraj} />;
  if (!statik) return icerik;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {icerik}
    </View>
  );
}
