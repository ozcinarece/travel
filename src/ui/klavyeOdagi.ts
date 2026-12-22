// #1039 KK3: web'de odak çerçevesi yalnız klavyeyle gelince (`:focus-visible` kuralı). Metin kutularında tarayıcı
// `:focus-visible`'ı fareyle ya da dokunuşla odakta da açar; bu yüzden son etkileşimin türü burada tutulur. Yerelde (iOS,
// Android) çerçeve yoktur: hep false.
// #1066 KK3: mobil web'de sanal klavyenin `keydown`'u (harf, Enter, silme) klavye gezinmesi değildir. Dokunmatik cihazda
// (`pointer: coarse`) yalnız Tab (Shift+Tab dahil) çerçeveyi açar; fareli cihazda bugünkü gibi her tuş.
import { Platform } from 'react-native';

/** Tuş olayı klavye odağı sayılır mı. `dokunmatik`: birincil işaretçi kaba (`pointer: coarse`). Saf; test edilir. */
export function klavyeTusuSayilir(e: { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean }, dokunmatik: boolean): boolean {
  // Yalnız değiştirici tuş (ör. ekran görüntüsü kısayolu) klavye gezinmesi sayılmaz.
  if (e.metaKey || e.ctrlKey || e.altKey) return false;
  return dokunmatik ? e.key === 'Tab' : true;
}

function dokunmatikMi(): boolean {
  // Olay anında okunur: aynı cihazda fare ya da klavye sonradan takılabilir.
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

let sonKlavye = false;
let dinleniyor = false;

function dinle() {
  if (dinleniyor || Platform.OS !== 'web' || typeof document === 'undefined') return;
  dinleniyor = true;
  // Yakalama evresinde: bir bileşenin olayı durdurması türü değiştirmeyi engellemesin.
  document.addEventListener('keydown', (e) => {
    if (klavyeTusuSayilir(e, dokunmatikMi())) sonKlavye = true;
  }, true);
  const isaretci = () => {
    sonKlavye = false;
  };
  document.addEventListener('pointerdown', isaretci, true);
  document.addEventListener('mousedown', isaretci, true);
  document.addEventListener('touchstart', isaretci, true);
}

dinle();

/** Odak klavyeyle mi geldi (web; son etkileşim tuş). Yerelde hep false. */
export function klavyeIleOdak(): boolean {
  dinle();
  return Platform.OS === 'web' && sonKlavye;
}
