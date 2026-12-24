// #193 (kanvas 19b · 19c): "Seyahatime al" — yeni seyahat akışın içinde ve "Yalnız mekanlar" seçimi. Saf hesaplar (ekrandan ve
// ağdan bağımsız; test edilir): yeni seyahatin günleri ve planı, tek işlem RPC'sinin gövdesi, mekan seçim listesi.
import { t } from '@/i18n';
import { dahiBaglaci, kisiYonelmeEkli, yalinBelirtmeEkli } from '@/lib/ek';
import { tarihEkle } from '@/lib/takvim';
import { pinKategorisi } from '@/lib/pinIkonu';
import type { GeziDetay, GeziDuragi, GeziGunu, Gun } from '@/lib/tipler';
import { sonAnahtar } from '@/schedule/sira';
import type { BacakSecimi } from '@/schedule/tempo';

import { aktarmaPlani, type AktarmaPlani } from './aktar';

/** KK2: "Kaç gün" sınırı. */
export const EN_AZ_GUN = 1;
export const EN_COK_GUN = 30;
export const gunSiniri = (n: number) => Math.min(EN_COK_GUN, Math.max(EN_AZ_GUN, Math.round(n)));

/** Seyahatte durak süresi sınırı (15–480 dk; #140: yuvarlanmaz). */
export const durakSuresi = (d: Pick<GeziDuragi, 'sure_dk'>) => Math.min(480, Math.max(15, Math.round(d.sure_dk)));

/** Yeni seyahatin (henüz yok) günleri: "yeni:1"…; tarihliyse başlangıçtan itibaren. */
export function yeniSeyahatGunleri(gunSayisi: number, baslangic: string | null): Gun[] {
  return Array.from({ length: gunSiniri(gunSayisi) }, (_, i) => ({
    id: `yeni:${i + 1}`,
    trip_id: '',
    index: i + 1,
    date: baslangic ? tarihEkle(baslangic, i) : null,
    start_time: null,
    end_time: null,
    order_manual: false,
    start_stay_id: null,
    end_stay_id: null,
  }));
}

/** Başlangıç + gün sayısı → seyahat tarihleri ("Tarih sonra" → ikisi de null). */
export function yeniSeyahatTarihleri(baslangic: string | null, gunSayisi: number): { start_date: string | null; end_date: string | null } {
  return baslangic ? { start_date: baslangic, end_date: tarihEkle(baslangic, gunSiniri(gunSayisi) - 1) } : { start_date: null, end_date: null };
}

export type YeniSeyahatOzeti = {
  /** Durağı gelen gün sayısı (gezinin günleri seyahatin günlerine sırayla). */
  gun: number;
  /** Günlere sırayla eklenecek durak. */
  durak: number;
  /** Seyahat gezi kadar uzun değilse fazla günlerin mekanları Listem'e (atanmamış). */
  listeye: number;
};

/** KK2–KK3: yeni seyahatin planı — gezinin günleri sırayla; seyahat kısaysa fazlası listeye, uzunsa son günler boş. */
export function yeniSeyahatPlani(gezi: Pick<GeziDetay, 'gezi_gunleri'>, gunSayisi: number, baslangic: string | null): { gunler: Gun[]; plan: AktarmaPlani; ozet: YeniSeyahatOzeti } {
  const gunler = yeniSeyahatGunleri(gunSayisi, baslangic);
  const plan = aktarmaPlani(gezi, gunler, { tur: 'tum' });
  return { gunler, plan, ozet: { gun: plan.atamalar.length, durak: plan.atamalar.reduce((n, a) => n + a.duraklar.length, 0), listeye: plan.listeyeKalan.length } };
}

/**
 * #205 Parça 1: `lat`/`lng` null = durağın konumu boşalmış (gece temizliği). Mekan ve durak yine kopyalanır; seyahatte #318/#329'daki
 * "konumu güncellenemeyen" mekan olur (listede, haritada yok; place_id ve damga kalır).
 */
export type YeniSeyahatMekani = { place_id: string; primary_type: string | null; lat: number | null; lng: number | null; google_fetched_at: string | null; dk: number };
export type YeniSeyahatDuragi = { gun: number; place_id: string; order_key: string; dk: number };

/**
 * `geziden_seyahat_ac` gövdesi: tekil mekanlar (Listem) + günlere sırayla duraklar (gün içinde sona eklenir gibi anahtar).
 * `kimlik`: durak → çözülmüş Google kimliği; çözülemeyen durak atlanır. Aynı mekan iki günde geçiyorsa ilk günde kalır.
 */
export function yeniSeyahatGovdesi(
  plan: AktarmaPlani,
  gunler: Gun[],
  kimlik: Map<string, string | null>,
): { mekanlar: YeniSeyahatMekani[]; duraklar: YeniSeyahatDuragi[]; /** #708: her güne sırayla giden gezi durakları (`gelisBacakModlari`). */ diziler: GeziDuragi[][] } {
  const mekanlar = new Map<string, YeniSeyahatMekani>();
  for (const d of plan.duraklar) {
    const pid = kimlik.get(d.id);
    if (pid && !mekanlar.has(pid)) mekanlar.set(pid, { place_id: pid, primary_type: d.kategori, lat: d.lat, lng: d.lng, google_fetched_at: d.google_fetched_at ?? null, dk: durakSuresi(d) });
  }
  const atanan = new Set<string>();
  const duraklar: YeniSeyahatDuragi[] = [];
  const diziler: GeziDuragi[][] = [];
  for (const a of plan.atamalar) {
    const gun = gunler.find((g) => g.id === a.gunId)?.index;
    if (!gun) continue;
    const anahtarlar: string[] = [];
    const dizi: GeziDuragi[] = [];
    for (const d of a.duraklar) {
      const pid = kimlik.get(d.id);
      if (!pid || atanan.has(pid) || !mekanlar.has(pid)) continue;
      atanan.add(pid);
      const order_key = sonAnahtar(anahtarlar);
      anahtarlar.push(order_key);
      duraklar.push({ gun, place_id: pid, order_key, dk: durakSuresi(d) });
      dizi.push(d);
    }
    diziler.push(dizi);
  }
  return { mekanlar: [...mekanlar.values()], duraklar, diziler };
}

/**
 * KK2 bilgi satırı: "**Eskişehir'de üç gün** adıyla yeni seyahat açılır, 3 günün 14 durağı aynı sırayla gelir. Otel ve davet sonra."
 * #1095 KK1 (kanvas 19d): davet gidecek kişi varsa son cümle "**Deniz**’e davet gider." olur; kimse yoksa eski cümle kalır.
 */
export function yeniSeyahatBilgisi(ad: string, ozet: YeniSeyahatOzeti, mekanSecimi?: number, davetliler: readonly string[] = []): string {
  if (mekanSecimi !== undefined) return t('gezi.yeniBilgiMekan', { ad, n: mekanSecimi });
  const ana = ozet.durak > 0 ? t('gezi.yeniBilgi', { ad, gun: ozet.gun, durak: ozet.durak }) : t('gezi.yeniBilgiBos', { ad });
  const adlar = davetliAdlari(davetliler, 'yonelme');
  const son = adlar ? t('gezi.yeniBilgiDavet', { adlar }) : t('gezi.yeniBilgiSonra');
  return `${ana}${ozet.listeye > 0 ? ` ${t('gezi.yeniBilgiListe', { n: ozet.listeye })}` : ''} ${son}`;
}

/**
 * #1095: kalın adlar, ek sonuncunun ardında (kanvas 19d · 19e): "**Deniz**’e", "**Deniz** ve **Ece**’yi", "**A**, **B** ve **C**’yi".
 * Ek adın son kelimesine göre; karar verilemezse (harfle bitmeyen ad) ek yok. Kimse yoksa boş. Kişi adı tamlama kuralına
 * girmez (#1377 KK2, #890): "Ayşe Karaoğlu’na", "Ayşe Karaoğlu’yu".
 */
export function davetliAdlari(adlar: readonly string[], ek: 'yonelme' | 'belirtme'): string {
  const temiz = adlar.map((a) => a.trim()).filter(Boolean);
  if (temiz.length === 0) return '';
  const sonAd = temiz[temiz.length - 1];
  const sonKelime = sonAd.split(/\s+/).pop()!;
  const ekli = ek === 'yonelme' ? kisiYonelmeEkli(sonKelime) : yalinBelirtmeEkli(sonKelime);
  const sonek = ekli ? ekli.slice(sonKelime.length).replace("'", '’') : '';
  const kalin = temiz.map((a) => `**${a}**`);
  const liste = kalin.length === 1 ? kalin[0] : `${kalin.slice(0, -1).join(', ')} ${t('davet.gonderildi.ve')} ${kalin[kalin.length - 1]}`;
  return `${liste}${sonek}`;
}

/**
 * #1095 KK2 (kanvas 19e): mevcut seyahat seçiliyken tek satır — "**Deniz**’i de çağırmak için Yeni seyahat’i seç." Kimse yoksa null.
 * #1112 KK3: "Yeni seyahat’i seç." dokunulabilir; `on` düz (kalın adlı) kısım, `eylem` görünen bağlantı, `etiket` ekran okuyucu adı.
 */
export function mevcutSeyahatDavetNotu(adlar: readonly string[]): { on: string; eylem: string; etiket: string } | null {
  const liste = davetliAdlari(adlar, 'belirtme');
  if (!liste) return null;
  return {
    on: t('gezi.mevcutDavetNotu', { adlar: liste, de: dahiBaglaci(liste.replace(/\*\*/g, '')) }),
    eylem: t('gezi.mevcutDavetNotuEylem'),
    etiket: t('gezi.mevcutDavetNotuEtiket'),
  };
}

// ---------------------------------------------------------------- KK8: "Yalnız mekanlar" seçim listesi

export type MekanSatiri = {
  durak: GeziDuragi;
  /** Seyahatin listesinde zaten var → kutucuk yerine "Listende", seçilemez. */
  listede: boolean;
  yemek: boolean;
};
export type MekanGrubu = { gun: GeziGunu; satirlar: MekanSatiri[] };

/** Gezinin günlerine göre gruplu mekanlar; aynı mekan iki günde geçiyorsa yalnız ilk gününde. */
export function mekanGruplari(gezi: Pick<GeziDetay, 'gezi_gunleri'>, kimlik: (d: GeziDuragi) => string | null, listede: Set<string>): MekanGrubu[] {
  const gorulen = new Set<string>();
  return gezi.gezi_gunleri
    .map((gun) => ({
      gun,
      satirlar: gun.gezi_duraklari.flatMap((durak): MekanSatiri[] => {
        const pid = kimlik(durak);
        const k = pid ?? durak.place_id ?? durak.id;
        if (gorulen.has(k)) return [];
        gorulen.add(k);
        return [{ durak, listede: !!pid && listede.has(pid), yemek: pinKategorisi(durak.kategori) === 'yemek' }];
      }),
    }))
    .filter((g) => g.satirlar.length > 0);
}

/** Seçilebilen satırlar (listede olmayanlar). */
export const secilebilirler = (gruplar: MekanGrubu[]) => gruplar.flatMap((g) => g.satirlar.filter((s) => !s.listede));

/** KK8 varsayılanı: yemek durakları hariç hepsi seçili (listede olanlar seçilemez). */
export function varsayilanMekanSecimi(gruplar: MekanGrubu[]): Set<string> {
  return new Set(secilebilirler(gruplar).filter((s) => !s.yemek).map((s) => s.durak.id));
}

/** Grubun "Hepsini seç / Hepsini kaldır" hali: seçilebilenlerin hepsi seçiliyse kaldır. */
export function grupHepsiSecili(grup: MekanGrubu, secili: Set<string>): boolean {
  const s = grup.satirlar.filter((x) => !x.listede);
  return s.length > 0 && s.every((x) => secili.has(x.durak.id));
}

/** Seçilenler → aktarım planı (yalnız listeye, güne atanmaz). */
export function mekanSecimPlani(gruplar: MekanGrubu[], secili: Set<string>): AktarmaPlani {
  const duraklar = secilebilirler(gruplar)
    .filter((s) => secili.has(s.durak.id))
    .map((s) => s.durak);
  return { duraklar, atamalar: [], listeyeKalan: duraklar };
}

/** #708: seyahatin `bacak_modlari` satırı (anahtarlar place_id; `features/program/sorgular`). */
export type GelisBacakModu = { from_key: string; to_key: string; mod: BacakSecimi };

/**
 * #708 KK1 · KK3: hazır gezideki `gelis` seyahatin bacak seçimine başlangıç olarak. `diziler`: seyahatin her gününe bu aktarımda
 * sırayla (art arda) eklenen gezi durakları. Bacak yalnız iki durak gezide de aynı günde art arda ise yazılır (arada atlanan durak
 * varsa `gelis` o bacağı anlatmaz); günün ilk durağının `gelis`'i yok sayılır (önceki durak yok; otelden ilk durağa bacak
 * kullanıcınındır). `gelis` boşsa satır yok → bugünkü 40 dk kuralı. Aynı çift bir kez.
 */
export function gelisBacakModlari(gezi: Pick<GeziDetay, 'gezi_gunleri'>, diziler: GeziDuragi[][], kimlik: Map<string, string | null>): GelisBacakModu[] {
  const onceki = new Map<string, string>();
  for (const g of gezi.gezi_gunleri) {
    const sirali = [...g.gezi_duraklari].sort((a, b) => a.sira - b.sira);
    for (let i = 1; i < sirali.length; i++) onceki.set(sirali[i].id, sirali[i - 1].id);
  }
  const sonuc = new Map<string, GelisBacakModu>();
  for (const dizi of diziler)
    for (let i = 1; i < dizi.length; i++) {
      const o = dizi[i - 1];
      const d = dizi[i];
      if (!d.gelis || onceki.get(d.id) !== o.id) continue;
      const from = kimlik.get(o.id);
      const to = kimlik.get(d.id);
      if (!from || !to || from === to) continue;
      const cift = `${from}>${to}`;
      if (!sonuc.has(cift)) sonuc.set(cift, { from_key: from, to_key: to, mod: d.gelis === 'arac' ? 'araba' : 'yurume' });
    }
  return [...sonuc.values()];
}
