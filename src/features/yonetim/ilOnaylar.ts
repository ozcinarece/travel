// #1574 B2b (kanvas UX önerileri r57 `BO_v54_Onaylar`, not `nBO54`): BO › İl çalışma alanı › Onaylar — saf kurallar. İlin
// bekleyen her kararı tek listede, dört grupta: yeni yerler, fotoğraflar, tanıtım alanları, ilgi alanları. Sayılar sekme
// rozetinde, başlıkta ve süzgeç çiplerinde aynı kaynaktan (`onaySayilari`). Veri B1'den (#1578), fotoğraf #1318'den.
import type { KapakOnerisi } from './kapakOneri';
import type { IlYeri } from './ilCalisma';

export const ONAY_GRUPLARI = ['yer', 'foto', 'tanitim', 'ilgi'] as const;
export type OnayGrubu = (typeof ONAY_GRUPLARI)[number];

/** `il_tanitim` alanları, Tanıtım panosundaki sırayla (B1 `il_tanitim_alanlari()`). */
export const TANITIM_ALANLARI = ['tema', 'ideal_sure', 'bolge', 'havalimani', 'iyi_aylar', 'mevsim_notu', 'one_cikan'] as const;
export type TanitimAlani = (typeof TANITIM_ALANLARI)[number];

export type TanitimSatiri = {
  alan: TanitimAlani;
  taslak: unknown;
  onayli: unknown;
  kaynaklar: string[];
};
export type IlgiAlani = {
  id: string;
  sira: number;
  ad: string;
  aciklama: string | null;
  acik: boolean;
  durum: 'bekliyor' | 'onayli';
  yer_sayisi: number;
};
export type FotoBekleyen = {
  oneri_id: string;
  ad: string;
  adaylar: KapakOnerisi[];
};

/** jsonb karşılaştırması: anahtar sırasından bağımsız. */
export function ayniDeger(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((x, i) => ayniDeger(x, bb[i]));
  }
  const ak = Object.keys(a as object);
  const bk = Object.keys(b as object);
  return ak.length === bk.length && ak.every((k) => ayniDeger((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** B1 kuralı: onay bekleyen alan = taslak dolu ve onaylıdan farklı. Tanıtım sırasıyla. */
export function bekleyenTanitim(satirlar: readonly TanitimSatiri[]): TanitimSatiri[] {
  return satirlar
    .filter((t) => t.taslak !== null && t.taslak !== undefined && !ayniDeger(t.taslak, t.onayli))
    .sort((a, b) => TANITIM_ALANLARI.indexOf(a.alan) - TANITIM_ALANLARI.indexOf(b.alan));
}

/** Araştırmadan gelen, açık ve henüz onaylanmamış ilgi alanı. Reddedilen `acik = false` olur, listeden düşer. */
export function bekleyenIlgi(alanlar: readonly IlgiAlani[]): IlgiAlani[] {
  return alanlar.filter((a) => a.durum === 'bekliyor' && a.acik).sort((a, b) => a.sira - b.sira);
}

/** Karar bekleyen yeni yerler (araştırmadan), listedeki sırayla. */
export function yeniYerler(yerler: readonly IlYeri[]): IlYeri[] {
  return yerler.filter((y) => y.durum === 'yeni');
}

/**
 * Fotoğraf kararı bekleyen yerler: bekleyen adayı olan, fotoğrafı onaylanmamış ve elenmemiş yer. Elenen yer kullanılmadığı
 * için fotoğraf kararı da beklemez (adayları Yerler panelinden görülür). Listedeki sırayla.
 */
export function fotoBekleyenler(yerler: readonly IlYeri[], bekleyen: readonly FotoBekleyen[]): FotoBekleyen[] {
  const yerMap = new Map(yerler.map((y) => [y.id, y] as const));
  return bekleyen.filter((b) => {
    const y = yerMap.get(b.oneri_id);
    return !!y && !y.foto_url && y.durum !== 'elendi' && b.adaylar.length > 0;
  });
}

export type OnaySayilari = Record<OnayGrubu, number> & {
  hepsi: number;
  fotoYer: number;
};

/** Kanvas sayımı: fotoğrafta aday başına (26 aday · 10 yer), diğerlerinde kayıt başına; hepsi toplam. */
export function onaySayilari(g: { yer: readonly unknown[]; foto: readonly FotoBekleyen[]; tanitim: readonly unknown[]; ilgi: readonly unknown[] }): OnaySayilari {
  const foto = g.foto.reduce((t, b) => t + b.adaylar.length, 0);
  const s = {
    yer: g.yer.length,
    foto,
    tanitim: g.tanitim.length,
    ilgi: g.ilgi.length,
  };
  return {
    ...s,
    hepsi: s.yer + s.foto + s.tanitim + s.ilgi,
    fotoYer: g.foto.length,
  };
}

/** Kanvas: ilk üç yeni yer, altında "n tane daha ›". */
export const YENI_YER_ILK = 3;
/** Satırda en çok üç aday küçük resmi (kanvas); fazlası Yerler panelinde. */
export const FOTO_SATIR_ADAY = 3;

const AY_SAYISI = 12;
export const MEVSIMLER = ['ilkbahar', 'sonbahar', 'kis'] as const;

/**
 * Onaylar satırında değer metni. `ay(i)` 0–11 ay adı, `mevsim(m)` mevsim adı, `yerAdi(id)` öne çıkan yerin adı (bilinmeyen
 * kimlik düşer), `gun(n)` "3 gün". Biçimi bozuk değer (DB denetimi dışında kalmaz ama) boş metin döner.
 */
export function tanitimMetni(
  alan: TanitimAlani,
  d: unknown,
  y: {
    ay: (i: number) => string;
    mevsim: (m: (typeof MEVSIMLER)[number]) => string;
    yerAdi: (id: string) => string | null;
    gun: (n: number) => string;
  },
): string {
  if (alan === 'tema') return Array.isArray(d) ? d.filter((x) => typeof x === 'string').join(' · ') : '';
  if (alan === 'ideal_sure') {
    if (!d || typeof d !== 'object' || typeof (d as { gun?: unknown }).gun !== 'number') return '';
    const { gun, not } = d as { gun: number; not?: string };
    return not?.trim() ? `${y.gun(gun)} · ${not.trim()}` : y.gun(gun);
  }
  if (alan === 'iyi_aylar') {
    if (!Array.isArray(d) || d.length !== AY_SAYISI) return '';
    return MEVSIMLER.map((m) => {
      const aylar = d.flatMap((v, i) => (v === m ? [y.ay(i)] : []));
      return aylar.length ? `${y.mevsim(m)}: ${aylar.join(', ')}` : null;
    })
      .filter(Boolean)
      .join(' · ');
  }
  if (alan === 'one_cikan') {
    return Array.isArray(d)
      ? d
          .map((id) => (typeof id === 'string' ? y.yerAdi(id) : null))
          .filter(Boolean)
          .join(' · ')
      : '';
  }
  return typeof d === 'string' ? d : '';
}

/** Onaylar'da "Düzenle" ile metin olarak düzenlenen alanlar. İyi aylar ve öne çıkan yerler seçimle düzenlenir (Tanıtım sekmesi). */
export const DUZENLENIR: readonly TanitimAlani[] = ['tema', 'ideal_sure', 'bolge', 'havalimani', 'mevsim_notu'];

const METIN_SINIRI: Partial<Record<TanitimAlani, number>> = {
  bolge: 120,
  havalimani: 160,
  mevsim_notu: 200,
};

/** Düzenleme kutusunun ilk metni: tema virgülle, ideal süre gün ve not ayrı kutuda. */
export function duzenlemeMetni(alan: TanitimAlani, d: unknown): { metin: string; gun?: string } {
  if (alan === 'tema') return { metin: Array.isArray(d) ? d.join(', ') : '' };
  if (alan === 'ideal_sure') {
    const v = (d ?? {}) as { gun?: number; not?: string };
    return {
      metin: v.not ?? '',
      gun: typeof v.gun === 'number' ? String(v.gun) : '',
    };
  }
  return { metin: typeof d === 'string' ? d : '' };
}

/**
 * Düzenlenen metni veritabanı biçimine çevirir; B1'in `il_tanitim_degeri_gecerli` denetimiyle aynı sınırlar. Geçersizse
 * `null` (Onayla kapalı kalır, istek gitmez).
 */
export function duzenlemeDegeri(alan: TanitimAlani, metin: string, gun?: string): unknown {
  if (alan === 'tema') {
    const t = metin
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    return t.length >= 1 && t.length <= 6 && t.every((x) => x.length <= 40) ? t : null;
  }
  if (alan === 'ideal_sure') {
    const g = (gun ?? '').trim();
    if (!/^[0-9]{1,2}$/.test(g)) return null;
    const n = Number(g);
    const not = metin.trim();
    if (n < 1 || n > 14 || not.length > 120) return null;
    return not ? { gun: n, not } : { gun: n };
  }
  const sinir = METIN_SINIRI[alan];
  if (!sinir) return null;
  const m = metin.trim();
  return m.length >= 1 && m.length <= sinir ? m : null;
}

/** "Her yerde ilk adayı onayla": önizlemesi görülmüş ilk adaylar. Görülmeyen (yüklenmemiş, hatalı) yer atlanır (#882 kuralı). */
export function topluOnayAdaylari(satirlar: readonly FotoBekleyen[], gorundu: (a: KapakOnerisi) => boolean): { yer: FotoBekleyen; aday: KapakOnerisi }[] {
  return satirlar.flatMap((b) => (b.adaylar[0] && gorundu(b.adaylar[0]) ? [{ yer: b, aday: b.adaylar[0] }] : []));
}
