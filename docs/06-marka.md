# Tripmate marka temeli

Sürüm 1.0 · 13 Ekim 2026 (#136) · Kaynak: kanvas **Marka kimliği** → panolar **Temel** ve **Tur 4** (logo 1 "bugünkü a"): https://claude.ai/artifact/T3cPDHpXYkyii3QcKMoQeY · Sahip: Ece (ürün)

> Kural: ekranlar buradaki jetonlarla kurulur (`src/theme.ts`); ekrana özel renk/yazı/köşe değeri koda gömülmez. Yeni bir değer gerekiyorsa önce kanvasa, sonra buraya girer. Görünen ad çalışma adı **Tripmate** (mağaza adı sonra).

## 1. Renkler (`renk`)

| Jeton | Hex | Kullanım |
|---|---|---|
| `ana` Gece | `#152A6B` | birincil düğme, koyu kart, seçili sekme / çip, pin kenarı, logo ikinci nokta |
| `vurgu` Mandalina | `#FF7A1A` | Yeni düğmesi, rozet, sıradaki / seçili durak, Listeye ekle; **üstünde yazı Lacivert** |
| `metin` Lacivert | `#0E1430` | metin |
| `ikincil` Gri mavi | `#4A5274` | ikincil metin, açıklama |
| `soluk` | `#6A7290` | yer tutucu, pasif sekme |
| `yuzey` Buz | `#EEF2FF` | arama kutusu, ikincil düğme, alıntı, kart zemini |
| `ayrac` Çizgi | `#DDE3F6` | kenar ve ayraç |
| `anaAcik` | `#C9D2F2` | koyu kart üstünde ikincil metin, açık avatar |
| `basari` / `basariMetin` / `basariZemin` | `#16A06E` / `#0E7A52` / `#E3F5EE` | Listede ✓, tamamlandı, "Katıldın ✓" rozeti |
| `uyari` / `uyariZemin` | `#D93A2B` / `#FBE7E4` | hata ve silme |
| `zemin` | `#FFFFFF` | ekran |
| `haritaZemin` | `#F1F3F8` | harita arkası |

Kontrast: Lacivert / Gri mavi beyaz üstünde ≥ 4,5:1; Mandalina üstünde beyaz yazı **yok** (Lacivert). Koyu zeminde ikincil metin `anaAcik`.

**Gün renkleri** (`gunRenkleri`, #310 KK7): 1 `#2350C4` · 2 `#7A3FC0` · 3 `#B3305E` · 4 `#0E6A85` · 5 `#6B5A1E` · 6 `#3E4A63`; üstünde beyaz; rota tonu aynı renk (`rotaRenkleri`). Mandalina "sıradaki", yeşil "gezildi" anlamına ayrılır. **Kategori:** 8 kategori aynı glif (`docs/05 §1`); Yemek `#D9480F` (markayla karışmasın).

## 2. Yazı (`yazi`, `olcek`)

- **Başlık ve metin: Figtree; başlık 800, düğme 700** (#307, Ece'nin #301 kararı C). Tek aile: 400 / 500 / 600 / 700 / 800 → `normal · orta · yari · kalin · ekstra`; `yazi.baslik` = Figtree 800 (`@expo-google-fonts/figtree`, JS varlığı, OTA ile gider). Archivo kalktı.
- Başlık stili `baslikStili(boyut)` (`src/theme.ts`): kart (24) ve üstü harf aralığı **−0,5 px**, bölüm boyu (18–23) **−0,3 px**, daha küçük başlıklarda yok.
- Düğme yazısı `yazi.kalin` (700), 15–17 px.
- Ölçek: ekran **32** · kart **24** · bölüm **20** (−0,3 px; 18 altında harf aralığı yok) · metin **16** · alt **14** · etiket **12** (büyük harf, 800, `Rozet buyukHarf`). Gezi kapağı başlığı 32. Satır 1,05–1,1.
- Logo yazısı "tripmate" font değil, sabit SVG yolu (`src/components/ui/logoYazisiYolu.ts`; Archivo 850 / 115 glifleri bir kez üretildi). Logo değişikliği Ece'nin kararıdır (`docs/ekip/00-calisma-sistemi.md` §4).

## 3. Köşe, gölge, boşluk

- `kose`: düğme / giriş **14** · kart **22** · rozet **8** · çip **tam yuvarlak** · segment kabı 12.
- **Gölge yok**; katmanı zemin rengi ve çizgi ayırır. Yalnız harita üstündeki kart / panel / çekmece `haritaGolgesi` (0 6 18 %12).
- Kenar boşluğu 20; dokunma hedefi ≥ 44.

## 4. Bileşenler (`src/components/ui`)

| Bileşen | Kural |
|---|---|
| `Buton` | `birincil` Gece/beyaz · `vurgu` Mandalina/Lacivert · `ikincil` Buz/Gece · `cerceveli` beyaz + 1,5 Çizgi · `tehlike`; köşe 14; boy 54 (`buyuk`) / 52 / 46 (`kucuk`); yazı Figtree 700 16 |
| `Cip` | 36 px tam yuvarlak; seçili Gece dolu beyaz yazı, diğerleri beyaz + 1,5 Çizgi; `kucuk` 30 |
| `Rozet` | 26 px, köşe 8, 12 / 800; `vurgu` · `buz` · `basari` · `gece`; `buyukHarf` etiket dili ("2 GÜNLÜK GEZİ") |
| `AramaKutusu` | Buz, köşe 14, 52 px, solda Gece büyüteç 2,4 |
| `SegmentSecici` | Buz kap köşe 12 / 3 px dolgu; seçili beyaz dilim + Gece yazı |
| `AltPencere` | tutamaçlı alt sayfa: beyaz, üst köşe 30, perde Lacivert %45, `kaydirilir` ile en çok %88 |
| **`EkleDugmesi`** | **her ekranda tek bileşen**: 38 px kare (köşe 11) — turuncu **+** (Mandalina, Lacivert çizgi 3) ↔ açık yeşil **✓** (`basariZemin`, `basariMetin` 3,2; dokununca çıkar). 32 / 34 px küçük yerlerde |
| `Avatar` | köşeli yuvarlak kare (köşe ≈ %32), Figtree 800 baş harf; Gece varsayılan, Mandalina / açık zeminde Lacivert harf |
| `MetinAlani` | Buz kutu, köşe 14, odakta Gece kenar |
| `Logo` / `LogoYazi` | iki nokta (Mandalina + Gece; koyu zeminde beyaz) + kesik çizgili gülümseme; < 24 px kesiksiz; yazı SVG yolu (Archivo glifleri), Gece |

İkonlar: 2,2 çizgi, yuvarlak uç; seçili sekme ikonu dolu Gece (`Ikon`).

## 5. Harita dili (özet; ayrıntı `docs/05-ikon-sistemi.md` v2.0)

Durak pini **köşeli kare** (gün rengi, 3 px beyaz kenar, numara). Seçili / sıradaki durak **38 px Mandalina kare + Gece kenar**. Keşfet önerisi beyaz daire + kategori glifi; **listedeki mekan Mandalina kare, Gece kenar, köşede ✓**. Yürüme gerçek yol **düz** çizgi; araba kuş uçuşu **kesik** çizgi (logodaki gibi).

## 6. Logo, uygulama ikonu, splash

- Logo: kanvas Tur 4 · 1 — noktalar (24,14) ve (56,14) r 7, gülümseme `M20 30 Q40 48 60 30` kalınlık 7, kesik 7 / 4,5 (80 × 48 görünüm alanı).
- `scripts/marka-gorselleri.py` (Pillow) üretir: `icon.png` 1024 Gece zemin · Android adaptive ön/arka/monokrom · `splash-icon.png` 240 × 144 (zemin Gece, `app.config` eklentisi) · `favicon.png` 48 (kesiksiz).
- **İkon ve splash yereldir → EAS build.** Uygulama içi logo (`Logo`) OTA ile gider.
