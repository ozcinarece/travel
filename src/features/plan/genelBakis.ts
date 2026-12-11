// #667 Plan v13 (UX önerileri kanvası `Plan_v13_Genel` · `Plan_v13_Gun`): Plan sekmesinin genel bakışı ve gün detayının saf
// hesapları. Gün kartı "K durak · X / 8 sa" ve dolgu çubuğu (#1254: gün ekranının program hesabından), gün başlığı, gün detayının özet
// satırı ve bacak metni, harita pinleri / çizgileri ve gün lejantı. Google'a istek yok: konumlar DB'den, çizgiler kuş uçuşu
// (genel bakış) ya da önbellekteki rota (gün detayı, `programCizgileri`).
import { genelBakisCizgisi } from '@/components/harita/cekirdek/cizgiler';
import { gunDuragiPini } from '@/components/harita/cekirdek/pinler';
import type { HaritaCizgisi, HaritaPini, Konum } from '@/components/harita/tipler';
import { gunProgramiHesapla, type GunProgramiSecenegi } from '@/features/program/useProgram';
import { t } from '@/i18n';
import { konumu } from '@/lib/konum';
import { AYLAR, GUNLER_KISA, haftaGunu, parcala } from '@/lib/takvim';
import type { Durak, Gun, Mekan } from '@/lib/tipler';
import type { Program } from '@/schedule/program';
import { dakikaSaat, GUN_KAPASITE_SA, saatDakika } from '@/schedule/tempo';
import { gunRengi, planV13 } from '@/theme';

import { kmMetni } from './planListesi';

/** KK3: gün kartındaki dolgu çubuğunun ölçüsü — günün süresi / 8 saat (kanvas notu "dolgu = süre / 8 sa"). */
export { GUN_KAPASITE_SA };

export type GunKartiOzeti = {
  gunId: string;
  index: number;
  /** Atlanmamış durak sayısı. */
  durak: number;
  /** Günün süresi (ilk çıkıştan son durağın bitişine), yarım saate yuvarlı. */
  saat: number;
  /** 0–1: `saat / GUN_KAPASITE_SA` (8 saati aşan gün dolu). */
  oran: number;
  /** Günde hiç durak yok: kesik çerçeve + "Boş gün" + "Doldur". */
  bos: boolean;
  /** Durak var ama hepsi atlandı: kart dolu biçimde, alt satır "Hepsi atlandı" (gün detayındaki özetle aynı), çubuk boş. */
  hepsiAtlandi: boolean;
  /** #1254: süre gerçek yol gelmeden tahminle (bir bacak yedek tahminde) — alt satır "~" önekli ("3 durak · ~5 / 8 sa"). */
  tahmini?: boolean;
};

/** Kartın girdisi: durak sayısı ve süre. #1254: `sureDk` varsa süre odur (gece yarısını geçen gün "HH:MM"de başa sarar). */
export type KartGirdisi = { durakSayisi: number; baslangic: string; bitis: string; sureDk?: number; kestirim?: boolean };

/**
 * KK3: gün kartının sayıları. Durak sayısı atlanmamış duraklar (tempo hesabı; gün detayındaki numaralı satırlarla aynı). Süre
 * tempo hesabının başlangıç–bitiş aralığı (yürüyüş ve araç dahil; kanvasta 09:30–14:25 → "5 / 8 sa", çubuk %62). `toplamDurak`
 * atlananlar dahil günün bütün durakları: hiç yoksa boş gün; var ama hepsi atlandıysa "Hepsi atlandı" (boş gün değil).
 */
export function gunKartiOzeti(
  gun: Pick<Gun, 'id' | 'index'>,
  tempo: KartGirdisi | undefined,
  toplamDurak: number = tempo?.durakSayisi ?? 0,
): GunKartiOzeti {
  const durak = tempo?.durakSayisi ?? 0;
  const temel = { gunId: gun.id, index: gun.index };
  if (!tempo || durak === 0) return { ...temel, durak: 0, saat: 0, oran: 0, bos: toplamDurak === 0, hepsiAtlandi: toplamDurak > 0 };
  // #1267 KK4: süre dakika üzerinden; "HH:MM" farkı eksiye düşerse (gece yarısını aşan gün, 23:00 – 01:00) ertesi gün sayılır.
  const fark = saatDakika(tempo.bitis) - saatDakika(tempo.baslangic);
  const dk = Math.max(0, tempo.sureDk ?? (fark < 0 ? fark + 1440 : fark));
  const saat = Math.round(dk / 30) / 2;
  return { ...temel, durak, saat, oran: Math.min(1, saat / GUN_KAPASITE_SA), bos: false, hepsiAtlandi: false, ...(tempo.kestirim ? { tahmini: true } : {}) };
}

/**
 * #1254: gün kartının süresi gün ekranının üst satırıyla ("09:00 – 13:31") aynı hesaptan — günün programı (`programHesapla`:
 * aynı bacaklar, aynı yedek tahmin, açılışı bekleyen durakta aynı boşluk). Eskiden kart ayrı bir tempo hesabından geliyordu;
 * aynı gün Plan'da bir, gün ekranında başka saat gösterebiliyordu.
 */
export function programKartSuresi(p: Pick<Program, 'toplam' | 'baslangicDk' | 'bitisDk' | 'kestirimVar'>): Required<KartGirdisi> {
  // Süre dakika olarak taşınır: "HH:MM" 24:00'te başa sarar (gece yarısını geçen gün "0 / 8 sa" olurdu).
  return { durakSayisi: p.toplam, baslangic: dakikaSaat(p.baslangicDk), bitis: dakikaSaat(p.bitisDk), sureDk: p.bitisDk - p.baslangicDk, kestirim: p.kestirimVar };
}

export type KartSuresi = ReturnType<typeof programKartSuresi>;

/**
 * #1254: Plan sekmesinin gün kartları (`canli`, gün ekranının üst satırıyla aynı) ve "Planın hazır" çubukları (`plan`, tamamlanma
 * işaretleri olmadan) — her gün için gün ekranının kullandığı program hesabı (`gunProgramiHesapla`), aynı bacak kaynağı ve
 * aynı açılış saatleriyle.
 */
export function gunKartSureleri(
  p: Omit<GunProgramiSecenegi, 'gun' | 'uclar' | 'buradaId'> & { gunler: Gun[]; gunUclari: Map<string, GunProgramiSecenegi['uclar']> },
): { canli: Map<string, KartSuresi>; plan: Map<string, KartSuresi> } {
  const canli = new Map<string, KartSuresi>();
  const plan = new Map<string, KartSuresi>();
  for (const g of p.gunler) {
    const prog = gunProgramiHesapla({ ...p, gun: g, uclar: p.gunUclari.get(g.id) ?? { baslangic: null, bitis: null } });
    if (!prog) continue;
    canli.set(g.id, programKartSuresi(prog.canli));
    plan.set(g.id, programKartSuresi(prog.plan));
  }
  return { canli, plan };
}

/**
 * #1254: günün bitiş saati henüz hesaplanıyor mu — bacaklardan biri yedek tahminle (gerçek süre yok) ve gerçek süre şu an
 * isteniyor (yürüyüş matrisi ya da yol). O arada üst satır bitişi göstermez, "hesaplanıyor…" der (bacak hapıyla aynı hal, #140
 * KK2); süre gelince tek kez doğru saat çıkar. İstek yoksa (ya da alınamadıysa) tahmin gösterilir.
 */
export function gunBitisiHesaplaniyor(p: Pick<Program, 'kestirimVar'>, v: { matrisYukleniyor: boolean; rotaYukleniyor: boolean }): boolean {
  return p.kestirimVar && (v.matrisYukleniyor || v.rotaYukleniyor);
}

/**
 * #1254 (öz-inceleme 1): harita modunda sağ üstteki saat çipi ("09:45 – 13:00", #140 KK5). Üst şeritle aynı kural: bitiş
 * hesaplanırken "09:00 – hesaplanıyor…" (çipin kendi aralık biçimi, boşluklu tire).
 */
export function gunSaatCipi(p: Pick<Program, 'baslangicDk' | 'bitisDk'>, bitisBekleniyor: boolean): string {
  return `${dakikaSaat(p.baslangicDk)} – ${bitisBekleniyor ? t('program.liste.hesaplaniyor') : dakikaSaat(p.bitisDk)}`;
}

/**
 * #1142: gün kartının `toplamDurak`ı — günün durakları (atlananlar dahil), ama yalnız yeri hâlâ gezide olanlar. Yer geziden
 * çıkınca durağı veritabanında da silinir; durak önbelleği o an eski kalsa bile durağı kalmayan gün "Hepsi atlandı" değil
 * boş gün sayılır.
 */
export function gundekiDurakSayisi(duraklar: readonly Pick<Durak, 'day_id' | 'place_ref'>[], mekanlar: readonly Pick<Mekan, 'id'>[], gunId: string): number {
  return gundekiDuraklar(duraklar, mekanlar, gunId).length;
}

/**
 * #1159 KK2: günün durakları, gün kartının saydığı süzgeçle (`gundekiDurakSayisi`): yeri geziden çıkmış durak (önbellek henüz
 * eski) gün detayı listesinde de yok. Sıra korunur.
 */
export function gundekiDuraklar<T extends Pick<Durak, 'day_id' | 'place_ref'>>(duraklar: readonly T[], mekanlar: readonly Pick<Mekan, 'id'>[], gunId: string): T[] {
  const idler = new Set(mekanlar.map((m) => m.id));
  return duraklar.filter((d) => d.day_id === gunId && idler.has(d.place_ref));
}

/** "5" · "3,5" (Türkçe ondalık). */
export function saatSayisi(saat: number): string {
  return String(saat).replace('.', ',');
}

/** KK3: "4 durak · 5 / 8 sa"; #1254: süre tahminse "4 durak · ~5 / 8 sa" (bacak hapının tahmin işareti, kanvas `nDoluluk1038`). */
export function gunKartiAlt(o: Pick<GunKartiOzeti, 'durak' | 'saat' | 'tahmini'>): string {
  return t(o.tahmini ? 'planV13.kartAltTahmini' : 'planV13.kartAlt', { n: o.durak, saat: saatSayisi(o.saat), kapasite: GUN_KAPASITE_SA });
}

/** KK3 · KK4: "1. gün · Per 7 Ocak"; tarihsiz günde "1. gün". */
export function gunBasligiV13(g: Pick<Gun, 'index' | 'date'>): string {
  if (!g.date) return t('planV13.gunNo', { n: g.index });
  const { ay, gun } = parcala(g.date);
  return t('planV13.gunBaslik', { n: g.index, tarih: `${GUNLER_KISA[haftaGunu(g.date)]} ${gun} ${AYLAR[ay - 1]}` });
}

/**
 * KK4: gün detayının özet satırı — "4 durak · 09:30–14:25 · 5,2 km". Durak parçası `durakOzeti` ("Hepsi atlandı" dahil);
 * saat aralığı yalnız atlanmamış durak varsa; km gösterilen bacakların (otelden ilk durağa dahil) toplamı, bacak yoksa yok.
 */
export function gunDetayOzeti(p: { durak: string; aralik: string | null; metre: number }): string {
  return [p.durak, p.aralik, p.metre > 0 ? kmMetni(p.metre) : null].filter(Boolean).join(' · ');
}

/** KK4: bacak metni — yürüyüşte "12 dk · 900 m", araçta "18 dk · 3,2 km araçla"; kestirimde dakikanın önünde "~". */
export function bacakMetniV13(p: { dk: number; m: number; araba: boolean; kestirim: boolean }): string {
  const dk = `${p.kestirim ? '~' : ''}${p.dk}`;
  return t(p.araba ? 'planV13.bacakArac' : 'plan.bacak', { dk, mesafe: kmMetni(p.m) });
}

const sirayla = (a: Durak, b: Durak) => (a.order_key < b.order_key ? -1 : a.order_key > b.order_key ? 1 : 0);

export type GunLejanti = { gunId: string; index: number; renk: string; etiket: string };

/**
 * KK3: genel bakış haritası (kanvas `Plan_v13_Genel`, 230 pt). Her günün atlanmamış durakları gün renginde kare; #1373: içinde
 * günün sıra numarası (docs/05 §2 "Durak (seçili gün)"; Gezi sayfası üst haritasıyla aynı numara: günün atlanmamış durakları
 * arasındaki sıra, her gün 1'den başlar). İkiden çok noktalı günde aralarında kuş uçuşu çizgi rota tonunda (`rotaRenkleri`). Lejant yalnız haritada noktası olan
 * günler (boş gün lejantta yok). Koordinatı boşalmış mekan çizilmez (#318).
 */
export function genelHaritaVerisi(p: { gunler: Gun[]; duraklar: Durak[]; mekanlar: Mekan[] }): {
  pinler: HaritaPini[];
  cizgiler: HaritaCizgisi[];
  lejant: GunLejanti[];
  noktalar: Konum[];
} {
  const mekanIle = new Map(p.mekanlar.map((m) => [m.id, m]));
  const pinler: HaritaPini[] = [];
  const cizgiler: HaritaCizgisi[] = [];
  const lejant: GunLejanti[] = [];
  for (const g of [...p.gunler].sort((a, b) => a.index - b.index)) {
    const noktalar: Konum[] = [];
    p.duraklar
      .filter((x) => x.day_id === g.id && !x.skipped)
      .sort(sirayla)
      .forEach((d, i) => {
        const k = konumu(mekanIle.get(d.place_ref));
        if (!k) return;
        noktalar.push(k);
        pinler.push(gunDuragiPini({ id: `genel:${d.id}`, konum: k, gunNo: g.index, sira: i + 1 }));
      });
    if (noktalar.length === 0) continue;
    lejant.push({ gunId: g.id, index: g.index, renk: gunRengi(g.index), etiket: t('planV13.gunNo', { n: g.index }) });
    if (noktalar.length > 1) cizgiler.push(genelBakisCizgisi(`genel:${g.id}`, g.index, noktalar, 'genel'));
  }
  return { pinler, cizgiler, lejant, noktalar: pinler.map((x) => x.konum) };
}

/**
 * KK4: gün detayı haritası — seçili günün çizgilerinden (`programCizgileri`, önbellekteki rota ya da kuş uçuşu) otele giden /
 * otelden gelen bacaklar ve bacak hapları çıkar; kanvasta yalnız duraklar arası çizgi var.
 */
export function gunHaritasiCizgileri(cizgiler: HaritaCizgisi[]): HaritaCizgisi[] {
  return cizgiler.filter((c) => !c.id.includes('stay:')).map((c) => ({ ...c, etiket: undefined, etiketIkon: undefined, etiketRenk: undefined }));
}

/** KK4: satırın sağındaki yüz — durağı ekleyen üye (`places.added_by`); üye listesinde yoksa yüz yok. */
export function ekleyenYuzu<U extends { user_id: string }>(addedBy: string | null, uyeler: U[]): { uye: U; sira: number } | null {
  if (!addedBy) return null;
  const sira = uyeler.findIndex((u) => u.user_id === addedBy);
  return sira < 0 ? null : { uye: uyeler[sira], sira };
}

/** KK3 · KK4: kanvas sırası (E · M · A) — üyenin listedeki sırasına göre yüz zemini ve baş harf rengi; 4. üyeden sonra döner. */
export function yuzRengiV13(sira: number): { zemin: string; harf: string } {
  const n = planV13.yuzler.length;
  return planV13.yuzler[((sira % n) + n) % n];
}

/**
 * #672 (inceleme 2): Plan sekmesindeki gün detayının gezinme olaylarına kararı. `bayrak`: detaydaki "+ Durak ekle" (ya da
 * akşam önerilerinin "Tümü"sü, ikisi de yalnız detayda görünür) ile Yer ekle'ye gidildi.
 * - `cikis` (Plan odaktan çıktı): bayrak yoksa detay kapanır; bayrak varsa açık kalır.
 * - `sekmeBasildi` (Plan sekmesine basıldı; olay gezinmeden önce gelir): yalnız Plan zaten odaktaysa kapanır.
 * - `sekme` (tab durumu değişti): Yer ekle'deyken bayrak korunur; Plan'a dönünce detay açık kalır, bayrak iner; başka bir
 *   sekmeye geçilirse detay kapanır.
 */
export type GunDetayiOlayi = { tur: 'cikis' } | { tur: 'sekmeBasildi'; planOdakta: boolean } | { tur: 'sekme'; odakli: string | undefined };

export function gunDetayiOlayKarari(olay: GunDetayiOlayi, bayrak: boolean): { kapat: boolean; bayrak: boolean } {
  if (olay.tur === 'cikis') return { kapat: !bayrak, bayrak };
  if (olay.tur === 'sekmeBasildi') return olay.planOdakta ? { kapat: true, bayrak: false } : { kapat: false, bayrak };
  if (!bayrak) return { kapat: false, bayrak: false };
  if (olay.odakli === 'kesfet') return { kapat: false, bayrak: true };
  if (olay.odakli === 'program') return { kapat: false, bayrak: false };
  return { kapat: true, bayrak: false };
}
