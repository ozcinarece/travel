# Test kullanıcısı (#995)

Gerçek web uygulamasını bir test hesabıyla telefon boyutunda (390×844, dokunmatik) kullanan iş akışı: `.github/workflows/test-kullanicisi.yml`. Yayındaki web çıktısı (main'in `web-yayin` çıktısı), gerçek Supabase ve gerçek Google Haritalar web anahtarı kullanılır. Test kullanıcısı ajanı her gün bir kez çalıştırır.

## Nasıl tetiklenir
- GitHub › Actions › **test-kullanicisi** › *Run workflow*.
- Ya da komutla: `gh workflow run test-kullanicisi.yml -f senaryo=hepsi -f sehir=bolu`
- Girdiler:
  - `senaryo`: `hepsi` (varsayılan) ya da virgüllü numara/ad: `3` harita, `4` plan, `5` canta, `6` harcama, `7` paylas. Örnek: `3,canta`. 1 (giriş) ve 2 (gezi kurma) her koşuda çalışır; diğerleri o geziyi kullanır.
  - `sehir`: gezi kurulacak şehir (varsayılan `bolu`).
- Koşu en çok 30 dakika sürer. Adım hataları koşuyu durdurmaz; yalnız giriş ya da gezi kurma olmazsa iş kırmızı biter.
- Hesap: `test-kullanicisi@<APP_DOMAIN>` (depo değişkeni `TEST_KULLANICISI_EPOSTA` ile değişir; `test-kullanicisi@…` ya da `test-kullanicisi+…@…` olmalı, değilse betik hiçbir hesaba dokunmadan durur). Var olan hesap yalnız `test_hesabi` zaten true ise kullanılır; işaretsiz bulunan hesapta betik durur (hesap elle silinir ya da işaretlenir). E-posta gönderilmez; giriş bağlantısı iş akışında üretilir ve hemen kullanılır. Profilde `test_hesabi = true`: metrik ve büyüme sayımlarına girmez. Koşunun başında ve sonunda test hesabının kendi gezileri silinir.

## Sonuçlar daldan nasıl alınır (ajan, #1021)
Bulut oturumları artifact depolamasına erişemez (`gh run download` 403 verir). Bu yüzden her koşunun sonunda `sonuc-dali` işi aynı dosyaları `test-kullanicisi-sonuc` dalına da koyar:
- Dal orphan'dır ve **tek commit**'tir. Her koşu öncekini force-push ile ezer; geçmiş birikmez. Dalda yalnız son koşu bulunur.
- Dala yalnız iki dosya girer: `ozet.json` ve (secret varsa) şifreli `goruntuler.tar.gz.enc`. Düz ekran görüntüsü, video ve log girmez.
- Push'tan önce `node scripts/test-kullanicisi-sonuc.mjs denetle` çalışır. Şunlardan biri varsa push edilmez ve iş kırmızı biter:
  - bilinmeyen dosya ya da alan;
  - gizli değer biçimi;
  - e-posta, GitHub token'ı, `Bearer …` ya da fonksiyon yolundaki kimlik (`/functions/v1/places-…/<kimlik>`);
  - hata, not ya da konsol iletisinde testID dışında tırnaklı değer;
  - `Salted__` ile başlamayan, yani şifresiz arşiv.
- Commit mesajı `[skip ci]` ile başlar ve commit GITHUB_TOKEN ile atılır. CI ve yayın iş akışları yalnız `main`'e push'ta çalışır; bu dal hiçbirini tetiklemez. `main` korumaları bu dala uygulanmaz.
- Artifact eskisi gibi yüklenir (7 gün).

Almak için:
```bash
git fetch origin test-kullanicisi-sonuc
git show FETCH_HEAD:ozet.json > ozet.json
git show FETCH_HEAD:goruntuler.tar.gz.enc > goruntuler.tar.gz.enc   # şifre çözme aşağıda
```
Doğru koşuyu aldığınızı `ozet.json`'daki şu alanlarla denetleyin:
- `kosu`: koşu numarası (Actions'taki `#N`).
- `kosu_id`: çalışmanın kimliği (`actions/runs/<kosu_id>`).
- `sha`: iş akışının çalıştığı commit, yani senaryo kodunun sürümü.
- `dal`: o commit'in dalı.

Commit mesajı da aynı bilgiyi taşır: `[skip ci] test-kullanicisi koşu N (<sha>)`. Koşu yayındaki web uygulamasını kullanır; uygulamanın sürümü `main`'in son `web-yayin` çıktısıdır, `sha` değil.

`ozet.json`'daki `hata` metni iki parçadır: Playwright'ın ilk satırı ve beklenen seçici (`Locator: …` ya da `waiting for …`). Sayfadan gelen satırlar (`Received: …`, katı mod eşleşme listesi) yazılmaz, çünkü yer adı taşıyabilir. `hata` ve `not`'ta tırnaklı metinler `"…"` olur; yalnız testID (`'harita-kap'`) okunur kalır. Senaryo iletilerinde tırnak kullanmayın.

## Artifact nasıl indirilir
- Çalışmanın sayfasında *Artifacts* › `test-kullanicisi-<numara>`. Ya da: `gh run download <run-id> -n test-kullanicisi-<numara>`
- Depo herkese açık; açık deponun artifact'ını her GitHub kullanıcısı indirebilir. Bu yüzden:
  - `ozet.json` şifresizdir. İçinde Google içeriği yok: yer adı, fotoğraf ve adres yazılmaz; konsol iletilerindeki tırnaklı değerler de silinir.
  - Ekran görüntüleri ve video (Google haritası içerir) yalnız şifreli yüklenir: `goruntuler.tar.gz.enc`.
  - Şifre depo secret'ı `TEST_KULLANICISI_SIFRE`'dir. **Ece tanımlar:** GitHub › Settings › Secrets and variables › Actions › *New repository secret*. Uzun, rastgele bir parola seçin.
  - Secret yoksa görüntü ve video hiç yüklenmez, yalnız `ozet.json` yüklenir; iş özetinde bunu söyleyen bir not çıkar.
- Şifreyi çözmek için parolayı ortam değişkenine verin; komut satırına yazmayın:
  ```bash
  read -rs TK_SIFRE && export TK_SIFRE
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:TK_SIFRE -in goruntuler.tar.gz.enc | tar xzf -
  ```
- Çözülen dosyalar:
  - `ozet.json`: her adım için senaryo, adım adı, durum (`tamam` / `hata` / `atlandi`), `sure_ms`, `tamam_ms`, hata, konsol hataları, ekran görüntüsünün adı. En üstte koşu numarası ve commit SHA'sı, toplamlar ve Google istek sayıları.
    - `sure_ms`: son dokunuştan ya da son tuştan ekrandaki ilk görünür değişikliğe kadar (basılı hal dahil, imleç yanıp sönmesi hariç).
    - `tamam_ms`: aynı andan beklenen sonucun göründüğü ana kadar.
    - Gün haritası adımında `tamam_ms` yerine iki süre (#1375): `harita_ms` (harita hazır, ilk pin görünür) ve `bacak_ms` (`route-legs` cevabı geldi, "hesaplanıyor…" kalktı). İş özetindeki "en yavaş" satırı sonuç, harita ve bacak sürelerini ayrı yazar.
    - Aynı adım o adımda giden `route-legs` ve `route-matrix` isteklerini ayrı sayar (#1542): `route_legs`, `route_matrix` (yalnız sayı; ad ya da koordinat yok). Sıra değişen günde de beklenen: en çok 1 matris, 1 rota.
    - "Şehri seç" adımında `tamam_ms`in yanında `cozum_ms` (#1504): dokunuştan sihirbazın açılma çağrısına (uygulamanın `__sihirbazAcilis` işareti, yalnız web). `tamam_ms - cozum_ms` sihirbazın ilk çizimidir (`cozum_ms` sayfadaki dokunuş olayından sayıldığı için bu fark, dokunuşun tarayıcıya iletilme süresi kadar fazla görünür); adımın notu o adımdaki Google isteği sayısıdır (yalnız sayı). İş özetinde sonuç sütunu `tamam_ms · çözüm cozum_ms` olarak yazılır.
    - "Kur (Devam)" adımında ek iki alan (#1448): `zemin_ms` (başlık göründükten haritanın zemin karolarının yüklendiği `tilesloaded` olayına kadar) ve `zemin` (`zamaninda` ya da 1,5 sn'yi aşınca `gec`). Görüntü zemin gelince ya da en çok 1,5 sn beklendikten sonra alınır; geç gelen zeminin süresi yine yazılır (en çok 10 sn), hiç gelmezse boş.
  - `ekran/`: adım başına adlandırılmış ekran görüntüsü (`08-2-kur-plani-kur.png` gibi).
    - 1. adımda Keşfet içeriği gelmeden önceki an (iskelet) ayrıca `01-1-giris-ek-kesfet-yukleniyor.png` olarak alınır (#1066); adı adımın `ek_goruntu` alanındadır, ölçüme girmez; içerik iskeletten önce geldiyse bu görüntü yoktur. Keşfet 20 sn'de yüklenmezse bu uyarı adımın notunda yazar.
  - `video/…/video.webm`: bütün koşunun videosu.
  - `video-onizleme/`: davet ve paylaşım önizlemesi; oturumsuz, davet edilenin gördüğü gibi.
- Artifact'lar **7 gün** tutulur. Çözülen görüntüleri **repoya ya da issue'ya eklemeyin**. Bulguyu yazıyla ve adım numarasıyla anlatın (ör. "ozet.json adım 12, 2.400 ms").
- Davet ve paylaşım bağlantıları ekranda bulanıklaştırılır. Token, anahtar ve oturum artifact'a ya da loga girmez; iş akışı yüklemeden önce bunu denetler. Koşu sonunda test hesabının oturumu kapatılır.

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
- Arkadaşla ilgili adımlar: test hesabının arkadaşı yok, gezide başka üye de yok.
  - "Kişi": sihirbazdaki "Kimlerle?" satırı yalnız arkadaşı olan hesapta çıkar; adım `atlandi` olur.
  - "Başkasına ata": atanacak üye yok; adım `atlandi` olur.

## Maliyet (#1001 KK1)
Koşu başına Google kullanımı. Bütün istekler gerçek web anahtarı ve gerçek Edge Function'lar üzerinden gider.

| Kalem | Tahmin (Maliyet-Güvenlik) | İlk gerçek koşu (koşu 5, `ozet.json › google`) |
|---|---|---|
| Maps JS harita yüklemesi (Gezi üst haritası, sihirbaz, Yer ekle, Plan) | 4–6 | 0 (aşağıdaki nota bakın) |
| Yer isteği (`places-*`, `resolve-link`) | 10–25 | 3 |
| Rota isteği (`route-*`) | 3–6 | 0 |
| Otomatik tamamlama (şehir içeriğimizde yoksa) | birkaç | 2 |

- **Tutar:** koşu başına ≲ 0,5 $; günde bir koşuyla ayda ≲ 15 $.
- **Koşu 5'in sayıları alt sınırdır.** Senaryo 3, 5, 6 ve 7'deki adımların çoğu seçici hatasıyla başarısız oldu (18 hata); bu adımlar istek yapmadı. Senaryo 4'te gün haritası ve rota çizgisi adımı `tamam` olduğu hâlde `maps_js` ve `rota` 0 göründü. `maps_js` harita sayısını değil Maps JS betiğinin yüklenmesini sayar (sayfa başına en çok 1); harita yüklemesi ve rota için tahmin kullanılır.
- Senaryolar düzelip tam bir koşu alınınca bu tablo o koşunun `ozet.json`'uyla güncellenir.
- Gerçek sayılar her koşunun `ozet.json › google` alanında ve iş özetindedir. Önerilen sıklık: günde bir koşu.

## Bilinen risk: başkasının verisi silinebilir (#1001 KK3)
Gerçek bir kullanıcı test gezisine katılırsa `test_gezilerini_temizle()` o kişinin o gezideki verisini de siler; olasılık düşüktür, çünkü paylaşım ve davet bağlantıları ekranda bulanık, `ozet.json`'da maskelidir.
