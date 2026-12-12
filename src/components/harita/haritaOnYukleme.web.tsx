/**
 * #1448: sihirbazın haritası ilk açılışta gri ve zeminsizdi. Neden: Maps JS (betik + `core`/`maps` kütüphaneleri) yalnız harita
 * adımı çizilince (`Harita.web` `APIProvider`) yüklenmeye başlıyordu; "Devam"dan sonra seyahat kurulurken (~1,2 sn) hiç
 * yüklenmiyor, adım açıldığında betik, kütüphaneler ve karolar art arda iniyordu (test kullanıcısının görüntüsü adım açılır açılmaz
 * alınır: karoların yalnız bir kısmı gelmiş). Harita örneği tam kap ölçüsüyle (390×616) bir kez kurulur, `reuseMaps` ilk açılışta
 * devrede değildir (önbellekte örnek yok); aynı örnek biraz sonra tam zeminle çizilir.
 * Bu bileşen yüklemeyi "Devam"a dokunulunca başlatır: kütüphanenin sayfa düzeyindeki yükleyicisi haritayla aynı ayarla
 * (`mapsJs`) çağrılır, harita açılınca yükleme ya bitmiş ya sürüyordur; ikinci bir Maps JS yüklemesi ve harita örneği yok.
 * Görünür bir şey çizmez. Anahtar yoksa hiçbir şey yapmaz (harita da "yüklenemedi" kutusunu gösterir). Native: `haritaOnYukleme.tsx`.
 * #1466 KK1: yükleme düşerse (`onYuklemeHatasi`) harita adımı açılınca bir kez yeniden denenir (`Harita.web` `YuklemeKapisi`).
 * #1478 KK1: `libraries` haritayla aynı sabit dizi; düşen yükleme sihirbaz her çizildiğinde yeniden istenmez.
 */
import { APIProvider } from '@vis.gl/react-google-maps';

import { MAPS_JS_ANAHTARI, MAPS_JS_DILI, MAPS_JS_KUTUPHANELERI, onYuklemeHatasi } from './mapsJs';

export function HaritaOnYukleme() {
  if (!MAPS_JS_ANAHTARI) return null;
  return <APIProvider apiKey={MAPS_JS_ANAHTARI} language={MAPS_JS_DILI} libraries={MAPS_JS_KUTUPHANELERI} onError={onYuklemeHatasi}>{null}</APIProvider>;
}
