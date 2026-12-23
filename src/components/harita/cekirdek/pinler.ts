// #907 (KK1, KK2, KK4): tek harita çekirdeğinin pin katmanları. Yedi harita ekranı (Plan günü, Gezi günü, Yer ekle ve sihirbaz,
// hazır gezi, paylaşılan gezi, paylaşılan gezi web, tam ekran) pinlerini buradaki üreticilerle kurar; ekran yalnız hangi katmanı açacağını seçer.
// Görünüm `PinIcerigi`'nde (docs/05 §2): bu dosya yalnız hangi türün, hangi gün renginin, hangi opaklığın kullanılacağını söyler.
// Gün rengi tek kaynaktan (`gunRengi`, #310 KK7). Saf hesap; Google isteği yok.
import type { V37Glif } from '@/features/yerler/haritaV37';
import { t } from '@/i18n';
import { gunRengi, haritaV39, haritaV40, renk } from '@/theme';

import { KONUM_RENGI, KUYRUK_NOKTA_PIN_ON, KUYRUK_PIN_ON } from '../geo';
import type { HaritaPini, Konum } from '../tipler';

/** docs/05 §2 "Diğer gün durağı": seçili güne ait olmayan durak ve otel bu opaklıkta (%45). */
export const SOLUK = 0.45;
/** #758 KK8 (v24 gün dairesi): Yer ekle'deki gün durağı dairesinin opaklığı (öneri pinlerinin altında). */
export const GUN_DAIRESI_OPAKLIK = 0.9;

/** Gün durağı pininin girdisi: ekranın kendi verisinden (durak, gezi durağı, paylaşım durağı) çıkarılmış hali. */
export type GunDuragiGirdisi = {
  id: string;
  konum: Konum;
  /** Gün numarası (1'den) — renk `gunRengi(gunNo)`. */
  gunNo: number;
  /** Gün içi sıra (pin numarası); yoksa numarasız. */
  sira?: number | null;
  /** Pinin altındaki kısa ad (#30). */
  ad?: string;
  puan?: number | null;
  yorumSayisi?: number | null;
  /** #42 KK7: tamamlanan durak (yeşil + tik). Verilmezse alan hiç yazılmaz. */
  tamam?: boolean;
  /** #310 KK1: seçili / sıradaki durak (Mandalina kare, #908 ayrıntılandıracak). */
  secili?: boolean;
  /** Seçili güne ait değil: %45 soluk numarasız nokta (docs/05 §2). `opaklik` verilirse o kullanılır. */
  soluk?: boolean;
  opaklik?: number;
};

/**
 * Gün durağı (docs/05 §2 "Durak (seçili gün)" · "Diğer gün durağı"): gün renginde numaralı durak; soluk olanı numarasız nokta.
 * Plan günü, Gezi günü, tam ekran, hazır gezi ve paylaşılan gezi aynı pini kullanır.
 */
export function gunDuragiPini(d: GunDuragiGirdisi): HaritaPini {
  const pin: HaritaPini = { id: d.id, tur: 'durak', konum: d.konum, renk: gunRengi(d.gunNo), etiket: d.sira ? String(d.sira) : '' };
  if (d.ad !== undefined) pin.ad = d.ad;
  if (d.puan !== undefined) pin.puan = d.puan;
  if (d.yorumSayisi !== undefined) pin.yorumSayisi = d.yorumSayisi;
  if (d.secili !== undefined) pin.secili = d.secili;
  if (d.opaklik !== undefined) pin.opaklik = d.opaklik;
  else if (d.soluk) pin.opaklik = SOLUK;
  if (d.tamam !== undefined) pin.tamam = d.tamam;
  return pin;
}

/**
 * #1373 KK1 (kanvas `Plan_v13_Genel`): Plan genel bakış haritasında bir durak — 24 pt gün renginde daire, 2 pt beyaz kenar,
 * numarasız (sıra numarası gün detayında). Yalnız genel bakış kullanır; diğer haritalar numaralı kareyi (`gunDuragiPini`) korur.
 */
export function genelDurakPini(id: string, konum: Konum, gunNo: number): HaritaPini {
  return { id, tur: 'genelDurak', konum, renk: gunRengi(gunNo) };
}

/** docs/05 §2 "Otel": Gece kare + beyaz ev. Seçili güne ait değilse soluk. */
export function otelPini(id: string, konum: Konum, secenek: { soluk?: boolean } = {}): HaritaPini {
  return { id, tur: 'otel', konum, renk: renk.ana, ...(secenek.soluk !== undefined ? { opaklik: secenek.soluk ? SOLUK : 1 } : {}) };
}

/**
 * #835 KK4 (v24): Yer ekle ve sihirbaz haritasında otel — uzakta ev ikonlu Lacivert daire (`daire`), yakında "Otel" hapı (`hap`).
 */
export function v24OtelPini(id: string, konum: Konum, bicim: 'daire' | 'hap'): HaritaPini {
  return { id, konum, renk: renk.ana, tur: bicim, hapRozet: 'ev', hapMetin: t('kesfet.v18.otel'), erisim: t('kesfet.v18.otel') };
}

/**
 * #835 KK4 (v24, kanvas `YerEkle_v24_TumIl`): Yer ekle ve sihirbazda bir yer — tüm il görünümünde numaralı beyaz daire
 * (`daire`), yakında isimli hap (`hap`). Listedeki yer turuncu tikli; numarası yoksa (listede olup düzende olmayan yer, arama
 * sonucu) rozetsiz / tikli. `arkadas`: başka üyenin eklediği yerde avatar (#769). `z`: çakışmada küçük numara üstte.
 */
export function v24YerPini(p: {
  id: string;
  konum: Konum;
  bicim: 'daire' | 'hap';
  ad: string;
  erisim?: string;
  no?: number | null;
  listede?: boolean;
  z?: number;
  arkadas?: HaritaPini['arkadas'];
  /** #908 KK1 · KK7: ikinci satır ("kategori · otele süre"); hapta iki satır, dairede seçilince iki satırlı hap. */
  alt?: string;
  /** #908 KK6: orta seviyede dairenin sağındaki kısa ad (çakışırsa gizlenir, numara kalır). */
  daireAdi?: boolean;
}): HaritaPini {
  const pin: HaritaPini = { id: p.id, konum: p.konum, renk: renk.ana, tur: p.bicim, hapMetin: p.ad };
  if (p.erisim !== undefined) pin.erisim = p.erisim;
  if (p.alt !== undefined) pin.hapAlt = p.alt;
  if (p.daireAdi && p.bicim === 'daire' && p.ad) pin.ad = p.ad;
  if (p.listede) pin.hapRozet = 'tik';
  else if (p.no != null) pin.hapRozet = 'numara';
  if (p.no != null) pin.etiket = String(p.no);
  if (p.z !== undefined) pin.z = p.z;
  if (p.arkadas) pin.arkadas = p.arkadas;
  return pin;
}

/**
 * #964 KK1 (UX önerileri kanvası r47 `Harita_v37_Isimli`): Yer ekle ve sihirbazda bir öneri — numarasız; kategori renginde
 * 26 pt daire + beyaz kategori glifi + yanında yer adı (çakışırsa ad gizlenir, pin kalır). `eklendi`: bu ekranda listeye
 * eklendi (KK4) — turuncu daire + Gece tik, en üstte. `alt` ("kategori · otele süre") seçilince ikinci satır. `z`: çakışmada
 * liste sırası önde olan üstte (numara görünmez). `erisim`: ad (KK8: sıra numarası yok).
 */
export function v37KategoriPini(p: { id: string; konum: Konum; ad: string; renk: string; glif: V37Glif; eklendi?: boolean; z?: number; erisim: string; alt?: string }): HaritaPini {
  const pin: HaritaPini = { id: p.id, konum: p.konum, renk: p.renk, tur: 'kategori', glif: p.glif, hapMetin: p.ad, erisim: p.erisim };
  if (p.ad) pin.ad = p.ad;
  if (p.alt !== undefined) pin.hapAlt = p.alt;
  if (p.eklendi) {
    pin.hapRozet = 'tik';
    pin.z = 999;
  } else if (p.z !== undefined) pin.z = p.z;
  return pin;
}

/**
 * #1285 Harita v40 (UX önerileri kanvası r52 `Harita_v40_PinDili`): Yer ekle ve sihirbazda bir öneri — kategori renginde 24 pt
 * daire + beyaz glif + aynı renkte ad (`pin`), ya da listende (`listende`: turuncu daire + tik + Gece ad). Ad mı nokta mı
 * `haritaV40.v40Yerlesim` karar verir; `hapMetin` adı noktada da taşır (seçilince damlanın adı). `enSevilen`: sağ üstte turuncu
 * nokta. `z`: aynı öncelikte liste sırası.
 */
export function v40Pini(p: { id: string; konum: Konum; renk: string; glif: V37Glif; ad: string; bicim: 'pin' | 'listende'; erisim?: string; enSevilen?: boolean; z?: number }): HaritaPini {
  const pin: HaritaPini = { id: p.id, tur: 'v40', v40Bicim: p.bicim, konum: p.konum, renk: p.renk, glif: p.glif, hapMetin: p.ad };
  if (p.ad) pin.ad = p.ad;
  if (p.erisim !== undefined) pin.erisim = p.erisim;
  if (p.enSevilen && p.bicim === 'pin') pin.enSevilen = true;
  if (p.z !== undefined) pin.z = p.z;
  return pin;
}

/** #1285 KK6: otelin — 28 pt Lacivert kare + yatak + "Otelin" (her zoomda adlı, en üstte). */
export function v40OtelPini(id: string, konum: Konum, ad: string): HaritaPini {
  return { id, tur: 'v40', v40Bicim: 'otel', konum, renk: haritaV40.otel, ad, hapMetin: ad, erisim: ad };
}

/** #1285 KK5: uzakta bölge adı — büyük gri harf (`hapMetin`), dokunulmaz, ekran okuyucuda yok. */
export function v40BolgeAdiPini(id: string, konum: Konum, ad: string): HaritaPini {
  return { id, tur: 'v40', v40Bicim: 'bolgeAdi', konum, renk: haritaV40.bolgeAdi, hapMetin: ad };
}

/**
 * #1285 KK9b (kanvas `Harita_v40_Kategori` · `_PinDili` "Google'ın yeri"): kategori seçiliyken "Yakındaki diğer yerler"in bir yeri
 * — 16 pt gri daire + gri ad (`google`); adı sığmazsa `v40Yerlesim` gri noktaya indirir. Ad yalnız ekranda (PRD §7).
 */
export function v40GooglePini(id: string, konum: Konum, ad: string, erisim: string): HaritaPini {
  const pin: HaritaPini = { id, tur: 'v40', v40Bicim: 'google', konum, renk: haritaV40.googlePin, hapMetin: ad, erisim };
  if (ad) pin.ad = ad;
  return pin;
}

/**
 * #908 KK5 (kanvas `Harita_v32_Zoom` uzak): bölge kümesi — lacivert hap, beyaz dairede sayı + bölge adı. Kimlik `b:<bölge>`;
 * dokununca ekran o bölgeye yakınlaşır ve bölge hapını seçer. `erisim`: "Merkez, 8 yer, yakınlaştırmak için dokun" (KK10).
 */
export function bolgeKumePini(p: { bolgeId: string; konum: Konum; ad: string; sayi: number; erisim: string }): HaritaPini {
  return { id: `${BOLGE_PIN_ON}${p.bolgeId}`, konum: p.konum, renk: renk.ana, tur: 'bolge', etiket: String(p.sayi), hapMetin: p.ad, erisim: p.erisim };
}

/**
 * #1057 KK1 (kanvas r50 `Harita_v39_Kart`): yana ayrılan pinin kuyruğu — gerçek konumda 6 pt koyu nokta + pinin dairesinin
 * merkezine uzanan 1,5 pt çizgi. `dx` / `dy` pinin ekrandaki kayması (pt). Kimlik `k:<pin>`; dokunulmaz, ekran okuyucuda yok.
 */
export function kuyrukPini(pinId: string, konum: Konum, kayma: { dx: number; dy: number }): HaritaPini {
  return { id: `${KUYRUK_PIN_ON}${pinId}`, tur: 'kuyruk', konum, renk: haritaV39.kuyruk, kuyruk: kayma };
}

// #1118: kimlik önekleri `geo.ts`'te tanımlı (kuyrukSahibi de kullanır; döngüsel içe aktarma olmasın); buradan da dışa verilir.
export { KUYRUK_NOKTA_PIN_ON, KUYRUK_PIN_ON };

/** #1118 KK3: gerçek konum noktasının çizim sırası — yığın / bölge hapının (`pinZ` 1500) üstünde, otelin ve seçili pinin altında. */
export const KUYRUK_NOKTA_Z = 1600;

/**
 * #1118 KK3 (kanvas `Harita_v39_Kart` kuyruğun 6 pt koyu noktası; `Harita_v39_KuyrukNoktasi` 2 pt beyaz halka): uzak kaymada (> 52 pt) seçili pinin gerçek
 * konumu kalan yığın hapının altında kalmasın diye nokta ayrıca hapın üstünde çizilir. Çizgi kuyrukta, en altta kalır (kayma 0:
 * yalnız nokta). Dokunulmaz: dokunuş alttaki yığın hapına, hap yoksa alttaki kuyruğun sahibine gider (iOS / web işaretçi
 * dokunuşu geçirir; Android'de işaretçi kimliğiyle `noktaninAltindakiHap`, yoksa sahibi). Ekran okuyucuda yok.
 */
export function kuyrukNoktasiPini(pinId: string, konum: Konum): HaritaPini {
  return { id: `${KUYRUK_NOKTA_PIN_ON}${pinId}`, tur: 'kuyruk', konum, renk: haritaV39.kuyruk, kuyruk: { dx: 0, dy: 0 }, z: KUYRUK_NOKTA_Z };
}

/**
 * #1057 KK1: çok kalabalık (yelpazeye sığmayan) pin yığını — v32 bölge hapı görünümü ("Merkez · 8"); kimlik `y:<ilk pin>`.
 * Dokununca ekran yığının yerlerine yakınlaşır.
 */
export function yiginPini(p: { kimlik: string; konum: Konum; ad: string; sayi: number; erisim: string }): HaritaPini {
  return { id: `${YIGIN_PIN_ON}${p.kimlik}`, konum: p.konum, renk: renk.ana, tur: 'bolge', etiket: String(p.sayi), hapMetin: p.ad, erisim: p.erisim };
}

/** #1057 KK1: yığın pininin kimlik öneki. */
export const YIGIN_PIN_ON = 'y:';

/** #908 KK5: bölge kümesi pininin kimlik öneki. */
export const BOLGE_PIN_ON = 'b:';

/** #908 KK5: bölge kümesi pininden bölge kimliği; başka pinde null. */
export function pinBolgesi(pinId: string): string | null {
  return pinId.startsWith(BOLGE_PIN_ON) ? pinId.slice(BOLGE_PIN_ON.length) : null;
}

/**
 * #908 KK1 (kanvas `Harita_v32_Secili`, tek harita çekirdeği): seçili pinin görünümü. İkinci satırı (`hapAlt`) olan Yer ekle
 * pini hangi seviyede olursa olsun (numaralı daire, kısa adlı daire, hap) seçilince iki satırlı LACİVERT hapa döner: ad +
 * "kategori · otele süre", %12 büyük, en önde (`pinZ` seçili). Diğer pinler (durak, öneri, otel) aynı kalır: seçili durak
 * Mandalina kare, Keşfet önerisi iğne (docs/05 §2). Harita (native ve web) seçimi bununla çizer; #909 gibi yeni seçim
 * kaynakları da aynı görünümü alır.
 */
export function seciliGorunum(p: HaritaPini): HaritaPini {
  if (!p.secili || p.hapAlt === undefined || (p.tur !== 'daire' && p.tur !== 'hap') || p.hapRozet === 'ev') return p;
  if (p.tur === 'hap' && p.ad === undefined) return p;
  const { ad: _ad, ...kalan } = p;
  return { ...kalan, tur: 'hap' };
}

/** #758 KK4 (v18 pin planı): 14 pt Lacivert nokta (isimli hapa sığmayan yer). */
export function v18NoktaPini(id: string, konum: Konum): HaritaPini {
  return { id, konum, renk: renk.ana, tur: 'nokta' };
}

/** #758 KK4 (v18 pin planı): sayılı Lacivert küme balonu. */
export function kumePini(id: string, konum: Konum, sayi: number): HaritaPini {
  return { id, konum, renk: renk.ana, tur: 'kume', etiket: String(sayi) };
}

/**
 * #909 KK2 (kanvas `Harita_v32_Haritadan`): haritada dokunulan Google yeri — Lacivert daire içinde beyaz kategori glifi.
 * #964 KK6–KK7 (kanvas r48 `Harita_v37_GoogleDokunus`): yanında ad 12/800 beyaz haleli (`hapMetin`; ad etiketi değil, çakışma
 * hesabına girmez).
 */
export function googleYeriPini(id: string, konum: Konum, ad: string, glif?: V37Glif): HaritaPini {
  // #1285 KK7: seçili kırmızı damlanın beyaz kategori glifi (`glif`; yoksa konum ikonu). #1520: `ikon` alanı yok; damla onu
  // okumuyordu (`PinIcerigi` GoogleYeriPini yalnız `glif` çizer).
  return { id, konum, renk: haritaV40.secili, tur: 'google', erisim: ad, hapMetin: ad, ...(glif ? { glif } : {}) };
}

/**
 * #964 KK6–KK7 (kanvas r48 `Harita_v37_GoogleDokunus`): Google yerine dokunulduğu an, `tam-yer` cevabını beklemeden — dokunuşun
 * koordinatında aynı 34 pt Lacivert işaret + sap; tür henüz bilinmediği için içinde konum ikonu (`glif` yok), yanında dokunuş
 * olayındaki ad. Ad yalnız ekranda (PRD §7). Cevap gelince yerini `googleYeriPini` alır (glif kategoriye döner).
 */
export function googleDokunusPini(id: string, konum: Konum, ad: string): HaritaPini {
  return { id, konum, renk: haritaV40.secili, tur: 'google', erisim: ad, hapMetin: ad };
}

/** 3.3 Otel seçimi: seçilen otel (Gece kare + ev, sürüklenebilir). */
export function secilenOtelPini(id: string, konum: Konum): HaritaPini {
  return { id, tur: 'otel', konum, renk: renk.metin, surukle: true };
}

/** 3.3 Otel seçimi: otel adayı — beyaz hap "★ puan · ad"; seçili siyah. */
export function otelAdayPini(p: { id: string; konum: Konum; ad: string; puan: number | null | undefined; secili: boolean }): HaritaPini {
  return { id: p.id, tur: 'aday', konum: p.konum, renk: renk.metin, etiket: p.ad, puan: p.puan, secili: p.secili };
}

/** #310 KK4 (docs/05 §2 "Ben"): kullanıcının konumu — Gece nokta. Konum izni yoksa çağıran katmanı hiç açmaz. */
export function konumPini(id: string, konum: Konum): HaritaPini {
  return { id, tur: 'konum', konum, renk: KONUM_RENGI };
}

/** #308 · #532: öneri pini (beyaz daire, Lacivert kenar ve ikon) — Gezi sayfasında boş gün ve "Yakında, bugüne ekle". */
export function oneriPini(id: string, konum: Konum): HaritaPini {
  return { id, tur: 'oneri', konum, renk: renk.zemin, kategoriRenk: renk.ana };
}

// ---------------------------------------------------------------- KK4: bir ekranda en fazla üç pin türü

/**
 * KK4: pinin anlam türü — kullanıcının haritada ayırt ettiği şey. Biçim (kare, daire, hap) değil anlam sayılır: gün durağı
 * (seçili, tamamlanan, soluk, v24 gün dairesi ve genel bakış noktası dahil), öneri (Yer ekle'nin numaralı daire / hap / tikli hap, Keşfet önerisi,
 * otel adayı), otel, konum. Bacak süre hapı (`etiket`) pin değil, çizginin parçasıdır.
 */
export type PinTuru = 'durak' | 'oneri' | 'otel' | 'konum';

export function pinTuru(p: HaritaPini): PinTuru | null {
  switch (p.tur) {
    case 'etiket':
    case 'kuyruk':
      return null;
    case 'durak':
    case 'gun':
    case 'genelDurak':
      return 'durak';
    case 'otel':
      return 'otel';
    case 'konum':
      return 'konum';
    case 'daire':
    case 'hap':
      return p.hapRozet === 'ev' ? 'otel' : 'oneri';
    default:
      return 'oneri';
  }
}

/** KK4: bir ekranda aynı anda en fazla bu kadar pin türü. */
export const EN_COK_PIN_TURU = 3;

/** KK4: haritadaki pinlerin anlam türleri (sıralı, tekil). */
export function pinTurleri(pinler: readonly HaritaPini[]): PinTuru[] {
  const turler = new Set<PinTuru>();
  for (const p of pinler) {
    const tur = pinTuru(p);
    if (tur) turler.add(tur);
  }
  return [...turler].sort();
}
