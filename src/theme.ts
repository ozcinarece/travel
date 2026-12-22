// #136 Tripmate kimliği (kanvas "Marka kimliği" → Temel): Gece ana renk, Mandalina vurgu, Lacivert metin, Buz yüzey;
// başlık ve metin Figtree (başlık 800, düğme 700; #307). Jetonlar: docs/06-marka.md. Hex'ler KÜÇÜK harf (pin PNG anahtarları).

export const renk = {
  zemin: '#ffffff',
  /** Lacivert — metin. */
  metin: '#0e1430',
  /** Gövde metni: kart gövdesi, bilgi kutusu, paragraf (#336, kanvas 29a · 29h-A · 29e). */
  govde: '#232b48',
  /** Gri mavi — ikincil metin, açıklama. */
  ikincil: '#4a5274',
  /** Yer tutucu, pasif sekme ikonu. */
  soluk: '#6a7290',
  /** Google atfı ("Google Maps"): Google'ın izin verdiği gri (#342, kanvas 9b/9c). Başka yerde kullanılmaz. */
  atif: '#5e5e5e',
  /** Buz — yüzey: arama, ikincil düğme, alıntı, kart zemini. */
  yuzey: '#eef2ff',
  /** Çizgi — kenar ve ayraç. */
  ayrac: '#dde3f6',
  /** Boş / pasif kutu kenarı (kesik numara, boş onay kutusu); yönetim temasındaki `yerTutucu` ile aynı. */
  yerTutucu: '#b4bbd3',
  /** Gece — ana renk: birincil düğme, koyu kart, seçili sekme/çip, pin kenarı. */
  ana: '#152a6b',
  /** Koyu kart üstünde ikincil metin ve açık avatar. */
  anaAcik: '#c9d2f2',
  /** Mandalina — vurgu: Yeni düğmesi, rozet, sıradaki durak, Listeye ekle. Üstünde yazı Lacivert. */
  vurgu: '#ff7a1a',
  /** Açık Mandalina: kaydedilmiş kalp düğmesinin zemini (kanvas 29b). */
  vurguZemin: '#fff1e6',
  uyari: '#d93a2b',
  uyariZemin: '#fbe7e4',
  /** #464 Hata metni: uyariZemin üstündeki hata yazısı (kanvas Temel › RENKLER, #B42318; kontrast ≥ 4,5:1). Beyaz zeminde yazı, kenarlık, silme düğmesi uyari kalır. */
  uyariMetin: '#b42318',
  /** Başarı: Listede ✓ zemini / ikon metni. */
  basari: '#16a06e',
  basariMetin: '#0e7a52',
  basariZemin: '#e3f5ee',
  /** Harita arkasındaki ekran zemini (kanvas 3c). */
  haritaZemin: '#f1f3f8',
  /** Dikkat (turuncu): geçersiz davet ikon kutusu zemini ve çizgisi (kanvas 3d-B). */
  dikkatZemin: '#fff0e3',
  dikkat: '#b5500a',
} as const;

// Gün renkleri: `gunRenkleri` (#310 KK7, 6 renk, 7. günden sonra döner).
/** Kişi yüzleri (avatar zemini) sırası: Mandalina, Gece, Gece açık. */
export const yuzRenkleri = [renk.vurgu, renk.ana, renk.anaAcik] as const;
/** #407 (kanvas `Ana_v6_Arkadaslar`): Arkadaşlar sekmesindeki kişi yüzleri sırası: Lacivert, açık mavi, mor, petrol. */
export const arkadasRenkleri = [renk.ana, renk.anaAcik, '#7A3FC0', '#0E6A85'] as const;

/** #361 ana sayfa v5 (kanvas `Ana_v5_Var` · `Ana_v5_Yok` · `Ana_v5_Bitti`): panolardaki ikincil metin, çizgi ve satır zemini. */
export const anaV5 = {
  ikincil: '#5B6178',
  cizgi: '#E4E7EE',
  satirZemin: '#F6F7FA',
  /** #901 (UX önerileri kanvası `Ana_v30_AramaAlani`): "Nereye gitmek istersin?" kutusunun açık lacivert alanı. */
  aramaAlani: '#EEF1FA',
  /** "Sıradaki adım: …" turuncusu. */
  adim: '#C25200',
  /** Profil dairesi ve kapaksız küçük kapak zemini. */
  profilZemin: '#ECEEF2',
  ok: '#9AA1B2',
  /** Kart ♥ kayıtlıyken kenar (`Ana_v5_Ayrinti` §2). */
  kalpKenar: '#C25200',
  /** Kart ♥ dairesi (`Ana_v5_Ayrinti` §2). */
  kalpDaire: 'rgba(255,255,255,0.92)',
  /** #397 (`Sayfa_v5_SehirRehberi`): fotoğrafsız kapak ve 56 px mekan kutusunun zemini (ortada `ok` renginde kamera). */
  fotoYok: '#D9DDE5',
  /** #397: mekan satırındaki ince "+" dairesinin kenarı. */
  inceKenar: '#C3C9D6',
  /** #401 (`Ekran07cIlOnerileri`): yer satırındaki `neden` cümlesi. */
  nedenMetin: renk.govde,
  /** #445 (`Ekran07dDolulukTasma`): "K yer sığmıyor" metni ve gün çubuklarının arkasındaki taşma parçası (beyazda 4,6:1). */
  tasma: '#D93A2B',
  /** #432 (`Sos_v6_PaylasAcik`): "Paylaşımı kapat" kırmızı metin düğmesi. */
  kapat: '#B42318',
} as const;

/** #758 (UX önerileri kanvası `YerEkle_v18_Acilis`): Yer ekle v18 çekmecesi. */
export const yerEkleV18 = {
  /** "Eklendi" hapının metni ve tiki (açık Mandalina `renk.vurguZemin` üstünde). */
  eklendiMetin: '#B4520A',
  /** Çekmece tutamağı. */
  tutamak: '#D5DAE5',
  /** Bölge hapı ve "Listende N" hapının gölgesi. */
  golge: 'rgba(14,20,48,0.14)',
  /** #776 (`YerEkle_v18_Listende` · `YerEkle_v18_Haller`): güne atanmamış yerin noktası; gün dairesinde adı gizli üyenin avatarı. */
  gunsuz: '#C4C9D4',
  /** #776 KK1 (`YerEkle_v18_Listende`): "Çıkar" düğmesinin 1,5 pt gri çerçevesi. */
  cikarKenar: '#D5DAE5',
} as const;

/** #908 (UX önerileri kanvası `Harita_v32_Secili` · `Harita_v32_Zoom`): harita seçili durumu ve yakınlığa göre pinler. */
export const haritaV32 = {
  /** Seçili yerin liste satırı zemini (açık mavi). */
  seciliSatir: '#EEF3FF',
  /** Seçili satırın 3 pt sol çizgisi. */
  seciliCizgi: '#2F5BD3',
  /** Seçili (lacivert) pinin ikinci satırı ("Çarşı · ~4 dk"). */
  seciliAlt: '#C9D2F2',
  /** Orta seviyede numaralı dairenin yanındaki kısa ad. */
  pinAdi: '#2B3245',
} as const;

/**
 * #964 (UX önerileri kanvası r47 `Harita_v37_Isimli` · `Harita_v37_Liste`): Yer ekle ve sihirbaz haritasında numarasız
 * kategori pini ve liste satırının kategori dairesi. Kategori renkleri kanvastan (Doğa, Yemek, Tatlı ve kahve, Tarih, Çarşı);
 * kanvasta rengi olmayan kategoriler (Aktivite, Manzara, bilinmeyen) `yedek` (tasarım bekliyor).
 */
export const haritaV37 = {
  doga: '#0E7A52',
  yemek: '#B4520A',
  tatliKahve: '#9A5B00',
  tarih: '#7B4FE0',
  carsi: '#2F5BD3',
  /** Kanvas r48 `Harita_v37_Renkler`. */
  manzara: '#0B7285',
  aktivite: '#C2255C',
  /** Tanınmayan tür "Diğer": Lacivert (konum ikonu). */
  diger: '#152A6B',
  /** Google yerine dokunuşta cevap beklenirken kartın gri çizgileri (kanvas r48 `Harita_v37_GoogleDokunus`). */
  iskelet: '#E4E7EE',
  /** Pin yanındaki ad (12/800, beyaz hale). */
  pinAdi: '#0E1430',
  /** Google'ın kendi yer adları ve ikonları (11/700 gri; kanvas `Harita_v37_Isimli`). */
  googleAdi: '#7C8494',
  /** Alt sayfa başlığının sağındaki bilgi ("Listendekiler haritada ✓ ile", #1065 KK2; 13 #5B6178). */
  ikincil: '#5B6178',
} as const;

/**
 * #1020 Harita v38 (UX önerileri kanvası r48 `Harita_v38_TumYerler` · `Harita_v38_Liste`, not `nHarita38`): Google'ın bütün
 * yerleri haritada gri (ikon + ad 11/600 `googleAdi`); listede önerilerin altındaki "Yakındaki diğer yerler" bölümü — gri
 * ayraç (`ayracZemin`), satırda 28 pt gri daire (`googleIkonZemin`) içinde gri ikon (`googleAdi`), ince çerçeveli Ekle
 * (`inceCerceve`).
 */
export const haritaV38 = {
  googleAdi: '#5F6B7A',
  ayracZemin: '#F6F7F9',
  googleIkonZemin: '#EEF0F4',
  inceCerceve: '#C3C8D4',
} as const;

/**
 * #1057 Harita v39 (UX önerileri kanvası r50 `Harita_v39_Kart`, not `nKur39`): çakışan pinler yana ayrılınca gerçek konumda
 * kalan 6 pt nokta ve pine uzanan 1,5 pt çizgi (`kuyruk`, çizgi %60 opak); küçük kartta fotoğrafın altındaki "Foto: {yazar} ·
 * Google" atfı (11/14 #5B6178).
 * #1118 KK3 (kanvas r50 `Harita_v39_KuyrukNoktasi`): noktanın 2 pt halkası ile çizginin 3,5 pt halesi beyaz (`kuyrukHalka`);
 * uygulama zemininden (`renk.zemin`) bağımsız harita sabiti (#1133 KK7).
 */
export const haritaV39 = {
  kuyruk: '#2B3245',
  kuyrukCizgiOpaklik: 0.6,
  kuyrukHalka: '#ffffff',
  fotoAtif: '#5B6178',
} as const;

/**
 * #1285 Harita v40 (UX önerileri kanvası r52 `Harita_v40_Genel` · `_Uzak` · `_Kategori` · `_Secili` · `_PinDili`, not
 * `nHarita40`): Google Haritalar tarzı pin dili. Kategori renkleri (pin dairesi ve aynı renkte ad), en sevilen rozeti, seçili
 * kırmızı damla, otel karesi, uzakta bölge adı ve Google'a yakın zemin renkleri. Kanvasta v40 rengi olmayan kategoriler
 * (Manzara, Aktivite, "Diğer") v37 renginde kalır (tasarım bekliyor).
 */
export const haritaV40 = {
  doga: '#1E8E3E',
  yemek: '#E8710A',
  /** Tarih ve Müze aynı renk (KK2). */
  tarih: '#129EAF',
  tatliKahve: '#B3611B',
  carsi: '#1A73E8',
  /** En sevilen rozeti (11 pt) ve satırdaki "● En sevilen" (Mandalina). */
  enSevilen: '#FF7A1A',
  /** Seçili damla dolgusu, kenarı ve adı (KK7). */
  secili: '#E5483B',
  seciliKenar: '#B3261E',
  /** Otelin karesi ve adı (KK6). */
  otel: '#152A6B',
  /** Uzakta bölge adı (13/800, aralıklı; KK5). */
  bolgeAdi: '#5F6368',
  /** Pin gölgesi (kanvas `rgba(60,64,67,…)`). */
  golge: '#3C4043',
  /** Yer kartının eylem çipi kenarı ve kapat dairesi (kanvas `Harita_v40_Secili`). */
  cipKenar: '#DADCE0',
  kapatZemin: '#F1F3F4',
  /** Liste satırındaki Google yerinin gri daire ikonu (kanvas `Harita_v40_Kategori`). */
  googleIkon: '#5F6368',
  /** #1285 KK9b: haritada Google yerinin gri pini (16 pt daire, %85) ve adı 11/600 (kanvas `Harita_v40_Kategori` · `_PinDili`). */
  googlePin: '#5F6B7A',
  /** #1285 KK9b: adı sığmayan Google yerinin 12 pt gri noktası (%80, 2 pt beyaz kenar; kanvas `Harita_v40_Kategori`). */
  googleNokta: '#9AA0A6',
  /** Bölge seçici hapının zemini. */
  seciciZemin: '#F1F3F4',
  /** #1285 KK14 (kanvas `Harita_v40_FotoAtif` C): liste satırında fotoğrafsız Google yerinin 56 pt düz kutusu ve 24 pt ikonu. */
  googleKutu: '#F1F3F4',
  googleKutuIkon: '#80868B',
} as const;

/**
 * #1285 KK8 (kanvas r52 `Harita_v40_Genel` · `_BolgeSecici`, not `nHarita40b`): haritanın üst alanı ve bölge seçici. Arama kutusu
 * 50 pt / köşe 25 / gölge 0 1 4 rgba(60,64,67,.35), ipucu 15 #5B6178; açık hap Lacivert (`haritaV40.otel`) üstünde beyaz; perde
 * Gece %32; tutamak #D5DAE5; ayraç #E4E7EE.
 */
export const ustAlanV40 = {
  zemin: '#FFFFFF',
  yazi: '#0E1430',
  ikincil: '#5B6178',
  hapAcikYazi: '#FFFFFF',
  perde: 'rgba(14,20,48,0.32)',
  tutamak: '#D5DAE5',
  cizgi: '#E4E7EE',
  aramaYukseklik: 50,
} as const;

/**
 * #1000 (UX önerileri kanvası r49 `Iskelet_v49_Kesfet` · `Iskelet_v49_Gezilerim`, not "İskelet v49 kuralları"): yükleme
 * iskeleti. Blok zemini Buz, kartın içindeki yazı ve avatar yeri Çizgi; kart üstündeki avatar yerinin 2 pt kenarı beyaz.
 */
export const iskelet = { zemin: renk.yuzey, ic: renk.ayrac, kenar: renk.zemin } as const;

/** #405 alt menü sekme renkleri (`AltMenu`); #308 KK7 seyahat içi menü de aynı. */
// #403 madde 6 (UX önerileri kanvası `Ana_v6_*`): seçili olmayan sekme YAZISI `#5B6178` (kontrast 6,1:1); ikon çizgisi `pasif`.
export const altMenuRenk = { secili: renk.vurgu, pasif: '#8A91A3', pasifYazi: '#5B6178', cizgi: '#E4E7EE' } as const;

/** #308 (kanvas `Sayfa_v7_Seyahat_*`): seyahat sayfası v7. */
export const seyahatV7 = {
  /** Harita yüklenene kadar 260 pt alanın zemini. */
  haritaZemin: '#EEF0F4',
  /** Harita üstü beyaz düğmelerin gölgesi. */
  golge: 'rgba(14,20,48,0.12)',
  /** Kişiler satırındaki kesikli "+" dairesi. */
  kesikKenar: '#9AA6C8',
  /** Gezilen durağın tik dairesi. */
  tikZemin: '#E3F4EC',
  /** Kişi yüzleri: Mandalina, açık mavi, Gece (kanvas sırası). */
  yuzler: ['#FF7A1A', '#C9D2F2', '#152A6B'],
  /** Boş gün öneri satırındaki "+" dairesinin kenarı. */
  artiKenar: '#C3C9D6',
  /** #579 (kanvas `Dalga1_BuguneEkle`): Gece bildirimdeki "Geri al" yazı düğmesi (açık Mandalina; Gece üstünde ≥ 4,5:1). */
  geriAl: '#FFB27A',
} as const;

/**
 * #310 (UX önerileri kanvası `Harita_GeziGunu`): gezi günü haritası — alt kart, "Konumum" düğmesi, gün ilerleme hapı ve
 * "gerideyiz" bandı.
 */
export const geziHaritasi = {
  /** "SIRADAKİ · 14:10–15:00" etiketi. */
  etiket: '#C25200',
  /** Kalan yol, "Sonra" satırı ve "Açık" yazısı (nötr; yeşil yalnız "gezildi" anlamında, KK8). */
  ikincil: '#4A5274',
  /** Mekan rehberi ve ⋯ düğmelerinin kenarı. */
  kenar: '#DDE3F6',
  bantZemin: '#FFF4EB',
  bantKenar: '#FFB067',
} as const;

/** #242 (kanvas 23d · Konum izni): Bugün kartındaki izin satırı (Buz zemin, mavi iğne) ve Plan'daki uyarı (açık turuncu, kahve ikon). */
export const konumIzni = {
  ikon: '#2c64f5',
  planZemin: '#fff6e6',
  planIkon: '#b4531a',
} as const;

/** #329 (kanvas 24b · Konumu güncellenemeyen durak): alt satır ve ikonu, kesik bacak çizgisi, Şimdi kartının sarı ipucu ve
 * iki düğmesi (Yol tarifi Mandalina, Buradayım Buz zemin). */
export const konumsuzDurak = {
  /** Alt satır, bacak metni ve üstü çizili konum ikonu. */
  metin: '#4A5274',
  /** Konumsuz durağın ardındaki bacağın kesik çizgisi (2 px). */
  bacakCizgi: '#B4BBD3',
  ipucuZemin: '#FFF6E6',
  ipucuMetin: '#5C3D00',
  buradayimZemin: '#EEF2FF',
  buradayimMetin: '#152A6B',
  yolTarifiZemin: '#FF7A1A',
  yolTarifiMetin: '#0E1430',
} as const;

/** #667 (UX önerileri kanvası `Plan_v13_Genel` · `Plan_v13_Gun`): Plan genel bakışı ve gün detayı. */
export const planV13 = {
  /** Gün kartı zemini. */
  kartZemin: '#F6F7FA',
  /** Dolgu çubuğunun izi. */
  cubukIz: '#E1E5EE',
  /** Boş günün kesik çerçevesi. */
  bosKenar: '#9AA6C8',
  /** ⋯ düğmesi ve otel satırının yatak dairesi. */
  dugmeZemin: '#F2F4F8',
  /** Harita yüklenene kadar zemin. */
  haritaZemin: '#EEF0F4',
  /** Kart sağındaki ›. */
  ok: '#9AA1B2',
  /** Kişi yüzleri sırası (kanvas E · M · A): zemin ve baş harf. */
  yuzler: [
    { zemin: '#FFE3CC', harf: '#0E1430' },
    { zemin: '#C9D2F2', harf: '#152A6B' },
    { zemin: '#152A6B', harf: '#FFFFFF' },
  ],
  /** KK1 (`Plan_v13_Hazir`): "Planın hazır" davetiye kartı. */
  hazir: {
    /** Başlığın üstündeki 44 pt tik dairesi ve tik çizgisi. */
    tikZemin: '#E3F4EC',
    tik: '#16A06E',
    /** Kartın gölgesi. */
    kartGolge: '0 6px 24px rgba(14,20,48,0.12)',
    /** Gün çubuğunun izi (8 pt). */
    cubukIz: '#E8EBF2',
  },
} as const;

/** #905 (UX önerileri kanvası `Plan_v31_GunKaldir`): gün menüsü sayfası. */
export const gunMenusuV31 = {
  /** Sayfanın tutamağı (40 × 5). */
  tutamak: '#D5DAE5',
  /** Satırların alt çizgisi. */
  cizgi: '#E4E7EE',
  /** "K durak" ve açıklama. */
  ikincil: '#5B6178',
  /** "Bu günü kaldır" ikonu ve metni. */
  kaldir: '#D93A3A',
} as const;

/** #687 (UX önerileri kanvası `Gezilerim_v14_Dolu` · `Gezilerim_v14_Bos`): Gezilerim v14. */
export const gezilerimV14 = {
  /** Davet kartı ve "Arkadaşların nereye gitti" satırının zemini. */
  kutuZemin: '#F6F7FA',
  /** İkincil metin ("Şimdi değil", tarih satırları). */
  ikincil: '#5B6178',
  /** "Şimdi" etiketi. */
  simdi: '#16A06E',
  /** Fotoğraflı kartların alttan koyulaşan geçişi (Lacivert #0E1430). */
  gecis: '#0E1430',
  /** Satır sonundaki ›. */
  ok: '#9AA1B2',
  /** Kişi yüzleri sırası (kanvas E · M · A · D · K): zemin ve baş harf. */
  yuzler: [
    { zemin: '#FFE3CC', harf: '#0E1430' },
    { zemin: '#C9D2F2', harf: '#152A6B' },
    { zemin: '#152A6B', harf: '#FFFFFF' },
    { zemin: '#E3F4EC', harf: '#0E7A52' },
    { zemin: '#EFE5FA', harf: '#5B2DA0' },
  ],
  /** Boş haldeki arkadaş yüzleri (kanvas A · M). */
  arkadasYuzleri: [
    { zemin: '#152A6B', harf: '#FFFFFF' },
    { zemin: '#C9D2F2', harf: '#152A6B' },
  ],
} as const;

/** #580 (UX önerileri kanvası `Dalga1_DurakCekmecesi` · `Dalga1_GecikmeBandi`): durak çekmecesi ve gecikme bandı. */
export const durakCekmecesi = {
  /** Satır ikonlarının 36 pt dairesi. */
  ikonZemin: '#F2F4F8',
  /** "Çıkar" metni ve ikonu. */
  cikar: '#B42318',
  /** Gecikme bandı zemini, saat ikonu ve "N dk gerideyiz" metni (zeminde ≥ 4,5:1). */
  bantZemin: '#FFF4EB',
  bantIkon: '#C25200',
  bantMetin: '#8A3A00',
} as const;

/**
 * #361 KK7 (UX önerileri kanvası, `Ana_v5_Amaclar`): kapaksız gezi kartının amaca göre zemini, tepesi (%85 opak) ve
 * dairesi; daire üstünde beyaz ikon. Anahtarlar `features/icerik/amaclar.ts` ile aynı; `yok` = amacı olmayan gezi.
 */
export const amacTonlari = {
  kultur_tarih: { zemin: '#E6E0FA', tepe: '#A48BE8', daire: '#5B34B8' },
  lezzet: { zemin: '#FFE2CC', tepe: '#FF9A4D', daire: '#C25200' },
  doga: { zemin: '#D7F0E6', tepe: '#6CC59C', daire: '#16703C' },
  yavas: { zemin: '#D3F0EF', tepe: '#62C2C2', daire: '#0E6B73' },
  gece: { zemin: '#DDE1EF', tepe: '#7C88BC', daire: '#152A6B' },
  cocuklu: { zemin: '#FFF0C2', tepe: '#F5C04A', daire: '#8A5300' },
  yok: { zemin: '#ECEEF2', tepe: '#C3C9D6', daire: '#4B5563' },
} as const;
export type AmacTonu = keyof typeof amacTonlari;

/**
 * #310 KK7 (UX önerileri kanvası `Harita_GunRenkleri` → YENİ; Ece #309'da onayladı): gün renkleri. Pin, rota çizgisi ve gün
 * numarası aynı renkte; üstünde beyaz numara (her renkte ≥ 6:1). Turuncu (sıradaki) ve yeşil (gezildi) listede yok.
 */
export const gunRenkleri = ['#2350c4', '#7a3fc0', '#b3305e', '#0e6a85', '#6b5a1e', '#3e4a63'] as const;

export function gunRengi(gunIndex: number): string {
  return gunRenkleri[(gunIndex - 1) % gunRenkleri.length];
}

/**
 * #432 2/3b (`Sos_v6_Alici`): alıcı ekranındaki gün çipi noktası ve durak numarası dairesi (kanvasta 1–3. gün). 4. günden
 * sonra döner. Haritadaki pinler ikon sistemindeki gün renklerinde kalır (`gunRengi`).
 */
export const paylasimGunRenkleri = ['#2350C4', '#7A3FC0', '#B3305E'] as const;

export function paylasimGunRengi(gunIndex: number): string {
  return paylasimGunRenkleri[(gunIndex - 1) % paylasimGunRenkleri.length];
}

/**
 * #408 · #310 KK7 (UX önerileri kanvası `Harita_GunRenkleri` → YENİ; Ece #309'da onayladı): yeni gün renkleri. Hazır gezi
 * sayfasında (`Sayfa_v6_HazirGezi_Harita`) pin, rota ve durak numarası aynı renkte; üstünde beyaz numara (≥ 6:1). Turuncu ve
 * yeşil yalnız "sıradaki" ve "gezildi" anlamına ayrıldığı için listede yok. İlk üçü `paylasimGunRenkleri` ile aynı. #310 KK7'den
 * beri `gunRenkleri` ve `rotaRenkleri` de bu değerler.
 */
export const yeniGunRenkleri = ['#2350c4', '#7a3fc0', '#b3305e', '#0e6a85', '#6b5a1e', '#3e4a63'] as const;

export function yeniGunRengi(gunIndex: number): string {
  return yeniGunRenkleri[(gunIndex - 1) % yeniGunRenkleri.length];
}

/** #408 (UX önerileri kanvası `Sayfa_v6_HazirGezi_Harita` · `Sayfa_v5_HazirGezi_Kayik` · `Sayfa_v5_SeyahatimeAl`). */
export const hazirGeziV6 = {
  /** Üstteki harita (durum çubuğu dahil). */
  haritaBoy: 330,
  /** Harita üstündeki gün düğmelerinin gölgesi (dairelerinki `seyahatV7.golge`). */
  cipGolge: 'rgba(14,20,48,0.14)',
  /** Çekmecedeki ikinci kişi yüzü (ilki Gece). */
  yuzIkinci: '#8A91A3',
} as const;

/** #310 KK7: rota tonu = gün rengi (kanvas `Harita_GeziGunu`: pin ve çizgi aynı renk). Hex küçük harf: pin PNG anahtarı (`araba-<hex>`). */
export const rotaRenkleri = ['#2350c4', '#7a3fc0', '#b3305e', '#0e6a85', '#6b5a1e', '#3e4a63'] as const;

export function rotaRengi(gunIndex: number): string {
  return rotaRenkleri[(gunIndex - 1) % rotaRenkleri.length];
}

/** Tek aile Figtree (#307): metin 400–600, düğme `kalin` (700), başlık `baslik` (800). Eski adlar korunur. */
export const yazi = {
  normal: 'Figtree_400Regular',
  orta: 'Figtree_500Medium',
  yari: 'Figtree_600SemiBold',
  kalin: 'Figtree_700Bold',
  ekstra: 'Figtree_800ExtraBold',
  /** Ekran, kart ve bölüm başlıkları: Figtree 800 (#307). Harf aralığı için `baslikStili`. */
  baslik: 'Figtree_800ExtraBold',
} as const;

/** Yazı ölçeği (px): başlıklar Figtree 800, gerisi Figtree; etiket büyük harf 800. */
export const olcek = { ekran: 32, kart: 24, bolum: 20, metin: 16, alt: 14, etiket: 12 } as const;

/**
 * #307 KK1 (kanvas Temel · YAZI): başlık stili — Figtree 800, verilen boyut ve harf aralığı.
 * Kart (24) ve üstü −0,5; bölüm boyu (18–23) −0,3; daha küçük başlıklarda harf aralığı yok.
 */
export function baslikStili(boyut: number) {
  const letterSpacing = boyut >= olcek.kart ? -0.5 : boyut >= 18 ? -0.3 : 0;
  return { fontFamily: yazi.baslik, fontSize: boyut, letterSpacing } as const;
}

/** Köşeler: düğme/giriş 14 · kart 22 · rozet 8 · çip tam yuvarlak. */
export const kose = { dugme: 14, kart: 22, rozet: 8, cip: 999, alan: 12 } as const;

/** Gölge yok; yalnız harita üstündeki kart / panel / çekmece hafif gölgeli. */
export const haritaGolgesi = {
  shadowColor: renk.metin,
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.12,
  shadowRadius: 18,
  elevation: 6,
} as const;

export const bosluk = { kenar: 20, arasi: 12 } as const;

// PRD §11: dokunma hedefleri ≥ 44 pt.
export const minDokunma = 44;

/**
 * #312 KK3: görünüşü değişmeyen alçak bir düğmenin dokunma alanını dikeyde 44 pt'ye tamamlayan pay (`hitSlop`; yükseklik
 * 44 ve üstüyse 0). Android `hitSlop`'u üst görünümün sınırında keser: pay, düğmenin kabında da yer almalı.
 */
export function dikeyDokunmaPayi(yukseklik: number): { top: number; bottom: number } {
  const pay = Math.max(0, Math.ceil((minDokunma - yukseklik) / 2));
  return { top: pay, bottom: pay };
}

/** #737 (UX önerileri kanvası `Yol_v15_Karsilastir` · `Yol_v15_Taslak`): "Nasıl gidelim?" ve harcama taslağı. */
export const yolV15 = {
  /** İkincil metin (süre, alt satır, "N oy"). */
  ikincil: '#5B6178',
  /** Kart kenarı, stepper kenarı, sheet satır çizgisi. */
  cizgi: '#E4E7EE',
  /** Şehir çipi, segment zemini, kart ikon dairesi. */
  zemin: '#F6F7FA',
  /** Seçili segmentin gölgesi. */
  golge: 'rgba(14,20,48,0.12)',
  /** Kişi yüzleri sırası (kanvas M · E · A · D): zemin ve baş harf. */
  yuzler: [
    { zemin: '#C9D2F2', harf: '#152A6B' },
    { zemin: '#FFE3CC', harf: '#0E1430' },
    { zemin: '#152A6B', harf: '#FFFFFF' },
    { zemin: '#E3F4EC', harf: '#0E7A52' },
  ],
} as const;

/** #800 (UX önerileri kanvası `Canta_v20_Listem` · `Canta_v20_EsyaEkle` · `Canta_v20_Aktar` · `Canta_v20_Benim`): Çanta. */
/**
 * #1614 Bavul v55 (UX önerileri kanvası r58 `Bavul_v55_*`): bavul ekranı, "+ Eşya ekle" sayfası ve satır menüsünün renkleri
 * (kanvastan birebir).
 */
export const bavulV55 = {
  /** İkincil metin: alt satır, grup başlığı ve sayısı, bavuldaki eşyanın üstü çizili adı. */
  ikincil: '#5B6178',
  /** Soluk: "Eşya ekle" girişinin ve arama kutusunun yazısı, ⋯ simgesi. */
  soluk: '#8A91A3',
  /** Satır ve kutu çizgisi, tutamaç. */
  cizgi: '#E4E7EE',
  /** Boş yuvarlak ve boş seçim kutusunun kenarı. */
  bosKenar: '#C9CEDA',
  /** İki bölümlü seçicinin ve menü simgesi dairesinin zemini. */
  seciciZemin: '#F6F7FA',
  /** Az önce taşınan ya da menüsü açık satırın krem vurgusu. */
  krem: '#FFF4EB',
  /** "“X” yeni eşya" kutusunun zemini. */
  yeniZemin: '#FFFAF5',
  /** "Ben getiririm" yazısı (Mandalina çerçeve içinde). */
  benGetiririm: '#8A3D00',
  /** Getirilenlerde "bavulunda" onayı. */
  yesil: '#1F7A4A',
  /** "Bu geziden çıkar". */
  tehlike: '#B42318',
  /** Bildirimdeki "Geri al". */
  bildirimEylem: '#FFB27A',
  /** Sayfa perdesi (Lacivert %35). */
  perde: 'rgba(14,20,48,0.35)',
} as const;

export const cantaV20 = {
  /** İkincil metin: sayılar, grup başlığı, "Her gezi", etiket hapının yazısı, işaretli maddenin üstü çizili adı. */
  ikincil: '#5B6178',
  /** Satır ve grup başlığı alt çizgisi, alt düğme alanının üst çizgisi. */
  cizgi: '#E4E7EE',
  /** Seçili olmayan hap ve etiket hapı zemini, ilerleme çubuğunun boş kısmı. */
  hapZemin: '#F6F7FA',
  /** Boş onay dairesinin kenarı ve "+ Yeni" hapının kesik kenarı. */
  bosKenar: '#C3C8D4',
  /** Parça 2 (`Canta_v20_Ortak` · `Canta_v20_KimGetirecek`): üstlenilmeyen maddenin ve "Sonra"nın kesik dairesi. */
  kesik: '#9AA1B2',
  /** "Çantasında" / "Çantamda" yeşili ve "Çantamda" hapının zemini. */
  yesil: '#0E7A52',
  yesilZemin: '#E3F4EC',
  /** Seçicinin seçili yarısının gölgesi (0 1 3, Lacivert %12). */
  golge: '#0E1430',
  /** #993 KK1 (kanvas r47 `Canta_v37_KimGetirecek`): "Sen" her zaman Gece. */
  ben: { zemin: '#152A6B', harf: '#FFFFFF' },
  /** Diğer kişilerin yüzleri (kanvas A · M · D): zemin ve baş harf. Dört kişiye kadar kimse aynı renge düşmez (`cantaKisileri`). */
  yuzler: [
    { zemin: '#FFE3CC', harf: '#0E1430' },
    { zemin: '#C9D2F2', harf: '#152A6B' },
    { zemin: '#E3F4EC', harf: '#0E7A52' },
  ],
} as const;

/**
 * #900 · #932 (UX önerileri kanvası r40 not `nCanta29`, r46 `Canta_v36_*`): çanta kategori renkleri tek yerde — bant zemini
 * ve bandın yazı/ikon/artı rengi. Kullanıcının kategorileri ve "Diğer" gri (`diger`). Kanvastaki tablodan birebir; anahtarlar
 * `canta_kategorileri()` ile aynı.
 */
export const cantaKategori: Record<string, { zemin: string; yazi: string }> = {
  elektronik: { zemin: '#E6EEFA', yazi: '#2F5BD3' },
  kamp_ekipmani: { zemin: '#E3F4EC', yazi: '#0E7A52' },
  kisisel_bakim: { zemin: '#F3E8FA', yazi: '#7B4FE0' },
  kiyafet: { zemin: '#FFF1DC', yazi: '#9A5B00' },
  belgeler: { zemin: '#EEF0F4', yazi: '#4A5060' },
  saglik: { zemin: '#FDE8E8', yazi: '#C53B3B' },
  plaj: { zemin: '#E2F4FA', yazi: '#1A7FA3' },
  bebek: { zemin: '#FFF1E6', yazi: '#C9590A' },
  cocuk: { zemin: '#FFF6D6', yazi: '#8A6A00' },
  yiyecek: { zemin: '#FFEEDB', yazi: '#A65A00' },
  diger: { zemin: '#EEF0F4', yazi: '#4A5060' },
};

/**
 * #932 (UX önerileri kanvası r46 `Canta_v36_ProfilGruplu` · `Canta_v36_KategoriyeEkle`): bant artısının gölgesi (0 1 2, Lacivert
 * %12), satırdaki gezi türü etiketinin çerçevesi ve "Hangi gezilerde?" seçili olmayan hapın çerçevesi, yeni eklenen satırın açık
 * yeşil zemini ve "Eklendi" yeşili.
 */
export const cantaV36 = {
  golge: '#0E1430',
  etiketKenar: '#D5DAE5',
  eklendiZemin: '#F2FAF6',
  eklendi: '#0E7A52',
} as const;

/**
 * #968 (UX önerileri kanvası r47 `Canta_v37_Ortak` · `Canta_v37_KimGetirecek`): ortak listede küçük kırmızı "Üstlenilmedi"
 * etiketi (zemin, yazı; "Kimse getirmesin" de bu kırmızı), "Sen ⌄" hapının açık mavi zemini ve chevron rengi; diğer kişilerin
 * hapı `cantaV20.hapZemin`.
 */
export const cantaV37 = {
  ustlenilmediZemin: '#FDE8E8',
  ustlenilmedi: '#C53B3B',
  benHapZemin: '#EEF3FF',
  chevron: '#5B6178',
} as const;

/**
 * #903 KK1 (UX önerileri kanvası `YerEkle_v31_GuneYerlestir`): "Hangi güne koyalım?" koyu bildirimi. Zemin Gece, tik dairesi ve
 * "Geri al" Mandalina; ikincil metin, kutu çizgisi, önerilen gün çerçevesi ve alt yazısı.
 */
export const guneYerlestirV31 = {
  zemin: '#0E1430',
  vurgu: '#FF7A1A',
  tik: '#0E1430',
  metin: '#FFFFFF',
  ikincil: '#B5BCD0',
  kutuCizgi: '#3A4466',
  onerilenCizgi: '#F0A020',
  onerilenAlt: '#FFD9B8',
} as const;
