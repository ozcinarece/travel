// #141 Listem (kanvas 13 · 13b) — saf hesaplar: gruplar (atanmamış + günler), oy sayıları, gün programları ve "Güne ekle"
// için gün seçenekleri (önerilen gün). Mesafe koordinattan, süre önbellekteki yürüyüşten ya da kuş uçuşu tahmininden; istek yok.
import { mesafeM } from '@/components/harita/geo';
import type { Konum } from '@/components/harita/tipler';
import { gunEklemeIndeksi } from '@/features/gunler/eklemeYeri';
import type { GunUcNoktalari } from '@/features/konaklama/plan';
import { AKSAM_ESIGI_DK } from '@/features/plan/planListesi';
import { saatKisa } from '@/features/program/useProgram';
import { haftaGunu } from '@/lib/takvim';
import { konumu } from '@/lib/konum';
import type { Durak, Gun, Mekan, Oy, Seyahat } from '@/lib/tipler';
import { googleGunu, type Periyot } from '@/schedule/acilis';
import { programHesapla, type Program, type ProgramDuragi, type YuruyusKaynagi } from '@/schedule/program';
import { dengeliGun, planliDk, type OneriGunu } from '@/schedule/tempo';

export type ListemSiralama = 'plan' | 'oy';

export type ListemSatiri = {
  mekan: Mekan;
  durak: Durak | null;
  oy: number;
  benimOyum: boolean;
};

export type ListemGunu = { gun: Gun; satirlar: ListemSatiri[] };

export type ListemGruplari = {
  atanmamis: ListemSatiri[];
  gunler: ListemGunu[];
  sayi: { tumu: number; gunlerde: number; atanmamis: number };
};

/** KK2–3: atanmamışlar (eklenme sırası) ve günler (gün içi sıra); "En çok oy" seçiliyse her grup oya göre (eşitlikte asıl sıra). */
export function listemGruplari(p: { mekanlar: Mekan[]; duraklar: Durak[]; gunler: Gun[]; oylar: Oy[]; benId: string | null; siralama: ListemSiralama }): ListemGruplari {
  const oySayisi = new Map<string, number>();
  const benim = new Set<string>();
  for (const o of p.oylar) {
    oySayisi.set(o.mekan, (oySayisi.get(o.mekan) ?? 0) + 1);
    if (o.kullanici === p.benId) benim.add(o.mekan);
  }
  const durakIle = new Map(p.duraklar.map((d) => [d.place_ref, d]));
  const satir = (m: Mekan): ListemSatiri => ({ mekan: m, durak: durakIle.get(m.id) ?? null, oy: oySayisi.get(m.id) ?? 0, benimOyum: benim.has(m.id) });
  const oyaGore = (a: ListemSatiri, b: ListemSatiri) => b.oy - a.oy;
  const sirala = (liste: ListemSatiri[]) => (p.siralama === 'oy' ? [...liste].sort(oyaGore) : liste);

  const atanmamis = sirala(
    p.mekanlar
      .filter((m) => !durakIle.has(m.id))
      .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0))
      .map(satir),
  );
  const mekanIle = new Map(p.mekanlar.map((m) => [m.id, m]));
  const gunler = [...p.gunler]
    .sort((a, b) => a.index - b.index)
    .map((g) => ({
      gun: g,
      satirlar: sirala(
        p.duraklar
          .filter((d) => d.day_id === g.id)
          .sort((a, b) => (a.order_key < b.order_key ? -1 : a.order_key > b.order_key ? 1 : 0))
          .map((d) => mekanIle.get(d.place_ref))
          .filter((m): m is Mekan => !!m)
          .map(satir),
      ),
    }));
  const gunlerde = gunler.reduce((t, g) => t + g.satirlar.length, 0);
  return { atanmamis, gunler, sayi: { tumu: atanmamis.length + gunlerde, gunlerde, atanmamis: atanmamis.length } };
}

type GunHesabi = {
  seyahat: Pick<Seyahat, 'day_start'>;
  mekanIle: Map<string, Mekan>;
  gunUclari: Map<string, GunUcNoktalari>;
  yuruyus: YuruyusKaynagi;
  saatler?: Record<string, { periyotlar?: Periyot[] | null }>;
};

const programDuragi = (m: Pick<Mekan, 'place_id' | 'lat' | 'lng'>, id: string, dakika: number): ProgramDuragi => ({
  id,
  key: m.place_id,
  konum: konumu(m),
  dakika,
  tamamlandiDk: null,
  skipped: false,
});

function gunProgrami(g: Gun, duraklar: ProgramDuragi[], h: GunHesabi): Program {
  const u = h.gunUclari.get(g.id);
  return programHesapla({
    baslangic: saatKisa(g.start_time, saatKisa(h.seyahat.day_start, '09:00')),
    duraklar,
    otel: u?.baslangic ? { lat: u.baslangic.lat, lng: u.baslangic.lng } : null,
    bitisOtel: u?.bitis ? { lat: u.bitis.lat, lng: u.bitis.lng } : null,
    otelKey: u?.baslangic?.key,
    bitisKey: u?.bitis?.key,
    yuruyus: h.yuruyus,
    simdiDk: null,
    acilis: h.saatler ? (k) => h.saatler?.[k]?.periyotlar : undefined,
    haftaGunu: g.date ? googleGunu(haftaGunu(g.date)) : null,
  });
}

const siraIle = (a: Durak, b: Durak) => (a.order_key < b.order_key ? -1 : a.order_key > b.order_key ? 1 : 0);

function gunDuraklari(g: Gun, duraklar: Durak[], mekanIle: Map<string, Mekan>): ProgramDuragi[] {
  return duraklar
    .filter((d) => d.day_id === g.id)
    .sort(siraIle)
    .map((d) => {
      const m = mekanIle.get(d.place_ref);
      return m ? { ...programDuragi(m, d.id, d.minutes), skipped: d.skipped } : null;
    })
    .filter((x): x is ProgramDuragi => !!x);
}

/** Satırlardaki saatler (varış) için her günün planı — Program'la aynı hesap (önbellekteki yürüyüş, açılış boşluğu). */
export function gunProgramlari(p: GunHesabi & { gunler: Gun[]; duraklar: Durak[] }): Map<string, Program> {
  return new Map(p.gunler.map((g) => [g.id, gunProgrami(g, gunDuraklari(g, p.duraklar, p.mekanIle), p)]));
}

/** "Yakınında" sayılan mesafe (Planı kur bölge eşiğiyle aynı). */
export const YAKIN_M = 1500;

export type GunSecenegi = {
  gun: Gun;
  durakSayisi: number;
  /** En yakın durağa kuş uçuşu (m); boş günde null. */
  enYakinM: number | null;
  /** YAKIN_M içindeki durak sayısı. */
  yakindaki: number;
  /** Bugünkü bitiş ve eklenince bitiş (dakika); boş günde bitiş null. */
  bitisDk: number | null;
  yeniBitisDk: number;
  onerilen: boolean;
  /** Son gün (dönüş) — boş günde "dönüş günü". */
  sonGun: boolean;
};

/**
 * KK5: "Hangi güne ekleyelim?" — her gün için yakınlık ve bitiş saatinin nasıl değişeceği. #903 KK2: önerilen gün
 * `dengeliGun` (yakınlık + doluluk + boş gün); önerilen en üstte.
 */
export function gunSecenekleri(p: GunHesabi & { mekan: Mekan; gunler: Gun[]; duraklar: Durak[]; /** #579 KK3 · #1339 KK1: bugünün gün sırası (`kacinciGun`); o güne ekleme sona. */ bugunIndex?: number | null }): GunSecenegi[] {
  // #318: koordinatı boşalmış mekanda yakınlık yok (mesafe Infinity); gün seçenekleri yine listelenir.
  const konum = konumu(p.mekan);
  const yeni = programDuragi(p.mekan, `yeni:${p.mekan.id}`, p.mekan.default_minutes);
  const sirali = [...p.gunler].sort((a, b) => a.index - b.index);
  const sonIndex = sirali.length ? sirali[sirali.length - 1].index : 0;
  // #1267 KK2: günün doluluğu Plan gün kartıyla aynı hesaptan (günün programı: otel bacakları, açılış boşluğu dahil).
  const sureler = new Map<string, number>();
  const secenekler = sirali.map((g): GunSecenegi => {
    const duraklar = gunDuraklari(g, p.duraklar.filter((d) => d.place_ref !== p.mekan.id), p.mekanIle);
    const aktif = duraklar.filter((d) => !d.skipped);
    const mesafeler = konum ? aktif.flatMap((d) => (d.konum ? [mesafeM(konum, d.konum)] : [])) : [];
    // #1322: "biter X → Y" önizlemesi yazımla aynı yerden (`gunEklemeIndeksi`: en ucuz ekleme, varılan / tamamlanan durakların
    // önüne girilmez, seçilen gün bugünse sona). Dönen indeks günün bütün durakları içinde; mekanı olmayan durak programda yok.
    const gununDuraklari = p.duraklar.filter((d) => d.day_id === g.id && d.place_ref !== p.mekan.id);
    const indeks = gunEklemeIndeksi({ gunDuraklari: gununDuraklari, mekanIle: p.mekanIle, yeni: p.mekan, uclar: p.gunUclari.get(g.id), yuruyus: p.yuruyus, bugun: p.bugunIndex != null && g.index === p.bugunIndex });
    const onceki = new Set([...gununDuraklari].sort(siraIle).slice(0, indeks ?? gununDuraklari.length).map((d) => d.id));
    const yer = duraklar.filter((d) => onceki.has(d.id)).length;
    const eklenmis = [...duraklar.slice(0, yer), yeni, ...duraklar.slice(yer)];
    const simdiki = aktif.length ? gunProgrami(g, duraklar, p) : null;
    if (simdiki) sureler.set(g.id, simdiki.bitisDk - simdiki.baslangicDk);
    return {
      gun: g,
      durakSayisi: aktif.length,
      enYakinM: mesafeler.length ? Math.min(...mesafeler) : null,
      yakindaki: mesafeler.filter((m) => m <= YAKIN_M).length,
      bitisDk: simdiki ? simdiki.bitisDk : null,
      yeniBitisDk: gunProgrami(g, eklenmis, p).bitisDk,
      onerilen: false,
      sonGun: g.index === sonIndex && sirali.length > 1,
    };
  });
  // #903 KK2: dengeli öneri (yakınlık + doluluk + boş gün; `dengeliGun`; ~7 saati geçen gün önerilmez).
  const oneri = dengeliGun(
    konum,
    sirali.map((g): OneriGunu => {
      const duraklar = gunDuraklari(g, p.duraklar.filter((d) => d.place_ref !== p.mekan.id), p.mekanIle).filter((d) => !d.skipped);
      return { id: g.id, index: g.index, duraklar: duraklar.flatMap((d) => (d.konum ? [d.konum] : [])), durakSayisi: duraklar.length, planliDk: sureler.get(g.id) ?? planliDk(duraklar) };
    }),
  );
  const aday = secenekler.find((x) => x.gun.id === oneri);
  if (aday) aday.onerilen = true;
  // Önerilen en üstte, diğerleri gün sırasıyla.
  return [...secenekler.filter((x) => x.onerilen), ...secenekler.filter((x) => !x.onerilen)];
}

/**
 * #534 KK8 (`Plan_v7p_HangiGune`): "Hangi güne?" sırası. Bağlamdaki gün en üstte (#532 KK4); bağlam yoksa bugün (gezi modunda).
 * Kalan günler gün sırasıyla, geçmiş günler (bugünden önce) en altta ve `gecti`. #903 KK2: "ÖNERİLEN" rozeti (eski "EN YAKIN")
 * gunSecenekleri'nin dengeli önerisinde (boş gün de olabilir; geçmiş günde değil); bağlam ya da bugün olsa da yerinde kalır.
 */
export function hangiGuneSirasi(
  secenekler: GunSecenegi[],
  { baglamGunId, bugunIndex }: { baglamGunId?: string | null; bugunIndex: number | null },
): { secenek: GunSecenegi; gecti: boolean; onerilen: boolean }[] {
  const gunSirali = [...secenekler].sort((a, b) => a.gun.index - b.gun.index);
  const ust = (baglamGunId ? gunSirali.find((x) => x.gun.id === baglamGunId) : undefined) ?? (bugunIndex !== null ? gunSirali.find((x) => x.gun.index === bugunIndex) : undefined);
  const gecti = (x: GunSecenegi) => bugunIndex !== null && x.gun.index < bugunIndex && x !== ust;
  const sira = [...(ust ? [ust] : []), ...gunSirali.filter((x) => x !== ust && !gecti(x)), ...gunSirali.filter(gecti)];
  return sira.map((x) => ({ secenek: x, gecti: gecti(x), onerilen: x.onerilen && !gecti(x) }));
}

/** #562 KK1: seyahatin saatiyle (`trips.tz`) bu dakikadan sonra "akşam boş" eki gösterilmez; akşam geçmiştir. */
export const AKSAM_BITIS_DK = 21 * 60;

/** #553 KK3: "Hangi güne?"de bugünün alt satırı için canlı programdan gezilen durak sayısı ve akşamın boş olup olmadığı
 * (son atlanmamış durak 17:00'den önce bitiyor; #532'deki "Akşam için yakında" ile aynı eşik). #562 KK1: `simdiDk`
 * (seyahat saat diliminde, `useGunProgrami`) 21:00 ya da sonrasıysa akşam boş sayılmaz. */
export function bugunDurumu(canli: Pick<Program, 'satirlar'>, simdiDk: number | null = null): { gezilen: number; aksamBos: boolean } {
  const etkin = canli.satirlar.filter((x) => x.durum !== 'atlandi');
  const son = etkin[etkin.length - 1];
  const aksamGecti = simdiDk !== null && simdiDk >= AKSAM_BITIS_DK;
  return { gezilen: etkin.filter((x) => x.durum === 'gecildi').length, aksamBos: !aksamGecti && (!son || son.ayrilisDk < AKSAM_ESIGI_DK) };
}
