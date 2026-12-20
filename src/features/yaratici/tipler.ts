// #1570 Gezi yaratıcı: girdi, çıktı ve ayar tipleri. Motor saf (ekrandan, ağdan ve veritabanından bağımsız): aynı girdi her
// zaman aynı planı verir, Google'a ve AI'a istek yoktur. Kurallar Ece onaylı (20 Aralık 2026):
//   1. Önce coğrafya, sonra önem: bir gün bir ana bölgedir; üsten ~30 dk'dan uzak bölge kendi gününü alır.
//   2. Otel üs: her gün üsten başlar, üsse döner; birden çok üs olabilir (taşınma günü A'dan çıkar, B'de biter).
//   3. Tempo günü belirler; sayı yalnız gezilecek yer (yemek ve mola hariç). Fazla seçimde tempo kazanır, kalan yedeğe.
//   4. Gün saatli bir iskelettir: (uzun kahvaltı) → sabah → öğle yemeği → (mola) → öğleden sonra → (ikindi molası) → akşam yemeği.
//   5. Yemek: günde en çok bir öğle, bir akşam yeri; güzergâhta önerimiz yoksa yer uydurulmaz, yuva boş kalır. Akşam yemeği
//      üsse yakın; üsse yürüme mesafesinde gece gezilecek yer varsa günün son durağı o olur.
//   6. Her yerin kendi süresi; yarım günlük yerden günde en çok iki.
//   7. Mevsim ve kapalılık kendi verimizden: tarihli gezide mevsim dışı yer plana girmez (yedekte nedeniyle), tarihsizde
//      girer ve uyarı döner; kapalı günde bölge günleri yer değiştirir.
//   8. Gün içi sıra üsten çıkıp üsse dönen tek döngü; yürüme mesafesindeki yerler birlikte (#1059).
//   9. İlk gün üsse yakın bölge, en uzak bölge ortada.
import type { Konum } from '@/components/harita/tipler';

/** #1573: tempo sorusunun cevabı. */
export type Tempo = 'sakin' | 'dengeli' | 'yogun';
/** #1573: mola çipleri. `uzun_kahvalti` günün başındadır, diğerleri gün içi mola. */
export type Mola = 'kahve' | 'tatli' | 'cay_bahcesi' | 'uzun_kahvalti';
export type MolaTuru = Exclude<Mola, 'uzun_kahvalti'>;
/**
 * Yerin önemi. `secili`: kullanıcının kendi seçtiği; diğerleri seçilen ilgi alanındaki eşleme (#1574: Mutlaka / Tercihen /
 * Yer kalırsa).
 */
export type Oncelik = 'secili' | 'mutlaka' | 'tercihen' | 'kalirsa';
export type Rol = 'gezi' | 'yemek' | 'mola';
export type Ogun = 'kahvalti' | 'ogle' | 'aksam';

export type AdayYer = {
  id: string;
  konum: Konum;
  /** Bölge anahtarı (ilin plan kuralları; yoksa ilçe). Bir gün bir ana bölgedir. */
  bolge: string;
  rol: Rol;
  /** Gezilecek yerin ziyaret süresi (dk), tempo çarpanından önce. Yemek ve mola yerinde süre tempodan gelir. */
  dakika: number;
  oncelik: Oncelik;
  /** İl listesi sırası (1 = en önemli); yalnız eşitlik bozar. */
  sira: number;
  /** Grubun "ben de isterim" oyu. */
  oy?: number;
  /** Yemek yeri hangi öğünlere uygun; verilmezse öğle ve akşam. */
  ogunler?: Ogun[];
  /** Mola yerinin türü (`rol: 'mola'`). */
  molaTuru?: MolaTuru;
  /** Açık olduğu aylar (1–12); verilmezse her mevsim. */
  acikAylar?: number[];
  /** Kapalı olduğu hafta günleri, Google günü (0 = Pazar; `schedule/acilis`). */
  kapaliGunler?: number[];
  /** Akşam yemeğinden sonra gezilebilir (amaç `gece`). */
  gece?: boolean;
};

export type Us = { id: string; konum: Konum };

/** `tarih` YYYY-AA-GG (seyahat dilimindeki gün); tarihsiz gezide null. */
export type YaraticiGunu = { id: string; index: number; tarih: string | null };

export type Yol = { dk: number; arac: boolean };
export type YolKaynagi = (a: Konum, b: Konum) => Yol;

export type YaraticiGirdisi = {
  adaylar: AdayYer[];
  gunler: YaraticiGunu[];
  tempo: Tempo;
  molalar: Mola[];
  /** Üsler, kalış sırasıyla. Boşsa tek üs il merkezidir. */
  usler: Us[];
  merkez: Konum;
  /** İki nokta arası yol; verilmezse kuş uçuşu tahmini (`kestirimYol`, Plan'ın tahminiyle aynı). */
  yol?: YolKaynagi;
};

export type DurakTuru = 'kahvalti' | 'gezi' | 'ogle' | 'mola' | 'aksam' | 'gece';
/** Gezilecek yer bu güne neden girdi. */
export type DurakNedeni = 'ana_bolge' | 'us_cevresi' | 'yol_ustu';

export type PlanDuragi = {
  tur: DurakTuru;
  /** Boş yuva (güzergâhta önerimiz yok; yer uydurulmaz) ise null. */
  yerId: string | null;
  molaTuru?: Mola;
  /** Gün içi dakika (00:00'dan). */
  varisDk: number;
  ayrilisDk: number;
  /** Önceki noktadan (üs ya da önceki durak) yol. */
  yolDk: number;
  arac: boolean;
  neden?: DurakNedeni;
};

export type PlanGunu = {
  gunId: string;
  index: number;
  /** Günün ana bölgesi; boş günde null. */
  bolge: string | null;
  baslangicUs: string;
  bitisUs: string;
  baslangicDk: number;
  /** Üsse varış. */
  bitisDk: number;
  donusYolDk: number;
  donusArac: boolean;
  /** Gezilecek yer sayısı (yemek ve mola hariç; tempo bu sayıyı sınırlar). */
  geziSayisi: number;
  duraklar: PlanDuragi[];
};

/**
 * Yer plana neden girmedi. `mevsim`: gezi tarihinde kapalı mevsim · `kapali`: gezinin günlerinde kapalı · `bolge`: bölgesi
 * gün almadı · `tempo`: günün yer sayısı doldu · `sure`: günün süresine sığmadı · `ogun`: seçilen yemek ya da mola yeri
 * güzergâhtaki öğün yuvasına oturmadı.
 */
export type YedekNedeni = 'mevsim' | 'kapali' | 'bolge' | 'tempo' | 'sure' | 'ogun';
export type Yedek = { yerId: string; neden: YedekNedeni };

export type YaraticiSonucu = {
  gunler: PlanGunu[];
  /** Plana girmeyenler, önem sırasıyla. */
  yedekler: Yedek[];
  /** Tarihsiz gezide plana giren mevsimlik yerler ("şu aylarda açık" uyarısı). */
  mevsimUyarilari: string[];
  /** Seçilen ya da "Mutlaka" bir yer dışarıda kaldıysa öneri. */
  oneri: 'tempo_yukselt' | 'gun_ekle' | null;
};

export type TempoAyari = {
  /** Günde gezilecek yer hedefi (#1573). `enCok` aşılmaz; süre yetmezse daha az yer girer. */
  enAz: number;
  enCok: number;
  baslangicDk: number;
  /** Akşam yemeğinin yerine (ya da üsse) en geç varış. */
  enGecDonusDk: number;
  ogleDk: number;
  aksamDk: number;
  molaDk: number;
  kahvaltiDk: number;
  /** Ziyaret süresi çarpanı. */
  sureCarpani: number;
  /** Günde en çok mola (uzun kahvaltı hariç). */
  molaSayisi: number;
};

const SA = 60;

/**
 * #1573 tempo kararı: sakin 3–4 yer, geç başlangıç, uzun molalar · dengeli 5–6 yer, öğlen ve ikindi molası · yoğun 7+ yer,
 * erken başlangıç, kısa molalar. Saatler ve süreler bu tablodan; değiştirmek tek yerden.
 */
export const TEMPO_AYARI: Record<Tempo, TempoAyari> = {
  sakin: { enAz: 3, enCok: 4, baslangicDk: 10 * SA, enGecDonusDk: 19 * SA, ogleDk: 75, aksamDk: 90, molaDk: 40, kahvaltiDk: 75, sureCarpani: 1.15, molaSayisi: 2 },
  dengeli: { enAz: 5, enCok: 6, baslangicDk: 9 * SA + 30, enGecDonusDk: 19 * SA + 30, ogleDk: 60, aksamDk: 75, molaDk: 30, kahvaltiDk: 60, sureCarpani: 1, molaSayisi: 2 },
  yogun: { enAz: 7, enCok: 9, baslangicDk: 8 * SA + 30, enGecDonusDk: 20 * SA, ogleDk: 45, aksamDk: 60, molaDk: 20, kahvaltiDk: 45, sureCarpani: 0.85, molaSayisi: 1 },
};

/**
 * Bölge günlerini seçerken yerin değeri. Basamaklar bilerek açık: tek bir "Mutlaka" bir gün dolusu "Tercihen"den, tek bir
 * seçili yer bir gün dolusu "Mutlaka"dan değerlidir (en dolu gün yoğun tempoda 9 yer: 9 × 4 < 40, 9 × 40 < 400). Uzak bir
 * "Mutlaka" yer, şehirde kalan birkaç "Tercihen"e yenilmez; yol yükü (`YOL_CEZASI_DK`) "Tercihen" ölçeğinde fark yaratır.
 */
export const AGIRLIK: Record<Oncelik, number> = { secili: 400, mutlaka: 40, tercihen: 4, kalirsa: 1 };
export const OY_AGIRLIGI = 2;
/** Önem sırası (0 = en önemli). */
export const ONCELIK_SIRASI: readonly Oncelik[] = ['secili', 'mutlaka', 'tercihen', 'kalirsa'];

/** Üsten bu kadar dakikadan yakın bölge "üs çevresi"dir; uzak bölge kendi gününü alır. */
export const US_YAKIN_DK = 30;
/** Uzak bölge gününe başka bölgenin yeri ancak yol üstündeyse (bu kadar sapmayla) ya da bölgeye bu kadar yakınsa girer. */
export const YOL_USTU_SAPMA_DK = 20;
/** Üsse bu kadar yakın yer "şehir içi"dir: uzak bölge gününe gündüz durağı olarak karışmaz (yalnız akşam yemeği sonrası). */
export const US_CEKIRDEK_DK = 10;

/** Bölge günü seçilirken yol yükü: gidiş-dönüş her bu kadar dakika, günün değerinden bir puan (bir "Yer kalırsa") düşer. */
export const YOL_CEZASI_DK = 30;

/** Yarım günlük yer: süresi bu kadar ya da uzun. Günde en çok `GUNDE_YARIM_GUN` yarım gün; tam günlük yer iki sayılır. */
export const YARIM_GUN_DK = 150;
export const TAM_GUN_DK = 300;
export const GUNDE_YARIM_GUN = 2;

/** Öğle yemeği bu aralıkta başlar; sıradaki yer `OGLE_SON_DK`'yı aşacaksa `OGLE_ERKEN_DK`'dan itibaren öne alınır. */
export const OGLE_ERKEN_DK = 11 * SA + 45;
export const OGLE_BAS_DK = 12 * SA + 15;
export const OGLE_SON_DK = 14 * SA;
/** İkindi molası: öğle yemeğinden en az `IKINDI_ARA_DK` sonra, bu aralıkta. */
export const IKINDI_BAS_DK = 15 * SA + 30;
export const IKINDI_SON_DK = 17 * SA;
export const IKINDI_ARA_DK = 90;
/** Akşam yemeği bundan önce başlamaz (erken dönülürse arada serbest zaman kalır). */
export const AKSAM_BAS_DK = 19 * SA;

/** Öğün ve mola yeri güzergâhtan en çok bu kadar saptırır; kullanıcının seçtiği yer için sınır daha geniş. */
export const OGUN_SAPMA_DK = 15;
export const MOLA_SAPMA_DK = 12;
export const SECILI_SAPMA_DK = 30;
/** Bulunulan yerden bu kadar yürüyüşle varılan öğün ya da mola yeri, sapmasına bakılmadan uygundur. */
export const MEKAN_YURUYUS_DK = 20;
/** Akşam yemeği yeri üsse yürüme mesafesinde ya da araçla en çok bu kadar uzakta. */
export const AKSAM_US_DK = 15;
/** Gece gezilecek yer üsse en çok bu kadar yürüyüş. */
export const GECE_YURUYUS_DK = 15;
