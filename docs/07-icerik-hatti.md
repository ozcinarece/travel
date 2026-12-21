# İçerik hattı (AI gezi editörü → BO taslağı)

Sürüm 1.1 · 13 Ekim 2026 (OSM destekli araştırma, mekan rehberleri) · Sahip: Ece (ürün) · Kod: `scripts/icerik/`, `supabase/functions/icerik-google/`,
`supabase/migrations/20261101120000_icerik_hatti.sql`, `…20261102120000_icerik_osm_rehber.sql`, `.github/workflows/icerik.yml`

AI gezi editörü önerilen gezileri hazırlar ve BO'ya **taslak** olarak yükler. Ece BO'da gezi editöründe açar, düzenler,
fotoğraf ekler ve kendisi yayınlar. Hat hiçbir şeyi yayınlamaz.

> **BO'ya yüklendikten sonra doğruluk kaynağı BO'dur.** Plan dosyası (`icerik/geziler/<slug>.json`) AI'ın ilk teslimidir
> ve arşiv içindir. Ece BO'da değişiklik yaptıktan sonra plan dosyası BO ile eşitlenmez. Yeniden yükleme BO'daki
> düzenlemeleri siler; yalnız Ece'nin açık onayıyla yapılır.

## 1. Nasıl çalışır

Editör oturumunun Google'a ve Supabase'e doğrudan erişimi yoktur (ve olmamalıdır: anahtarlar yalnız GitHub Secrets ve
Supabase secrets'tadır). Köprü GitHub Actions'tır:

```
oturum ──(workflow_dispatch: icerik.yml)──▶ GitHub Actions
                                            │  SUPABASE_ACCESS_TOKEN (secret) ─▶ Yönetim API ─▶ service_role (çalışma anında, maskeli)
                                            ├─ osm ─▶ Overpass (OpenStreetMap; Google'a gidilmez)
                                            ├─ arastir ─▶ icerik-google (Edge Function) ─▶ Google Places (kimlik · puan)
                                            │             osm/arastir sonucu: oturumun açık anahtarıyla şifreli ─▶ geçici dal icerik-sonuc/<run_id>
                                            └─ yukle / sil / kontrol / sehirler ─▶ Yönetim API (postgres) ─▶ icerik_* SQL işlevleri
oturum ◀── adım durumları ve duyurular (yalnız sayı, slug, id) · şifreli dal (yalnız oturum çözer)
```

| İşlem | Ne yapar | Yazar mı? |
|---|---|---|
| `sehirler` | Şehirler: slug, ad, yayında mı, geziler (slug, durum, gün, durak). #197: Google kimliği ve saat dilimi eksik şehirleri listeler; `kuru=false` ise bir kez doldurur (Autocomplete `cities` + hafif yer, şehir başına ≤ 2 istek; Google'ın şehri bizimkinden 50 km'den uzaksa yazmaz). Mevcut şehirlerin tek seferlik doldurması budur | `kuru=false` ise (yalnız boş kimlik) |
| `osm` | Şehrin OSM aday listesi (Overpass): ad, konum, tür, opening_hours, wikipedia/wikidata; #424: adlı doğa nesneleri de (`natural` = water, peak, beach, cave_entrance, waterfall, spring, valley, gorge; `waterway=waterfall`), alan adayında sınır kutusu (`sinir`); #1073: pazarlar (`amenity=marketplace`) ve adlı yaya sokakları (`highway=pedestrian`; konum yolun orta noktası, meydanda kutunun ortası), özette "çarşı N"; #1073 KK5: istekte `ad` verilince adı bu metni içeren bütün `highway` yolları da (büyük-küçük ve Türkçe harf duyarsız; kategori `carsi`, konum yolun orta noktası; özette "adla bulunan yol N"); sonuç şifreli geçici dalda | Hayır |
| `osm-esle` | #205 KK3: konumu Google'dan (`google_30g`) olan mevcut şehir, yer ve durak satırlarını OSM'le eşleştirir (şehir başına tek Overpass sorgusu, şehir merkezi çevresinde, eşleştirme yerelde). #424: adaylar OSM eşleşme kuralıyla (aşağıda) seçilir. Eşleşen satır `osm` olur (`icerik_konum_osm_esle` kuralı yeniden denetler: node'da OSM merkezi satıra en çok 150 m; #733: way/relation'da hat sınır kutusunu da gönderir, satır kutunun içindeyse 0 m, değilse kutuya en çok 500 m; kutusuz ya da köşegeni 5 km'den büyük istek reddedilir; kutu saklanmaz). Yalnız bu kuralı geçemeyen alan eşleşmesi (kutu yok ya da 5 km'den büyük) gönderilmez, "BO'da elle işaretle" diye satır kimliği ve OSM kimliğiyle (koordinatsız) raporlanır. Rapor yalnız sayı; eşleşmeyenler özette satır kimliğiyle | `kuru=false` ise |
| `arastir` | `kimlik` (OSM adayının place_id'si, ücretsiz) ve/veya `puan` (kısa liste ≤ 30); sonuç şifreli geçici dalda | Hayır (DB'ye) |
| `yukle` | Plan dosyasını ve mekan rehberlerini denetler, duraklar için detay alır (kapalı mı, konum, kategori), `icerik_gezi_taslak_yukle`. Yeni şehir açtıysa şehrin kimliğini de yazar (place_id plandan, saat dilimi ve ülke kodu tek hafif yer isteğiyle; olmazsa uyarı, `sehirler` sonra doldurur) | `kuru=false` ise |
| `kapak-oneri` | #882: yalnız kapak önerileri. Plan dosyası (`icerik/geziler/<slug>.json`) ya da kapak dosyası (`icerik/kapaklar/<slug>.json`) okunur, önerilerin biçimi ve lisansı denetlenir (Commons'ta lisans Commons API'den), dosyalar indirilip uzun kenarı ≤ 1600 px WebP yapılır, **özel** `kapak-aday` kovasına onaysız aday olarak konur ve `kapak_onerileri`'ne satır yazılır. Gezi yeniden yüklenmez, Google'a gidilmez; yayındaki gezi ve şehir için de çalışır (kapak değişmez, Ece BO'da onaylar) | `kuru=false` ise |
| `kontrol` | Slug için: durum, gün ve durak sayısı, place_id'si eksik durak, yazıdaki mekanlar, updated_at, BO linki | Hayır |
| `sil` | `icerik_gezi_taslak_sil` (yalnız taslak) | `kuru=false` ise |
| `temizle` | Geçici `icerik-sonuc/*` dallarını siler | Dal siler |
| `il-arastirma` | #1574 B3b: BO araştırma kuyruğu (aşağıda "BO araştırma kuyruğu"). `istek.is`: `al` (sıradaki isteği alır; istek ve odak notu yalnız şifreli geçici dalda), `adim` (ilerleme 2–6), `bitir` (bitti ya da hata), `yaz` (`dosya` = `icerik/arastirma/<il>.json`: sonuç TASLAK olarak eklenir, il listesi yeniden yüklenmez, var olan yer ve kararlar korunur; konum yalnız OSM, Google'a gidilmez) | `al`/`adim`/`bitir`: yalnız istek satırı · `yaz`: `kuru=false` ise (yalnız ekler) |
| `il-kimlik` | #1442 KK3d: yayındaki il listesinde şüpheli kimlik. `istek` `{"bul": [...], "koru": [...]}`: satırların `place_id`'si OSM konumu çevresinde 100 m ile yeniden aranır (`kimlik`, ücretsiz; satır başına en çok 3 aday sırayla `konum` ile denetlenir, OSM'ye ≤ 100 m olan ilk aday öneri), sonuç `oN · eski → yeni/null`; `koru`daki satırda Google aynı id'yi ilk döndürürse dokunulmaz. `istek` boş: **dar yazım**, il dosyasındaki `place_id`'ler yayındaki listeye (`icerik_il_place_id_yaz`); yalnız `place_id`, yalnız OSM'li satır (OSM kimliğiyle eşlenir), Google'a gidilmez, BO alanlarına (`ad`, `kategori`, `amaclar`, `neden`, `gorunur`, sıra) dokunulmaz. Kuru: fark listesi `oN · eski id → yeni id/null` | Yeniden bulma: hayır · dar yazım: `kuru=false` ise (yalnız `place_id`) |

**Kuru çalıştırma** (`kuru`, varsayılan `true`): yükle ve sil her şeyi yapar — doğrulayıcı, Google detayı, veritabanı
denetimleri — ama yazmaz. Çağrı bir `DO` bloğunda çalışır ve sonucunu bir hatayla taşıyarak biter; işlem her durumda geri
alınır, yazma kalıcı olamaz. Gerçek yazma için `kuru=false`.

### Veritabanı işlevleri (yalnız `postgres`; public, anon, authenticated, service_role çalıştıramaz)

- `icerik_il_taslak_yukle(p_veri jsonb)` (#401): il önerileri listesini (`il_listeleri` + `il_oneriler`) taslak olarak
  yeniden yazar; liste yayındaysa reddeder (yayındaki liste BO › İl önerileri'nden düzenlenir). Konum önce OSM'den gelir
  (`konum_kaynagi = osm`, süresiz). #974: OSM kimliği olmayan ve `place_id`'li satırın konumu Google'dan gelir
  (`konum_kaynagi = google_30g`, damga `google_fetched_at` = yükleme anı; en çok 30 gün). OSM'li satır Google konumu almaz
  (OSM konumu bulunamasa da). Dönüşte yalnız sayılar: `yer`, `konum`, `osm_konum`, `google_konum`.
  #1442: il dosyasında `"gorunur": false` olan satır (konumu doğrulanamayan; liste = harita, #1056) girdiye konmaz;
  konumu bulununca alan kaldırılıp yeniden yüklenir. Yayındaki listede aynı satır BO › İl önerileri'nden gizlenir.
- `icerik_il_place_id_yaz(p_slug, p_degisim jsonb)` (#1442 KK3d-3, `il-kimlik` dar yazım): yalnız YAYINDAKİ listede
  (taslak `55000`, yok `P0002`), `[{osm, eski, yeni}]` (1–50): OSM kimliği ve şu anki `place_id`'si `eski` olan tek satırın
  yalnız `place_id`'si `yeni` olur. Uymayan öğe bütün çağrıyı geri alır (`P0002`). BO alanları, sıra, konum,
  `konum_kaynagi` ve `google_fetched_at` değişmez (OSM'li satırın Google damgası yoktur; Google konumlu OSM'siz satır bu yolla
  değişmez); BO "son değişiklik" satırı değişmez. Döner `{slug, yazilan}`.
- `icerik_gezi_taslak_yukle(p_veri jsonb, p_yeniden boolean default false)` — tek işlem; hata olursa hiçbir şey yazılmaz.
  `yayin=false`, `yayin_at=null` işlevin kendisinden gelir; girdide `yayin`/`yayin_at` varsa reddeder. Slug varsa reddeder;
  `p_yeniden=true` yalnız taslağın günlerini, duraklarını ve yazısını yeniden yazar (kimlik, kapak, sıra, fotoğraflar
  kalır). Yayındaki (planlı dahil) geziye hiçbir durumda dokunmaz. Şehir slug'la bulunur; yoksa yalnız `sehir.yeni` ile
  (Ece'nin onayıyla) taslak şehir açar. Tablo kısıtlarını kendisi denetler ve Türkçe hata verir. Yazıdaki
  `[ad](mekan:id)` ve `::mekan[id]` izlerini `icerik_mekanlari`'na yazar (BO'nun `icerik_mekanlari_yaz` kuralı: yazı
  sırası, satir/kart). Durağın mekan rehberini (`rehber_md`) `yerler`'e yazar: yer satırı yoksa **taslak** açar
  (`yayin=false`); taslak ve rehberi boşsa doldurur; yayındaki ya da rehberi dolu satıra dokunmaz (`rehber_atlanan`).
  Döner: `{gezi_id, slug, gun_sayisi, mekan_sayisi, updated_at, yer_acilan, rehber_yazilan, rehber_atlanan, …}`.
- `icerik_gezi_taslak_sil(p_slug)` — yalnız `yayin=false`; fotoğrafı olan taslağı silmez (önce BO'dan kaldırılır).
  Açılan taslak yer satırları kalır (mekan başkadır, başka gezide de kullanılır).
- `icerik_sehirler()`, `icerik_gezi_kontrol(p_slug)` — okuma; kullanıcı verisi yok. Kontrol durakların rehber durumunu
  da verir (`rehber_dolu`, `rehber_yayinda`, `yer_yok`). `icerik_sehirler` şehrin konumunu ve `kimlik` (place_id ve tz dolu
  mu) durumunu da verir (konum loga yazılmaz).
- `icerik_sehir_kimligi_yaz(p_slug, p_place_id, p_tz, p_ulke_kodu)` (#197) — şehrin Google kimliğini, IANA saat dilimini ve
  ülke kodunu **bir kez** yazar: dolu alan ezilmez. Geçersiz saat dilimi tetikleyiciyle reddedilir (`22023`).
- `icerik_google_butcesi(p_istek)` (yalnız service_role) — Edge Function Google'a gitmeden sorar: bugünkü tahmini
  harcama + bu isteğin üst sınırı günlük bütçeyi (`yonetim_ayarlari.google_gunluk_butce`) aşar mı?

Hata kodları: `22023` geçersiz veri · `23505` slug ya da şehir zaten var · `42501` yayındaki satır · `P0002` bulunamadı.

### icerik-google (Edge Function)

- Yalnız service_role anahtarı ya da `is_admin()` olan oturum; diğerlerine 403. service_role: taşıyıcı ortamdaki
  anahtarla birebir aynıysa ya da PostgREST onu yalnız service_role'e açık `icerik_google_butcesi`'ne kabul ediyorsa
  (ortamdaki anahtar yeni biçimde, `sb_secret_…`, olabilir). Geçidin JWT ayarına güvenilmez.
- `{"islem": "kimlik", "sorgular": [{"metin": "…", "lat": …, "lng": …, "yaricap_m": 300}]}` — OSM adayının place_id'si:
  Text Search yalnız `places.id` maskesiyle (**Text Search Essentials IDs Only — ücretsiz, sınırsız**). En çok 80 sorgu;
  sorgu başına en çok 3 id (Google sırasıyla). Başka alan istenemez (istekte bilinmeyen anahtar → 400). Bütçe
  denetimine girmez; istek sayısı ayrı sayaca (`api_sayac`, fonksiyon `icerik-kimlik`) yazılır ve maliyet kalemine girmez.
- `{"islem": "puan", "idler": ["ChIJ…"]}` — **yalnız son kısa liste**, en çok 30 id: ad, birincil tip, işletme durumu,
  puan, yorum sayısı (Place Details Enterprise). Geniş aramada puan istenmez.
- `{"islem": "detay", "idler": ["ChIJ…"]}` — yükleme, en çok 60 id: ad, birincil tip, konum, işletme durumu (Place
  Details Pro). Açılış saatleri istenmez; kapalı gün plandaki `kapali_gunler`'den gelir.
- `{"islem": "konum", "idler": ["ChIJ…"]}` — #974, `il` işi: en çok 60 id, **Place Details Essentials, alan maskesi yalnız
  `location`** (#262'nin `places-yenile` isteğiyle aynı; ad, puan, saat istenmez). Cevap `{place_id, lat, lng}` ya da
  `{place_id, hata}` (404: Google bu kimliği bulamadı).
- `puan`, `detay` ve `konum`: günlük bütçe doluysa Google'a gitmeden 429; bütçe okunamazsa 503 (kapalı kalır). Her istek
  `googleSay` ile sayılır (`api_sayac`, fonksiyon `icerik-google`). Cevap gövdesi ve Google verisi loglanmaz.
- Genel bakış: içerik istekleri **Mekan** kalemine eklenir, Mekan birim fiyatı o günün karışık fiyatı olur
  (`google_birim_fiyat.icerik` = 20 $/1000: puan 20, detay 17 — üst sınır). İstek sayısı gerçek, tahmini dolar doğru
  kalır. Ücretsiz `icerik-kimlik` sayacı maliyete girmez.
- **Bakım notu:** Fonksiyon → kalem eşlemesi iki yerde: `yonetim_genel_temel` (Genel bakış) ve `google_harcama_bugun`
  (bütçe denetimi). Yeni bir Google çağıran Edge Function eklenince ikisi de güncellenir. `yonetim_genel` bir sarmaldır
  (`yonetim_genel_temel` + içerik istekleri); `create or replace` ile yeniden yazılırsa sarmal korunur.

### Araştırma akışı (gezi başına)

1. `osm` — şehrin aday listesi (Overpass, ücretsiz). OSM verisi saklanabilir (ODbL; atıf: "© OpenStreetMap katkıda bulunanlar").
2. Oturum adayları süzer: konaklama, alt kayıtlar, şehir dışı elenir. Önem: Wikipedia/Wikidata varlığı + kategori
   boşluğu + editörün değerlendirmesi.
3. `arastir` `kimlik` — seçilen adayların place_id'si (ad + OSM konumu, 300 m yanlılık; ücretsiz).
4. `arastir` `puan` — son kısa liste (duraklar, yedekler, restoran/kafe adayları; **en çok 30**). Puan ve yorum sayısı
   yalnız burada.
5. Kapalı günler resmî siteden ya da OSM `opening_hours`'tan plana yazılır (`kapali_gunler`).
6. `yukle` (önce kuru) — duraklar için detay (konum, kategori, açık mı). Durağın `osm` alanı varsa (#205 KK2) OSM nesnesi
   Overpass'tan okunur (ücretsiz) ve OSM eşleşme kuralına uymalı (değilse ya da nesne bulunamazsa HATA);
   veritabanına OSM konumu ve `osm_id` yazılır (`konum_kaynagi = osm`).

   **OSM eşleşme kuralı** (#205, #424 KK-ek1; `dogrula.mjs` `osmUzaklik`; `yukle` ve il listesi adayları için; `osm-esle` ayrıca veritabanının
   150 m merkez kuralına bağlı, yukarıda):
   ad uymalı; nokta (`node`) nesnesi Google konumuna en çok 150 m; alan (`way`/`relation`) nesnesinde Google konumu alanın
   sınır kutusunun içinde ya da kutuya en çok 500 m. Merkez kuralıyla uyan node, aynı adlı alandan önce seçilir. Kural türe değil geometriye bakar:
   bina olarak çizilmiş (way) bir lokanta da alan sayılır. Sınır kutusu aynı Overpass sorgusundan gelir (`out bb`, ek istek yok);
   yazılan konum alanın merkezidir (kutunun ortası).

   **İl listesi kimlik denetimi** (#1442, `il.mjs` `ilKimlikDenetle`): `way` ve `relation` satırlarında denetim OSM sınır kutusuna 150 m'dir; kutunun içindeki yanlış kimliği (ör. büyük bir alanın içindeki başka bir işletme) yakalamaz.

### Maliyet (liste fiyatı, ücretsiz kota düşülmeden)

| Adım | İstek | Tahmin |
|---|---|---|
| `osm` | Overpass | 0 $ |
| `osm-esle` | Overpass, şehir başına 1 | 0 $ |
| `kimlik` | Text Search IDs Only (ör. 60 sorgu) | 0 $ |
| `puan` | kısa liste: tipik 25, en çok 30 × Place Details Enterprise (20 $/1000) | 0,50 $ (en çok 0,60 $) |
| `yukle` kuru + gerçek | 2 × 12 durak × Place Details Pro (17 $/1000) | 0,41 $ |
| `il` (#974, yalnız `kuru=false`) | OSM'siz ve place_id'li satır başına 1 × Place Details Essentials (5 $/1000), yalnız `location`; il başına 0–50 (Bolu 26) | il başına ≤ 0,25 $; 81 il ≈ 1.000 istek ≈ 5 $ |
| `il` kimlik denetimi (#1442, kuru dahil) | OSM'li ve place_id'li satır başına 1 × Place Details Essentials, yalnız `location` (aynı `konum` isteği, ≤ 60'lık parçalar); Bolu 22 | her çalıştırmada il başına ≤ 0,25 $ |
| `il-kimlik` yeniden bulma (#1442 KK3d-1) | satır başına 1 × Text Search IDs Only (ücretsiz) + en çok 3 × Place Details Essentials (yalnız `location`, #1488); dar yazım Google'a gitmez | Bolu 6 satır ≤ 0,09 $ |
| **Gezi başına** | | **≈ 0,91 $** (30 kısa liste + 14 durakla en çok 1,08 $) |

Ücretsiz aylık kota (Google Maps Platform, SKU başına; uygulamayla ortak): Pro 5.000, Enterprise 1.000 istek. Bu kotalar
içinde kalındığında gerçek fatura 0 $. Günlük Google bütçesi uygulamayla ortaktır (varsayılan 10 $); BO Genel bakış
içerik isteklerini 20 $/1000 ile sayar (üst sınır). 1 $ hedefinde kalmak için kısa liste 25'i, kuru deneme 1'i
geçmemeli.

## 1b. BO araştırma kuyruğu (#1574 B3b, #1592 kararı A)

Ece BO › İl çalışma alanı › Araştırma'dan "Araştırmayı başlat" der; istek `il_arastirma_istekleri`'ne yazılır. Kuyruğu
**saatlik editör oturumu** (Ürün'ün kurduğu zamanlanmış görev) işler. Actions'ta yapay zekâ API anahtarı yoktur, yeni ödeme
yoktur. Köprü yine `icerik.yml`'dir (`islem=il-arastirma`); BO'dan iş akışı tetiklenmez, token BO'ya ya da Edge Function'a
girmez.

**Tavan ve sıra (veritabanında):** bir turda tek il (aynı anda tek çalışan istek), aynı il için 24 saatte bir, ayda en çok
10 il (İstanbul ayı; sıradaki ve çalışan istek sayılır, hatayla biten sayılmaz; bu ay araştırılmış il yeniden istenebilir;
tavan dolunca BO "Bu ay 10 il için araştırma açıldı" der). 81 il birden istenemez. 3 saattir
`calisiyor` kalan istek bir sonraki `al`'da `hata` (yarıda) olur.

**Editörün her turu** (`<A>` = `gh api -X POST repos/ozcinarece/travel/actions/workflows/icerik.yml/dispatches`; her
çalıştırmanın sonucunu duyurulardan oku, §3):

0. Açık anahtarı al (`node scripts/icerik/anahtar.mjs`).
1. **Al (adım 1 · İl kimliği):** `<A> -f ref=main -f 'inputs[islem]=il-arastirma' -f 'inputs[istek]={"is":"al","acik_anahtar":"<base64>"}'`.
   Duyuru "kuyruk boş" ise tur biter (masaya yazılmaz). Değilse duyuruda il slug'ı ve `istek_id`; odak ve Ece'nin notu
   şifreli dalda: `node scripts/icerik/coz.mjs <run_id> --cikti <repo dışı klasör>` (dalı da siler; silinemezse
   `temizle` + run id). Not yalnız oturumda kalır; loga, commit'e, PR'a yazılmaz. Kuyruk boşsa dal açılmaz.
2. **Aday yerler (adım 2):** `osm` (il merkezi, ücretsiz) + ilin mevcut listesi (`icerik/iller/<il>.json`, BO'daki liste) +
   kaynak okuma. Odak varsa (yemek, ilçeler, müze, kış) oraya ağırlık. Süz: konaklama, alt kayıt, il dışı elenir. Sonra
   `<A> … -f 'inputs[istek]={"is":"adim","istek_id":"<id>","adim":2,"aday":<N>}'` (`aday` = BO başlığındaki "N aday yer").
3. **Yer ayrıntıları (adım 3):** her aday için kategori, amaçlar, ilçe ve **kendi cümlemizle** `neden` (≤ 90). Kaynak
   metni ve fotoğrafı kopyalanmaz; yalnız bağlantı (tanıtım `kaynaklar`'ı). İlerleme: `{"is":"adim","istek_id":"<id>","adim":3,"sayac":k,"toplam":N}`
   (gerekirse birkaç kez).
4. **Konum eşleme (adım 4):** OSM kimliği adaydan gelir; `place_id` için `arastir` `kimlik` (IDs Only, ücretsiz; ≤ 80),
   her sorgu OSM konumuyla ve `yaricap_m: 100`. Google ilk sırada başka bir işletme döndürebilir (#1442): ad uymuyorsa ya da
   alan büyükse `place_id` yazılmaz (OSM yeter). `puan` (ücretli) bu akışta istenmez. İlerleme `adim: 4` + `sayac/toplam`.
   OSM'si olmayan yer konumsuz yazılır, BO'da "konum doğrulanamadı" olarak çıkar; Google konumu istenmez (Ece haritadan
   işaretler ya da öneriye aldığı yayındaki ilde `il_google_konum_isaretle`, #984).
5. **İlgi alanları (adım 5):** Kur Soru 1 seçenekleri (≤ 12; ad ≤ 40, açıklama ≤ 80) ve her birinin yerleri
   (`mutlaka` / `tercihen` / `yer_kalirsa`); tanıtım taslağı (tema, ideal_sure, bolge, havalimani, iyi_aylar, mevsim_notu;
   biçim B1 `il_tanitim_degeri_gecerli`, kaynaklar yalnız https). `one_cikan`'ı Ece seçer, dosyaya konmaz. `adim: 5`.
6. **Yaz:** `main`'den `icerik/arastirma-<il>` dalı aç, `icerik/arastirma/<il>.json` ekle (biçim aşağıda), önce kuru:
   `<A> -f ref=icerik/arastirma-<il> -f 'inputs[islem]=il-arastirma' -f 'inputs[dosya]=icerik/arastirma/<il>.json' -f 'inputs[istek]={"is":"yaz","istek_id":"<id>"}' -F 'inputs[kuru]=true'`,
   sayılar uygunsa aynısı `kuru=false`. Sonra dalı sil (`gh api -X DELETE repos/ozcinarece/travel/git/refs/heads/icerik/arastirma-<il>`).
7. **Örnek planlar (adım 6):** `adim: 6` yazılır; editör plan üretmez ve dosyaya plan koymaz. Örnek plan BO › İlgi
   alanları'nda açık ilgi alanlarından ve yer eşlemesinden anında hesaplanır (#1574 B4, ağ ya da Google isteği yok). Sonra
   `{"is":"bitir","istek_id":"<id>","durum":"bitti"}`. Bir adım düşerse `{"is":"bitir","istek_id":"<id>","durum":"hata","hata":"<kod>"}`
   (`kaynak` okunamadı · `konum` eşleme · `yukleme` yazım · `bilinmiyor`); BO'da "Tekrar dene" çıkar. Tur ~25 dakikayı geçmez.

**Sonuç hep taslak, kararlar korunur.** `yaz` il listesini yeniden YÜKLEMEZ (`icerik_il_taslak_yukle` kullanılmaz; yayındaki
ilde de çalışır). `icerik_il_arastirma_yaz`:
- yer: aynı OSM kimliği ya da aynı `place_id` listede varsa dokunulmaz (Ece'nin Öneri / Aday / Ele kararı, fotoğrafları,
  ilgi alanı eşlemesi ve BO düzenlemesi kalır); yoksa sona **Yeni** durumunda eklenir (uygulamada görünmez, Onaylar'a düşer);
- tanıtım: yalnız `taslak` ve `kaynaklar` yazılır (kaynak verilmezse var olanlar kalır), `onayli` değişmez; BO'da onaylanmamış
  bir taslak varsa yeni araştırma onu değiştirir (B1 kuralı);
- ilgi alanı: aynı adda varsa dokunulmaz; yoksa `bekliyor` açılır ve yerleri (OSM ya da `place_id` ile; Elendi yer
  eşlenmez) eşlenir.
Dönüş ve duyuru yalnız sayı.

**Dosya** (`icerik/arastirma/<il>.json`; Google alanı yok — ad, puan, adres, saat, fotoğraf, konum yazılmaz):

```json
{
  "il_slug": "bitlis",
  "yerler": [
    { "ad": "Ahlat Selçuklu Meydan Mezarlığı", "kategori": "tarih", "amaclar": ["kultur_tarih"], "ilce": "Ahlat",
      "neden": "Bin yıllık şahideler, gölün kıyısında", "osm": "way/123", "place_id": "ChIJ…" }
  ],
  "tanitim": {
    "bolge": { "deger": "Doğu Anadolu · Van Gölü'nün batı kıyısı", "kaynaklar": ["https://…"] },
    "ideal_sure": { "deger": { "gun": 3, "not": "merkez · Ahlat-Adilcevaz · Tatvan-Nemrut" } }
  },
  "ilgi_alanlari": [
    { "ad": "Selçuklu izleri", "aciklama": "Kümbet, mezar taşı, medrese",
      "yerler": [{ "osm": "way/123", "oncelik": "mutlaka" }] }
  ]
}
```

Sınırlar: yer ≤ 80 (her biri `osm` ya da `place_id`), ilgi alanı ≤ 12, ilgi alanı başına yer ≤ 40. Doğrulayıcı
`scripts/icerik/ilArastirma.mjs`; aynı kurallar veritabanında da (`icerik_il_arastirma_yaz`).

**Maliyet (il başına):** araştırma (AI) **ek ücret yok (Claude planı içinde)** · Overpass 0 $ · Google kimlik (IDs Only)
ücretsiz · Google puan/detay/konum istenmez → **0 $**. BO kartındaki "Google konum ~0,05 $" üst sınırdır; bu akış OSM'siz yere
Google konumu istemez.

**Güvenlik notu:** editör oturumu `icerik.yml`'i saatte bir tetikler (repoda yeni zamanlanmış iş akışı yok; mevcut Hat
adımı ve `SUPABASE_ACCESS_TOKEN`, yeni secret yok). `al` şifreli sonucu geçici dala koyar (git kimliği yalnız bu işte).


## 2. Plan dosyası

`icerik/geziler/<slug>.json` — dosya adı `gezi.slug` ile aynı. Google verisi yok: `place_id` ve durak adı dışında Google'dan
gelen alan girmez (koordinat, puan, adres, saat, yorum doğrulayıcıda HATA). Koordinat ve kategori yükleme anında
Google'dan taze alınır. Mekan rehberleri ayrı dosyalarda: `icerik/yerler/<şehir slug>/<rehber>.md`.

```json
{
  "surum": 1,
  "sehir": { "slug": "mardin" },
  "takvim": { "ilk_gun": "cumartesi" },
  "gezi": {
    "slug": "mardinde-hafta-sonu",
    "baslik": "Mardin'de bir hafta sonu",
    "ozet": "Sabah Kasımiye'nin avlusu, akşamüstü Deyrulzafaran yolunda gün batımı",
    "yazar_ad": "Tripmate ekibi",
    "amaclar": ["kultur_tarih", "yavas"],
    "yazi_md": "…"
  },
  "gunler": [
    {
      "baslik": "Eski çarşı",
      "duraklar": [
        {
          "place_id": "ChIJ…", "osm": "way/123456", "ad": "…", "sure_dk": 75, "sure_gerekcesi": "varsayılan 90; koleksiyon küçük",
          "kapali_gunler": ["pazartesi"], "rehber": "mardin-muzesi", "amaclar": ["kultur_tarih"], "gelis": "arac"
        }
      ]
    }
  ],
  "ek_mekanlar": [{ "place_id": "ChIJ…", "ad": "…" }],
  "notlar": {
    "dogrulanacaklar": ["[Alan] · \"yazıdaki ifade\" · neden şüpheli · nereden kontrol edilir"],
    "fotograf_onerileri": [{ "ne": "…", "altyazi": "…", "arama": "…" }],
    "varsayimlar": ["Hafta sonu: 1. gün cumartesi"],
    "il_ilk5": "(isteğe bağlı, #401 KK7) duraklar il listesinin ilk 5'inden hiçbirini içermiyorsa gerekçe"
  }
}
```

- `takvim.ilk_gun` (isteğe bağlı, varsayılan cumartesi): kapalı gün denetimi için 1. günün haftanın günü.
- `kapali_gunler` (zorunlu; her gün açıksa `[]`): resmî siteden ya da OSM `opening_hours`'tan. Bilinmiyorsa `[]` ve
  DOĞRULANACAKLAR'a bir satır.
- `osm` (isteğe bağlı, yoksa UYARI; #205 KK2): durağın OSM adayının kimliği (`osm` işleminin aday listesindeki `osm`
  alanı: `node/…`, `way/…`, `relation/…`). Varsa konum OSM'den süresiz tutulur; yoksa Google konumu `google_30g` olarak
  30 gün tutulur.
- `rehber` (isteğe bağlı, yoksa UYARI): mekan rehberi dosyasının adı → `icerik/yerler/<şehir>/<rehber>.md`.
- `amaclar` (isteğe bağlı; gezide ve durakta, #300): sabit 6 etiketten sıfır ya da daha fazlası, tekrarsız:
  `kultur_tarih` Kültür ve tarih · `lezzet` Lezzet · `doga` Doğa · `yavas` Yavaş ve keyifli · `gece` Gece hayatı ·
  `cocuklu` Çocuklu. Gezininki `geziler.amaclar`'a yazılır (yeniden yüklemede plan kaynaktır). Durağınki `yerler.amaclar`'a
  yazılır: rehberle aynı kural, yalnız taslak ve amaçları boş yer satırına; yer satırı yoksa açılmaz. Atlananlar raporda.
- `gelis` (isteğe bağlı; durakta, #311): önceki duraktan bu durağa gidiş şekli, `"yuru"` ya da `"arac"`. Boşsa uygulama
  bugünkü kuralla seçer (yürüyüş 40 dk'yı aşarsa araç). `"arac"` bacağı haritada araç çizgisiyle çizilir, rota gelmezse
  süresi araç hızıyla tahmin edilir; doğrulayıcının uzun yürüme uyarısı çıkmaz. Günün ilk durağında yok sayılır (UYARI).
  `gezi_duraklari.gelis`'e yazılır.
- `ek_mekanlar` (isteğe bağlı): yazıda anılan ama durak olmayan mekanlar (araştırmadan). Yüklemede bunların da kapalı
  olup olmadığına bakılır; veritabanına durak olarak girmez.
- `kapak` (isteğe bağlı; gezide, `sehir`'de ve durakta, #345): `{"commons": "File:Koza Han.jpg"}`. `yukle` lisansı
  Commons API'den okur (kuru çalıştırmada da); yalnız CC0, PD, CC BY ve CC BY-SA kabul edilir, diğerleri HATA. Gerçek
  yüklemede Commons'ın 1280 px standart küçük boyu (#916; yoksa asıl dosya, ≤ 5 MB) `icerik` kovasına (`kapak/commons/…`) konur; `kapak_url` ve `kapak_atif`
  (`{yazar, lisans, kaynak_url}`) yazılır. Boş kapak yazılır; dolu kapak yalnız taslak satırda ve yine Commons'tan geldiyse
  değişir; Ece'nin kapağı ve yayındaki kapak ezilmez. Google fotoğrafı hiç kullanılmaz.
  Yazar `Artist`'ten, boşsa `Credit`'ten, o da boşsa `Attribution`'dan okunur; üçü de boşsa HATA (atıfsız yükleme yok).
  İndirme yalnız `https://upload.wikimedia.org` adresinden ve en çok 5 MB (#348). BO'da Commons kapağı "Kaldır"la
  kaldırılırsa geri getirmek için içerik hattı (`yukle`) yeniden çalıştırılır.
- `kapak_onerileri` (isteğe bağlı; `gezi` ve `sehir` içinde, #882 KK1): **en çok 3** lisanslı kapak önerisi. Rehber
  önerir, Ece BO'da (gezi ya da şehir düzenleme sayfası › Fotoğraflar › "Önerilen kapak", ya da Kapaklar › "Kapak
  bekleyenler") tek dokunuşla onaylar. Her öneri tam olarak şu altı alan, hepsi zorunlu:

  ```json
  "kapak_onerileri": [
    { "kaynak": "commons",
      "kaynak_url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/Koza_Han.jpg",
      "sayfa_url": "https://commons.wikimedia.org/wiki/File:Koza_Han.jpg",
      "lisans": "CC BY-SA 4.0", "yazar": "Ad Soyad", "atif": "Foto: Ad Soyad · CC BY-SA 4.0" },
    { "kaynak": "pexels",
      "kaynak_url": "https://images.pexels.com/photos/123456/pexels-photo-123456.jpeg",
      "sayfa_url": "https://www.pexels.com/photo/kale-123456/",
      "lisans": "Pexels", "yazar": "Ad Soyad", "atif": "Foto: Ad Soyad · Pexels" }
  ]
  ```

  - `kaynak`: `commons` ya da `pexels`. `kaynak_url` dosyanın kendisi (Commons: `https://upload.wikimedia.org/…`; Pexels:
    `https://images.pexels.com/photos/<id>/<dosya>`), `sayfa_url` dosyanın sayfası (Commons: `…/wiki/File:…`; Pexels:
    `https://www.pexels.com/photo/…`); ikisi de https, en çok 500 karakter.
  - **Lisans beyaz listesi** (doğrulayıcı ve veritabanı kısıtı aynı): Commons'ta `CC0`, `PD` (kamu malı), `CC BY [sürüm]`,
    `CC BY-SA [sürüm]` (ör. `CC BY-SA 4.0`; Commons'ın kısa adıyla birebir); Pexels'te `Pexels` (Pexels lisansı).
    **NC ve ND lisanslar, GFDL-yalnız, adil kullanım ve Google fotoğrafı (googleusercontent, gstatic, google.*) HATA.**
  - Commons önerisinin lisansı yüklemede Commons API'den okunur; plandaki lisans Commons'takiyle aynı değilse HATA (yükleme
    başlamaz). Pexels'in API'si kullanılmaz (anahtar gerekmez): Pexels'teki her fotoğraf aynı lisanstadır; yazar adı
    fotoğrafın sayfasından elle yazılır.
  - `yazar` 1–200 karakter; `atif` uygulamadaki hazır satır, en çok 300 karakter, yazarın adını ve lisansı içerir.
    Uygulama atfı `kapak_atif`'ten kendisi kurar ("Foto: {yazar} · {lisans kısa adı}", kanvas 29i); `atif` BO'da önizlemenin
    erişilebilir adıdır.
  - Aynı dosya aynı hedefe bir kez eklenir; reddedilen öneri yeniden yüklemeyle geri gelmez. Dosyalar repoya girmez:
    planda yalnız adres ve lisans bilgisi.
  - Yükleme (`yukle` ya da `kapak-oneri`, `kuru=false`) üç adımdır:
    (a) **secret'sız** adım (`kapak-indir.mjs`): biçim ve Commons lisansı denetlenir; Commons'ta 1920 px standart küçük boy (#916; yoksa asıl dosya), Pexels'te
    CDN'in 1600 px boyu indirilir (yalnız `upload.wikimedia.org` ve `images.pexels.com`, yönlendirme izlenmez, en çok 5 MB;
    boyut başlığı yoksa akış 5 MB'ta kesilir).
    (b) **secret'sız** adım (`gorsel-isle.cjs`): uzun kenar ≤ 1600 px **WebP**. sharp `scripts/icerik/sharp/` kilit
    dosyasıyla (sürüm ve integrity sabit) `npm ci --ignore-scripts` ile `/tmp`'ye kurulur. Süreç ayrı bir kullanıcıyla
    (`nobody`) çalışır, adım sonunda o kullanıcının bütün süreçleri öldürülür (#891: birkaç kez; süreç kalırsa adım düşer).
    Böylece üçüncü parti kod sonraki adımın ortamını (`/proc/<pid>/environ`) okuyamaz. Çıktıdan yalnız düz `.webp`
    dosyaları kopyalanır (sembolik bağ ya da dizin değil). sharp uygulama paketine girmez.
    (c) secret'lı adım (hat): önerinin bilgisi plandan yeniden hesaplanır, dosya WebP ve ≤ 5 MB mı denetlenir, özel
    `kapak-aday` kovasına (`<gezi|sehir>/<slug>/<24 hex>.webp`) konur. Satır `kapak_onerileri`'ne `bekliyor` olarak yazılır
    (`icerik_kapak_onerisi_yaz`, yalnız `postgres`). Aday kovası ve tablo yalnız admin: uygulama adayları göremez.
  - Onay (BO, `kapak_onerisi_onayla`): dosya `icerik/kapak/oneri/<aynı yol>`a kopyalanır, gezinin ya da şehrin
    `kapak_url`'i olur (adres yalnız `https://<proje>.supabase.co/…/icerik/kapak/oneri/<önerinin yolu>`, `<proje>`
    çağıranın JWT'sindeki `iss`ten, #891; yerelde (`supabase start`, `iss` `http://127.0.0.1…`) ve özel alan adında `iss`
    `https://<proje>.supabase.co/auth/v1` biçiminde olmadığından onay bilerek kapalı kalır, #933; onay yazılamazsa
    kopya geri silinir), atıf `kapak_atif`'e `{yazar, lisans, kaynak_url: sayfa_url}` olarak yazılır; öneri `onaylandi`, aynı
    hedefin bekleyen diğer önerileri `reddedildi`. "Hiçbiri" hepsini `reddedildi` yapar. Mevcut kapak (Ece'ninki dahil) yalnız
    Ece onaylarsa değişir.
  - Kapak dosyası (plan dosyası olmayan ya da yayındaki gezi ve şehirler için; geriye dönük tur): `icerik/kapaklar/<gezi ya da
    şehir slug>.json` = `{"surum": 1, "gezi": {"slug": "…", "kapak_onerileri": […]}, "sehir": {"slug": "…", "kapak_onerileri": […]}}`
    (ikisinden biri ya da ikisi; başka alan yok); yalnız `kapak-oneri` ile yüklenir.
- Yeni şehir (yalnız Ece'nin onayıyla): `"sehir": {"yeni": {"ad": "…", "slug": "…", "place_id": "ChIJ…"}}`; şehrin
  koordinatı yüklemede bu place_id'den alınır, şehir taslak açılır.

### Doğrulayıcı (`scripts/icerik/dogrula.mjs`)

HATA yüklemeyi durdurur, UYARI rapora girer. İletilerde durak adı yazılmaz; duraklar `g2.d3` (2. gün 3. durak) ile anılır.

| HATA | UYARI |
|---|---|
| başlık ≤ 50, özet ≤ 70, gün başlığı ≤ 30, durak adı ≤ 120 | günde 4'ten az ya da 7'den çok durak |
| slug `^[a-z0-9-]{2,80}$`, place_id `^[A-Za-z0-9_-]{10,255}$` | gün toplamı (durak + tahmini yürüme + araç) 8 saati aşıyor |
| 1–30 gün, her günde en az 1 durak, `sure_dk` 15–480 tam sayı | ardışık iki durak arası tahmini yürüme > 25 dk (`gelis: "arac"` bacağında yok) |
| `yayin` / `yayin_at` alanı | 12:00–14:00 arasına yemek durağı düşmüyor |
| Google alanı (koordinat, puan, adres, saat, yorum) | durak `kapali_gunler`'e göre kapalı güne düşüyor |
| `#`, `###`, tablo, numaralı ya da iç içe liste, `* `/`+ ` madde | varsayılandan sapan süre için `sure_gerekcesi` yok |
| http(s) bağlantı, `mekan:` dışı bağlantı, `foto:` ve görsel | durak yazıda bağlantılı geçmiyor; gün başına 1–2 kart değil |
| iç içe ya da kapanmamış kalın/italik | 350–900 kelime dışı; `>` ipucu yok; gün başlığı sayısı tutmuyor |
| köşeli parantezli not (`[doğrula]`, kaynak notu), TODO | klişe ("muhteşem", "eşsiz" …); ondalıkta nokta |
| yazıdaki `mekan:id` / `::mekan[id]` ne durakta ne `ek_mekanlar`'da | aynı mekan iki durakta |
| `kapali_gunler` yok ya da gün adı değil | durağın mekan rehberi yok |
| `gelis` `"yuru"` ya da `"arac"` değil (#311) | günün ilk durağında `gelis` |
| `osm` biçimi geçersiz; yüklemede OSM nesnesi yok ya da eşleşme kuralına uymuyor (node > 150 m; alanın sınır kutusuna > 500 m) (#205, #424) | durağın OSM adayı (`osm`) yok |
| `amaclar` dizi değil, listede olmayan değer ya da tekrar (#300) | |
| `kapak_onerileri` (#882): 1–3 öneri değil, eksik ya da bilinmeyen alan, kaynak commons/pexels değil, adres kaynağın sunucusu değil, lisans beyaz listede değil (NC/ND), Google fotoğrafı, aynı dosya iki kez; yüklemede Commons lisansı plandakinden farklı | |
| rehber dosyası yok; rehberde tek `>` İPUCU değil, `::mekan` kartı, yukarıdaki sözdizimi hataları | rehber 150–300 kelime dışı; fiyat ya da saat geçiyor; klişe |
| | duraklar şehrin il listesinin (`icerik/iller/<şehir slug>.json`) ilk 5'inden (`sira` 1–5) hiçbirini içermiyor; gerekçe `notlar.il_ilk5`'e yazılır, yazılınca uyarı kalkar (#401 KK7; eşleşme `place_id` ya da `osm`) · il dosyası bulunamadı (`il listesi bulunamadı (<slug>)`; ilçe slug'lı gezilerde ilk 5 denetimi yapılmaz) |

Gezi yazısında durak başına 1–3 cümle; ayrıntı mekan rehberinde.

### Mekan rehberi (`icerik/yerler/<şehir>/<rehber>.md` → `yerler.rehber_md`)

- 150–300 kelime: ne olduğu ve neden gidilir · neye bakılır · ne kadar sürer, ne zaman gidilir.
- Tek bir `>` İPUCU paragrafı: uygulama mekana 100 m yaklaşınca bildirimde gösterir; o anda işe yarasın.
- Fiyat ve açılış saati yok; kapalı gün yazılabilir. Emin olunmayan her şey DOĞRULANACAKLAR'a.
- Kaynak: resmî siteler önce; Vikipedi yalnız doğrulama için. Kopyalama ve yakın çeviri yok. Kaynaklar içerik PR'ına
  yazılır, metne değil.
- Yükleme yer satırı yoksa taslak açar; yayındaki ya da rehberi dolu satıra dokunmaz — o durumda dosya repoda kalır ve
  teslimde listelenir.

Yürüme tahmini: kuş uçuşu × 1,3 ÷ 75 m/dk. Saat kestirimi gün 09:30'da başlar (uygulama saatleri kendisi hesaplar).
Varsayılan süreler `src/lib/kategori.ts` ile aynıdır.

## 3. Komutlar

Oturumda (bir kez): anahtar çifti. Özel anahtar `.icerik-gizli/ozel.pem` (gitignore) — repoya girmez.

```bash
node scripts/icerik/anahtar.mjs            # açık anahtarı (tek satır base64) yazar
```

İş akışını tetiklemek (REST; GraphQL ve `gh workflow run` gerekmez):

```bash
gh api -X POST repos/ozcinarece/travel/actions/workflows/icerik.yml/dispatches \
  -f ref=main -f 'inputs[islem]=sehirler'

# OSM aday listesi (Google'a gidilmez)
gh api -X POST repos/ozcinarece/travel/actions/workflows/icerik.yml/dispatches -f ref=main \
  -f 'inputs[islem]=osm' -f 'inputs[istek]={"sehir":"eskisehir","yaricap_m":8000,"acik_anahtar":"<base64>"}'
# Adla yol araması (#1073 KK5): "ad" verilince adı bu metni içeren bütün yollar da aday olur
gh api -X POST …/dispatches -f ref=main \
  -f 'inputs[islem]=osm' -f 'inputs[istek]={"sehir":"<slug>","yaricap_m":3000,"ad":"Demirciler","acik_anahtar":"<base64>"}'

# Mevcut satırları OSM'e taşı (#205 KK3; Google'a gidilmez). Önce kuru, sayılara bakılınca kuru=false
gh api -X POST …/dispatches -f ref=main -f 'inputs[islem]=osm-esle' -F 'inputs[kuru]=true'

# place_id eşleme (ücretsiz) — ad + OSM konumu
gh api -X POST …/dispatches -f ref=main -f 'inputs[islem]=arastir' \
  -f 'inputs[istek]={"sehir":"eskisehir","kimlik":[{"metin":"Odunpazarı Modern Müze","lat":39.76,"lng":30.52}],"acik_anahtar":"<base64>"}'

# kısa liste puanı (en çok 30)
gh api -X POST …/dispatches -f ref=main -f 'inputs[islem]=arastir' \
  -f 'inputs[istek]={"sehir":"eskisehir","puan":["ChIJ…"],"acik_anahtar":"<base64>"}'

# #882 kapak önerileri (Google'a gidilmez; yayındaki gezi/şehir için de): önce kuru, sonra gerçek
gh api -X POST …/dispatches -f ref=claude/icerik-<dal> -f 'inputs[islem]=kapak-oneri' \
  -f 'inputs[dosya]=icerik/geziler/<slug>.json' -F 'inputs[kuru]=true'   # ya da icerik/kapaklar/<slug>.json

# yükle: ref = içerik dalı (dosya o dalda); önce kuru, sonra gerçek
gh api -X POST repos/ozcinarece/travel/actions/workflows/icerik.yml/dispatches -f ref=claude/icerik-<slug> \
  -f 'inputs[islem]=yukle' -f 'inputs[dosya]=icerik/geziler/<slug>.json' -F 'inputs[kuru]=true'

# il önerileri (#401): icerik/iller/<il>.json doğrulanır, konum OSM'den, BO'ya taslak. #974: kuru=false iken OSM'siz ve
# place_id'li satırın konumu Google'dan (Essentials, yalnız konum; satır başına 1 istek). #1442: OSM'li ve place_id'li satırın
# Google konumu kuru dahil alınır (kimlik denetimi); OSM konumuna 150 m'den uzaksa (alanda sınır kutusuna) "kimlik şüpheli":
# HATA, liste yüklenmez. Logda yalnız sıra kodu (o12), place_id ve ~metre. Liste yayındaysa kuru=true yalnız kimlik
# denetimini yapar (hiçbir şey yazmaz; yalnız dosyası verilen il; yazım kapısı `ilYazimAdimi`), kuru=false reddedilir.
# Kuru çalıştırmada iletiler: "N yerin konumu denetlenecek (kuru, yazım yok)", şüphelide "Kuru denetim: N şüpheli satır, yazım yok"
gh api -X POST …/dispatches -f ref=main -f 'inputs[islem]=il' -f 'inputs[dosya]=icerik/iller/<il>.json' -F 'inputs[kuru]=true'

# #1442 KK3d: yayındaki il listesinde kimlik düzeltmesi (yalnız main'den). 1) yeniden bulma: hiçbir şey yazmaz, öneri satırları
# `oN · eski → yeni/null`; öneriler il dosyasına PR ile yazılır. 2) dar yazım: önce kuru (fark listesi), birleşmeden sonra
# kuru=false. 3) doğrulama: dar yazım kuru → 0 fark ve `il` kuru → 0 şüpheli satır.
gh api -X POST …/dispatches -f ref=main -f 'inputs[islem]=il-kimlik' -f 'inputs[dosya]=icerik/iller/<il>.json' \
  -f 'inputs[istek]={"bul":[1,2,3],"koru":[3]}'
gh api -X POST …/dispatches -f ref=main -f 'inputs[islem]=il-kimlik' -f 'inputs[dosya]=icerik/iller/<il>.json' -F 'inputs[kuru]=true'

gh api -X POST …/dispatches -f ref=main -f 'inputs[islem]=kontrol' -f 'inputs[istek]=<slug>'
gh api -X POST …/dispatches -f ref=main -f 'inputs[islem]=sil' -f 'inputs[istek]=<slug>' -F 'inputs[kuru]=false'
```

Sonucu okumak (loglar indirilemese de):

```bash
gh api repos/ozcinarece/travel/actions/runs/<run_id>/jobs          # adım durumları, job id
gh api repos/ozcinarece/travel/check-runs/<job_id>/annotations     # duyurular (HATA / UYARI / sonuç)
```

OSM ve araştırma sonucunu çözmek (repo dışındaki geçici klasöre; geçici dal okunduktan sonra silinir):

```bash
node scripts/icerik/coz.mjs <run_id> --cikti /tmp/…/icerik-arastirma
```

Dal silinemezse: `inputs[islem]=temizle`, `inputs[istek]=<run_id>` (ya da `hepsi`).

## 4. Güvenlik kuralları

- **Yayın yok.** Her yükleme `yayin=false`, `yayin_at=null`. Yayındaki (planlı dahil) gezi, şehir, yer ya da rehber
  satırı değiştirilmez, silinmez, üzerine yazılmaz. Var olan taslağı silmek, üzerine yeniden yüklemek ve yeni şehir
  açmak Ece'nin "evet"i olmadan yapılmaz.
- **Gizli anahtarlar.** `SUPABASE_ACCESS_TOKEN` yalnız GitHub Secrets'ta; `GOOGLE_SERVER_KEY` yalnız Supabase
  secrets'ta (Google'a yalnız Edge Function'dan gidilir). service_role anahtarı iş akışında çalışma anında Yönetim
  API'sinden alınır, rolü ve projesi doğrulanır, `::add-mask::` ile maskelenir, dosyaya ya da ortama yazılmaz.
  Oturumun özel anahtarı `.icerik-gizli/`'de, repoya girmez.
- **Herkese açık loglar.** Repo, Actions logları ve duyurular herkese açıktır. Loga yalnız sayı, slug, id ve
  başarılı/başarısız yazılır; Google verisi (ad, puan, yorum sayısı, adres, saat, koordinat) ve kullanıcı verisi
  yazılmaz. Veritabanı hata iletisinin yalnız ilk satırı yazılır (sorgu metni loga düşmez). `supabase-sql` iş akışı
  içerik ya da kullanıcı verisi okumak için kullanılmaz. Kullanıcı tabloları okunmaz.
- **Google verisi (PRD §7).** Araştırma sonucu yalnız şifreli olarak geçici dalda ve oturumun belleğinde / repo
  dışındaki geçici klasöründe durur; repoya ve veritabanına ham girmez. Veritabanına yalnız gezi editörünün yazdığı
  alanlar girer: place_id, durak adı, kategori (birincil tip), lat, lng.
- **İl önerilerinin konumu (#974).** `il_oneriler.konum_kaynagi`: `osm` (süresiz) ya da `google_30g` (Place Details
  Essentials, yalnız `location`, `google_fetched_at` ile); boş: konum yok ya da #974'ten önce yüklenmiş (o zaman yalnız OSM).
  `google_30g` il satırları `places-yenile` kapsamındadır: 25 günü geçen yenilenir, sıra kullanıcı tablolarından **sonra**
  gelir (önce kullanıcıların mekânları), aylık 8.000 tavanı ortaktır, `PLACES_YENILE_ACIK` kapısına bağlıdır. Kapı kapalıyken
  de 30 günü geçen konum gece temizliğinde boşalır (`il_konum_bosalt(30)`, `gece_temizligi_kayit` tetikleyicisi
  `gece_temizligi_il`, kayıtta `il_oneri` sayısı); satır, `place_id` ve metin kalır. Boşalan satır bir sonraki il yüklemesinde
  ya da (kapı açıksa) `places-yenile`'nin en sonunda yeniden dolar. İstemci değişmez: konumlu satır bugünkü okuma yolundan
  bölgeye ve haritaya girer.
- **Yayındaki il listesinde boş konumu doldurma (#984).** Yeniden yükleme BO düzenlemelerini sildiği için yayındaki listede
  yapılmaz. Onun yerine `il_google_konum_isaretle(p_sehir_slug default null)` (yalnız service_role ve postgres) **yalnız
  yayındaki** listelerde (slug'ı verilen liste taslaksa `55000`; taslak liste yeniden yüklemeyle dolar) OSM'siz,
  `place_id`'li, konumu boş ve görünür satırlara `konum_kaynagi = google_30g` koyar ve **yalnız sayı** döner; Google'a
  gitmez, satır silmez, ad/`neden`/sıra/`gorunur`'a ve BO "son değişiklik"e dokunmaz. BO'dan "+ Yer ekle" ile sonradan
  eklenen satırlar için de aynı çağrı. Konumu `places-yenile`'nin `il_bos` grubu getirir (kullanıcı satırlarından sonra,
  aylık 8.000 tavanı içinde, Essentials yalnız `location`); `PLACES_YENILE_ACIK` kapalıyken satır işaretli bekler, kapı
  açılınca (ya da elle çalıştırılan turda) dolar. İşaret kalıcıdır: işaretlenip sonra BO'da gizlenen satırın işareti kalır,
  yenilenmeye devam eder. Çalıştırma: migration `supabase-migrate`'le gittikten sonra tanı amaçlı `supabase-sql` iş akışı
  (workflow_dispatch, postgres) bilinçli bir yazma için kullanılır: `sql` = `select public.il_google_konum_isaretle('bolu')`
  (bütün yayındaki iller için argümansız); logda yalnız sayı. Maliyet tek seferlik değil, süresiz: işaretli satır başına
  ayda ≈ 1 Essentials isteği (25 günde bir yenileme ya da 30 günde boşalıp yeniden dolma). Bolu ≈ 26 istek/ay ≈ 0,13 $/ay
  (ücretsiz kota içinde); kullanıcı başına 0.
- **Taslak il listesini yayına almadan hemen önce (#966, Ürün 3 Aralık).** Taslaktaki `google_30g` konumları 30 günü
  dolunca gece temizliğinde boşalır; ilk yüklemesi eski olan bir taslak, yayına konumsuz satırlarla çıkar. Bu yüzden her il,
  Ece yayına almadan hemen önce `il` `kuru=false` ile bir kez yeniden yüklenir (`ref=main`, dosya
  `icerik/iller/<il>.json`; OSM'siz, `place_id`'li satır başına 1 Essentials, il başına ≤ 0,25 $). Yeniden yükleme BO'da
  taslağa yapılmış düzenlemeleri siler: önce BO'daki değişiklikler dosyaya taşınır. Yükleme duyurusundaki "konumsuz" sayısı
  masaya yazılır; konumu yoksa satır yayında gizli kalır (haritaya düşmeyen satır yayında olmaz, #1069).
- **Konumun kaynağı (#205).** `sehirler`, `yerler` ve `gezi_duraklari`'nda `konum_kaynagi` sütunu var. Değerleri:
  - `osm`: OSM adayının konumu, `osm_id` ile (ODbL, atıfla süresiz).
  - `elle`: BO'da haritadan işaretlenmiş konum.
  - `google_30g`: Google'dan gelen konum; `google_fetched_at` ile birlikte tutulur. Google koşulu gereği en çok 30 gün saklanır; Google ile yenilenmez (#220 kararı B), 30. günden sonra gece temizliği koordinatı boşaltır (aşağıda).

  Kaynağı verilmeyen yeni satır `google_30g` sayılır ve damgası yazıldığı an olur. Konum değiştiğinde damga yenilenir. `osm` ya da `elle` satırda (eklenirken de) damga tutulmaz.
  `osm` ya da `elle` satırda koordinatı değiştiren yazım kaynağı da (`konum_kaynagi` ya da `osm_id`, değeri aynı olsa bile) aynı UPDATE'te yazmalı; yazmazsa satır `google_30g`'ye düşer ve damga alır. Damga gelecekte olamaz (1 gün pay). Koordinatı yeniden yazan iş damgayı da açıkça yazar: aynı koordinat yeniden yazılınca tetikleyici damgayı yenilemez.
  "Seyahatime al" damgayı durağından `places`'a taşır (damgasız durakta `now()`). `konum_kaynagi_kontrol()`'ü yalnız `postgres` çağırır (hat, `supabase-sql`).
  `yukle`'nin yazdığı damga (`now()`) Google'dan alınma anıdır: hat koordinatı araştırmadan değil, her yüklemede önbelleksiz yapılan detay çağrısından alır (`hat.mjs` `yukle` → `google({ islem: 'detay' })`, `dogrula.mjs`). Detay çağrısı önbelleğe alınırsa ya da koordinat araştırmadan alınırsa #205 KK8 yeniden açılır.
  `konum_kaynagi_kontrol()` tablo başına yalnız sayıları verir (`toplam`, `osm`, `elle`, `google_30g`, `suresi_gecen`, `konumsuz`). `suresi_gecen` yalnız koordinatı dolu satırı sayar; `konumsuz` koordinatı boşalmış `google_30g` satırdır (BO'da elle işaretlenecekler). Hedef: `suresi_gecen = 0`.
  Yeni duraklar ve `yukle`'nin açtığı yeni yer satırları, planda `osm` varsa `osm` kaynağıyla yazılır (#205 KK2). Mevcut
  satırlar `osm-esle` ile OSM'e taşınır (#205 KK3; önce kuru, tekrar çalıştırmak güvenli: yalnız `google_30g` satıra dokunur).
  Eşleşmeyenler `google_30g` kalır; #220 kararı B ile BO'da elle işaretlenir (BO ekranı #205 Parça 2, tasarım bekliyor).
  **Gece temizliği (#205 Parça 1):** her gece (`gece_temizligi()`, #516, 03:15 İstanbul) `icerik_koordinat_bosalt(30)` 30 günü
  geçen `google_30g` satırın lat/lng'sini boşaltır (gün `google_fetched_at`'tan, yoksa `created_at`'tan; durakta gezininkinden).
  Satır silinmez; ad, place_id, damga, sıra kalır; damga boşaltmayla yenilenmez. Uygulama konumsuz durağı listede gösterir,
  haritaya koymaz; "Seyahatime al" onu konumsuz mekan olarak kopyalar. Gece kaydına (`gece_temizligi_kayit`) tablo başına
  boşaltılan satır sayısı (`icerik_sehir`, `icerik_yer`, `icerik_durak`) ve `konum_kaynagi_kontrol()` çıktısı (`konum_kontrol`,
  yalnız sayı) yazılır. Bağlantı `gece_temizligi_kayit` üzerindeki BEFORE INSERT tetikleyicisidir (`gece_temizligi_icerik`):
  `gece_temizligi()` yeniden tanımlansa da (ör. #330) içerik adımı çalışmaya devam eder. Konumu boşalmış satırı `osm-esle`
  eşleştiremez (150 m denetimi konum ister); bu yüzden `osm-esle` boşaltmadan önce çalıştırılmalı. Kuru sayım:
  `scripts/icerik-koordinat-kuru.sql`.
  Mekan rehberi editörün kendi metnidir (Google verisi değil).
- **OSM verisi** (ODbL) saklanabilir; kullanıldığı yerde atıf: "© OpenStreetMap katkıda bulunanlar".
- **Maliyet.** Alan maskeleri en dar; geniş aday listesi OSM'den, place_id eşleme ücretsiz (IDs Only); puan yalnız kısa
  listede (≤ 30); yükleme detayı açılış saati istemez. Günlük bütçe doluysa Google'a gidilmez. Hedef: gezi başına ücretsiz
  kota içinde, liste fiyatıyla en çok 1 $.
- **Workflow girdileri** adımlara ortam değişkeniyle geçer (komut satırına gömülmez). Bağımlılık kurulmaz.
