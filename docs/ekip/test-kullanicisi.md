# Test kullanıcısı (#995)

Gerçek web uygulamasını bir test hesabıyla telefon boyutunda (390×844, dokunmatik) kullanan iş akışı: `.github/workflows/test-kullanicisi.yml`. Yayındaki web çıktısı (main'in `web-yayin` çıktısı), gerçek Supabase ve gerçek Google Haritalar web anahtarı kullanılır. Test kullanıcısı ajanı her gün bir kez çalıştırır.

## Nasıl tetiklenir
- GitHub › Actions › **test-kullanicisi** › *Run workflow*.
- Ya da komutla: `gh workflow run test-kullanicisi.yml -f senaryo=hepsi -f sehir=bolu`
- Girdiler:
  - `senaryo`: `hepsi` (varsayılan) ya da virgüllü numara/ad: `3` harita, `4` plan, `5` canta, `6` harcama, `7` paylas. Örnek: `3,canta`. 1 (giriş) ve 2 (gezi kurma) her koşuda çalışır; diğerleri o geziyi kullanır.
  - `sehir`: gezi kurulacak şehir (varsayılan `bolu`).
- Koşu en çok 30 dakika sürer. Adım hataları koşuyu durdurmaz; yalnız giriş ya da gezi kurma olmazsa iş kırmızı biter.
- Hesap: `test-kullanicisi@<APP_DOMAIN>` (depo değişkeni `TEST_KULLANICISI_EPOSTA` ile değişir). E-posta gönderilmez; giriş bağlantısı iş akışında üretilir ve hemen kullanılır. Profilde `test_hesabi = true`: metrik ve büyüme sayımlarına girmez. Koşunun başında ve sonunda test hesabının kendi gezileri silinir.

## Artifact nasıl indirilir
- Çalışmanın sayfasında *Artifacts* › `test-kullanicisi-<numara>`. Ya da: `gh run download <run-id> -n test-kullanicisi-<numara>`
- İçinde:
  - `ozet.json`: her adım için senaryo, adım adı, durum (`tamam` / `hata` / `atlandi`), `sure_ms`, `tamam_ms`, hata, konsol hataları, ekran görüntüsünün adı. En üstte toplamlar ve Google istek sayıları.
    - `sure_ms`: dokunuştan ekrandaki ilk görünür değişikliğe kadar (basılı hal dahil).
    - `tamam_ms`: dokunuştan beklenen sonucun göründüğü ana kadar.
  - `ekran/`: adım başına adlandırılmış ekran görüntüsü (`08-2-kur-plani-kur.png` gibi).
  - `video/…/video.webm`: bütün koşunun videosu.
  - `video-onizleme/`: davet ve paylaşım önizlemesi; oturumsuz, davet edilenin gördüğü gibi.
- Artifact'lar **7 gün** tutulur. Ekran görüntülerinde ve videoda Google haritası var. Bunları **repoya ya da issue'ya eklemeyin**. Bulguyu yazıyla ve adım numarasıyla anlatın (ör. "ozet.json adım 12, 2.400 ms").
- Davet ve paylaşım bağlantıları ekranda bulanıklaştırılır. Token, anahtar ve oturum artifact'a ya da loga girmez; iş akışı yüklemeden önce bunu denetler.

## Senaryo nasıl eklenir
Senaryolar `e2e/test-kullanicisi/senaryolar.spec.ts` dosyasındadır. Normal CI bu klasörü çalıştırmaz.
1. Senaryoya bir ad ve numara verin: `SENARYOLAR` sözlüğüne ekleyin (ör. `sohbet: '8'`), bloğu `if (calissin('sohbet')) { … }` ile açın.
2. Her adımı `await k.adim('8-sohbet', 'Adımın adı', async () => { … })` olarak yazın. Ekran görüntüsünü ve kaydı `k.adim` alır.
3. Adımdaki asıl dokunuşu ölçün: `await k.olc(() => dugme(…).tap(), () => expect(…).toBeVisible())`. İkinci işlev beklenen sonuçtur. Adım başına bir `k.olc` yazın.
4. "Varsa" adımlarında koşul yoksa `throw new Atla('neden')` yazın. Adım hata sayılmaz, `atlandi` olur.
5. Seçiciler:
   - Önce var olan `testID` (`getByTestId`) ya da erişilebilirlik etiketi kullanın.
   - Metni `tr.json`'dan alın (`tr.harcama.ekle`); metni koda gömmeyin.
   - `testID` gerekiyorsa bileşene yalnız `testID` ekleyin. Görünüm değişmez, yalnız JS'tir.
6. Bağlantı, token ya da adres loglamayın; `ozet.json`'a yalnız `not` metni yazın.
7. Yerelde tip denetimi: `npm run typecheck`. Gerçek koşu yalnız iş akışında olur, çünkü secret gerekir.

## Bu iş akışında görünmeyenler (KK8)
Koşu **web** uygulamasıdır (react-native-web + Google Maps JavaScript API). Aşağıdakiler burada görünmez; Android/iOS cihazda ya da EAS development build'de denenmelidir:
- Native harita (react-native-maps, `PROVIDER_GOOGLE`): pinler, Android'de pine dokunma, işaretçi yeniden kurulumu, harita hareketleri.
- Native jestler ve alt sayfa fiziği, klavyenin açılıp kapanması, sistem paylaşım sayfası (burada taklit edilir), bildirimler, konum izni penceresi, titreşim.
- Expo Go ya da APK'ya özgü hatalar: native modüller, OTA güncellemesi.
- Google ile giriş ekranı: test hesabı tek kullanımlık bağlantıyla girer.
- Arkadaşla ilgili adımlar: test hesabının arkadaşı yok. "Kişi seçimi" ve "Başkasına ata" `atlandi` olur.

## Maliyet
Koşu başına tahmini Google kullanımı:
- Birkaç Maps JS harita yüklemesi: Gezi üst haritası, sihirbaz ve Yer ekle haritası, Plan haritası.
- Yer önerileri ve kart için birkaç yer isteği.
- Plan rotası için birkaç rota isteği.
- Şehir içeriğimizde yoksa birkaç otomatik tamamlama isteği.

Gerçek sayılar her koşunun `ozet.json › google` alanında ve iş özetindedir. Önerilen sıklık: günde bir koşu.
