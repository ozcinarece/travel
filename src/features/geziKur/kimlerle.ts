// #574 KK6 · KK-ek1 (kanvas `Kur_v11_Cekmece` "Kimlerle?"): son gezilen arkadaşlar (en çok 3) seçilebilir yuvarlaklar; girişte
// verilen kişi (`arkadas`, Profil v12) seçili gelir ve yuvarlaklarda yer alır. "Geziyi oluştur"dan sonra seçilenlere #573'ün
// uygulama içi daveti (`useDavetGonder`) gider. Çekmece ve sihirbaz aynı kancayı kullanır. Google'a istek yok.
import { useMemo, useState } from 'react';

import { useArkadaslarim, type Arkadas } from '@/features/arkadaslar/sorgular';

export type KimlerleKisi = { id: string; ad: string; foto: string | null };

/** Kanvas: en çok 3 yuvarlak. */
export const KIMLERLE_EN_COK = 3;

/** Girişteki kişiler: `arkadas` parametresi (virgülle birden çok; Profil v12 tek kişi verir). */
export function giristekiler(arkadas: string | null | undefined): string[] {
  return (arkadas ?? '').split(',').map((x) => x.trim()).filter(Boolean);
}

/**
 * Yuvarlaklar: `arkadaslarim()` sırası (en son birlikte gezilen önde), en çok 3. Girişteki kişiler listedeyse önce gelir
 * (kalan yerler sırayla dolar). Birlikte gezilenlerden olmayan girişteki kişi eklenmez (sunucu da davet yazmaz).
 * Misafir (anonim) hesaplar hiç gösterilmez: `davet_gonder` onlara davet yazmaz ve biri tutmazsa hiçbirini yazmaz (PR #612).
 */
export function kimlerleKisileri(arkadaslar: readonly Arkadas[] | undefined, giristeki: readonly string[]): KimlerleKisi[] {
  const liste = (arkadaslar ?? []).filter((a) => !a.misafir).map((a) => ({ id: a.user_id, ad: a.ad, foto: a.foto }));
  const one = giristeki.map((id) => liste.find((k) => k.id === id)).filter((k): k is KimlerleKisi => !!k);
  const ilk3 = liste.slice(0, KIMLERLE_EN_COK);
  // Girişteki kişi zaten ilk 3'teyse sıra bozulmaz.
  if (one.every((k) => ilk3.some((x) => x.id === k.id))) return ilk3;
  const kalan = liste.filter((k) => !one.some((x) => x.id === k.id));
  return [...one, ...kalan].slice(0, KIMLERLE_EN_COK);
}

/**
 * #687 KK7: davet gidecek kişiler. Görünen ve seçili yuvarlaklar, sonra yuvarlağa sığmayan girişteki kişiler ("Bu ekiple yine
 * git" 3'ten kalabalık ekiple gelebilir; kanvas en çok 3 yuvarlak gösterir, ama ekibin hepsi seçili kalır ve davet alır).
 * Girişteki kişi de birlikte gezilenlerden (misafir olmayan) olmalı.
 */
export function kimlerleSecilenler(arkadaslar: readonly Arkadas[] | undefined, kisiler: readonly KimlerleKisi[], giristeki: readonly string[], secili: ReadonlySet<string>): KimlerleKisi[] {
  const gorunen = kisiler.filter((k) => secili.has(k.id));
  const liste = (arkadaslar ?? []).filter((a) => !a.misafir);
  const gizli = giristeki
    .filter((id) => secili.has(id) && !kisiler.some((k) => k.id === id))
    .map((id) => liste.find((a) => a.user_id === id))
    .filter((a): a is Arkadas => !!a)
    .map((a) => ({ id: a.user_id, ad: a.ad, foto: a.foto }));
  return [...gorunen, ...gizli];
}

/**
 * #687 öz-inceleme 2: seçili kişilerin kimlikleri. `arkadaslarim()` henüz gelmediyse (kişiler bilinmiyor) girişteki seçili
 * kimlikler olduğu gibi döner; "Kendi rotanı kur"a erken dokunulsa da ekip düşmez (sihirbaz listeyi kendisi süzer).
 */
export function kimlerleSecilenIdleri(arkadaslar: readonly Arkadas[] | undefined, secilenler: readonly KimlerleKisi[], giristeki: readonly string[], secili: ReadonlySet<string>): string[] {
  if (arkadaslar === undefined) return giristeki.filter((id) => secili.has(id));
  return secilenler.map((k) => k.id);
}

/** Çekmece ve sihirbazın ortak seçimi: girişteki kişiler seçili başlar; dokunuş seçer / kaldırır. */
export function useKimlerle(arkadas: string | null | undefined) {
  const arkadaslar = useArkadaslarim();
  const ilk = useMemo(() => giristekiler(arkadas), [arkadas]);
  const kisiler = useMemo(() => kimlerleKisileri(arkadaslar.data, ilk), [arkadaslar.data, ilk]);
  const [secili, setSecili] = useState<ReadonlySet<string>>(() => new Set(ilk));
  const degistir = (id: string) =>
    setSecili((x) => {
      const y = new Set(x);
      if (y.has(id)) y.delete(id);
      else y.add(id);
      return y;
    });
  /** Seçili kişiler (davet bunlara gider): görünen yuvarlaklar ve yuvarlağa sığmayan girişteki ekip. */
  const secilenler = kimlerleSecilenler(arkadaslar.data, kisiler, ilk, secili);
  const secilenIdleri = kimlerleSecilenIdleri(arkadaslar.data, secilenler, ilk, secili);
  return { kisiler, secili, degistir, secilenler, secilenIdleri, sifirla: (a: string | null | undefined) => setSecili(new Set(giristekiler(a))) };
}

export type Kimlerle = ReturnType<typeof useKimlerle>;
