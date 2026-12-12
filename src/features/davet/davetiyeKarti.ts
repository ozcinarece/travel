// #667 KK2: linki açan kişide (/r/{token}, web ve uygulama) "Planın hazır" davetiye kartının verisi, `davet_ozeti`nden.
// KK1'deki kartla aynı hesaplar: çubuklar (`ozetCubuklari`: uygulamanın yazdığı kart sayıları, yoksa süre toplamı yedeği),
// "tarih · N gün", "{ilk ad} seni {şehir}'e çağırıyor" ve boş günler. Kapak şehrin editör kapağı (Commons ya da kendi
// fotoğrafımız); Google verisi yok. Davet eden seyahatin sahibi (özetteki ad ve fotoğraf; #137'den beri sayfada görünüyor).
import type { DavetiyeKartiProps } from '@/components/plan/DavetiyeKarti';
import { kapakVeAtif } from '@/features/icerik/kapakAtfi';
import { yuzRengiV13 } from '@/features/plan/yuzRengi';
import { ilkAd } from '@/features/paylasim/baslik';
import { bosGunMetni, cagiriyorMetni, hazirTarihSatiri, ozetCubuklari } from '@/features/plan/planHazir';
import type { DavetOzeti } from '@/lib/tipler';

import { davetSeyahatAdi } from './katilim';

export function davetiyeKartiModeli(o: DavetOzeti): DavetiyeKartiProps {
  const cubuklar = ozetCubuklari(o.gunler, o.kart);
  // #1449 KK1: paylaşımdaki gibi (#530) yalnız ilk ad: "Ayşe seni Urla'ya çağırıyor" (Davet_v1_AnaSayfa, Sos_v6_Paylas).
  const ad = ilkAd(o.inviter_name);
  return {
    kapak: kapakVeAtif([{ kapak_url: o.kapak_url ?? null, kapak_atif: o.kapak_atif }]),
    kapakKimlik: o.trip_id,
    ad: davetSeyahatAdi(o),
    tarih: hazirTarihSatiri(o, o.day_count),
    cubuklar,
    // Sahip, üye listesinde ilk sırada: genel bakıştaki yüzüyle aynı renk.
    davetEden: ad ? { ad, url: o.inviter_photo ?? null, ...yuzRengiV13(0), metin: cagiriyorMetni(ad, o.city_label) } : null,
    bosMetni: bosGunMetni(cubuklar),
  };
}

