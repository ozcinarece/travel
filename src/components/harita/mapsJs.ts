/**
 * Web Maps JS yükleme ayarı: web haritası (`Harita.web`) ve sihirbazın ön yüklemesi (`haritaOnYukleme.web`, #1448) aynı ayarla
 * yükler. Kütüphane (vis.gl) Maps JS'i sayfa başına bir kez, ilk ayarla yükler; ayar aynı olduğu için ön yükleme ikinci bir
 * yükleme açmaz, harita açılınca yüklenmiş (ya da yüklenmekte olan) API'yi kullanır.
 */
export const MAPS_JS_ANAHTARI = process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY;
export const MAPS_JS_DILI = 'tr';
/**
 * #1478 KK1: `APIProvider`'ın `libraries`'i modül düzeyinde sabit. vis.gl'in varsayılanı (`libraries = []`) her çizimde yeni dizi;
 * yükleyicinin etkisi bu diziye bağlı olduğu için her çizimde yeniden çalışır. Yükleme düştükten sonra (`FAILED`) her yeniden
 * çalışma Google'ın yükleme işlevini çağırır, o da betiği yeniden ekler: hata kutusu ekrandayken her çizimde yeni bir Maps JS
 * betik isteği. Ek kütüphane yok (`core`/`maps` kütüphane kendisi ekler); boş liste bugünkü ayarla aynı.
 */
export const MAPS_JS_KUTUPHANELERI: string[] = [];

/**
 * #1466 KK1: ön yükleme ("Devam" anı) ağ hatasıyla düşerse kütüphanenin sayfa düzeyindeki durumu `FAILED` kalır; harita adımı
 * açılınca yeni bir yükleme denemez, sayfa yenilenene kadar "yüklenemedi" kutusu çıkardı. Ön yüklemenin hatası burada işaretlenir;
 * web haritası (`Harita.web` `YuklemeKapisi`) `FAILED` görünce bir kez yeniden yükler. İkinci deneme de düşerse kutu. Google'a ek
 * istek yalnız ilk deneme düştüyse (aynı Maps JS yüklemesi).
 */
let onYuklemeDustu = false;
let yenidenDenendi = false;

/** Ön yüklemenin (`haritaOnYukleme.web`) `onError`'u; modül düzeyinde sabit (yükleyicinin etkisi her çizimde yeniden çalışmasın). */
export function onYuklemeHatasi() {
  onYuklemeDustu = true;
}

/** Ön yükleme düştü ve yeniden deneme henüz kullanılmadı mı. Durumu değiştirmez. */
export function yenidenDenemeVar(): boolean {
  return onYuklemeDustu && !yenidenDenendi;
}

/** Yeniden denemeyi kullanır (sayfa başına bir kez); kullanılabildiyse `true`. */
export function yenidenDenemeyiKullan(): boolean {
  if (!yenidenDenemeVar()) return false;
  yenidenDenendi = true;
  return true;
}

/** Yalnız testler: sayfa yeni açılmış gibi (vis.gl `__resetModuleState` benzeri). */
export function __yenidenDenemeSifirla() {
  onYuklemeDustu = false;
  yenidenDenendi = false;
}
