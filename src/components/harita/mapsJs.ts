/**
 * Web Maps JS yükleme ayarı: web haritası (`Harita.web`) ve sihirbazın ön yüklemesi (`haritaOnYukleme.web`, #1448) aynı ayarla
 * yükler. Kütüphane (vis.gl) Maps JS'i sayfa başına bir kez, ilk ayarla yükler; ayar aynı olduğu için ön yükleme ikinci bir
 * yükleme açmaz, harita açılınca yüklenmiş (ya da yüklenmekte olan) API'yi kullanır.
 */
export const MAPS_JS_ANAHTARI = process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY;
export const MAPS_JS_DILI = 'tr';
