// #657: web karşılığı. Web haritası (Harita.web.tsx) pin PNG'lerini kullanmaz; ön yükleme gerekmez. react-native-web'de
// `Image.resolveAssetSource` yok; native sürümün çağrısı seyahat ekranını hata sınırına düşürüyordu (katıldıktan sonra
// sohbet açılamıyordu). Native: pinOnYukleme.ts.
export function pinGorselleriniYukle(): Promise<void> {
  return Promise.resolve();
}

/** Web'de bekletilecek pin görseli yok. */
export function usePinGorselleri(): boolean {
  return true;
}
