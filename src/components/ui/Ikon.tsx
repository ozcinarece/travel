import type { ColorValue } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IkonAdi =
  | 'kesfet'
  | 'gunler'
  | 'program'
  | 'grup'
  | 'seyahatler'
  | 'yeni'
  | 'profil'
  // #181 (kanvas 23 · 27): seyahat içi 5 sekme (Gezi evi, Keşfet pusulası, Harcama cüzdanı, Sohbet balonu) ve Gezi sayfası
  // (bölüm oku, artı, otel yatağı, oy kalbi).
  | 'gezi'
  | 'pusulaCizgi'
  // #274 (kanvas 29e): seyahat içi "Yer ekle" sekmesi — artılı harita iğnesi.
  | 'yerEkle'
  | 'cuzdan'
  | 'sohbet'
  | 'ileri'
  | 'arti'
  | 'yatak'
  | 'kalpOy'
  // #182 (kanvas 24): "Sırayı düzenle" — karşılıklı oklar.
  | 'sirala'
  // #239 (kanvas 3d): davet linki hata halleri — wifi kapalı (A · Bağlanamadık), kırık bağlantı (B · Bu davet geçersiz).
  | 'wifiKapali'
  // #243 (kanvas 23c): Gezi sayfasının çevrimdışı şeridi — tam yaylı Wi-Fi, dolu nokta, çapraz çizgi.
  | 'cevrimdisi'
  | 'kirikBag'
  // #30 pin kategori ikonları (16 px çizgi)
  | 'agac'
  | 'catal'
  | 'fincan'
  | 'muze'
  | 'anit'
  | 'goz'
  | 'kare'
  | 'pin'
  | 'tik'
  | 'ev'
  // #39 görünüm anahtarı
  | 'dunya'
  // #47 B5: emoji yerine çizgi ikonlar
  | 'harita'
  | 'yurume'
  // #95 (docs/05 §1, kanvas LegChips11): bacak hapındaki yürüyen kişi (12 px).
  | 'yuru'
  | 'araba'
  // #97: ana sayfa arama, kalp (kaydet), paylaş.
  | 'ara'
  | 'kalp'
  | 'kalpDolu'
  | 'paylas'
  // #100: şehir rehberi hapı (kitap).
  | 'kitap'
  // #117: kilitli şehir çipi.
  | 'kilit'
  // #432 (`Sos_v6_Paylas`): "Hiçbir zaman paylaşılmaz" satırındaki yuvarlak köşeli kilit.
  | 'kilitV6'
  // #308 (kanvas `Sayfa_v7_Seyahat_*`): harita üstü Paylaş ve ⋯, kişiler "+", sohbet ipucu, Yol tarifi, Listem kalbi.
  | 'paylasV7'
  | 'dahaV7'
  | 'artiV7'
  | 'sohbetV7'
  | 'yolTarifiV7'
  | 'kalpV7'
  // #534 (UX önerileri kanvası `Plan_v7p_*`): Plan gün ekranının üst harita düğmesi, otel satırı, bacak ikonları ve satır oku.
  | 'haritaV7p'
  | 'yatakV7p'
  | 'arabaV7p'
  | 'yuruV7p'
  | 'okV7p'
  // #737 (UX önerileri kanvası `Yol_v15_Karsilastir`): Nasıl gidelim? kartlarında hızlı tren ve otobüs (araba `arabaV7p`).
  | 'trenV15'
  | 'otobusV15'
  // #780 (UX önerileri kanvası `Yol_v15_SohbetKarti` hal 3): Nasıl gidelim? Uçak seçeneği.
  | 'ucakV15'
  // #580 (UX önerileri kanvası `Dalga1_DurakCekmecesi` · `Dalga1_GecikmeBandi`): çekmecede Atla, Yarına taşı, Çıkar; gecikme
  // bandındaki saat.
  | 'atlaD1'
  | 'yarinaD1'
  | 'copD1'
  | 'saatD1'
  // #515 (`Sos_v6_Paylas` s.43): "Linkte senin adın görünür" satırındaki kişi.
  | 'kisiV6'
  // #69: filtre düğmesi (kaydırıcılar) ve dolu yıldız (öne çıkan).
  | 'filtre'
  | 'yildiz'
  | 'yukari'
  | 'asagi'
  | 'daha'
  | 'genislet'
  | 'daralt'
  // #53 pin kategori ikonları (20 px) + sürükle tutamacı + geri
  | 'kamera'
  | 'ibadet'
  | 'dag'
  | 'canta'
  | 'tutamac'
  | 'geri'
  // #141 seyahat içi menü: Listem (madde işaretli liste), Program (takvim), oy (başparmak), çöp (Çıkar).
  | 'liste'
  | 'takvim'
  | 'begen'
  | 'cop'
  // #905 (UX önerileri kanvası `Plan_v31_GunKaldir`): gün menüsünün "Durakları başka güne taşı" satırı (üç satır, sonuncusu kısa).
  | 'duraklariTasi'
  // #164 (kanvas 14): "Burada kalış" satırındaki kronometre.
  | 'saat'
  // #168 (kanvas 10 · 12): durak kartındaki Yol tarifi pusulası (dolu ibre).
  | 'pusula'
  // #183 (kanvas 25 · 25b · 25c): harcama kategorileri (ulaşım tramvayı, bilet), Bakiyeler kişileri, kapat (×).
  | 'tramvay'
  | 'bilet'
  | 'kisiler'
  | 'kapat'
  // #187: fiş galeriden — resim.
  | 'galeri'
  // #184 (kanvas 26): oylama çubukları, gönder.
  | 'grafik'
  | 'gonder'
  // #242 (kanvas 23d · Konum izni): satırdaki iğne (A · B), "Ayarları aç" dişlisi (B), Plan uyarısındaki bilgi dairesi (C).
  | 'konumIzin'
  // #310 KK4 (UX önerileri kanvası `Harita_GeziGunu`): haritadaki "Konumum" düğmesi — dolu nokta, halka, dört çentik.
  | 'konumum'
  // #329 (kanvas 24b): konumu güncellenemeyen durağın alt satırı — üstü çizili konum iğnesi.
  | 'konumYok'
  | 'ayarDisli'
  | 'bilgi'
  // #230 (kanvas 25e): Bakiyeler IBAN kutusu — Paylaş oku ve "Sohbette iste" balonu.
  | 'paylasIban'
  | 'sohbetIste'
  // #900 · #932 (UX önerileri kanvası r40 `Canta_v29_TabloRenk`, r46 `Canta_v36_*`): çanta kategori ikonları — Elektronik
  // (telefon), Belgeler (sayfa), Kişisel bakım (damla), Kıyafet (tişört), Kamp ekipmanı (çadır), Sağlık (ilk yardım), Plaj (güneş
  // ve dalga). Bebek, Çocuk, Yiyecek ve içecek, Diğer ve kullanıcının kategorileri için kanvasta ikon yok.
  | 'kElektronik'
  | 'kBelgeler'
  | 'kKisiselBakim'
  | 'kKiyafet'
  | 'kKamp'
  | 'kSaglik'
  | 'kPlaj'
  // #1153 (kanvas 25b): Harcama ekle kategori çiplerinde yemek (çatal-bıçak) ve diğer (alışveriş torbası), fiş düğmesinde kamera.
  | 'hYemek'
  | 'hDiger'
  | 'hFis';

type Props = {
  ad: IkonAdi;
  boyut?: number;
  renk: ColorValue;
  kalinlik?: number;
  /** #181: seçili sekmede çizgi renginde %18 dolgu (true); sayı verilirse o saydamlıkta (1 = tam dolu, ör. kendi oyun). */
  dolgu?: boolean | number;
};

/**
 * Kanvastaki çizgi ikonlar (#26): yazı tipi bağımlılığı yok, SVG olarak çizilir.
 * Yollar kanvas HTML'inden birebir (24×24 görünüm alanı, 2 px çizgi, yuvarlak uçlar).
 * #30: pin kategori ikonları aynı sette; 16 px'te çizilir (kalınlık 2,2).
 */
export function Ikon({ ad, boyut = 24, renk, kalinlik = 2, dolgu }: Props) {
  const dolguSaydam = dolgu === true ? 0.18 : typeof dolgu === 'number' ? dolgu : 0;
  const ortak = { stroke: renk, strokeWidth: kalinlik, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: dolguSaydam ? renk : 'none', fillOpacity: dolguSaydam || 1 };
  return (
    <Svg width={boyut} height={boyut} viewBox="0 0 24 24">
      {ad === 'konumum' ? (
        <>
          <Circle cx={12} cy={12} r={4} {...ortak} fill={renk} fillOpacity={1} />
          <Path d="M12 2v3M12 19v3M2 12h3M19 12h3" {...ortak} />
          <Circle cx={12} cy={12} r={8} {...ortak} />
        </>
      ) : ad === 'konumIzin' ? (
        <>
          <Path d="M12 21s-6-5.3-6-11a6 6 0 0 1 12 0c0 5.7-6 11-6 11z" {...ortak} />
          <Circle cx={12} cy={10} r={2.2} {...ortak} />
        </>
      ) : ad === 'konumYok' ? (
        <>
          <Path d="M12 21s-6-5.5-6-11a6 6 0 0 1 9.5-4.9M18 10c0 1.2-.3 2.4-.8 3.5" {...ortak} />
          <Path d="M3 3l18 18" {...ortak} />
        </>
      ) : ad === 'ayarDisli' ? (
        <>
          <Circle cx={12} cy={12} r={3} {...ortak} />
          <Path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" {...ortak} />
        </>
      ) : ad === 'bilgi' ? (
        <>
          <Circle cx={12} cy={12} r={9} {...ortak} />
          <Path d="M12 8v.5M12 11v5" {...ortak} />
        </>
      ) : ad === 'pusula' ? (
        <>
          <Circle cx={12} cy={12} r={9} {...ortak} />
          <Path d="M15.5 8.5l-2 5-5 2 2-5z" {...ortak} fill={renk} />
        </>
      ) : ad === 'grafik' ? (
        <Path d="M5 20V10M12 20V4M19 20v-7" {...ortak} />
      ) : ad === 'gonder' ? (
        <Path d="M4 12l16-8-6 16-2-7z" {...ortak} />
      ) : ad === 'hYemek' ? (
        <Path d="M6 3v8a3 3 0 0 0 3 3v7M9 3v8M3 3v8M17 3c-2 0-3 3-3 6v2h3v10" {...ortak} />
      ) : ad === 'hDiger' ? (
        <Path d="M6 8h12l1 12H5zM9 8V6a3 3 0 0 1 6 0v2" {...ortak} />
      ) : ad === 'hFis' ? (
        <>
          <Path d="M4 8h3l2-3h6l2 3h3v11H4z" {...ortak} />
          <Circle cx={12} cy={13} r={3} {...ortak} />
        </>
      ) : ad === 'tramvay' ? (
        <Path d="M5 16V12l2-5h10l2 5v4M3.5 16h17v3h-17z" {...ortak} />
      ) : ad === 'bilet' ? (
        <>
          <Path d="M4 8a2 2 0 0 0 2-2V5h12v1a2 2 0 0 0 2 2v8a2 2 0 0 0-2 2v1H6v-1a2 2 0 0 0-2-2z" {...ortak} />
          <Path d="M12 7v2M12 11v2M12 15v2" {...ortak} />
        </>
      ) : ad === 'kisiler' ? (
        <>
          <Circle cx={9} cy={8} r={3.5} {...ortak} />
          <Path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4.5-6.2" {...ortak} />
        </>
      ) : ad === 'kapat' ? (
        <Path d="M6 6l12 12M18 6L6 18" {...ortak} />
      ) : ad === 'galeri' ? (
        <>
          <Rect x={3} y={5} width={18} height={14} rx={2.5} {...ortak} />
          <Circle cx={9} cy={10} r={1.6} {...ortak} />
          <Path d="M21 16l-5-5-8 8" {...ortak} />
        </>
      ) : ad === 'saat' ? (
        <>
          <Circle cx={12} cy={13} r={8} {...ortak} />
          <Path d="M12 9v4l2.5 2M9 2h6" {...ortak} />
        </>
      ) : ad === 'liste' ? (
        <>
          <Path d="M9 6h11M9 12h11M9 18h11" {...ortak} />
          <Circle cx={4.5} cy={6} r={1.3} fill={renk} stroke="none" />
          <Circle cx={4.5} cy={12} r={1.3} fill={renk} stroke="none" />
          <Circle cx={4.5} cy={18} r={1.3} fill={renk} stroke="none" />
        </>
      ) : ad === 'takvim' ? (
        <>
          <Rect x={4} y={5} width={16} height={15} rx={3} {...ortak} />
          <Path d="M4 10h16M9 3v4M15 3v4" {...ortak} />
        </>
      ) : ad === 'begen' ? (
        <>
          <Path d="M7 11v9H4v-9h3z" {...ortak} />
          <Path d="M7 11l4-7a2 2 0 0 1 3 2l-1 4h5a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7" {...ortak} />
        </>
      ) : ad === 'cop' ? (
        <>
          <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" {...ortak} />
        </>
      ) : ad === 'duraklariTasi' ? (
        <>
          <Path d="M7 7h10M7 12h10M7 17h6" {...ortak} />
        </>
      ) : ad === 'kesfet' ? (
        <>
          <Path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" {...ortak} />
          <Circle cx={12} cy={10} r={2.5} {...ortak} />
        </>
      ) : ad === 'gunler' ? (
        <>
          <Rect x={3} y={5} width={18} height={16} rx={2} {...ortak} />
          <Path d="M3 10h18M8 3v4M16 3v4" {...ortak} />
        </>
      ) : ad === 'program' ? (
        <>
          <Circle cx={12} cy={12} r={9} {...ortak} />
          <Path d="M12 7v5l3 2" {...ortak} />
        </>
      ) : ad === 'grup' ? (
        <>
          <Circle cx={9} cy={8} r={3.5} {...ortak} />
          <Path d="M2.5 20a6.5 6.5 0 0 1 13 0" {...ortak} />
          <Circle cx={17} cy={9} r={3} {...ortak} />
          <Path d="M16 15.5a5 5 0 0 1 5.5 4.5" {...ortak} />
        </>
      ) : ad === 'seyahatler' ? (
        <>
          <Rect x={3} y={7} width={18} height={13} rx={2} {...ortak} />
          <Path d="M9 7V4h6v3M3 12h18" {...ortak} />
        </>
      ) : ad === 'yeni' ? (
        <>
          <Circle cx={12} cy={12} r={10} {...ortak} />
          <Path d="M12 7v10M7 12h10" {...ortak} strokeWidth={2.4} />
        </>
      ) : ad === 'agac' ? (
        <>
          <Path d="M12 3l5 7h-3l4 5H6l4-5H7l5-7z" {...ortak} />
          <Path d="M12 15v6" {...ortak} />
        </>
      ) : ad === 'catal' ? (
        <>
          <Path d="M7 3v6a2.5 2.5 0 0 0 5 0V3M9.5 3v18" {...ortak} />
          <Path d="M17 3c-1.7 1.2-2.5 3.5-2.5 6.5V13H17v8M17 3v10" {...ortak} />
        </>
      ) : ad === 'fincan' ? (
        <>
          <Path d="M4 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V8z" {...ortak} />
          <Path d="M16 10h2a2.5 2.5 0 0 1 0 5h-2M7 4.5v2M10 4.5v2M13 4.5v2" {...ortak} />
        </>
      ) : ad === 'muze' ? (
        <>
          <Path d="M3 9l9-5 9 5H3zM5 9v8M9.5 9v8M14.5 9v8M19 9v8M3 20h18" {...ortak} />
        </>
      ) : ad === 'anit' ? (
        <>
          <Path d="M12 2l3 4v9H9V6l3-4z" {...ortak} />
          <Path d="M7 15h10M6 21h12M8 15v6M16 15v6" {...ortak} />
        </>
      ) : ad === 'goz' ? (
        <>
          <Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" {...ortak} />
          <Circle cx={12} cy={12} r={3} {...ortak} />
        </>
      ) : ad === 'kare' ? (
        <>
          <Rect x={4} y={4} width={16} height={16} rx={2} {...ortak} />
          <Path d="M4 12h16M12 4v16" {...ortak} />
        </>
      ) : ad === 'pin' ? (
        <>
          <Path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" {...ortak} />
          <Circle cx={12} cy={10} r={2.5} {...ortak} />
        </>
      ) : ad === 'tik' ? (
        <Path d="M5 12.5l4.5 4.5L19 7.5" {...ortak} strokeWidth={kalinlik + 0.6} />
      ) : ad === 'dunya' ? (
        <>
          <Circle cx={12} cy={12} r={9} {...ortak} />
          <Path d="M3 12h18M12 3c2.8 3 4 6 4 9s-1.2 6-4 9c-2.8-3-4-6-4-9s1.2-6 4-9z" {...ortak} />
        </>
      ) : ad === 'harita' ? (
        // Katlanmış harita.
        <Path d="M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4zM9 4v13.5M15 6.5V20" {...ortak} />
      ) : ad === 'yurume' ? (
        <>
          <Circle cx={13} cy={4.5} r={1.8} {...ortak} />
          <Path d="M10 21l2-6 2.5 2.5V21M12 15l-1-5 3-1.5 2 3.5h2.5M11 10l-3 2v3" {...ortak} />
        </>
      ) : ad === 'yuru' ? (
        // #95 (docs/05 §1): yürüyen kişi — baş, gövde-bacak, kollar.
        <>
          <Circle cx={13.5} cy={4} r={1.7} {...ortak} />
          <Path d="M12.5 8l-1.5 5.5L9 20M11 13.5l3 3 1.5 4.5" {...ortak} />
          <Path d="M12.5 8l2.5 2.5 2.5-.5M12.5 8l-2.5 3-1.5 2.5" {...ortak} />
        </>
      ) : ad === 'ara' ? (
        <>
          <Circle cx={11} cy={11} r={6.5} {...ortak} />
          <Path d="M16 16l4.5 4.5" {...ortak} />
        </>
      ) : ad === 'kalp' ? (
        <Path d="M12 20.5l-7.4-7.3a4.6 4.6 0 0 1 6.5-6.5l.9.9.9-.9a4.6 4.6 0 0 1 6.5 6.5L12 20.5z" {...ortak} />
      ) : ad === 'kalpDolu' ? (
        <Path d="M12 20.5l-7.4-7.3a4.6 4.6 0 0 1 6.5-6.5l.9.9.9-.9a4.6 4.6 0 0 1 6.5 6.5L12 20.5z" {...ortak} fill={renk} />
      ) : ad === 'kilit' ? (
        <>
          <Path d="M6 11h12v10H6z" {...ortak} />
          <Path d="M8.5 11V7.5a3.5 3.5 0 0 1 7 0V11" {...ortak} />
        </>
      ) : ad === 'kilitV6' ? (
        <>
          <Rect x={5} y={11} width={14} height={10} rx={2} {...ortak} />
          <Path d="M8 11V7a4 4 0 0 1 8 0v4" {...ortak} />
        </>
      ) : ad === 'paylasV7' ? (
        <Path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6" {...ortak} />
      ) : ad === 'dahaV7' ? (
        <>
          <Circle cx={5} cy={12} r={1.6} {...ortak} fill={renk} />
          <Circle cx={12} cy={12} r={1.6} {...ortak} fill={renk} />
          <Circle cx={19} cy={12} r={1.6} {...ortak} fill={renk} />
        </>
      ) : ad === 'artiV7' ? (
        <Path d="M12 6v12M6 12h12" {...ortak} />
      ) : ad === 'sohbetV7' ? (
        <Path d="M4 5h16v11H9l-5 4z" {...ortak} />
      ) : ad === 'yolTarifiV7' ? (
        <Path d="M3 11l18-8-8 18-2-8z" {...ortak} />
      ) : ad === 'haritaV7p' ? (
        <>
          <Path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z" {...ortak} />
          <Path d="M9 4v14M15 6v14" {...ortak} />
        </>
      ) : ad === 'trenV15' ? (
        <>
          <Rect x={6} y={3} width={12} height={13} rx={3} {...ortak} />
          <Path d="M6 10h12M9 20l-2 2M15 20l2 2M9 13h.01M15 13h.01" {...ortak} />
        </>
      ) : ad === 'otobusV15' ? (
        <>
          <Rect x={4} y={4} width={16} height={13} rx={2} {...ortak} />
          <Path d="M4 11h16M7 20v-3M17 20v-3" {...ortak} />
        </>
      ) : ad === 'ucakV15' ? (
        <Path d="M12 3c1 0 1.5 1 1.5 2.5V19M10.5 19V5.5C10.5 4 11 3 12 3M4 14l6.5-3.5M20 14l-6.5-3.5M9 21l1.5-2h3L15 21" {...ortak} />
      ) : ad === 'yatakV7p' ? (
        <Path d="M4 18V8M4 13h16v5M8 13v-2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2" {...ortak} />
      ) : ad === 'arabaV7p' ? (
        <>
          <Path d="M5 16h14v-4l-2-5H7l-2 5z" {...ortak} />
          <Circle cx={8} cy={17} r={1.6} {...ortak} />
          <Circle cx={16} cy={17} r={1.6} {...ortak} />
        </>
      ) : ad === 'yuruV7p' ? (
        <>
          <Circle cx={13} cy={4} r={1.6} {...ortak} />
          <Path d="M10 21l2-6 3 3v4M8 12l2-4 4 1 2 3M10 8l-2 6" {...ortak} />
        </>
      ) : ad === 'okV7p' ? (
        <Path d="M9 6l6 6-6 6" {...ortak} />
      ) : ad === 'atlaD1' ? (
        <Path d="M5 12h11M12 7l5 5-5 5M20 5v14" {...ortak} />
      ) : ad === 'yarinaD1' ? (
        <>
          <Rect x={4} y={5} width={16} height={15} rx={2} {...ortak} />
          <Path d="M4 10h16M9 3v4M15 3v4M10 15h5M13 13l2 2-2 2" {...ortak} />
        </>
      ) : ad === 'copD1' ? (
        <Path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" {...ortak} />
      ) : ad === 'saatD1' ? (
        <>
          <Circle cx={12} cy={12} r={8.5} {...ortak} />
          <Path d="M12 7.5V12l3 2" {...ortak} />
        </>
      ) : ad === 'kalpV7' ? (
        <Path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" {...ortak} />
      ) : ad === 'kisiV6' ? (
        <>
          <Circle cx={12} cy={8} r={4} {...ortak} />
          <Path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" {...ortak} />
        </>
      ) : ad === 'kitap' ? (
        <>
          <Path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" {...ortak} />
          <Path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" {...ortak} />
        </>
      ) : ad === 'paylasIban' ? (
        <Path d="M12 3v13M7 8l5-5 5 5M5 14v6h14v-6" {...ortak} />
      ) : ad === 'sohbetIste' ? (
        <Path d="M4 5h16v11H9l-5 4z" {...ortak} />
      ) : ad === 'paylas' ? (
        <>
          <Path d="M12 3v12M8 7l4-4 4 4" {...ortak} />
          <Path d="M5 12v7h14v-7" {...ortak} />
        </>
      ) : ad === 'araba' ? (
        // #65: uzun bacak modu "araba" (taksi glifinin çatı ışığı olmayan hali; docs/05 §4).
        <>
          <Path d="M5 16V12l2-5h10l2 5v4M3.5 16h17v3h-17z" {...ortak} />
          <Circle cx={7.5} cy={19} r={1} {...ortak} />
          <Circle cx={16.5} cy={19} r={1} {...ortak} />
        </>
      ) : ad === 'filtre' ? (
        // #69 (kanvas KesfetFilter8): iki kaydırıcı.
        <>
          <Path d="M4 7h10M18 7h2M4 17h4M12 17h8" {...ortak} />
          <Circle cx={16} cy={7} r={2} {...ortak} />
          <Circle cx={10} cy={17} r={2} {...ortak} />
        </>
      ) : ad === 'yildiz' ? (
        // #69: dolu yıldız (öne çıkan rozeti / hızlı filtre).
        <Path d="M12 2l3 7 7 .6-5.3 4.6 1.7 7.1L12 17.6 5.6 21.3l1.7-7.1L2 9.6 9 9z" fill={renk} stroke="none" />
      ) : ad === 'yukari' ? (
        <Path d="M6 15l6-6 6 6" {...ortak} />
      ) : ad === 'asagi' ? (
        <Path d="M6 9l6 6 6-6" {...ortak} />
      ) : ad === 'daha' ? (
        <>
          <Circle cx={5.5} cy={12} r={1.3} {...ortak} fill={renk} />
          <Circle cx={12} cy={12} r={1.3} {...ortak} fill={renk} />
          <Circle cx={18.5} cy={12} r={1.3} {...ortak} fill={renk} />
        </>
      ) : ad === 'genislet' ? (
        <Path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" {...ortak} />
      ) : ad === 'daralt' ? (
        <Path d="M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7" {...ortak} />
      ) : ad === 'kamera' ? (
        <>
          <Path d="M4 8h3l1.5-2.5h7L17 8h3v11H4V8z" {...ortak} />
          <Circle cx={12} cy={13.5} r={3.5} {...ortak} />
        </>
      ) : ad === 'ibadet' ? (
        // Kubbeli yapı + kule.
        <>
          <Path d="M5 20v-6a5 5 0 0 1 10 0v6M3 20h18M10 9V7M19 20V8l-1.5-3L16 8v12" {...ortak} />
        </>
      ) : ad === 'dag' ? (
        <>
          <Path d="M3 19l6.5-11 4 6.5 2-3L21 19H3z" {...ortak} />
          <Circle cx={17.5} cy={6} r={1.5} {...ortak} />
        </>
      ) : ad === 'canta' ? (
        <>
          <Path d="M5 8h14l-1 12H6L5 8z" {...ortak} />
          <Path d="M9 10V7a3 3 0 0 1 6 0v3" {...ortak} />
        </>
      ) : ad === 'tutamac' ? (
        <Path d="M5 8h14M5 12h14M5 16h14" {...ortak} />
      ) : ad === 'geri' ? (
        <Path d="M15 5l-7 7 7 7" {...ortak} />
      ) : ad === 'ev' ? (
        <>
          <Path d="M3.5 11L12 4l8.5 7" {...ortak} />
          <Path d="M6 10v10h12V10M10 20v-6h4v6" {...ortak} />
        </>
      ) : ad === 'gezi' ? (
        <Path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" {...ortak} />
      ) : ad === 'yerEkle' ? (
        <>
          <Path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" {...ortak} />
          <Path d="M12 6.5v6M9 9.5h6" {...ortak} fill="none" />
        </>
      ) : ad === 'pusulaCizgi' ? (
        <>
          <Circle cx={12} cy={12} r={9} {...ortak} />
          <Path d="M15.5 8.5l-2 5-5 2 2-5z" {...ortak} />
        </>
      ) : ad === 'cuzdan' ? (
        <>
          <Path d="M3 7a2 2 0 0 1 2-2h13v4H5a2 2 0 0 1-2-2zM3 7v10a2 2 0 0 0 2 2h16v-8H5" {...ortak} />
          <Circle cx={16.5} cy={15} r={1.3} fill={renk} stroke="none" />
        </>
      ) : ad === 'sohbet' ? (
        <Path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4z" {...ortak} />
      ) : ad === 'ileri' ? (
        <Path d="M9 5l7 7-7 7" {...ortak} />
      ) : ad === 'arti' ? (
        <Path d="M12 5v14M5 12h14" {...ortak} />
      ) : ad === 'kElektronik' ? (
        <>
          <Rect x={7} y={3} width={10} height={18} rx={2} {...ortak} />
          <Path d="M11 18h2" {...ortak} />
        </>
      ) : ad === 'kBelgeler' ? (
        <>
          <Path d="M7 3h7l4 4v14H7z" {...ortak} />
          <Path d="M14 3v4h4M10 12h5M10 16h5" {...ortak} />
        </>
      ) : ad === 'kKisiselBakim' ? (
        <Path d="M12 3c3 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-6.5 6-11z" {...ortak} />
      ) : ad === 'kKiyafet' ? (
        <Path d="M8 4l4 2 4-2 4 4-3 3v9H7v-9L4 8z" {...ortak} />
      ) : ad === 'kKamp' ? (
        <>
          <Path d="M3 20L12 4l9 16z" {...ortak} />
          <Path d="M12 20l-3-6h6z" {...ortak} />
        </>
      ) : ad === 'kSaglik' ? (
        <>
          <Rect x={4} y={6} width={16} height={13} rx={2} {...ortak} />
          <Path d="M12 9v7M8.5 12.5h7" {...ortak} />
        </>
      ) : ad === 'kPlaj' ? (
        <>
          <Circle cx={12} cy={8} r={4} {...ortak} />
          <Path d="M12 2v1M12 13v1M5 8H4M20 8h-1M3 20c3-2 6-2 9 0s6 2 9 0" {...ortak} />
        </>
      ) : ad === 'yatak' ? (
        <>
          <Path d="M3 18V8M3 13h18v5M21 13a3 3 0 0 0-3-3h-7v3" {...ortak} />
          <Circle cx={7} cy={11} r={1.6} {...ortak} />
        </>
      ) : ad === 'kalpOy' ? (
        <Path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" {...ortak} />
      ) : ad === 'sirala' ? (
        <Path d="M7 7h11l-3-3M17 17H6l3 3" {...ortak} />
      ) : ad === 'wifiKapali' ? (
        <>
          <Path d="M2 8.8a15 15 0 0 1 4.2-2.6" {...ortak} />
          <Path d="M10.7 5.1A15 15 0 0 1 22 8.8" {...ortak} />
          <Path d="M5 12.6a10 10 0 0 1 5.2-2.6" {...ortak} />
          <Path d="M15.6 10.6A10 10 0 0 1 19 12.6" {...ortak} />
          <Path d="M8.5 16.4a5 5 0 0 1 7 0" {...ortak} />
          <Path d="M12 20h.01" {...ortak} />
          <Path d="M3 3l18 18" {...ortak} />
        </>
      ) : ad === 'cevrimdisi' ? (
        <>
          <Path d="M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0" {...ortak} />
          <Circle cx={12} cy={19} r={1.2} fill={renk} />
          <Path d="M3 3l18 18" {...ortak} />
        </>
      ) : ad === 'kirikBag' ? (
        <>
          <Path d="M9 15l6-6" {...ortak} />
          <Path d="M11 6l.5-.5a4.2 4.2 0 0 1 6 6l-.5.5" {...ortak} />
          <Path d="M13 18l-.5.5a4.2 4.2 0 0 1-6-6l.5-.5" {...ortak} />
          <Path d="M3 3l18 18" {...ortak} />
        </>
      ) : (
        <>
          <Circle cx={12} cy={8} r={4} {...ortak} />
          <Path d="M4 21a8 8 0 0 1 16 0" {...ortak} />
        </>
      )}
    </Svg>
  );
}
