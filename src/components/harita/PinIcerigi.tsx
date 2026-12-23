import { Image, Platform, StyleSheet, Text, View, type ImageRequireSource, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Ikon, type IkonAdi } from '@/components/ui/Ikon';
import { yorumKisa } from '@/lib/pinIkonu';
import { puanMetni } from '@/lib/puan';
import { V37_GLIFLER } from '@/features/yerler/haritaV37';
import { anaV5, haritaV32, haritaV37, haritaV39, haritaV40, renk, yazi, yerEkleV18 } from '@/theme';

import { BOLGE_KUME_PAY, GENEL_DURAK, GOOGLE_PIN, KATEGORI_PIN, KATEGORI_SECILI, kategoriSeciliHapVar, kategoriSeciliMetinGenisligi, kategoriSeciliPaylari, kuyrukGeometrisi, KUYRUK_HALKA, KUYRUK_NOKTA, BOLGE_KUME_YUKSEKLIK, DAIRE_AD_BOSLUK, daireAdGenisligi, DAIRE_AD_YUKSEKLIK, IKI_SATIR, IKI_SATIR_PAY, ikiSatirHapOlcusu, GUN_PIN_CAP, V18_AVATAR_CAP, V18_AVATAR_TASMA, V18_HAP_PAY, V18_HAP_YUKSEKLIK, etiketYuksekligi, HAP_DOLGU_PX, HAP_GLIF_BOSLUK_PX, HAP_GLIF_PX, HAP_YUKSEKLIK, hapGenisligi, IGNE, igneGorunenBoy, igneOlcusu, kisaAd, KONUM_HALE, seciliHapAdi, KONUM_HALKA, KONUM_RENGI, OTEL_KARE, pinCapi, seciliKareMi, V40, V40_BOLGE_ADI_YAZI_CARPANI, v40BolgeAdGenisligi, v40DamlaAdGenisligi, v40DamlaAdi, v40Yaricap, type IgneOlcusu } from './geo';
import { PIN_IKONLARI, pinIkonuAnahtari, pinIkonuPng } from './pinIkonlari';
import type { HaritaPini } from './tipler';

/** #59 §A2: daire içi kategori ikonu 14 px; otel karesindeki ev 16 px. */
const IKON_PX = 14;
const EV_PX = 16;

/** Pinin içindeki ikon (ad + renk); yoksa null. PNG anahtarı buradan türer (pinPngAnahtari). */
function pinIkonu(pin: HaritaPini): { ad: IkonAdi; renk: string } | null {
  if (pin.tur === 'otel') return { ad: 'ev', renk: renk.zemin };
  // #65 (docs/05 §4): araba hapındaki glif rota tonunda (pin.renk = çizginin rengi).
  if (pin.tur === 'etiket') return pin.etiketIkon ? { ad: pin.etiketIkon, renk: pin.etiketIkon === 'araba' ? pin.renk : renk.metin } : null;
  if (pin.tur === 'aday' || pin.tur === 'konum' || !pin.tur) return null;
  if (pin.tamam) return { ad: 'tik', renk: renk.zemin };
  // #61 §4: listede = kategori renginde dolu daire + beyaz kategori ikonu (kategori yoksa siyah + ✓).
  if (pin.tur === 'listede') return pin.ikon && pin.kategoriRenk ? { ad: pin.ikon, renk: renk.zemin } : { ad: 'tik', renk: renk.zemin };
  if (pin.tur === 'oneri' || pin.tur === 'bos') return { ad: pin.ikon ?? 'kamera', renk: pin.kategoriRenk ?? renk.metin };
  return null;
}

/**
 * #59 §B: pinin beklediği PNG ikon anahtarı ("kamera-3b6fe0"); ikon yoksa ya da PNG üretilmemişse (SVG'ye düşer) null.
 * Harita.native, bitmap yakalamasını bu PNG'nin yüklenmesine bağlar — imzaya değil (imza değişince PNG yeniden yüklenmez).
 */
export function pinPngAnahtari(pin: HaritaPini): string | null {
  const i = pinIkonu(pin);
  if (!i) return null;
  const anahtar = pinIkonuAnahtari(i.ad, i.renk);
  return pinIkonuPng(i.ad, i.renk) ? anahtar : null;
}

/**
 * #61 §6: pinin TAM görseli (daire + ikon, scripts/pin-ikonlari.mjs) — Harita.native bunu Marker `image` olarak verir;
 * Android görünüm yakalaması yapmaz, ikon ilk kareden yerindedir. Ad etiketi ayrı, yalnız metinli işaretçidir
 * (`yalnizEtiket`). Görseli olmayan türler (numaralı durak, konum, aday, hap) görünüm olarak çizilir.
 */
export function pinGorseli(pin: HaritaPini): ImageRequireSource | undefined {
  const ad = pinGorselAdi(pin);
  return ad ? PIN_IKONLARI[ad] : undefined;
}

/** Pinin tam PNG adı (assets/pin); #71: işaretçi anahtarına girer — görsel değişince işaretçi yeniden kurulur. */
export function pinGorselAdi(pin: HaritaPini): string | undefined {
  // #73: boy kademesi (28 / 30 / 32 / 34) PNG adına girer; seçili iğne 28 tabanlı (`igne-`) ya da 34 tabanlı (`igne34-`).
  const boy = pin.boy ?? 28;
  // #758 KK4–KK5: v18 noktası ve sayılı küme balonu hazır PNG (`v18-kume-2` … `-50`); daha büyük küme görünümle çizilir.
  if (pin.tur === 'nokta') return 'v18-nokta';
  if (pin.tur === 'kume') {
    const kume = `v18-kume-${pin.etiket ?? ''}`;
    return kume in PIN_IKONLARI ? kume : undefined;
  }
  if (pin.tur === 'otel') return `otel-${boy}`;
  if (pin.tur !== 'oneri' && pin.tur !== 'bos' && pin.tur !== 'listede' && !(pin.tur === 'durak' && pin.tamam)) return undefined;
  // #66: zoom < 13'te öneri küçük pin (20 px). #65: seçili = iğne (çapa ucu); değilse daire (çapa merkez).
  if (pin.kucuk && pin.tur === 'oneri') return `kucuk-${pin.ikon ?? 'kamera'}-20`;
  const igne = pin.secili ? (boy === 34 ? 'igne34-' : 'igne-') : '';
  // #69: öne çıkan = aynı görünüm + sol üstte ★ rozeti (`one-` öneki; iğnede `igne-one-`).
  const on = `${igne}${pin.oneCikan && (pin.tur === 'oneri' || pin.tur === 'listede') && !pin.tamam ? 'one-' : ''}`;
  const son = pin.secili ? '' : `-${boy}`;
  let ad: string;
  if (pin.tamam) ad = `${on}tamam${son}`;
  else if (pin.tur === 'listede') ad = pin.ikon && pin.kategoriRenk ? `${on}dolu-${pin.ikon}${son}` : `${igne}tik${son}`;
  else ad = `${on}daire-${pin.ikon ?? 'kamera'}${son}`;
  return ad in PIN_IKONLARI ? ad : undefined;
}

/**
 * #776 KK4: işaretçinin (Marker / AdvancedMarker) opaklığı. Gün dairesinin %90'ı içeride yalnız daireye verilir (avatar tam
 * opak), işaretçi 1; diğer pinlerde `opaklik`.
 */
export function isaretciOpakligi(pin: HaritaPini): number {
  return pin.tur === 'gun' ? 1 : (pin.opaklik ?? 1);
}

/** #776 KK4: gün dairesindeki avatarın dış çapı ve daireden taşması (kanvas: sağdan 8, üstten 10). */
const GUN_AVATAR_CAP = 16;
const GUN_AVATAR_TASMA_SAG = 8;
const GUN_AVATAR_TASMA_UST = 10;

/** İğne SVG'sinin yerleşim kutusundan dışa payı (siyah halka + küçük gölge). */
const IGNE_PAY = 6;
/**
 * #67 🔴1: iğne yolu — scripts/pin-ikonlari.mjs ile aynı (r 17,75 baş + uca inen damla), önce siyah 6,5 px, üstüne 2,5 px beyaz kenar.
 * Yerleşim kutusu IGNE.en × IGNE_GORUNEN_BOY (uç + halka); SVG payı dışa taşar.
 */
function IgneSvg({ dolgu, olcu }: { dolgu: string; olcu: IgneOlcusu }) {
  const kenar = 2.5;
  const k = olcu.en / IGNE.en; // #73: 34 kademesinde ölçek (44 / 38)
  const W = olcu.en + 2 * IGNE_PAY;
  const H = olcu.boy + 2 * IGNE_PAY;
  const cx = W / 2;
  const bas = IGNE_PAY + olcu.en / 2;
  const uc = IGNE_PAY + olcu.boy;
  const r = olcu.en / 2 - kenar / 2;
  const yol = `M${cx} ${uc} C${cx - 6 * k} ${uc - 9 * k} ${cx - r} ${bas + 11 * k} ${cx - r} ${bas} a${r} ${r} 0 1 1 ${2 * r} 0 C${cx + r} ${bas + 11 * k} ${cx + 6 * k} ${uc - 9 * k} ${cx} ${uc} Z`;
  return (
    <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={s.igneSvg} pointerEvents="none">
      <Path d={yol} fill={dolgu} stroke={renk.ana} strokeWidth={kenar + 4} strokeLinejoin="round" />
      <Path d={yol} fill={dolgu} stroke={renk.zemin} strokeWidth={kenar} strokeLinejoin="round" />
    </Svg>
  );
}

/** PNG kenar payları (scripts/pin-ikonlari.mjs PAD / IGNE_PAD). */
const PNG_PAD = 8;
const PNG_IGNE_PAD = 12;
/** #67 🔴2: tam pin PNG'si görünüm içinde — yerleşim kutusu daire (cap) ya da iğne ölçüsünde, pay negatif kenar boşluğuyla taşar. */
function PngPin({ gorsel, secili, cap, igne, onYuklendi }: { gorsel: ImageRequireSource; secili: boolean; cap: number; igne: IgneOlcusu; onYuklendi?: () => void }) {
  const pay = secili ? PNG_IGNE_PAD : PNG_PAD;
  const en = (secili ? igne.en : cap) + 2 * pay;
  const boy = (secili ? igne.boy : cap) + 2 * pay;
  // İğnede görünen uç halkayla halka kadar aşağıda: alt kenar boşluğu o kadar az negatif → kutu igneGorunenBoy.
  const altPay = secili ? -(pay - igne.halka) : -pay;
  return <Image source={gorsel} style={{ width: en, height: boy, marginHorizontal: -pay, marginTop: -pay, marginBottom: altPay }} fadeDuration={0} onLoad={onYuklendi} />;
}

/** #69 (docs/05 §2): öne çıkan rozeti — sol üstte 15 px turuncu daire, 1,5 px beyaz kenar, 8 px beyaz ★ (görünümlü işaretçi / web). */
function YildizRozeti() {
  return (
    <View style={s.yildizRozet} pointerEvents="none">
      <Ikon ad="yildiz" boyut={8} renk={renk.zemin} />
    </View>
  );
}

/**
 * Pin içi ikon önceden üretilmiş PNG (assets/pin, scripts/pin-ikonlari.mjs) — Android işaretçi bitmap'ini alırken
 * SVG'nin çizilmesini beklemek gerekmez; `onYuklendi` görüntü yüklenince PNG anahtarıyla çağrılır. PNG yoksa SVG.
 */
function PinIkonu({ ad, renk: r, boyut, kalinlik, onYuklendi }: { ad: IkonAdi; renk: string; boyut: number; kalinlik: number; onYuklendi?: (pngAnahtari: string) => void }) {
  const png = pinIkonuPng(ad, r);
  if (!png) return <Ikon ad={ad} boyut={boyut} renk={r} kalinlik={kalinlik} />;
  return <Image source={png} style={{ width: boyut, height: boyut }} onLoad={() => onYuklendi?.(pinIkonuAnahtari(ad, r))} fadeDuration={0} />;
}

/**
 * Pin görünümleri (#53, 7 Ekim mockup; #59 §A2 ölçüler): 28 px daire (#65: seçili iğne 38 × 46) + ALTINDA kısa ad (+ ★ puan · yorum
 * satırı, `detay`). durak = gün renginde daire + sıra numarası · listede = siyah daire + ✓ · oneri / bos = beyaz daire,
 * kategori renginde kenar ve ikon · seçili = siyah halka · otel = siyah kare + ev · aday (3.3) = beyaz hap "★ puan · ad" ·
 * etiket (#33) = küçük beyaz hap (araba bacağı süresi). `etiketGizli` çakışma kuralıyla gelir (geo.gizliEtiketler).
 * `onYuklendi(pngAnahtari)`: içerikteki PNG ikon yüklendi (Android bitmap yakalaması için, Harita.native).
 */
export function PinIcerigi({
  pin,
  etiketGizli,
  detay = false,
  onYuklendi,
  yalnizEtiket = false,
  durt = false,
  glifAyri = false,
}: {
  pin: HaritaPini;
  etiketGizli?: boolean;
  detay?: boolean;
  onYuklendi?: (pngAnahtari: string) => void;
  /** #61 §6: daire ayrı `image` işaretçisinde; burada dairenin yerinde saydam boşluk + altında ad. */
  yalnizEtiket?: boolean;
  /**
   * #61 §6: PNG yüklendikten sonra görünümün boyutunu 1 px değiştirir — react-native-maps Android yalnız boyut değişince
   * (update → updated++) bitmap'i yeniden alır; görüntü yüklenmesi boyut değiştirmediği için eski (boş) bitmap kalıyordu.
   */
  durt?: boolean;
  /**
   * #95: bacak hapında glif AYRI bir PNG `image` işaretçisiyle çizilir (Harita.native) — görünüm yakalamasında içerideki
   * Image bitmap'e yetişmiyordu (cihazda araba glifi hiç çıkmadı). Burada glifin yeri boş bırakılır; hap sabit genişlikte
   * (geo.hapGenisligi) ki çapa (glif yuvası merkezi) ölçümsüz bilinsin.
   */
  glifAyri?: boolean;
}) {
  if (pin.tur === 'hap' && pin.hapAlt !== undefined) return <IkiSatirHap pin={pin} />;
  if (pin.tur === 'bolge') return <BolgeKumesi pin={pin} />;
  if (pin.tur === 'hap' || pin.tur === 'nokta' || pin.tur === 'kume' || pin.tur === 'gun') return <V18Pin pin={pin} />;
  if (pin.tur === 'daire') return <V24Daire pin={pin} etiketGizli={!!etiketGizli} />;
  if (pin.tur === 'google') return <GoogleYeriPini pin={pin} />;
  if (pin.tur === 'kategori') return <KategoriPini pin={pin} etiketGizli={!!etiketGizli} />;
  if (pin.tur === 'v40') return <V40Pini pin={pin} etiketGizli={!!etiketGizli} />;
  if (pin.tur === 'kuyruk') return <Kuyruk pin={pin} />;
  if (pin.tur === 'genelDurak') return <GenelDurak pin={pin} />;
  if (pin.tur === 'aday') {
    const puan = puanMetni(pin.puan);
    return (
      <View style={[s.hap, pin.secili && s.hapSecili]} collapsable={false}>
        {puan ? <Text style={[s.yildiz, pin.secili && { color: renk.zemin }]}>★ {puan} ·</Text> : null}
        <Text style={[s.hapMetin, pin.secili && { color: renk.zemin }]} numberOfLines={1}>
          {pin.etiket}
        </Text>
      </View>
    );
  }
  if (pin.tur === 'etiket') {
    // #65 / #95 (docs/05 §4, LegChips11): bacak süre hapı — beyaz zemin, pin gölgesi, 22 px, 10,5 px / 800 metin, solda 12 px
    // glif: yürüme `yuru` siyah, araba `araba` rota tonunda. Genişlik sabit (hapGenisligi); glif `glifAyri` ile dışarıda çizilebilir.
    const araba = pin.etiketIkon === 'araba';
    const metin = pin.etiket ?? '';
    return (
      <View style={[s.bacakHap, s.golge, { width: hapGenisligi(metin) }, pin.secili && s.bacakHapSecili, etiketGizli && s.gorunmez, durt && s.durtme]} collapsable={false}>
        {glifAyri || !pin.etiketIkon ? (
          <View style={s.bacakGlifYuva} />
        ) : (
          <PinIkonu ad={pin.etiketIkon} boyut={HAP_GLIF_PX} renk={araba ? pin.renk : renk.metin} kalinlik={2.2} onYuklendi={onYuklendi} />
        )}
        <Text style={s.bacakMetin} numberOfLines={1}>
          {metin}
        </Text>
      </View>
    );
  }
  if (pin.tur === 'konum') {
    return (
      <View style={s.konumHalka} collapsable={false}>
        <View style={s.konumNokta} />
      </View>
    );
  }
  if (pin.tur === 'otel') {
    return (
      <View style={[s.otel, { backgroundColor: pin.renk }]} collapsable={false}>
        <PinIkonu ad="ev" boyut={EV_PX} renk={renk.zemin} kalinlik={2.2} onYuklendi={onYuklendi} />
      </View>
    );
  }
  const kareSecili = seciliKareMi(pin);
  const cap = pin.secili && !kareSecili ? (pin.boy ?? 28) : pinCapi(pin);
  const igne = igneOlcusu(pin);
  const daire = { width: cap, height: cap, borderRadius: cap / 2 };
  // #136: durak pini köşeli kare (köşe 9; seçili 11), 3 px beyaz kenar; seçili Mandalina + Gece kenar.
  const kare = { width: cap, height: cap, borderRadius: Math.round((11 * cap) / 38) };
  const puan = puanMetni(pin.puan);
  const yorum = yorumKisa(pin.yorumSayisi);
  const kRenk = pin.kategoriRenk ?? renk.metin;
  const gorsel = pinGorseli(pin);
  return (
    <View style={[s.sutun, durt && s.durtme]} collapsable={false}>
      {yalnizEtiket ? (
        // Daire ayrı image işaretçisinde: dairenin yerinde boşluk; seçili iğnede etiket doğrudan ucun altında (çapa uç).
        pin.secili ? null : <View style={{ width: cap, height: cap }} />
      ) : gorsel ? (
        // #67 incelemesi 🔴2: PNG'si olan pin (öneri / listede / tamamlanan / otel) web'de ve native yedekte aynı PNG ile çizilir —
        // kenar payı (gölge, rozet) negatif kenar boşluğuyla taşar; yerleşim kutusu daire / iğne ölçüsünde kalır (çapa aynı).
        <PngPin gorsel={gorsel} secili={!!pin.secili} cap={pinCapi(pin)} igne={igne} onYuklendi={() => onYuklendi?.(pinPngAnahtari(pin) ?? '')} />
      ) : kareSecili ? (
        // #136 (kanvas Temel): seçili / sıradaki durak — 38 px Mandalina kare, 3 px Gece kenar, Lacivert 15 px numara; çapa merkez.
        <View style={[s.kare, kare, s.kareSecili]} collapsable={false}>
          <Text style={[s.kareMetin, { fontSize: 15, color: renk.metin }]}>{pin.etiket ?? ''}</Text>
        </View>
      ) : pin.secili ? (
        // #65 / #67 🔴1: seçili Keşfet pini iğne biçimi (görünüm yedeği) — PNG iğnesiyle aynı yol: Gece 6,5 px alt vuruş + 2,5 px
        // beyaz kenar; 14 px numara. Çapa uç (pinCapasi).
        <View style={[s.igne, { width: igne.en, height: igneGorunenBoy(igne) }]} collapsable={false}>
          <IgneSvg dolgu={pin.tamam ? renk.basari : pin.renk} olcu={igne} />
          <View style={[s.igneBas, { width: igne.en, height: igne.en }]}>
            {pin.tamam ? <PinIkonu ad="tik" boyut={17} renk={renk.zemin} kalinlik={2.4} onYuklendi={onYuklendi} /> : <Text style={s.igneMetin}>{pin.etiket ?? ''}</Text>}
          </View>
        </View>
      ) : pin.tamam ? (
        // #42 KK7: tamamlanan durak yeşil + tik.
        <View style={[s.daire, daire, { backgroundColor: renk.basari }]} collapsable={false}>
          <PinIkonu ad="tik" boyut={IKON_PX} renk={renk.zemin} kalinlik={2.4} onYuklendi={onYuklendi} />
        </View>
      ) : pin.tur === 'oneri' || pin.tur === 'bos' ? (
        // #53: beyaz daire, kategori renginde 2 px kenar, kategori ikonu. #66: küçük pin 20 px, 1,5 px kenar, 11 px glif.
        <View style={[s.daire, daire, s.beyaz, { borderColor: kRenk }, pin.kucuk && s.kucuk]} collapsable={false}>
          <PinIkonu ad={pin.ikon ?? 'kamera'} boyut={pin.kucuk ? 11 : IKON_PX} renk={kRenk} kalinlik={2.1} onYuklendi={onYuklendi} />
          {pin.oneCikan ? <YildizRozeti /> : null}
        </View>
      ) : pin.tur === 'listede' ? (
        // #61 §4: listede = kategori renginde dolu daire + beyaz kategori ikonu (kategori yoksa #53: siyah + ✓).
        <View style={[s.daire, daire, { backgroundColor: pin.ikon && pin.kategoriRenk ? pin.kategoriRenk : renk.metin }]} collapsable={false}>
          <PinIkonu ad={pin.ikon && pin.kategoriRenk ? pin.ikon : 'tik'} boyut={IKON_PX} renk={renk.zemin} kalinlik={pin.ikon && pin.kategoriRenk ? 2.1 : 2.4} onYuklendi={onYuklendi} />
          {pin.oneCikan ? <YildizRozeti /> : null}
        </View>
      ) : pin.tur === 'durak' && (pin.opaklik ?? 1) >= 1 ? (
        // #136: güne atanmış durak = gün renginde köşeli kare (30, köşe 9), 3 px beyaz kenar, 13 px numara (sarıda Lacivert).
        <View style={[s.kare, kare, { backgroundColor: pin.renk }]} collapsable={false}>
          {pin.etiket ? <Text style={[s.kareMetin, { color: renk.zemin }]}>{pin.etiket}</Text> : null}
        </View>
      ) : (
        // #61 §5: diğer günlerin durakları numarasız küçük nokta (soluk).
        <View style={[s.daire, daire, { backgroundColor: pin.renk }]} collapsable={false}>
          {pin.etiket ? <Text style={s.daireMetin}>{pin.etiket}</Text> : null}
        </View>
      )}
      <View style={[s.etiketKutu, { height: etiketYuksekligi(detay) }, pin.secili && { marginTop: IGNE.etiketPayi }]}>
        {pin.ad && !etiketGizli ? (
          <View style={s.etiketZemin}>
            {/* #47 D14: tamamlanan pin de adını gösterir (gri). */}
            <Text style={[s.etiket, pin.tamam && { color: renk.ikincil }]} numberOfLines={1}>
              {kisaAd(pin.ad)}
            </Text>
            {detay && puan ? (
              <Text style={s.detay} numberOfLines={1}>
                <Text style={{ color: renk.vurgu }}>★</Text> {puan}
                {yorum ? ` · ${yorum}` : ''}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * #835 KK4 (UX önerileri kanvası `YerEkle_v24_TumIl`): tüm il görünümünün pini — 30 pt beyaz daire, 2,5 pt Lacivert (#152A6B)
 * kenar, 13/800 Lacivert liste numarası, gölge 0 2 5 %25. Listede: Mandalina dolgu ve kenar, 13 pt Gece tik (3,2). Otel: 28 pt
 * Lacivert daire, 2 pt beyaz kenar, 15 pt beyaz ev (gölge 0 1 3 %30). Vurgulu (seçili) daire Lacivert dolgu, beyaz numara;
 * vurgulu tikli daire Lacivert dolgu, Mandalina tik (vurgu biçimi #842'de Ürün kabul etti).
 * Başka üyenin eklediği yerde v18 avatarı (#769) sağ üstte.
 */
function V24Daire({ pin, etiketGizli = false }: { pin: HaritaPini; etiketGizli?: boolean }) {
  if (pin.hapRozet === 'ev') {
    return (
      <View style={s.v18Pay} collapsable={false}>
        <View style={[s.v24Ev, s.v18KucukGolge]}>
          <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={renk.zemin} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M4 11l8-6 8 6v9H4z" />
            <Path d="M10 20v-5h4v5" />
          </Svg>
        </View>
      </View>
    );
  }
  const tik = pin.hapRozet === 'tik';
  const arkadas = pin.arkadas;
  // #908 KK6 (kanvas `Harita_v32_Zoom` orta): kısa ad dairenin sağında (12/800, beyaz hale), sabit genişlikte kutuda
  // (`daireAdGenisligi`); çapa dairenin merkezi (`v18Capasi(p, adGorunur)`). Çakışırsa ad gizlenir, numara kalır.
  const ad = pin.ad && !etiketGizli ? kisaAd(pin.ad) : null;
  const daire = (
    <View>
      <View testID="v24-daire" style={[s.v24Daire, s.v24Golge, tik && s.v24DaireTik, pin.secili && s.v24DaireSecili]}>
        {tik ? (
          // Vurgulu tikli daire: Lacivert dolgu, Mandalina tik (numaralının vurgusuyla aynı dil; listede bilgisi kalır).
          <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={pin.secili ? renk.vurgu : renk.metin} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M5 12.5l4.5 4.5L19 7.5" />
          </Svg>
        ) : (
          <Text style={[s.v24DaireMetin, pin.secili && { color: renk.zemin }]}>{pin.etiket ?? ''}</Text>
        )}
      </View>
      {arkadas ? (
        <View testID="daire-avatar" style={[s.v24Avatar, !arkadas.harf && s.v18AvatarGizli]}>
          {arkadas.harf ? <Text style={s.v18GunAvatarMetin}>{arkadas.harf}</Text> : null}
        </View>
      ) : null}
    </View>
  );
  return (
    <View style={[s.v18Pay, arkadas && s.v24AvatarPay, ad ? s.daireAdSatir : null]} collapsable={false}>
      {daire}
      {ad ? (
        <Text testID="daire-ad" style={[s.daireAd, { width: daireAdGenisligi(ad) }]} numberOfLines={1}>
          {ad}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * #908 KK1 · KK7 (kanvas `Harita_v32_Secili` · `Harita_v32_Zoom` yakın): iki satırlı hap — beyaz, köşe 16, dolgu 5 / 11 / 5 / 5,
 * 22 pt rozet (Lacivert daire + beyaz numara · Mandalina daire + Gece tik), ad 13/800 Gece, alt satır 11/600 #5B6178, gölge
 * 0 2 8 %20. Seçili: Lacivert zemin, beyaz ad, #C9D2F2 alt satır, beyaz rozet + Lacivert numara (ekli yerde Mandalina tik
 * kalır, KK8), gölge %35, %12 büyük. Ucu (alt orta) konumda.
 */
function IkiSatirHap({ pin }: { pin: HaritaPini }) {
  const secili = !!pin.secili;
  const { olcek: k } = ikiSatirHapOlcusu(pin);
  const tik = pin.hapRozet === 'tik';
  const alt = pin.hapAlt ?? '';
  const rozet = IKI_SATIR.rozet * k;
  return (
    <View style={{ padding: IKI_SATIR_PAY }} collapsable={false}>
      <View
        testID={secili ? 'pin-secili' : 'pin-iki-satir'}
        style={[
          s.ikiSatir,
          {
            paddingTop: IKI_SATIR.dolguDikey * k,
            paddingBottom: IKI_SATIR.dolguDikey * k,
            paddingLeft: IKI_SATIR.dolguSol * k,
            paddingRight: IKI_SATIR.dolguSag * k,
            borderRadius: IKI_SATIR.kose * k,
            gap: IKI_SATIR.aralik * k,
          },
          secili && s.ikiSatirSecili,
        ]}>
        <View style={{ width: rozet, height: rozet, borderRadius: rozet / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: tik ? renk.vurgu : secili ? renk.zemin : renk.ana }}>
          {tik ? (
            <Svg width={12 * k} height={12 * k} viewBox="0 0 24 24" fill="none" stroke={renk.metin} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M5 12.5l4.5 4.5L19 7.5" />
            </Svg>
          ) : (
            <Text style={[s.ikiSatirNo, { fontSize: 11 * k, color: secili ? renk.ana : renk.zemin }]}>{pin.etiket ?? ''}</Text>
          )}
        </View>
        <View>
          <Text style={[s.ikiSatirAd, { fontSize: 13 * k, lineHeight: IKI_SATIR.adSatir * k }, secili && { color: renk.zemin }]} numberOfLines={1}>
            {kisaAd(pin.hapMetin ?? '')}
          </Text>
          {alt ? (
            <Text style={[s.ikiSatirAlt, { fontSize: 11 * k, lineHeight: IKI_SATIR.altSatir * k }, secili && { color: haritaV32.seciliAlt }]} numberOfLines={1}>
              {alt}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/**
 * #1373 KK1 (kanvas `Plan_v13_Genel`): Plan genel bakış durağı — 24 pt gün renginde daire, 2 pt beyaz kenar, numarasız; gölge
 * `0 1 3 rgba(14,20,48,.25)`. Görünümlü işaretçi (PNG yok), web ve native aynı bileşen; gölge pay içinde (Android bitmap'i görünüm
 * sınırında keser). Çapa merkez.
 */
function GenelDurak({ pin }: { pin: HaritaPini }) {
  return (
    <View style={s.genelDurakPay} collapsable={false}>
      <View testID="genel-durak" style={[s.genelDurak, { backgroundColor: pin.renk }]} />
    </View>
  );
}

/**
 * #908 KK5 · #955 KK1 (kanvas `Harita_v32_Zoom` uzak): bölge kümesi — 32 pt içerik + 2 pt beyaz kenar = 36 pt Lacivert hap, köşe 16, dolgu 4 / 12, aralık
 * 7; solda 24 pt beyaz daire içinde sayı (12/800 Lacivert), bölge adı 13/800 beyaz; gölge 0 2 6 %28. Çapa merkez.
 */
function BolgeKumesi({ pin }: { pin: HaritaPini }) {
  return (
    <View style={{ padding: BOLGE_KUME_PAY }} collapsable={false}>
      <View testID="bolge-kume" style={s.bolgeKume}>
        <View style={s.bolgeKumeSayi}>
          <Text style={s.bolgeKumeSayiMetin}>{pin.etiket ?? ''}</Text>
        </View>
        <Text style={s.bolgeKumeAd} numberOfLines={1}>
          {kisaAd(pin.hapMetin ?? '')}
        </Text>
      </View>
    </View>
  );
}

/**
 * #758 KK4–KK5 (UX önerileri kanvası `YerEkle_v18_Acilis` · `YerEkle_v18_Secili`): Yer ekle v18 pinleri — görünümlü işaretçi
 * (PNG yok; Android bitmap'i imza değişince yeniden alınır, `isaretciImzasi`). Hap: 30 pt beyaz, köşe 15, sol 5 / sağ 10, 13/800
 * Lacivert ad, solda 20 pt rozet (lacivert daire + 11/800 beyaz numara · Mandalina daire + Lacivert tik); seçili lacivert
 * dolgu, beyaz ad; otel: lacivert hap, 16 pt beyaz ev, "Otel" (sol 6, aralık 5). Nokta: 14 pt lacivert, 2 pt beyaz kenar.
 * Küme: 34 pt lacivert balon, 3 pt %90 beyaz kenar, 13/800 beyaz sayı. Gölge pay içinde (bitmap sınırında kesilmesin).
 * #758 KK8: gün dairesi 22 pt gün renginde, 2 pt beyaz kenar, 11/800 numara (gün renginin üstündeki yazı rengi), küçük gölge;
 * %90 opaklık işaretçide (`opaklik`). KK9: başka üyenin eklediği listedeki hapta sağ üst köşede dıştan 24 pt Gece avatar (üstten −2;
 * 2 pt beyaz kenar, 10/800 beyaz baş harf; adı gizli üyede baş harfsiz gri).
 */
function V18Pin({ pin }: { pin: HaritaPini }) {
  if (pin.tur === 'gun') {
    const gunArkadas = pin.arkadas;
    return (
      // #776 KK4: avatar taşması için pay her yanda eşit (çapa daire merkezinde kalır). Avatar dairenin KARDEŞİ: mutlak konum
      // kenarsız sarmalayıcıdan ölçülür (dairenin 2 pt kenarının içinden değil), taşma tam sağdan 8 / üstten 10. %90 opaklık
      // (`opaklik`) yalnız dairede; avatar tam opak (işaretçi opaklığı `isaretciOpakligi` ile 1).
      <View style={[s.v18Pay, gunArkadas && s.v18GunAvatarPay]} collapsable={false}>
        <View testID="gun-sarmal" style={s.v18GunSarmal}>
          <View testID="gun-daire" style={[s.v18Gun, s.v18KucukGolge, { backgroundColor: pin.renk, opacity: pin.opaklik ?? 1 }]}>
            <Text style={[s.v18GunMetin, { color: renk.zemin }]}>{pin.etiket ?? ''}</Text>
          </View>
          {gunArkadas ? (
            <View testID="gun-avatar" style={[s.v18GunAvatar, !gunArkadas.harf && s.v18GunAvatarGizli]}>
              {gunArkadas.harf ? <Text style={s.v18GunAvatarMetin}>{gunArkadas.harf}</Text> : null}
            </View>
          ) : null}
        </View>
      </View>
    );
  }
  if (pin.tur === 'nokta') {
    return (
      <View style={s.v18Pay} collapsable={false}>
        <View style={[s.v18Nokta, s.v18KucukGolge]} />
      </View>
    );
  }
  if (pin.tur === 'kume') {
    return (
      <View style={s.v18Pay} collapsable={false}>
        <View style={[s.v18Kume, s.v18Golge]}>
          <Text style={s.v18KumeMetin}>{pin.etiket ?? ''}</Text>
        </View>
      </View>
    );
  }
  const ev = pin.hapRozet === 'ev';
  const koyu = ev || !!pin.secili;
  const arkadas = pin.arkadas;
  return (
    <View style={[s.v18HapPay, arkadas && s.v18AvatarPay]} collapsable={false}>
      <View style={[s.v18Hap, s.v18Golge, ev && s.v18OtelHap, koyu && { backgroundColor: renk.ana }]}>
        {ev ? (
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={renk.zemin} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M4 11l8-6 8 6v9H4z" />
            <Path d="M10 20v-5h4v5" />
          </Svg>
        ) : pin.hapRozet === 'tik' ? (
          <View style={[s.v18Rozet, { backgroundColor: renk.vurgu }]}>
            <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={renk.metin} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M5 12.5l4.5 4.5L19 7.5" />
            </Svg>
          </View>
        ) : pin.hapRozet === 'numara' ? (
          <View style={[s.v18Rozet, { backgroundColor: renk.ana }]}>
            <Text style={s.v18RozetMetin}>{pin.etiket ?? ''}</Text>
          </View>
        ) : null}
        <Text style={[s.v18HapMetin, koyu && { color: renk.zemin }]} numberOfLines={1}>
          {kisaAd(pin.hapMetin ?? '')}
        </Text>
        {arkadas ? (
          <View testID="hap-avatar" style={[s.v18Avatar, !arkadas.harf && s.v18AvatarGizli]}>
            {arkadas.harf ? <Text style={s.v18AvatarMetin}>{arkadas.harf}</Text> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * #964: kategori dairesi — kategori renginde 26 pt, 2 pt beyaz kenar, 13 pt beyaz glif (2,2); eklendi: Mandalina + Gece tik.
 * #1057 KK2 (`buyuk`, kanvas r50 `Harita_v39_Kart` seçili): 34 pt, 3 pt beyaz kenar, 16 pt glif, gölge 0 2 8 %40.
 */
function KategoriDairesi({ pin, buyuk = false }: { pin: HaritaPini; buyuk?: boolean }) {
  const tik = pin.hapRozet === 'tik';
  const yollar = tik ? ['M5 12.5l4.5 4.5L19 7.5'] : V37_GLIFLER[pin.glif ?? 'diger'];
  const glif = buyuk ? KATEGORI_SECILI.glif : KATEGORI_PIN.glif;
  return (
    <View testID={tik ? 'kategori-daire-tik' : 'kategori-daire'} style={[buyuk ? s.kategoriDaireBuyuk : s.kategoriDaire, buyuk ? s.kategoriGolgeBuyuk : s.kategoriGolge, { backgroundColor: tik ? renk.vurgu : pin.renk }]}>
      <Svg width={glif} height={glif} viewBox="0 0 24 24" fill="none" stroke={tik ? renk.metin : renk.zemin} strokeWidth={tik ? 3.2 : 2.2} strokeLinecap="round" strokeLinejoin="round">
        {yollar.map((d) => (
          <Path key={d} d={d} />
        ))}
      </Svg>
    </View>
  );
}

/**
 * #985 KK2: pin adının beyaz halesi iki katman. Kanvas `0 0 3px #FFF`'i dört kez üst üste koyar; RN'de metin gölgesi tek katman
 * (web'de tek `text-shadow`), açık zeminde (park yeşili, yol) yetmiyordu. Arkada aynı metnin ekran okuyucudan gizli bir kopyası
 * aynı gölgeyle durur; iki gölge üst üste haleyi koyulaştırır. Web ve yerelde aynı yol. Ad Gece (#191F2E) — beyaz hale üstünde
 * 16:1; hale zemini açtıkça kontrast 4,5:1'in üstünde kalır.
 */
export const HALE_KATMANI = 2;
/** #1469 KK1: web'de (react-native-web) satır kırmayan, taşanı kesmeyen yazı; native'de gerek yok. */
const WEB_TEK_SATIR = Platform.OS === 'web' ? ({ whiteSpace: 'nowrap', overflow: 'visible' } as unknown as TextStyle) : null;
/** #1479 KK4: `enBuyukCarpan` sistem yazı büyütmesinin sınırı (`maxFontSizeMultiplier`); yazı ve hale kopyası aynı sınırda. */
function HaleliAd({ testID, kutuStili, metinStili, children, kesme = true, enBuyukCarpan }: { testID: string; kutuStili?: StyleProp<ViewStyle>; metinStili: StyleProp<TextStyle>; children: string; kesme?: boolean; enBuyukCarpan?: number }) {
  // #1285 KK5b: bölge adı (`kesme={false}`) tek satıra kesilmez; genişliği ölçülen genişlik, sığmayan ad "…" olmaz.
  const satir = kesme ? 1 : undefined;
  // #1469 KK1: web'de `numberOfLines` olmadan da tek satır (iki kelimeli ad "KARA GÖL" kırılmaz); kesme ve "…" yok.
  const tekSatir = kesme ? null : WEB_TEK_SATIR;
  return (
    <View style={kutuStili}>
      {Array.from({ length: HALE_KATMANI - 1 }, (_, i) => (
        <Text key={i} testID={`${testID}-hale`} style={[metinStili, tekSatir, s.haleKopya]} numberOfLines={satir} maxFontSizeMultiplier={enBuyukCarpan} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
          {children}
        </Text>
      ))}
      <Text testID={testID} style={[metinStili, tekSatir]} numberOfLines={satir} maxFontSizeMultiplier={enBuyukCarpan}>
        {children}
      </Text>
    </View>
  );
}

/**
 * #964 KK1 · KK2 (UX önerileri kanvası r47 `Harita_v37_Isimli`): Yer ekle ve sihirbaz önerisi — numarasız kategori dairesi +
 * yanında ad (12/800 Gece, beyaz hale, daireden 5 pt); ad sağda, sağa sığmazsa solda (`adSolda`), hiç sığmazsa gizli; pin kalır.
 * #1057 KK2 seçili (kanvas r50 `Harita_v39_Kart`): 34 pt daire (3 pt beyaz kenar, 16 pt glif) + 6 pt sağında Lacivert ad hapı
 * (26 pt, köşe 13, yatay dolgu 10, ad 13/800 beyaz); numara ve ikinci satır yok. Çapa dairenin merkezi (`kategoriCapasi`).
 */
function KategoriPini({ pin, etiketGizli }: { pin: HaritaPini; etiketGizli: boolean }) {
  if (pin.secili) {
    const k = KATEGORI_SECILI;
    const pay = kategoriSeciliPaylari();
    return (
      <View style={{ paddingLeft: pay.sol, paddingRight: pay.sag, paddingVertical: pay.dikey }} collapsable={false}>
        <View testID="pin-secili" style={[s.kategoriSecili, { gap: k.aralik }]}>
          <KategoriDairesi pin={pin} buyuk />
          {/* #1065 KK10: adı olmayan (listedeki adsız) pinde Lacivert ad hapı yok; yalnız seçili daire. */}
          {kategoriSeciliHapVar(pin) ? (
            <View testID="pin-secili-hap" style={s.kategoriSeciliHap}>
              <Text style={[s.kategoriSeciliAd, { width: kategoriSeciliMetinGenisligi(pin) }]} numberOfLines={1}>
                {seciliHapAdi(pin.hapMetin ?? pin.ad ?? '')}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    );
  }
  const ad = pin.ad && !etiketGizli ? kisaAd(pin.ad) : null;
  const adMetni = ad ? (
    <HaleliAd testID={pin.adSolda ? 'kategori-ad-sol' : 'kategori-ad'} metinStili={[s.kategoriAd, { width: daireAdGenisligi(ad), textAlign: pin.adSolda ? 'right' : 'left' }]}>
      {ad}
    </HaleliAd>
  ) : null;
  return (
    <View style={[s.kategoriSatir, { padding: KATEGORI_PIN.pay }]} collapsable={false}>
      {pin.adSolda ? adMetni : null}
      <KategoriDairesi pin={pin} />
      {pin.adSolda ? null : adMetni}
    </View>
  );
}


/** Kanvas `Harita_v40_PinDili`: otelin yatak ikonu (24 × 24, 2 çizgi). */
const V40_YATAK = 'M3 18V8M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5';
const V40_TIK = 'M5 12.5l4.5 4.5L19 7.5';

/**
 * #1285 Harita v40 (UX önerileri kanvası r52 `Harita_v40_PinDili` · `_Genel` · `_Uzak` · `_Secili`): Google tarzı pin dili.
 * - `pin`: 24 pt kategori dairesi (2 pt beyaz kenar, gölge 0 1 3 %35), 12 pt beyaz glif (2,3 çizgi); en sevilende sağ üstte 11 pt
 *   turuncu nokta (1,5 beyaz kenar, 3 pt taşar); ad 4 pt ötede, AYNI RENKTE 12/700, beyaz hale;
 * - `nokta`: 12 pt kategori noktası, 2 pt beyaz kenar, gölge 0 1 2 %30;
 * - `listende`: 26 pt turuncu daire + 13 pt Gece tik (3,2 çizgi); ad Gece 12/800;
 * - `otel`: 28 pt Lacivert kare (köşe 8, 2 beyaz kenar) + 15 pt yatak; ad "Otelin" Lacivert 12/800;
 * - `bolgeAdi`: 13/800 BÜYÜK harf, harf aralığı 0,06 em, #5F6368, beyaz hale;
 * - seçili (her biçimde): 38 × 50 kırmızı damla (#E5483B, 1 pt #B3261E kenar, başta r 8 #B3261E çember), 16 pt beyaz glif (2,4
 *   çizgi); ad 13/800 #B3261E, damlanın ortasından 22 pt sağda, başın hizasında. Çapa damlanın ucu (`v40Capasi`).
 */
function V40Pini({ pin, etiketGizli }: { pin: HaritaPini; etiketGizli: boolean }) {
  const pay = V40.pay;
  if (pin.secili) {
    const d = V40.damla;
    const ad = v40DamlaAdi(pin);
    const adEn = v40DamlaAdGenisligi(pin);
    return (
      <View testID="v40-damla" style={{ padding: pay, width: 2 * pay + d.en + (adEn ? d.adX - d.en / 2 + adEn : 0), height: 2 * pay + d.boy }} collapsable={false}>
        <Svg width={d.en} height={d.boy} viewBox="0 0 38 50">
          <Path d="M19 49C19 49 3 30 3 18A16 16 0 0 1 35 18C35 30 19 49 19 49Z" fill={haritaV40.secili} stroke={haritaV40.seciliKenar} strokeWidth={1} />
          <Circle cx={19} cy={18} r={8} fill={haritaV40.seciliKenar} />
        </Svg>
        <View style={[s.v40DamlaGlif, { left: pay + (d.en - d.glif) / 2, top: pay + d.glifUst }]}>
          <V40Glif pin={pin} boyut={d.glif} kalinlik={2.4} />
        </View>
        {ad ? (
          <HaleliAd testID="v40-damla-ad" kutuStili={[s.v40DamlaAd, { left: pay + d.en / 2 + d.adX, top: pay + d.basY - d.adSatir / 2 }]} metinStili={[s.v40DamlaAdMetin, { width: adEn }]}>
            {ad}
          </HaleliAd>
        ) : null}
      </View>
    );
  }
  if (pin.v40Bicim === 'bolgeAdi') {
    const ad = pin.hapMetin ?? '';
    return (
      <View style={{ padding: pay }} collapsable={false} pointerEvents="none">
        <HaleliAd testID="v40-bolge-adi" kesme={false} enBuyukCarpan={V40_BOLGE_ADI_YAZI_CARPANI} metinStili={[s.v40BolgeAdi, { minWidth: v40BolgeAdGenisligi(ad) }]}>
          {ad}
        </HaleliAd>
      </View>
    );
  }
  if (pin.v40Bicim === 'googleNokta') {
    // #1285 KK9b (kanvas `Harita_v40_Kategori`): adı sığmayan Google yeri — 12 pt gri nokta, 2 pt beyaz kenar, %80.
    return (
      <View style={{ padding: pay }} collapsable={false}>
        <View testID="v40-google-nokta" style={[s.v40Nokta, s.v40GoogleNokta]} />
      </View>
    );
  }
  if (pin.v40Bicim === 'google') {
    // #1285 KK9b (kanvas `Harita_v40_Kategori` · `_PinDili` "Google'ın yeri"): 16 pt gri daire (%85) içinde 9 pt beyaz halka
    // (r 3,5, 2,4 çizgi); ad 3 pt ötede gri 11/600, beyaz hale. Ad yalnız ekranda (PRD §7).
    const gAd = pin.ad && !etiketGizli ? kisaAd(pin.ad) : null;
    const gAdMetni = gAd ? (
      <HaleliAd testID={pin.adSolda ? 'v40-google-ad-sol' : 'v40-google-ad'} metinStili={[s.v40GoogleAd, { width: daireAdGenisligi(gAd, 'gri'), textAlign: pin.adSolda ? 'right' : 'left' }]}>
        {gAd}
      </HaleliAd>
    ) : null;
    return (
      <View style={[s.v40Satir, s.v40GoogleSatir, { padding: pay }]} collapsable={false}>
        {pin.adSolda ? gAdMetni : null}
        <View testID="v40-google" style={s.v40Google}>
          <Svg width={V40.googleGlif} height={V40.googleGlif} viewBox="0 0 24 24" fill="none" stroke={renk.zemin} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <Circle cx={12} cy={12} r={3.5} />
          </Svg>
        </View>
        {pin.adSolda ? null : gAdMetni}
      </View>
    );
  }
  if (pin.v40Bicim === 'nokta') {
    return (
      <View style={{ padding: pay }} collapsable={false}>
        <View testID="v40-nokta" style={[s.v40Nokta, { backgroundColor: pin.renk }]} />
      </View>
    );
  }
  const ad = pin.ad && !etiketGizli ? kisaAd(pin.ad) : null;
  const listende = pin.v40Bicim === 'listende';
  const otel = pin.v40Bicim === 'otel';
  const adRengi = listende ? renk.metin : otel ? haritaV40.otel : pin.renk;
  const adMetni = ad ? (
    <HaleliAd testID={pin.adSolda ? 'v40-ad-sol' : 'v40-ad'} metinStili={[listende || otel ? s.v40AdKalin : s.v40Ad, { color: adRengi, width: daireAdGenisligi(ad), textAlign: pin.adSolda ? 'right' : 'left' }]}>
      {ad}
    </HaleliAd>
  ) : null;
  const r = v40Yaricap(pin);
  const govde = otel ? (
    <View testID="v40-otel" style={[s.v40Otel, s.v40Golge]}>
      <Svg width={V40.otelGlif} height={V40.otelGlif} viewBox="0 0 24 24" fill="none" stroke={renk.zemin} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Path d={V40_YATAK} />
        <Circle cx={7} cy={11} r={1.6} />
      </Svg>
    </View>
  ) : listende ? (
    <View testID="v40-listende" style={[s.v40Daire, s.v40Golge, { width: 2 * r, height: 2 * r, borderRadius: r, backgroundColor: renk.vurgu }]}>
      <Svg width={V40.listendeGlif} height={V40.listendeGlif} viewBox="0 0 24 24" fill="none" stroke={renk.metin} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
        <Path d={V40_TIK} />
      </Svg>
    </View>
  ) : (
    <View testID="v40-pin" style={[s.v40Daire, s.v40Golge, { width: 2 * r, height: 2 * r, borderRadius: r, backgroundColor: pin.renk }]}>
      <V40Glif pin={pin} boyut={V40.pinGlif} kalinlik={2.3} />
      {pin.enSevilen ? <View testID="v40-en-sevilen" style={s.v40Rozet} /> : null}
    </View>
  );
  return (
    <View style={[s.v40Satir, { padding: pay }]} collapsable={false}>
      {pin.adSolda ? adMetni : null}
      {govde}
      {pin.adSolda ? null : adMetni}
    </View>
  );
}

function V40Glif({ pin, boyut, kalinlik }: { pin: HaritaPini; boyut: number; kalinlik: number }) {
  const otel = pin.v40Bicim === 'otel';
  const listende = pin.v40Bicim === 'listende';
  return (
    <Svg width={boyut} height={boyut} viewBox="0 0 24 24" fill="none" stroke={renk.zemin} strokeWidth={kalinlik} strokeLinecap="round" strokeLinejoin="round">
      {otel ? (
        <>
          <Path d={V40_YATAK} />
          <Circle cx={7} cy={11} r={1.6} />
        </>
      ) : listende && !pin.glif ? (
        <Path d={V40_TIK} />
      ) : (
        V37_GLIFLER[pin.glif ?? 'diger'].map((d) => <Path key={d} d={d} />)
      )}
    </Svg>
  );
}

/**
 * #1057 KK1 (UX önerileri kanvası r50 `Harita_v39_Kart`, not `nKur39`): yana ayrılan pinin gerçek konumu — 6 pt koyu nokta
 * (#2B3245) ve pinin dairesinin merkezine uzanan 1,5 pt çizgi (aynı renk, %60). Çizgi pinin altında kalır (pinZ 0).
 * #1118 KK3 (kanvas r50 `Harita_v39_KuyrukNoktasi`): noktanın çevresinde her durumda 2 pt beyaz halka (toplam 10 pt; lacivert
 * yığın hapının üstünde de seçilir), çizginin altında 3,5 pt beyaz, uçları yuvarlak hale. Sıra alttan üste: hale, çizgi, halka, nokta.
 */
function Kuyruk({ pin }: { pin: HaritaPini }) {
  // #1057 D1: görünüm yalnız nokta + çizginin kutusu kadar (çevrede dokunuş yutmaz); çapa noktanın merkezi (`kuyrukGeometrisi`).
  const g = kuyrukGeometrisi(pin.kuyruk);
  const donus = g.cizgi.aci !== 0 && { transform: [{ rotate: `${g.cizgi.aci}deg` }] };
  const halkaCap = KUYRUK_NOKTA + 2 * KUYRUK_HALKA;
  const cizgiVar = g.cizgi.en > 0 && g.cizgi.boy > 0;
  return (
    <View testID="pin-kuyruk" style={{ width: g.en, height: g.boy }} collapsable={false} pointerEvents="none">
      {cizgiVar ? <View testID="pin-kuyruk-hale" style={[s.kuyrukHale, { left: g.hale.x, top: g.hale.y, width: g.hale.en, height: g.hale.boy, borderRadius: g.hale.boy / 2 }, donus]} /> : null}
      {cizgiVar ? <View testID="pin-kuyruk-cizgi" style={[s.kuyrukCizgi, { left: g.cizgi.x, top: g.cizgi.y, width: g.cizgi.en, height: g.cizgi.boy }, donus]} /> : null}
      <View testID="pin-kuyruk-halka" style={[s.kuyrukHalka, { left: g.nokta.x - halkaCap / 2, top: g.nokta.y - halkaCap / 2 }]} />
      <View testID="pin-kuyruk-nokta" style={[s.kuyrukNokta, { left: g.nokta.x - KUYRUK_NOKTA / 2, top: g.nokta.y - KUYRUK_NOKTA / 2 }]} />
    </View>
  );
}

/**
 * #909 KK2 (UX önerileri kanvası `Harita_v32_Haritadan`): haritada dokunulan Google yeri — 34 pt Lacivert daire, 3 pt beyaz kenar,
 * 17 pt beyaz kategori glifi (2,2 çizgi), gölge 0 2 8 %35; altında 3 × 8 Lacivert sap (çapa sapın ucu, `v18Capasi`).
 * #964 KK6–KK7 (kanvas r48 `Harita_v37_GoogleDokunus`): tür henüz bilinmiyorsa (`glif` yok) konum ikonu; yanında ad (`hapMetin`)
 * 12/800 Gece, beyaz hale, daireden 5 pt sağda, dairenin ortasıyla aynı hizada.
 */
function GoogleYeriPini({ pin }: { pin: HaritaPini }) {
  // #1285 KK7 (kanvas r52 `Harita_v40_Secili`): dokunulan Google yeri de seçili kırmızı damla + kırmızı ad; tür bilinmiyorsa
  // (cevap gelmeden) konum ikonu. Aynı anda tek seçili (önerinin seçimi Google dokunuşunda kalkar).
  const pay = V40.pay;
  const d = V40.damla;
  const ad = v40DamlaAdi(pin);
  const adEn = v40DamlaAdGenisligi(pin);
  return (
    <View testID="google-yeri-pini" style={{ padding: pay, width: 2 * pay + d.en + (adEn ? d.adX - d.en / 2 + adEn : 0), height: 2 * pay + d.boy }} collapsable={false}>
      <Svg width={d.en} height={d.boy} viewBox="0 0 38 50">
        <Path d="M19 49C19 49 3 30 3 18A16 16 0 0 1 35 18C35 30 19 49 19 49Z" fill={haritaV40.secili} stroke={haritaV40.seciliKenar} strokeWidth={1} />
        <Circle cx={19} cy={18} r={8} fill={haritaV40.seciliKenar} />
      </Svg>
      <View testID={pin.glif ? 'google-yeri-glif' : 'google-yeri-konum'} style={[s.v40DamlaGlif, { left: pay + (d.en - d.glif) / 2, top: pay + d.glifUst }]}>
        <Svg width={d.glif} height={d.glif} viewBox="0 0 24 24" fill="none" stroke={renk.zemin} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
          {V37_GLIFLER[pin.glif ?? 'diger'].map((y) => (
            <Path key={y} d={y} />
          ))}
        </Svg>
      </View>
      {ad ? (
        <HaleliAd testID="google-yeri-ad" kutuStili={[s.v40DamlaAd, { left: pay + d.en / 2 + d.adX, top: pay + d.basY - d.adSatir / 2 }]} metinStili={[s.v40DamlaAdMetin, { width: adEn }]}>
          {ad}
        </HaleliAd>
      ) : null}
    </View>
  );
}


const s = StyleSheet.create({
  // #1285 (kanvas r52 `Harita_v40_PinDili`).
  v40Satir: { flexDirection: 'row', alignItems: 'center', gap: V40.adBosluk },
  v40Daire: { borderWidth: 2, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  v40Golge: { shadowColor: haritaV40.golge, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.35, shadowRadius: 3, elevation: 3 },
  v40Rozet: { position: 'absolute', right: -V40.rozetTasma, top: -V40.rozetTasma, width: V40.rozet, height: V40.rozet, borderRadius: V40.rozet / 2, backgroundColor: haritaV40.enSevilen, borderWidth: 1.5, borderColor: renk.zemin },
  v40GoogleNokta: { width: V40.googleNokta, height: V40.googleNokta, borderRadius: V40.googleNokta / 2, backgroundColor: haritaV40.googleNokta, opacity: 0.8 },
  v40GoogleSatir: { gap: V40.googleAdBosluk },
  v40Google: { width: V40.google, height: V40.google, borderRadius: V40.google / 2, backgroundColor: haritaV40.googlePin, opacity: 0.85, alignItems: 'center', justifyContent: 'center' },
  v40GoogleAd: { fontFamily: yazi.yari, fontSize: 11, lineHeight: V40.adSatir, color: haritaV40.googlePin, textShadowColor: '#ffffff', textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } },
  v40Nokta: { width: V40.nokta, height: V40.nokta, borderRadius: V40.nokta / 2, borderWidth: 2, borderColor: renk.zemin, shadowColor: haritaV40.golge, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.3, shadowRadius: 2, elevation: 2 },
  v40Otel: { width: V40.otel, height: V40.otel, borderRadius: 8, backgroundColor: haritaV40.otel, borderWidth: 2, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  v40Ad: { fontFamily: yazi.kalin, fontSize: 12, lineHeight: V40.adSatir, textShadowColor: '#ffffff', textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } },
  v40AdKalin: { fontFamily: yazi.ekstra, fontSize: 12, lineHeight: V40.adSatir, textShadowColor: '#ffffff', textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } },
  v40DamlaGlif: { position: 'absolute' },
  v40DamlaAd: { position: 'absolute' },
  v40DamlaAdMetin: { fontFamily: yazi.ekstra, fontSize: 13, lineHeight: V40.damla.adSatir, color: haritaV40.seciliKenar, textShadowColor: '#ffffff', textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } },
  v40BolgeAdi: { fontFamily: yazi.ekstra, fontSize: V40.bolgeAdiPunto, lineHeight: V40.bolgeAdiSatir, letterSpacing: V40.bolgeAdiAralik, textAlign: 'center', color: haritaV40.bolgeAdi, textShadowColor: '#ffffff', textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } },
  // #964 (kanvas `Harita_v37_Isimli`).
  kategoriSatir: { flexDirection: 'row', alignItems: 'center', gap: KATEGORI_PIN.bosluk },
  kategoriDaire: { width: KATEGORI_PIN.cap, height: KATEGORI_PIN.cap, borderRadius: KATEGORI_PIN.cap / 2, borderWidth: 2, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  kategoriGolge: { shadowColor: renk.metin, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.3, shadowRadius: 4, elevation: 3 },
  kategoriAd: { fontFamily: yazi.ekstra, fontSize: 12, lineHeight: DAIRE_AD_YUKSEKLIK, color: haritaV37.pinAdi, textShadowColor: '#ffffff', textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } },
  // #1057 KK2 (kanvas r50 `Harita_v39_Kart`): 34 pt daire + Lacivert ad hapı.
  kategoriDaireBuyuk: { width: KATEGORI_SECILI.cap, height: KATEGORI_SECILI.cap, borderRadius: KATEGORI_SECILI.cap / 2, borderWidth: KATEGORI_SECILI.kenar, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  kategoriGolgeBuyuk: { shadowColor: renk.metin, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.4, shadowRadius: 8, elevation: 6 },
  kategoriSecili: { flexDirection: 'row', alignItems: 'center' },
  kategoriSeciliHap: { height: KATEGORI_SECILI.hapBoy, paddingHorizontal: KATEGORI_SECILI.hapDolgu, borderRadius: KATEGORI_SECILI.kose, backgroundColor: renk.ana, justifyContent: 'center' },
  kategoriSeciliAd: { fontFamily: yazi.ekstra, fontSize: 13, lineHeight: 16, color: renk.zemin },
  // #1057 KK1: kuyruk — 6 pt nokta, 1,5 pt çizgi %60.
  kuyrukNokta: { position: 'absolute', width: KUYRUK_NOKTA, height: KUYRUK_NOKTA, borderRadius: KUYRUK_NOKTA / 2, backgroundColor: haritaV39.kuyruk },
  kuyrukCizgi: { position: 'absolute', backgroundColor: haritaV39.kuyruk, opacity: haritaV39.kuyrukCizgiOpaklik },
  // #1118 KK3 (kanvas `Harita_v39_KuyrukNoktasi`): noktanın 2 pt beyaz halkası (10 pt daire) ve çizginin 3,5 pt beyaz halesi.
  kuyrukHalka: { position: 'absolute', width: KUYRUK_NOKTA + 2 * KUYRUK_HALKA, height: KUYRUK_NOKTA + 2 * KUYRUK_HALKA, borderRadius: KUYRUK_NOKTA / 2 + KUYRUK_HALKA, backgroundColor: haritaV39.kuyrukHalka },
  kuyrukHale: { position: 'absolute', backgroundColor: haritaV39.kuyrukHalka },
  googlePay: { padding: GOOGLE_PIN.pay, alignItems: 'center' },
  googleSatir: { flexDirection: 'row', alignItems: 'flex-start' },
  googleSutun: { alignItems: 'center' },
  googleAd: { marginLeft: GOOGLE_PIN.adBosluk, marginTop: (GOOGLE_PIN.cap - DAIRE_AD_YUKSEKLIK) / 2 },
  // #985 KK2: halenin arka katmanı ön metnin tam altında.
  haleKopya: { position: 'absolute', left: 0, top: 0 },
  googleDaire: { width: GOOGLE_PIN.cap, height: GOOGLE_PIN.cap, borderRadius: GOOGLE_PIN.cap / 2, backgroundColor: renk.ana, borderWidth: 3, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  googleGolge: { shadowColor: renk.metin, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.35, shadowRadius: 4, elevation: 4 },
  googleSap: { width: 3, height: GOOGLE_PIN.sap, backgroundColor: renk.ana },
  v18Pay: { padding: 3 },
  genelDurakPay: { padding: GENEL_DURAK.pay },
  genelDurak: { width: GENEL_DURAK.cap, height: GENEL_DURAK.cap, borderRadius: GENEL_DURAK.cap / 2, borderWidth: 2, borderColor: renk.zemin, shadowColor: renk.metin, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.25, shadowRadius: 3, elevation: 2 },
  // #908 KK6: kısa adlı daire (ad sağda; solda görünmez eşi).
  daireAdSatir: { flexDirection: 'row', alignItems: 'center', gap: DAIRE_AD_BOSLUK },
  daireAd: { fontFamily: yazi.ekstra, fontSize: 12, lineHeight: DAIRE_AD_YUKSEKLIK, color: haritaV32.pinAdi, textShadowColor: '#ffffff', textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } },
  // #908 KK1 · KK7: iki satırlı hap.
  ikiSatir: { flexDirection: 'row', alignItems: 'center', backgroundColor: renk.zemin, shadowColor: renk.metin, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 4 },
  ikiSatirSecili: { backgroundColor: renk.ana, shadowOpacity: 0.35, elevation: 6 },
  ikiSatirNo: { fontFamily: yazi.ekstra },
  ikiSatirAd: { fontFamily: yazi.ekstra, color: renk.metin },
  ikiSatirAlt: { fontFamily: yazi.yari, color: anaV5.ikincil },
  // #908 KK5: bölge kümesi.
  bolgeKume: { height: BOLGE_KUME_YUKSEKLIK, paddingLeft: 4, paddingRight: 12, borderRadius: 16, borderWidth: 2, borderColor: renk.zemin, backgroundColor: renk.ana, flexDirection: 'row', alignItems: 'center', gap: 7, shadowColor: renk.metin, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.28, shadowRadius: 6, elevation: 4 },
  bolgeKumeSayi: { minWidth: 24, height: 24, paddingHorizontal: 4, borderRadius: 12, backgroundColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  bolgeKumeSayiMetin: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.ana },
  bolgeKumeAd: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.zemin },
  v24Daire: { width: 30, height: 30, borderRadius: 15, backgroundColor: renk.zemin, borderWidth: 2.5, borderColor: renk.ana, alignItems: 'center', justifyContent: 'center' },
  v24DaireTik: { backgroundColor: renk.vurgu, borderColor: renk.vurgu },
  v24DaireSecili: { backgroundColor: renk.ana, borderColor: renk.ana },
  v24DaireMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana },
  v24Golge: { shadowColor: renk.metin, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 2.5, elevation: 3 },
  v24Ev: { width: 28, height: 28, borderRadius: 14, backgroundColor: renk.ana, borderWidth: 2, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  // #769 avatarı dairede: 16 pt, sağdan 8 / üstten 10 taşar (gün dairesiyle aynı ölçü).
  v24AvatarPay: { padding: 10 },
  v24Avatar: { position: 'absolute', top: -10, right: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: renk.ana, borderWidth: 2, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  v18HapPay: { padding: V18_HAP_PAY },
  v18Hap: { height: V18_HAP_YUKSEKLIK, paddingLeft: 5, paddingRight: 10, borderRadius: V18_HAP_YUKSEKLIK / 2, backgroundColor: renk.zemin, flexDirection: 'row', alignItems: 'center', gap: 6 },
  v18OtelHap: { paddingLeft: 6, gap: 5 },
  v18Golge: { shadowColor: renk.metin, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.22, shadowRadius: 3, elevation: 3 },
  v18KucukGolge: { shadowColor: renk.metin, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.3, shadowRadius: 1.5, elevation: 2 },
  v18Rozet: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  v18RozetMetin: { fontFamily: yazi.ekstra, fontSize: 11, color: renk.zemin },
  v18HapMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.metin },
  v18Nokta: { width: 14, height: 14, borderRadius: 7, backgroundColor: renk.ana, borderWidth: 2, borderColor: renk.zemin },
  v18AvatarPay: { paddingHorizontal: V18_HAP_PAY + V18_AVATAR_TASMA },
  v18Avatar: { position: 'absolute', top: -2, right: -V18_AVATAR_TASMA, width: V18_AVATAR_CAP, height: V18_AVATAR_CAP, borderRadius: V18_AVATAR_CAP / 2, backgroundColor: renk.ana, borderWidth: 2, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  // #786 KK1: adı gizli üyenin avatarı hapta, v24 dairesinde ve gün dairesinde aynı gri (`yerEkleV18.gunsuz`, #C4C9D4).
  v18AvatarGizli: { backgroundColor: yerEkleV18.gunsuz },
  v18AvatarMetin: { fontFamily: yazi.ekstra, fontSize: 10, color: renk.zemin },
  v18Gun: { width: GUN_PIN_CAP, height: GUN_PIN_CAP, borderRadius: GUN_PIN_CAP / 2, borderWidth: 2, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  v18GunMetin: { fontFamily: yazi.ekstra, fontSize: 11 },
  // #776 KK4 (kanvas `YerEkle_v18_Haller` 3): 22 pt dairenin sağ üstünde dıştan 16 pt Gece avatar (sağdan 8, üstten 10 taşar),
  // 2 pt beyaz kenar, 8/800 beyaz baş harf; adı gizli üyede (#510) baş harfsiz gri #C4C9D4.
  v18GunAvatarPay: { padding: GUN_AVATAR_TASMA_UST },
  v18GunSarmal: { width: GUN_PIN_CAP, height: GUN_PIN_CAP },
  v18GunAvatar: { position: 'absolute', top: -GUN_AVATAR_TASMA_UST, right: -GUN_AVATAR_TASMA_SAG, width: GUN_AVATAR_CAP, height: GUN_AVATAR_CAP, borderRadius: GUN_AVATAR_CAP / 2, backgroundColor: renk.ana, borderWidth: 2, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  v18GunAvatarGizli: { backgroundColor: yerEkleV18.gunsuz },
  v18GunAvatarMetin: { fontFamily: yazi.ekstra, fontSize: 8, lineHeight: 10, color: renk.zemin },
  v18Kume: { width: 34, height: 34, borderRadius: 17, backgroundColor: renk.ana, borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center' },
  v18KumeMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.zemin },
  sutun: { alignItems: 'center', width: 140 },
  daire: { borderWidth: 2, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  kare: { borderWidth: 3, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  kareSecili: { backgroundColor: renk.vurgu, borderColor: renk.ana },
  kareMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.zemin },
  beyaz: { backgroundColor: renk.zemin, borderWidth: 2 },
  kucuk: { borderWidth: 1.5 },
  yildizRozet: { position: 'absolute', left: -4, top: -4, width: 15, height: 15, borderRadius: 7.5, backgroundColor: renk.vurgu, borderWidth: 1.5, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  // #65: seçili iğne (görünüm): baş 38 (2,5 kenar + 2 siyah halka ≈ kenar 4,5 karma), uç 45° döndürülmüş kare.
  igne: {},
  igneSvg: { position: 'absolute', left: -IGNE_PAY, top: -IGNE_PAY },
  igneBas: { position: 'absolute', left: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
  igneMetin: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.zemin },
  golge: { shadowColor: renk.metin, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.22, shadowRadius: 6, elevation: 3 },
  daireMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.zemin },
  // Etiket yüksekliği sabit (16 / detaylı 30) ki çapa hesabı (geo.pinCapasi) gizli/görünür fark etmesin.
  etiketKutu: { marginTop: 2, justifyContent: 'center', alignItems: 'center' },
  // #53: ad 11 px, beyaz hale (kutu yok).
  etiketZemin: { paddingHorizontal: 4, alignItems: 'center' },
  etiket: { fontFamily: yazi.kalin, fontSize: 11, lineHeight: 14, color: renk.metin, textShadowColor: '#ffffff', textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } },
  detay: { fontFamily: yazi.yari, fontSize: 10, lineHeight: 13, color: renk.ikincil, textShadowColor: '#ffffff', textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } },
  hap: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 30, paddingHorizontal: 8, paddingRight: 10, borderRadius: 999, backgroundColor: renk.zemin, maxWidth: 200 },
  hapSecili: { backgroundColor: renk.metin },
  hapMetin: { fontFamily: yazi.kalin, fontSize: 12, color: renk.metin },
  yildiz: { fontFamily: yazi.kalin, fontSize: 11, color: renk.vurgu },
  otel: { width: OTEL_KARE, height: OTEL_KARE, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  bacakHap: { flexDirection: 'row', gap: HAP_GLIF_BOSLUK_PX, height: HAP_YUKSEKLIK, paddingHorizontal: HAP_DOLGU_PX, borderRadius: HAP_YUKSEKLIK / 2, backgroundColor: renk.zemin, alignItems: 'center' },
  bacakGlifYuva: { width: HAP_GLIF_PX, height: HAP_GLIF_PX },
  // #101 KK2: seçili hap 2,5 px siyah çerçeve (çerçeve içe çizilir; genişlik/çapa değişmez).
  bacakHapSecili: { borderWidth: 2.5, borderColor: renk.metin },
  bacakMetin: { flex: 1, textAlign: 'center', fontFamily: yazi.ekstra, fontSize: 10.5, lineHeight: 14, color: renk.metin },
  gorunmez: { opacity: 0 },
  durtme: { paddingBottom: 1 },
  // #310 KK4 (kanvas `Harita_GeziGunu`): konum noktası Gece (#0E1430; Google mavisi gün 1 mavisine karışıyordu) — 22 px nokta,
  // 3,5 px beyaz kenar, 44 px Gece %14 hale.
  konumHalka: { width: KONUM_HALE, height: KONUM_HALE, borderRadius: KONUM_HALE / 2, backgroundColor: 'rgba(14,20,48,0.14)', alignItems: 'center', justifyContent: 'center' },
  konumNokta: { width: KONUM_HALKA, height: KONUM_HALKA, borderRadius: KONUM_HALKA / 2, backgroundColor: KONUM_RENGI, borderWidth: 3.5, borderColor: renk.zemin },
});
