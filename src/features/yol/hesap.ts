// #737 Parça 2 (UX önerileri kanvası `Yol_v15_Karsilastir` · `Yol_v15_Taslak`, not `nYol15`): "Nasıl gidelim?" — saf hesaplar.
// Fiyatlar BO'da elle tutulur (`yol_ayarlari`, `yol_ciftleri`; v1'de dış fiyat servisi yok). Bilet fiyatları kişi başı ve TEK YÖN,
// köprü/otoyol otomobil tek yön; gidiş-dönüş ikiyle çarpar (KK4: tek yön seçilince tüm tutarlar yarıya iner). Araba: yakıt =
// mesafe × L/100 km × benzin (KK5); kişi başı aralık ±%10. Hiçbir kartta tek kesin fiyat ya da "en ucuz" etiketi yok (KK7).
import { paraMetni, sayiBicimi, sayiYonelme } from '@/features/harcama/hesap';
import type { YolAyarlari, YolCifti, YolTuru } from '@/features/yonetim/yolFiyat';
import { t } from '@/i18n';
import { AYLAR } from '@/lib/takvim';

export const YOL_SECENEKLERI = ['araba', 'tren', 'otobus', 'ucak'] as const;
export type YolSecenegi = (typeof YOL_SECENEKLERI)[number];
export type Yon = 'gidisDonus' | 'tekYon';

export const KISI_EN_AZ = 1;
export const KISI_EN_COK = 12;

/** KK2: stepper sınırı (1–12). */
export function kisiSiniri(n: number): number {
  return Math.min(KISI_EN_COK, Math.max(KISI_EN_AZ, Math.round(n) || KISI_EN_AZ));
}

// ---------------------------------------------------------------- şehir

/** Veritabanındaki `yol_sehir_anahtari` ile aynı: "İstanbul" → "istanbul", "Afyon Karahisar" → "afyon-karahisar". */
export function sehirAnahtari(ad: string | null | undefined): string | null {
  const kaynak = 'ÇĞİIÖŞÜÂÎÛçğıöşüâîû';
  const hedef = 'cgiiosuaiucgiosuaiu';
  let s = '';
  for (const h of ad ?? '') {
    const i = kaynak.indexOf(h);
    s += i >= 0 ? hedef[i] : h;
  }
  const temiz = s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return temiz || null;
}

/** Seyahat etiketinden şehir adı: "Eskişehir, Türkiye" → "Eskişehir". */
export function sehirAdi(etiket: string): string {
  return etiket.split(',')[0].trim();
}

export type Kalkis = { place_id: string; ad: string };

/** KK1: kalkış şehri seyahatin şehrinden farklı mı (aynı Google kimliği ya da aynı ad = aynı şehir). Kalkış bilinmiyorsa
 * giriş görünür (ekran ilk açılışta sorar). */
export function farkliSehir(kalkis: Kalkis | null, seyahat: { city_place_id?: string | null; city_label: string }): boolean {
  if (!kalkis) return true;
  if (seyahat.city_place_id && kalkis.place_id === seyahat.city_place_id) return false;
  return sehirAnahtari(kalkis.ad) !== sehirAnahtari(sehirAdi(seyahat.city_label));
}

/** Çift yönsüz: İstanbul–Eskişehir = Eskişehir–İstanbul. */
export function ciftBul<T extends Pick<YolCifti, 'ad_a' | 'ad_b'>>(ciftler: T[], a: string, b: string): T | null {
  const x = sehirAnahtari(a);
  const y = sehirAnahtari(b);
  if (!x || !y || x === y) return null;
  return ciftler.find((c) => {
    const ca = sehirAnahtari(c.ad_a);
    const cb = sehirAnahtari(c.ad_b);
    return (ca === x && cb === y) || (ca === y && cb === x);
  }) ?? null;
}

// ---------------------------------------------------------------- kartlar

export type Mesafe = { metre: number; saniye: number };

export type YolKarti = {
  tur: YolSecenegi;
  /** Kapıdan kapıya süre (dk); araba Routes süresi. */
  dakika: number;
  /** Kişi başı aralık (kuruş). */
  minKurus: number;
  maxKurus: number;
  /** Bilet kaydının alt satırı ("Söğütlüçeşme → Eskişehir, standart bilet"). */
  alt: string | null;
  /** Yalnız araba: seçili yöndeki yakıt ve köprü/otoyol toplamları (kuruş); köprü girilmemişse null. */
  yakitKurus?: number;
  kopruKurus?: number | null;
  toplamKurus?: number;
};

/** "~" ve aralık uçları 10 ₺'ye yuvarlanır (tahmin; kuruş gösterilmez). */
export function onluk(kurus: number): number {
  return Math.round(kurus / 1000) * 1000;
}

const yonCarpani = (yon: Yon) => (yon === 'gidisDonus' ? 2 : 1);

/** KK5: yakıt (kuruş, tek yön) = km × (L/100 km) / 100 × benzin (kuruş/L). */
export function yakitKurusu(metre: number, a: Pick<YolAyarlari, 'benzin_kurus' | 'tuketim_l_100km'>): number {
  return Math.round((metre / 1000) * (Number(a.tuketim_l_100km) / 100) * a.benzin_kurus);
}

export function arabaKarti(p: { ayarlar: YolAyarlari; cift: YolCifti | null; mesafe: Mesafe; kisi: number; yon: Yon }): YolKarti {
  const c = yonCarpani(p.yon);
  const yakit = yakitKurusu(p.mesafe.metre, p.ayarlar) * c;
  const kopru = p.cift?.kopru_otoyol_kurus != null ? p.cift.kopru_otoyol_kurus * c : null;
  const toplam = yakit + (kopru ?? 0);
  const kisiBasi = toplam / kisiSiniri(p.kisi);
  return {
    tur: 'araba',
    dakika: Math.max(1, Math.round(p.mesafe.saniye / 60)),
    minKurus: onluk(kisiBasi * 0.9),
    maxKurus: onluk(kisiBasi * 1.1),
    alt: null,
    yakitKurus: yakit,
    kopruKurus: kopru,
    toplamKurus: toplam,
  };
}

/** KK6: bilet kartı yalnız o çift için kayıt varsa. */
export function biletKarti(cift: YolCifti | null, tur: YolTuru, yon: Yon): YolKarti | null {
  if (!cift) return null;
  const min = cift[`${tur}_min_kurus`];
  const max = cift[`${tur}_max_kurus`];
  const dk = cift[`${tur}_dakika`];
  if (min == null || max == null || dk == null) return null;
  const c = yonCarpani(yon);
  return { tur, dakika: dk, minKurus: min * c, maxKurus: max * c, alt: cift[`${tur}_alt`] ?? null };
}

export type YolListesi = {
  kartlar: YolKarti[];
  /** KK6: uçak kaydı yoksa liste altında "{şehir}'e uçuş yok". */
  ucusYok: boolean;
  /** KK7: BO'daki en eski güncelleme (YYYY-MM-DD). */
  guncelleme: string;
};

/** Kartlar: araba (mesafe biliniyorsa), sonra tren, otobüs, uçak. */
export function yolListesi(p: { ayarlar: YolAyarlari; cift: YolCifti | null; mesafe: Mesafe | null; kisi: number; yon: Yon }): YolListesi {
  const kartlar: YolKarti[] = [];
  if (p.mesafe) kartlar.push(arabaKarti({ ...p, mesafe: p.mesafe }));
  for (const tur of ['tren', 'otobus', 'ucak'] as const) {
    const k = biletKarti(p.cift, tur, p.yon);
    if (k) kartlar.push(k);
  }
  const tarihler = [p.ayarlar.guncellendi, ...(p.cift ? [p.cift.guncellendi] : [])].sort();
  return { kartlar, ucusYok: !kartlar.some((k) => k.tur === 'ucak'), guncelleme: tarihler[0] };
}

// ---------------------------------------------------------------- metinler

/** "900–1.100 ₺" */
export function aralikMetni(k: Pick<YolKarti, 'minKurus' | 'maxKurus'>): string {
  return k.minKurus === k.maxKurus ? paraMetni(k.maxKurus) : `${sayiBicimi(k.minKurus)}–${paraMetni(k.maxKurus)}`;
}

/** "~2.200 ₺" */
export function yaklasik(kurus: number): string {
  return `~${paraMetni(onluk(kurus))}`;
}

/** Kart süre satırı: "3 sa 40 dk", "3 sa 25 dk · istasyon yolları dahil". */
export function sureSatiri(k: Pick<YolKarti, 'tur' | 'dakika'>): string {
  const sa = Math.floor(k.dakika / 60);
  const dk = k.dakika % 60;
  const sure = sa ? (dk ? t('yol.sure.saDk', { sa, dk }) : t('yol.sure.sa', { sa })) : t('yol.sure.dk', { dk });
  return k.tur === 'araba' ? sure : `${sure} · ${t(`yol.dahil.${k.tur}`)}`;
}

/** KK5 araba alt satırı: "Yakıt ~2.200 ₺ · köprü ve otoyol ~1.800 ₺, 4'e bölünür" (girilmemişse "köprü ve otoyol hariç"). */
export function arabaAltSatiri(k: YolKarti, kisi: number): string {
  const n = sayiYonelme(kisiSiniri(kisi));
  const yakit = yaklasik(k.yakitKurus ?? 0);
  return k.kopruKurus != null ? t('yol.arabaAlt', { yakit, kopru: yaklasik(k.kopruKurus), n }) : t('yol.arabaAltKopruHaric', { yakit, n });
}

/** "25 Kasım" */
export function guncellemeMetni(gun: string): string {
  const [, a, g] = gun.split('-').map(Number);
  return a && g ? `${g} ${AYLAR[a - 1]}` : gun;
}

// ---------------------------------------------------------------- oylar (KK8–KK11)

export type YolOyu = { user_id: string; secenek: YolSecenegi; updated_at: string };

export type OyOzeti = {
  /** Kart başına oy verenler (yalnız şimdiki üyeler, oy sırasıyla). */
  verenler: Record<YolSecenegi, string[]>;
  /** En çok oyu tek başına alan görünür kart; oy yoksa ya da eşitlikte null. */
  lider: YolSecenegi | null;
  benimOyum: YolSecenegi | null;
  /** Oy vermeyen diğer üyeler (ben hariç; kendi durumum kartlardaki "Oy ver" düğmesinde). */
  vermeyenler: string[];
};

export function oyOzeti(oylar: YolOyu[], uyeIdleri: string[], benId: string | null, gorunen: YolSecenegi[]): OyOzeti {
  const uye = new Set(uyeIdleri);
  const gecerli = oylar.filter((o) => uye.has(o.user_id)).sort((a, b) => (a.updated_at < b.updated_at ? -1 : a.updated_at > b.updated_at ? 1 : 0));
  const verenler = { araba: [], tren: [], otobus: [], ucak: [] } as Record<YolSecenegi, string[]>;
  for (const o of gecerli) verenler[o.secenek]?.push(o.user_id);
  const enCok = Math.max(0, ...gorunen.map((g) => verenler[g].length));
  const enCoklar = gorunen.filter((g) => verenler[g].length === enCok);
  const oyVeren = new Set(gecerli.map((o) => o.user_id));
  return {
    verenler,
    lider: enCok > 0 && enCoklar.length === 1 ? enCoklar[0] : null,
    benimOyum: gecerli.find((o) => o.user_id === benId)?.secenek ?? null,
    vermeyenler: uyeIdleri.filter((id) => id !== benId && !oyVeren.has(id)),
  };
}

// ---------------------------------------------------------------- sohbet kartı (#780)

export type SohbetYolSatiri = { tur: YolSecenegi; verenler: string[]; oran: number; lider: boolean };
/** `tumu`: #797 KK2, oy alan bütün seçenekler (ekranda gizli 4. dahil), `satirlar` ile aynı sırada; ekran okuyucu bunu okur. */
export type SohbetYolOzeti = { satirlar: SohbetYolSatiri[]; tumu: SohbetYolSatiri[]; oyVeren: number; uye: number };

/**
 * #780 KK2–KK4 (UX önerileri kanvası `Yol_v15_SohbetKarti`): sohbetteki "Nasıl gidelim?" kartı. Yalnız şimdiki üyelerin oyları;
 * oy alan seçenekler oy sayısına göre (eşitlikte seçenek sırası), en çok 3 satır. Dolgu oranı = seçeneğin oyu / toplam oy. Lider
 * yalnız tek başına en çok oyu alan seçenek (eşitlikte yok).
 */
export function sohbetYolOzeti(oylar: YolOyu[], uyeIdleri: string[]): SohbetYolOzeti {
  const oz = oyOzeti(oylar, uyeIdleri, null, [...YOL_SECENEKLERI]);
  const toplam = YOL_SECENEKLERI.reduce((n, tur) => n + oz.verenler[tur].length, 0);
  const tumu = YOL_SECENEKLERI.filter((tur) => oz.verenler[tur].length > 0)
    .map((tur) => ({ tur, verenler: oz.verenler[tur], oran: oz.verenler[tur].length / toplam, lider: oz.lider === tur }))
    .sort((a, b) => b.verenler.length - a.verenler.length);
  return { satirlar: tumu.slice(0, 3), tumu, oyVeren: toplam, uye: uyeIdleri.length };
}

/** KK9: "Deniz henüz oy vermedi", "Deniz ve Ayşe henüz oy vermedi", "3 kişi henüz oy vermedi"; herkes verdiyse null. */
export function vermeyenlerMetni(adlar: string[]): string | null {
  if (adlar.length === 0) return null;
  if (adlar.length === 1) return t('yol.vermedi1', { ad: adlar[0] });
  if (adlar.length === 2) return t('yol.vermedi2', { a: adlar[0], b: adlar[1] });
  return t('yol.vermediN', { n: adlar.length });
}

/** KK9 · KK11: önde giden kart — tek lider varsa o; oy yoksa ya da eşitlikte seçili kart (görünmüyorsa ilk kart). */
export function ondeki(lider: YolSecenegi | null, secili: YolSecenegi | null, gorunen: YolSecenegi[]): YolSecenegi | null {
  if (lider) return lider;
  if (secili && gorunen.includes(secili)) return secili;
  return gorunen[0] ?? null;
}

/** KK11: "Arabayla devam et", "Trenle devam et" … */
export function dugmeMetni(tur: YolSecenegi): string {
  return t(`yol.devam.${tur}`);
}

/** KK11: araba dışı seçenekte sohbete yazılan cümle ("Trenle gidiyoruz"). */
export function gidiyoruzMetni(tur: Exclude<YolSecenegi, 'araba'>): string {
  return t(`yol.gidiyoruz.${tur}`);
}

// ---------------------------------------------------------------- taslak (KK12–KK13)

/** KK12: taslağın toplamı ve arabadakilere düşen kişi başı (10 ₺'ye yuvarlı; kişi başı toplam/kişi). */
export function taslakHesabi(araba: Pick<YolKarti, 'toplamKurus'>, arabadaki: number): { toplamKurus: number; kisiBasiKurus: number } {
  const toplam = onluk(araba.toplamKurus ?? 0);
  return { toplamKurus: toplam, kisiBasiKurus: onluk(toplam / Math.max(1, arabadaki)) };
}

/**
 * #790 KK1–KK2: taslak sayfası stepper'daki sayıyla açılır. Stepper üye sayısından küçük ya da eşitse ilk N üye seçili gelir:
 * önce arabaya oy verenler (oy sırasıyla), sonra katılma sırası (`herkes` sırası). Stepper üye sayısından büyükse herkes seçili.
 * #801 KK+1: taslağı açan kişi (`acan`, üyeyse) her zaman seçili gelir: kalan N − 1 yer önce oy verenlerle, sonra katılma
 * sırasıyla dolar (oy veren açan kişi zaten listede ilk sıralardadır).
 */
export function taslakVarsayilanSecili(herkes: string[], arabaVerenler: string[], kisi: number, acan?: string | null): string[] {
  const n = kisiSiniri(kisi);
  if (n >= herkes.length) return herkes;
  const verenler = arabaVerenler.filter((id, i) => herkes.includes(id) && arabaVerenler.indexOf(id) === i);
  const sira = [...verenler, ...herkes.filter((id) => !verenler.includes(id))];
  const ben = acan && herkes.includes(acan) ? acan : null;
  const secilen = new Set(ben ? [ben, ...sira.filter((id) => id !== ben)].slice(0, n) : sira.slice(0, n));
  return herkes.filter((id) => secilen.has(id));
}

/** KK13: varsayılan sürücü — arabaya oy verenlerden (oy sırasıyla) arabada olan ilki; yoksa arabadakilerden ilki. */
export function varsayilanSurucu(arabaVerenler: string[], arabadakiler: string[]): string | null {
  return arabaVerenler.find((id) => arabadakiler.includes(id)) ?? arabadakiler[0] ?? null;
}
