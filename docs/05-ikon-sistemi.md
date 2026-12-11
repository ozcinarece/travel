# Pin ve ikon sistemi

Sürüm 2.2 · 3 Aralık 2026 (#926: araba bacağı kesik çizgisi araba yolunu izler, `drive_polyline`; yoksa kuş uçuşu ve gün notu) · önceki 2.1 · 1 Aralık 2026 (#310: yeni gün renkleri, rota tonu = gün rengi; gezi gününde sıradaki durak hep vurgulu; konum noktası Gece; konumdan sıradaki durağa Mandalina kesik çizgi) · önceki 2.0 · 13 Ekim 2026 (#136 Tripmate kimliği: durak pini köşeli kare, seçili durak Mandalina kare, listede Mandalina kare + Gece kenar, araba kuş uçuşu kesik, yeni gün renkleri) · önceki 1.9 (her bacakta süre hapı: yürüme glifi / araba glifi) · önceki 1.8 (diğer günlerin rotası çizilmez; soluk noktaya dokununca gün hapı) · önceki 1.7 (zoom 16→18 arası kademesiz büyüyen pin; dokunma alanı ≥ 44 px) · önceki 1.6 (seçili ad hep görünür; öne çıkan seçimi) · önceki 1.5 (öne çıkan ★ rozeti) · önceki 1.4 (pin düşürme kalktı, zoom'a göre küçük pin) · önceki: 1.3 (seçili = iğne; listede = dolu + ✓ rozeti; taksi → araba, düz; yürüme okları sık) · Sahip: Ece (ürün)

Kanvastaki **"Pin ve ikon sistemi"** panosu (`PinSystem6`) ve rota için `OtherDayRoute10`, haritadaki her işaretin tek kaynağıdır: https://claude.ai/artifact/46jh8ggGczM7VDTVHyzRQT

> **Kural:** Haritada ya da ekranda görünen her ikon, renk, boyut ve çizgi stili önce kanvasta tasarlanır. Yeni bir işaret, durum ya da renk gerekiyorsa issue'ya "tasarım bekliyor" yazılır ve ürün tarafına dönülür. Kanvasta tasarımı olmayan görsel değişiklik birleştirilmez.

## 1. Glifler (24×24, 2 px çizgi, yuvarlak uç ve köşe)

Yollar `src/components/ui/Ikon.tsx` ile birebir aynıdır. PNG'ler `scripts/pin-ikonlari.mjs` ile bu yollardan üretilir.

| Kategori | Renk | Glif (`Ikon` adı) | SVG |
|---|---|---|---|
| Gezilecek yer | `#3b6fe0` | `kamera` | `M4 8h3l1.5-2.5h7L17 8h3v11H4V8z` + daire (12, 13.5, r 3.5) |
| Müze | `#8a4fd6` | `muze` | `M3 9l9-5 9 5H3zM5 9v8M9.5 9v8M14.5 9v8M19 9v8M3 20h18` |
| İbadet yeri | `#6b7280` | `ibadet` | `M5 20v-6a5 5 0 0 1 10 0v6M3 20h18M10 9V7M19 20V8l-1.5-3L16 8v12` |
| Yemek | `#d9480f` (#136: markayla karışmasın) | `catal` | `M7 3v6a2.5 2.5 0 0 0 5 0V3M9.5 3v18` · `M17 3c-1.7 1.2-2.5 3.5-2.5 6.5V13H17v8M17 3v10` |
| Kafe | `#9a5b2e` | `fincan` | `M4 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V8z` · `M16 10h2a2.5 2.5 0 0 1 0 5h-2M7 4.5v2M10 4.5v2M13 4.5v2` |
| Park | `#1f8a4c` | `agac` | `M12 3l5 7h-3l4 5H6l4-5H7l5-7z` · `M12 15v6` |
| Manzara | `#0ea5e9` | `dag` | `M3 19l6.5-11 4 6.5 2-3L21 19H3z` + daire (17.5, 6, r 1.5) |
| Alışveriş | `#c2185b` | `canta` | `M5 8h14l-1 12H6L5 8z` · `M9 10V7a3 3 0 0 1 6 0v3` |
| Yürüme (hap) | `#0e1430` | `yuru` | daire (13.5, 4, r 1.7) · `M12.5 8l-1.5 5.5L9 20M11 13.5l3 3 1.5 4.5` · `M12.5 8l2.5 2.5 2.5-.5M12.5 8l-2.5 3-1.5 2.5` |

Diğer glifler: `tik` (`M5 12.5l4.5 4.5L19 7.5`, kalınlık +0,6) · `ev` · `araba` · yön oku `M9 5l6 7-6 7`.

## 2. Pin durumları

| Durum | Boyut | Görünüm |
|---|---|---|
| Öneri (Keşfet) | 28 px | beyaz zemin, kategori renginde 2 px kenar, kategori renginde 14 px glif |
| Öne çıkan (Keşfet) | 28 px | öneri ya da listede görünümü + **sol üst köşede turuncu ★ rozeti** (15 px `#ff5a1f` daire, 1,5 px beyaz kenar, beyaz yıldız 8 px). Her zoom'da tam boy (küçük pine dönmez); ad altında ★ puan · yorum. **Seçim:** seyahatin yüklenmiş mekanları içinde ≥ 4,3 puan ve ≥ 200 yorumlu adaylar skorla (puan × log10(yorum+1)) sıralanır; yüklenmiş mekan sayısının %10'u kadar aday öne çıkan olur (#70 incelemesi) |
| Listede (Keşfet) | 28 px | **#136: Mandalina kare (köşe 8), 2 px Gece kenar, Lacivert 14 px glif + sağ üst köşede ✓ rozeti** (15 px Gece daire, 1,5 px beyaz kenar, beyaz ✓ 9 px; köşeden 3 px taşar) |
| Seçili öneri / listede (Keşfet) | 38 × 46 px | **iğne (damla) biçimi**: aynı zemin ve kenar (2,5 px), 17 px glif, 2 px Gece dış halka, gölge `0 4px 10px rgba(14,20,48,.3)`. **Çapa = iğnenin ucu** (konum). Listede ise ✓ rozeti iğnenin sağ üstünde kalır. Ad etiketi ucun 4 px altında |
| **Seçili / sıradaki durak** (#136) | 38 px | **köşeli kare (köşe 11), Mandalina dolgu, 3 px Gece kenar, Lacivert 15 px numara**; çapa merkez; tamamlandıysa Başarı dolgu + beyaz ✓. **#310:** gezi gününde sıradaki durak kart açık olsun olmasın bu görünümde, adı hiç gizlenmez |
| Durak (seçili gün) | 30 px | **#136: köşeli kare (köşe 9)**, gün renginde dolu, 3 px beyaz kenar, sıra numarası 13 px / 800, beyaz (#310: her gün renginde ≥ 6:1) |
| Diğer gün durağı | 20 px | gün renginde nokta, numarasız, %45 opak. **Dokununca** siyah hap: gün rengi nokta + "Cum 16 · Odunpazarı Evleri" + beyaz "Güne git" düğmesi; haritaya dokununca kapanır (kanvas `OtherDayRoute10`) |
| Plan genel bakış durak noktası (#1373) | 24 pt | daire, gün rengi, 2 pt beyaz kenar, numarasız, gölge `0 1px 3px rgba(14,20,48,.25)`, çapa merkez (`Plan_v13_Genel`) |
| Tamamlandı | 28 px | `#16a06e` dolu + beyaz ✓ |
| Otel | 28 px | Gece `#152a6b` yuvarlatılmış kare (r 8) + beyaz ev 16 px |
| Ben (konum) | 22 px | **#310 (kanvas `Harita_GeziGunu`): Gece `#0e1430`** nokta 22 px, 3,5 px beyaz kenar; çevresinde 44 px Gece %14 hale (hale etiket engeli değil) |

Tüm pinlerde gölge: `0 2px 6px rgba(15,15,15,.22)`. **Dokunma alanı:** her pinin dokunma kutusu en az 44 × 44 px (pin görselinden bağımsız); dokunuş, en yakın pin merkezine 22 px içindeyse o pine sayılır. Üst üste binme sırası: konum > seçili > otel > listede / durak > öneri > hap.

**Ad etiketi:** 11 px kalın, beyaz hale; 18–20 karakterde kesilir. Yakınlaşınca altında ★ puan · yorum. Çakışmada önce puan satırı, sonra ad düşer. **Pin hiçbir zaman düşmez**, yalnız adı gizlenir. **Seçili pinin adı hiç gizlenmez** (#67 incelemesi).

**Yakınlığa göre (Keşfet, kanvas `KesfetZoom7`):**

| Zoom | Öneri pini | Ad | Puan |
|---|---|---|---|
| < 13 (şehir) | **küçük pin 20 px**: beyaz zemin, 1,5 px kategori kenarı, 11 px glif | yok | yok |
| 13–15 (semt) | 28 px | çakışmıyorsa | yok |
| 15–16 (sokak) | 28 px | çakışmıyorsa | ★ puan |
| 16 → 18 (yakın) | **28 → 34 px arası kademesiz** (zoom ile doğrusal; 16'da 28, 18'de 34, ara değerler 0,25 zoom adımında yeniden hesaplanır), glif 14 → 17; listede/durak/otel aynı; seçili iğne orantılı | çakışmıyorsa | ★ puan |

Listede, durak, otel ve seçili pinler her zoom'da tam boyutta çizilir.

**Hazır gezi sayfası (#680):** Hazır gezi sayfasındaki harita statik; dokunuş sayfa kaydırmasına bırakılır (`HazirGeziHaritasi.tsx`).

**Yer ekle ve sihirbaz (#908, UX önerileri kanvası `Harita_v32_Secili` · `Harita_v32_Zoom`):** yakınlığa göre üç seviye (`features/yerler/haritaV32.ts`). Uzak (alan > ~40 km): bölge kümesi — 32 pt Lacivert hap, 2 pt beyaz kenar, 24 pt beyaz dairede sayı + bölge adı; dokununca bölgeye yakınlaşır ve bölge hapı seçilir. Orta: 30 pt numaralı daire + sağında kısa ad (12/800 `#2B3245`; çakışırsa ad gizlenir, numara kalır). Yakın (alan < ~12 km, bir bölge ya da elle gezinme): iki satırlı beyaz hap (22 pt rozet, ad 13/800, "kategori · ~N dk" 11/600); birbirine binen hapın önceliği düşük olanı numaralı daireye döner. Ekli yerde turuncu tik ve otelde ev her seviyede. **Seçili:** hangi seviyede olursa olsun iki satırlı Lacivert hap, %12 büyük, en önde (`cekirdek/pinler.ts` `seciliGorunum`); ekran okuyucu "…, seçili".

**#964 Harita v37 (UX önerileri kanvası r47 `Harita_v37_Isimli` · `Harita_v37_Liste`, not `nHarita37`) — yukarıdaki orta / yakın seviyenin yerine geçer:** Yer ekle ve sihirbazda numara YOK (numara yalnız Plan günü ve Gezi günü haritalarında, durak sırası). Orta ve yakında her öneri aynı **kategori pini** (`cekirdek/pinler.ts` `v37KategoriPini`, görünüm `PinIcerigi` `KategoriPini`): 26 pt kategori renginde daire, 2 pt beyaz kenar, gölge 0 1 4 %30, 13 pt beyaz glif (2,2 çizgi; yollar `features/yerler/haritaV37.ts` `V37_GLIFLER`, kanvastan) + 5 pt ötede ad 12/800 Gece, beyaz hale. Renkler (`theme.haritaV37`): Doğa `#0E7A52`, Yemek `#B4520A`, Tatlı ve kahve `#9A5B00`, Tarih `#7B4FE0`, Çarşı `#2F5BD3`; r48 `Harita_v37_Renkler`: Müze Tarih rengi `#7B4FE0` + çerçeve ikonu (`rect 4,5,16,14 r2` + `M8 15l3-4 2 3 2-2 2 3`), Manzara `#0B7285` + dağ ve güneş, Aktivite `#C2255C` + bayrak, boş ya da tanınmayan Google tipi **Diğer** Lacivert `#152A6B` + konum ikonu; arama sonucu da aynı pin. Ad sağda; sağa sığmazsa (komşu pin / ad ya da ekran kenarı) solda; ikisi de olmazsa ad gizlenir, pin kalır; pin hiçbir zoomda sayıya ya da hapa dönmez. Uzakta bölge kümesi (v32 "Merkez · 8" hapı) aynen. Uzakta kümeye girmeyen yer kendi kategori pininde (orta seviyedeki pinin aynısı). Bu ekranda eklenen yer: Mandalina daire + Gece tik (ekrandan çıkılınca listedeki yerler gibi düşer); listedeki yerler bu haritada çizilmez — gün bağlamında (Plan'dan "N. güne ekle", gezi günü "Bugüne ekle") ise o güne eklenebilsinler diye tikli kategori pini ve "Eklendi" satırıyla kalır (#598); gün daireleri / durak numaraları yok. **Seçili:** daire yerinde kalır, arkasında Lacivert hap sağa uzanır (ad 13/800 beyaz + "kategori · ~N dk" 11/600 `#C9D2F2`); hap dairenin merkezinden %12 büyür (r48 `Harita_v37_Secili`, `scale(1.12)`; çakışma kutusu büyümüş hap); çapa dairenin merkezi. **Google yerine dokunuş** (r48 `Harita_v37_GoogleDokunus`): dokunulduğu an, `tam-yer` cevabını beklemeden dokunuşun koordinatında 34 pt Lacivert işaret + 3 × 8 sap, içinde konum ikonu (tür henüz bilinmiyor), yanında ad 12/800 Gece beyaz haleli (dokunuş olayındaki ad; yalnız ekranda, saklanmaz); küçük kart aynı anda açılır, alt satırlar iki gri çizgi (`#E4E7EE`, 12 pt, 190 / 120 pt, köşe 6). Cevap gelince çizgiler metne, ikon kategoriye döner; gelmezse mevcut hata metni çizgilerin yerine geçer. Google'ın kendi yer adları ve ikonları (gezilecek yer, ibadet yeri, park) okunur gri `#7C8494` (`HARITADAN_HARITA_STILI`).

**#1020 Harita v38 (UX önerileri kanvası r48 `Harita_v38_TumYerler` · `Harita_v38_Liste`, not `nHarita38`) — Google'ın yerleri satırının yerine geçer:** Yer ekle ve sihirbaz haritasında Google'ın BÜTÜN yerleri (restoran, kafe, müze, dükkân, park, cami…) görünür: `poi` katmanının ikon ve adları açık, gri `#5F6B7A`, ikon renksiz (`HARITADAN_HARITA_STILI`; native'de ayrıca `showsPointsOfInterests`). Park yeşili ve sokak adları açık stildeki gibi; Plan günü ve Gezi günü haritalarında POI kapalı kalır. Önerilerimizin v37 kategori pinleri her zaman Google yerlerinin üstünde (işaretçi taban haritanın üstünde). Liste: önerilerin altında gri ayraç "YAKINDAKİ DİĞER YERLER · Google" (`#F6F7F9`, 12/800 `#5B6178`; "Google" 11), satırda 28 pt `#EEF0F4` daire içinde 12 pt gri (`#5F6B7A`) nokta ikonu, ad 15/700, "tür · otele km" 13 `#5B6178`, ince çerçeveli Ekle (32 pt, 1,5 pt `#C3C8D4`, 13/800 Lacivert) — `haritaListe/DigerYerler.tsx`, renkler `theme.haritaV38`.

**#1057 Harita v39 (UX önerileri kanvası r50 `Harita_v39_Kart`, not `nKur39` HARİTA) — Yer ekle ve sihirbaz:** ekranda daireleri çakışan kategori pinleri yana ayrılır (`features/yerler/haritaV39.ts` `pinleriAyristir`): gerçek konumda 6 pt `#2B3245` nokta + pinin merkezine uzanan 1,5 pt çizgi (aynı renk %60; `kuyruk` türü; görünümü yalnız nokta + çizgi kutusu, basışı sahibi pine gider; etiket engeli değil, pinZ 0), pin gerçek konumundan en çok 26 pt kayar — iki pin sola / sağa (olmazsa üst / alt), üç pin sol · üst · sağ, dört pin sol · üst · alt · sağ (yelpaze). Yelpaze komşuya biniyorsa grup komşuyla birleşip yeniden açılır; yalnız dörtten kalabalık grup v32 bölge hapına döner ("Merkez · 8"; hap da engeldir; dokununca grubun ortasına iki zoom basamağı yakınlaşılır). Tikli pin hapa girmez. Seçim hapı yeniden dağıtmaz: seçilen pin haptaysa yalnız o 26 pt kuyrukla çıkar, seçili görünüm hapa binerse hap kayar. Ölçek oktavın 1/16'sına yuvarlı ve yalnız zoom değişince (hareket bitince) yeniden hesaplanır: kaydırmada pinler titremez. **Seçili** (v37 hapının yerine): 34 pt kategori renginde daire (3 pt beyaz kenar, 16 pt glif, gölge 0 2 8 %40) + 6 pt sağında Lacivert ad hapı (26 pt, köşe 13, yatay dolgu 10, ad 13/800 beyaz); numara ve ikinci satır yok, büyüme yok; çapa dairenin merkezi. Küçük kart: solda 72 pt fotoğraf (köşe 12, sağ altta "Google" 9 px beyaz %85), ad 18/800 + 28 pt ✕, "kategori · otele km · ~N dk" 13, "Açık · 18.00'e kadar · ~1 sa gezilir" 13, il listesinin neden cümlesi 14 (satır 19), Ekle + Ayrıntı; içerik kadar yüksek.

## 3. Rota çizgileri

| Tür | Katmanlar |
|---|---|
| Yürüme (seçili gün) | gölge 11 dp `#0f0f0f` %12 · beyaz 9 dp · rota tonu 5,5 dp; yuvarlak uç ve köşe; **~24 px aralıkla** beyaz yön oku (sık, Google'ın yürüme görünümüne yakın) |
| Araba (uzun bacak, >40 dk yürüme) | **v2.2 (#923 / #926):** Araba bacağı: kesik çizgi, rota tonu, 4,5 dp, oksuz; geometri araba yolunu izler (`drive_polyline`; hazır gezide `arac_polyline`), yoksa kuş uçuşu ve gün notu ("Yol çizgisi alınamadı; tahmini gösteriliyor."). Gölgesiz (#136: logodaki gibi kesik). Süre `drive_seconds`. Adı "araba"; taksi mi kendi aracı mı kullanıcı karar verir |
| Diğer günler | **çizilmez.** Yalnız durakları soluk nokta olarak kalır (§2). v1.7'deki "3 dp %32" kalktı: boş gün planlarken başka günün rotası ekranı dolduruyordu (11 Eki cihaz incelemesi) |
| Rota gelene kadar | gün rengi 3 dp, kesikli (kuş uçuşu); rota yüklenirken süre hapı olan yüzeylerde yürüme ve araba bacağında aynı (araba bacağının hapında araba glifi kalır). Hazır gezi haritasında (hap ve glif yok, satır gelmeyebilir) araba bacağı bu kurala girmez: rota tonunda 4,5 dp kesik kuş uçuşu (tahmini, #311 KK3). **Yalnız seçili gün için**; diğer günler için hiçbir zaman çizilmez |
| **Konumdan sıradaki durağa** (#310, gezi günü) | **Mandalina `#ff7a1a` 6 dp kesik**, rotanın üstünde, oksuz, hapsız. Yol önbellekteki yürüme rotasından (kullanıcı o bacağın yolunun 120 m yakınındaysa yolun kalanı), yoksa kuş uçuşu düz; durağa 30 m'den yakınsa ve buradayken çizilmez. Yeni Routes isteği yok |

**#907 (kod):** bütün haritalar çizgiyi tek kuraldan kurar (`src/components/harita/cekirdek/cizgiler.ts`, `gunCizgisi`); pinler `cekirdek/pinler.ts` üreticilerinden, kamera `cekirdek/kamera.ts`'ten.

**#310 KK7 (UX önerileri kanvası `Harita_GunRenkleri`, Ece #309'da onayladı):** gün renkleri (pin, numara, rota tonu aynı): 1 `#2350c4` · 2 `#7a3fc0` · 3 `#b3305e` · 4 `#0e6a85` · 5 `#6b5a1e` · 6 `#3e4a63`; üstünde beyaz numara. Turuncu (sıradaki) ve yeşil (gezildi) gün renklerinde yok. Önceki (#136): gün 1 `#2c64f5` · 2 `#f5a524` · 3 `#16a06e` · 4 `#7b4fe0` · 5 `#e0457b` · 6 `#0ea5e9`, rota tonu ~%20 koyusu.

## 4. Haplar

- **Bacak süre hapı (her bacakta, kanvas `LegChips11`):** beyaz zemin, pin gölgesi, 22 px yükseklik, metin `#0f0f0f` 10,5 px / 800, solda 12 px glif. **Yürüme:** `yuru` glifi siyah `#0f0f0f`. **Araba:** `araba` glifi rota tonunda (`taksi` glifinin çatı ışığı olmayan hali: `M5 16V12l2-5h10l2 5v4M3.5 16h17v3h-17z` + iki teker). Bacağın ortasında (yol uzunluğunun %50'si), pinlerin 20 px yakınına konmaz, çakışırsa kısa bacağın hapı gizlenir; zoom < 13'te haplar gizli; geçilen bacakta hap yok. v1.8'e kadarki "yürüyüş süreleri haritada gösterilmez" kuralı 12 Eki'de kalktı (Ece, Bursa ekranı).
- **Yön oku:** beyaz 12 px "›", düz (`flat`) işaretçi, rota yönünde döner.
