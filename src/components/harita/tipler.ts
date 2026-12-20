import type { ReactNode } from 'react';

import type { V37Glif } from '@/features/yerler/haritaV37';
import type { PinIkonu } from '@/lib/pinIkonu';

export type Konum = { lat: number; lng: number };

/** #964 KK6–KK7: Google yerine dokunuş olayındaki ad ve koordinat — yalnız bellekte, yalnız ekranda (PRD §7). */
export type YerDokunusu = { ad: string | null; konum: Konum | null };

export type HaritaPini = {
  id: string;
  konum: Konum;
  renk: string;
  /** Daire içindeki metin (durak sırası); aday pininde mekan adı; `etiket` türünde hap metni ("🚶 12 dk"). */
  etiket?: string;
  /** #30: pinin ALTINDA kısa ad etiketi (≤ 18 karakter, kısaltılır); durak/listede/oneri/bos türlerinde. */
  ad?: string;
  /** Daire içindeki kategori ikonu (oneri/bos); yoksa 'pin'. */
  ikon?: PinIkonu;
  /** #53: kategori rengi — oneri/bos dairesinin kenarı ve ikonu. */
  kategoriRenk?: string;
  /** #47 B5 / #95: `etiket` türünde hapta metnin önündeki glif — yürüme `yuru` (siyah) ya da `araba` (rota tonu, `renk`). */
  etiketIkon?: 'yuru' | 'araba';
  /** #95: hapın bacak uzunluğu (m) — çakışmada uzun bacağın hapı kalır, kısanınki gizlenir. */
  bacakM?: number;
  /** ★ puan: aday hapında; diğer türlerde ad etiketinin ikinci satırında (seçili ya da zoom ≥ 16, #30). */
  puan?: number | null;
  /** Google yorum sayısı; puanla birlikte "★ 4,8 · 312K". */
  yorumSayisi?: number | null;
  /**
   * durak: gün renginde dolu daire + sıra numarası (3.5) · listede: siyah daire + tik (3.4, listeye eklenmiş) ·
   * oneri: beyaz daire + kategori ikonu (3.4 öneri) · bos: beyaz daire + kategori ikonu (3.5 güne atanmamış) ·
   * otel: siyah kare + ev · aday: beyaz hap "★ puan · ad" (3.3) · etiket: küçük beyaz hap (rota bacağı süresi, #33) ·
   * konum: kullanıcının yeri (mavi nokta, #42) · #758 (Yer ekle v18, il listesi): hap = isimli hap (`hapRozet` numara / tik /
   * ev, `hapMetin`), nokta = 14 pt lacivert nokta, kume = sayılı lacivert balon (`etiket` = sayı), gun = gün renginde 22 pt
   * numaralı daire (KK8, `opaklik` 0,9, önerilerin altında) · #909 google = haritada dokunulan Google yeri (kanvas
   * `Harita_v32_Haritadan`: 34 pt lacivert daire, 3 pt beyaz kenar, 17 pt beyaz kategori glifi, altında 3 × 8 lacivert sap; çapa
   * sapın ucu) · #1373 genelDurak = Plan genel bakış durağı (kanvas `Plan_v13_Genel`: 24 pt gün renginde daire, 2 pt beyaz
   * kenar, numarasız, gölge `0 1 3 rgba(14,20,48,.25)`; çapa merkez) · varsayılan: standart iğne.
   */
  tur?: 'durak' | 'listede' | 'oneri' | 'otel' | 'aday' | 'bos' | 'etiket' | 'konum' | 'hap' | 'nokta' | 'kume' | 'gun' | 'daire' | 'bolge' | 'google' | 'kategori' | 'kuyruk' | 'v40' | 'genelDurak';
  /**
   * #1285 Harita v40 (UX önerileri kanvası r52 `Harita_v40_PinDili`): `v40` türünün biçimi — `pin` 24 pt kategori dairesi + aynı
   * renkte ad (`ad`), `nokta` 12 pt kategori noktası (adsız; adı sığmayan ya da uzaktaki öneri), `listende` 26 pt turuncu daire
   * + tik + Gece ad, `otel` 28 pt Lacivert kare + yatak + "Otelin", `bolgeAdi` uzakta büyük gri bölge adı (`hapMetin`; dokunulmaz).
   * Seçiliyken (`secili`) hangi biçimde olursa olsun kırmızı damla + kırmızı ad (`hapMetin`). Biçim ve adın yanı (`adSolda`)
   * `haritaV40.v40Yerlesim`'den gelir; çekirdek v40 adını gizlemez (yalnız üst katmanın altında kalanı).
   * #1285 KK9b (kanvas `Harita_v40_Kategori` · `_PinDili` "Google'ın yeri"): kategori seçiliyken "Yakındaki diğer yerler" — `google`
   * 16 pt gri daire + beyaz halka glif + gri ad 11/600; adı sığmayan `googleNokta` 12 pt gri nokta. Öncelik en düşük.
   */
  v40Bicim?: 'pin' | 'nokta' | 'listende' | 'otel' | 'bolgeAdi' | 'google' | 'googleNokta';
  /** #1285 KK2: il listesinde en üst sıralarda ("en sevilen") — pinin sağ üstünde 11 pt turuncu nokta; adı öncelikli. */
  enSevilen?: boolean;
  /**
   * #1057 KK1 (kanvas r50 `Harita_v39_Kart`): `kuyruk` türü — yana ayrılan pinin GERÇEK konumunda 6 pt koyu nokta ve pinin
   * dairesinin merkezine uzanan ince çizgi. `dx` / `dy`: pinin merkezinin noktaya göre ekran kayması (pt; y aşağı). Dokunulmaz.
   */
  kuyruk?: { dx: number; dy: number };
  /**
   * #964 KK1 (kanvas `Harita_v37_Isimli`): `kategori` türünde dairenin beyaz glifi (`renk` dairenin kategori rengi, `ad` yanındaki
   * yer adı, `hapRozet` 'tik' = bu ekranda eklendi: turuncu daire + Gece tik, `hapAlt` seçilince ikinci satır).
   */
  glif?: V37Glif;
  /** #964 KK2: kategori pininin adı dairenin solunda (sağda sığmadı); çakışma hesabından (`gizliEtiketler`) gelir. */
  adSolda?: boolean;
  /**
   * #835 KK4 (kanvas `YerEkle_v24_TumIl`): `daire` = 30 pt numaralı beyaz daire (2,5 pt lacivert kenar); `hapRozet` 'tik' turuncu
   * dolu daire + tik, 'ev' 28 pt lacivert daire + beyaz ev. Çizim sırası `z` (sıra numarası küçük olan üstte).
   */
  z?: number;
  /**
   * #758 KK4: hap pininin solundaki rozet — lacivert daire içinde numara (`etiket`), turuncu tik (listede) ya da ev (otel).
   * Yok: rozetsiz hap (KK11, seçili numarasız "Yakınında" sonucu).
   */
  hapRozet?: 'numara' | 'tik' | 'ev';
  /** #758 KK4: hap pininin metni (en çok 18 karakter, fazlası "…"). Ad etiketi (`ad`) değil: çakışma hesabına girmez. */
  hapMetin?: string;
  /**
   * #908 KK1 · KK7 (kanvas `Harita_v32_Secili` · `Harita_v32_Zoom` yakın): hapın ikinci satırı ("Çarşı · ~4 dk"). Verilen hap
   * iki satırlı çizilir. `daire` pininde de verilebilir: seçilince pin iki satırlı lacivert hapa döner (`seciliGorunum`).
   */
  hapAlt?: string;
  /**
   * #758 KK9: yeri başka bir üye ekledi — hapın sağ üst köşesinde 24 pt avatar (baş harf; adı gizli üyede `harf` null: baş
   * harfsiz gri). `metin` ("Ayşe ekledi") ekran okuyucu metnine girer.
   */
  arkadas?: { harf: string | null; metin: string };
  /** #758 KK13: ekran okuyucu metni hazır verilirse (gün dairesi: "1. gün, 2. durak"). */
  erisim?: string;
  /**
   * #908 KK5 (kanvas `Harita_v32_Zoom` uzak): `bolge` = bölge kümesi — lacivert hap, beyaz dairede sayı (`etiket`) + bölge adı
   * (`hapMetin`); ekran okuyucu metni `erisim`. #908 KK6: `daire` pininde `ad` dairenin sağında kısa ad (çakışırsa gizlenir).
   */
  /** Vurgulu (seçili) pin: büyük daire; aday için siyah hap. #42 KK5: Program'da ayrıca turuncu halka. */
  secili?: boolean;
  /** #69: öne çıkan (şehrin en iyi %10'u) — sol üstte turuncu ★ rozeti; her zoom'da tam boy, adının altında ★ puan. */
  oneCikan?: boolean;
  /** #73: zoom ≥ 16,5'te pin boyu kademesi (28 / 30 / 32 / 34 px); Harita zoom'a göre işaretler (geo.zoomaGorePinler). */
  boy?: 28 | 30 | 32 | 34;
  /** #66: zoom < 13'te öneri pini küçük (20 px, adsız) — Harita zoom'a göre işaretler (geo.zoomaGorePinler). */
  kucuk?: boolean;
  /** #42 KK5: seçili güne ait olmayan pinler soluk (0–1; varsayılan 1). */
  opaklik?: number;
  /** #42 KK7: tamamlanan durak — yeşil daire + tik. */
  tamam?: boolean;
  surukle?: boolean;
};

export type HaritaDairesi = {
  id: string;
  merkez: Konum;
  yaricapM: number;
  renk: string;
};

/** Görünür alan: merkez + yarıçap (görünen kenarların kısasının yarısı, metre) + derece aralıkları + yaklaşık Google zoom'u. */
export type HaritaBolgesi = { merkez: Konum; yaricapM: number; latDelta: number; lngDelta: number; zoom: number };

/**
 * #33: rota çizgisi. Gerçek yol (Routes polyline) ya da kuş uçuşu.
 * `kesik`: araç bacağı (🚕) kesikli çizilir. `etiket`: bacağın ortasında küçük hap ("🚶 12 dk"); çakışırsa gizlenir.
 */
export type HaritaCizgisi = {
  id: string;
  noktalar: Konum[];
  /** #59 §C: koyu rota tonu (theme.rotaRengi); seçili günde üç katman (gölge · beyaz kenar · renk). */
  renk: string;
  /** 0–1; seçili gün 0,9 (geçilen bacak 0,35). #91: diğer günlerin çizgisi yok. */
  opaklik?: number;
  /** Kesik çizgi: rota gelmemiş kuş uçuşu (ince) ya da #136 araba bacağı (4,5 dp rota tonu, kuş uçuşu). */
  kesik?: boolean;
  /** Araba bacağı: #136 kesik çizgi (rota tonu 4,5 dp); #904: araba yolu (`drive_polyline`) geldiyse yolu izler. Hap glifi `araba`. */
  arac?: boolean;
  /** #904 KK3: gerçek yol verisi yok (rota gelmedi ya da bacağın yolu alınamadı) — kuş uçuşu tahmini çizildi. Görünüme etkisi yok. */
  tahmini?: boolean;
  /** 3 dp, kenarsız, oksuz — #91'den beri yalnız kuş uçuşu (`kesik`) ince; diğer günlerin rotası hiç çizilmez. */
  ince?: boolean;
  /** #667 (Plan v13 genel bakış): düz 4 dp tek renk katmanı — gölgesiz, kenarsız, oksuz, hapsız. */
  genel?: boolean;
  /** #310 KK2 (kanvas `Harita_GeziGunu`): kullanıcının konumundan sıradaki durağa Mandalina kesik çizgi, 6 dp, rotanın üstünde. */
  konum?: boolean;
  etiket?: string;
  /** #47 B5 / #95: bacak hapında glif — her bacakta: yürüme `yuru`, araba `araba`. */
  etiketIkon?: 'yuru' | 'araba';
  /** #95: hapın (araba glifinin) rengi = rota tonu; kuş uçuşunda çizgi gün renginde çizildiği için ayrı verilir. */
  etiketRenk?: string;
};

/** Kamerayı programla taşıma isteği; `sayac` her değişimde yeni animasyon (aynı konuma yeniden gidebilmek için). */
/** `yalnizKaydir`: #758 KK10 — kamera yalnız merkeze kayar, zoom değişmez (`zoom` yok sayılır). */
export type HaritaOdagi = {
  konum: Konum;
  zoom: number;
  sayac: number;
  yalnizKaydir?: boolean;
  /** #776 KK1: kaydedilmiş bir görünüme dönüş — native'de bölge tam bu açıklıkla kurulur (web'de `zoom` yeter). */
  delta?: { lat: number; lng: number };
};

/**
 * #55 §A5: noktaları görünür alana sığdır (fitToCoordinates). `ust` / `alt`: kenar boşlukları (px) — üstte başlık +
 * gün seçici, altta harita dolgusunun (panel) üstüne ek pay. Yeni nesne = yeni sığdırma.
 * #1323: `sol` / `sag` yan kenar boşlukları (px); verilmezse `YAN_KENAR` (48). Yer ekle'de bölge kadrajı iki yana da sabit pay verir
 * (`bolgeKadrajYanPayi`: en büyük daire + 16; ada bağlı değil). Kenardaki adı yerleşim ekrana sığdırır (`v40Yerlesim` `ekran`).
 * #1374: `enCokZoom` verilirse sığdırma bu zoomu aşmaz (web ve native; `zoomTavaniNoktalari`). Yer ekle'nin bölge kadrajı 15 verir.
 */
export type HaritaSigdirma = { noktalar: Konum[]; ust: number; alt: number; sol?: number; sag?: number; enCokZoom?: number };

/** #55 §A5: sığdırmada yanlardaki varsayılan kenar boşluğu (px). */
export const YAN_KENAR = 48;

/**
 * #91 B: diğer gün noktasının üstündeki gün hapı — siyah hap: gün rengi 7 px nokta + "Cum 16 · Odunpazarı Evleri" + beyaz
 * "Güne git" düğmesi; altında üçgen noktayı gösterir. Aynı anda tek hap. Hapa dokunmak `onPinBas(pinId)` üretir (işaretçi
 * dokunuşu noktanın konumuna düşer); ekran bunu "Güne git" sayar.
 */
export type GunHapi = { pinId: string; konum: Konum; renk: string; metin: string; dugme: string };

/**
 * #101 KK2: hapın üstünde React görünümü (Marker değil — Android'de işaretçi bitmap'tir, içindeki seçenekler ayrı dokunulamaz).
 * Harita `konum`un ekran noktasını bulur (pointForCoordinate), görünümü kenardan taşmadan noktanın üstüne yerleştirir;
 * kaydırmada noktayla birlikte hareket eder. `genislik` sabit (200).
 */
export type HaritaSecici = { konum: Konum; genislik: number; icerik: ReactNode };

export type HaritaProps = {
  merkez: Konum;
  /** Web'deki Google zoom seviyesiyle aynı ölçek. */
  zoom?: number;
  pinler?: HaritaPini[];
  daireler?: HaritaDairesi[];
  cizgiler?: HaritaCizgisi[];
  odak?: HaritaOdagi;
  onPinBas?: (id: string) => void;
  /** Pin dışında haritaya dokunma (#29: önizleme kartını kapatır). */
  onHaritaBas?: () => void;
  onPinSuruklendi?: (id: string, konum: Konum) => void;
  /** Kullanıcı ya da animasyon durduğunda görünür alan (#17: "Bu bölgede ara" için). */
  onBolgeDegisti?: (bolge: HaritaBolgesi) => void;
  /** #758 KK10: kullanıcı haritayı parmakla kaydırmaya başladı (programla kamera hareketinde çağrılmaz). */
  onKaydir?: () => void;
  /** #835 KK3: kullanıcı haritayı parmakla kaydırdı ya da yakınlaştırdı (hareket bitince; programla kamera hareketinde değil). */
  onElle?: () => void;
  /** #846 KK5: haritanın görünen yüksekliği (pt; ör. bölünmüş düzende 300). `onElle` eşiği bununla ölçülür; yoksa pencere yüksekliği. */
  haritaYuksekligi?: number;
  /** #47 A1: alt paneli kadar harita dolgusu (Google logosu panelin üstünde kalır). */
  altBosluk?: number;
  /**
   * #1269 KK2: `altBosluk` ölçülmüş yükseklik mi (`false`: kabuk henüz ölçülmedi, tahmini değer). Web sığdırması ölçülmemiş payla
   * gelen ilk `idle`'ı "kamera oturdu" saymaz; ölçüm gelince aynı kadrajı bir kez yeniden sığdırır. Verilmezse ölçülmüş sayılır.
   */
  altOlculdu?: boolean;
  /** #55 §A6: ekranın üstünden bu kadar px (başlık alanı) içine düşen rota hapları gizlenir. */
  ustBosluk?: number;
  /** #55 §A5: verilince kamera bu noktaları sığdırır. */
  sigdir?: HaritaSigdirma;
  /** #55 §C10: pine uzun basma (haritada en yakın pin, ~28 px içinde). */
  onPinUzunBas?: (id: string) => void;
  /**
   * #75: seçili pinin kimliği — pin listesinden AYRI verilir ki seçim değişince liste, çakışma hesabı (gizliEtiketler) ve
   * diğer işaretçiler yeniden kurulmasın; yalnız eski ve yeni seçili pinin işaretçileri değişir. `pin.secili` da desteklenir.
   */
  seciliId?: string | null;
  /** #79: verilirse harita `merkez`/`zoom` yerine bu bölgeden açılır (ekran yeniden kurulunca son görünür bölge). */
  ilkBolge?: HaritaBolgesi | null;
  /** #91 B: açık gün hapı (diğer gün noktasına dokunuldu); yoksa çizilmez. */
  hap?: GunHapi | null;
  /** #101 KK2: bacak hapının üstünde ulaşım seçicisi; yoksa yok. */
  secici?: HaritaSecici | null;
  /**
   * #310 KK5: `gezi` = gezi günü stili (ara sokak adları açık); varsayılan açık stil. #909 KK1: `haritadan` = açık stil + Google'ın
   * gezilecek yer, ibadet yeri ve park ikonları ile adları soluk (Yer ekle ve sihirbaz). Web'de stil `mapId` ile: `haritadan` ayrı
   * `mapId` alır (#1020 KK1, `haritaStili.webMapId`). #1285 KK9b: `haritadanKategori` = `haritadan` zemini, Google'ın yer
   * etiketleri (`poi`) kapalı (kategori seçiliyken; o kategorinin Google yerleri gri pin olarak çizilir). #1332: bir bölge
   * seçiliyken de (`haritaV40.v40GriKip`).
   * #1565: `plan` = plan günü; Google yerleri (poi) gezi, plan ve haritadan stillerinde Google'ın kendi renkleriyle açık.
   * `haritadan:<kategori>` = kategori seçiliyken (o kategorinin Google türleri adıyla, diğerleri soluk; gri pin yok).
   */
  stil?: 'acik' | 'gezi' | 'plan' | 'haritadan' | `haritadan:${string}`;
  /**
   * #909 KK1 · KK6: haritadaki bir Google yerine (POI) dokunuldu — `place_id`; ad, tür ve kesin konum mevcut yer kartı akışıyla
   * Edge Function'dan gelir. #964 KK6–KK7 (kanvas r48 `Harita_v37_GoogleDokunus`): dokunuş olayındaki ad ve koordinat da
   * (`dokunus`) iletilir — cevap gelene kadar işaret ve kart başlığı için YALNIZ ekranda gösterilir, hiçbir yere yazılmaz
   * (PRD §7). Web olayında ad yok (`ad` null). Verilmezse POI dokunuşu dinlenmez.
   */
  onYerBas?: (placeId: string, dokunus?: YerDokunusu) => void;
};
