<!-- Başlık: [Rol] #<issue> <kısa özet>. Gövdedeki her yorum ve açıklama rol etiketiyle başlar. -->

## KK
<!-- Karşılanan her kabul kriteri bir cümle; karşılanmayan KK'nin nedeni de yazılır. -->
- **KK1:** 

## Yayın
- Google'a etki: <!-- kullanıcı başına istek sayısı; yoksa "Google 0" -->
- Migration: <!-- yok / sürüm `YYYYMMDDHHMMSS`, veri değiştiriyor mu, RLS daralıyor mu gevşiyor mu -->
- Native değişiklik: <!-- yok / VAR: `app.config.ts` `version` yükseldi, yeni EAS build gerekir, OTA YOK (CLAUDE.md) -->
- Yayın sırası: <!-- ör. birleştir → supabase-migrate → eas-update expo-go → eas-update native -->

## Harita değiştiyse üç standart ekran görüntüsü (#910)
<!-- Haritaya dokunmayan PR'da bu bölümü silin. -->
Görüntü kaynağı, adımlar ve ölçülemeyen maddeler: `docs/ekip/ux.md` › "Harita kontrol listesi". Google haritalı görüntü bu PR'a, issue'ya ya da repoya **eklenmez** (repo herkese açık); görüntüler yalnız `test-kullanicisi` koşusunun şifreli arşivinde durur, burada koşu bağlantısı ve adım adı yazılır.
- [ ] 1. Plan · gün haritası (en az 4 duraklı gün, rota çizgisi görünür): koşu ve adım
- [ ] 2. Yer ekle (bölge seçili, en az bir ekli yer): koşu ve adım
- [ ] 3. Gezi modu (sıradaki durak vurgulu): koşu ve adım
- [ ] Harita kontrol listesi (gerçek çizgi, pin hiyerarşisi, seçili durum, kart yeri kapatmaz) geçti

## Öz-inceleme
<!-- Bağımsız alt ajan `docs/ekip/ux.md` ölçütleri ve kanvasla karşılaştırdı: ne buldu, ne düzeltildi. -->
Öz-inceleme: 

## Denetim
- [ ] `npm run typecheck`, `npm run lint`, ilgili `npm test` temiz
- [ ] Migration varsa `npm run db:test` temiz
- [ ] Kullanıcı metinleri `src/i18n/tr.json`'da
