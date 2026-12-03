// #1039 KK3: web'de odak çerçevesi yalnız klavyeyle gelince (`:focus-visible` kuralı). Metin kutularında tarayıcı
// `:focus-visible`'ı fareyle ya da dokunuşla odakta da açar; bu yüzden son etkileşimin türü burada tutulur. Yerelde (iOS,
// Android) çerçeve yoktur: hep false.
import { Platform } from 'react-native';

let sonKlavye = false;
let dinleniyor = false;

function dinle() {
  if (dinleniyor || Platform.OS !== 'web' || typeof document === 'undefined') return;
  dinleniyor = true;
  // Yakalama evresinde: bir bileşenin olayı durdurması türü değiştirmeyi engellemesin.
  document.addEventListener('keydown', (e) => {
    // Yalnız değiştirici tuş (ör. ekran görüntüsü kısayolu) klavye gezinmesi sayılmaz.
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    sonKlavye = true;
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

/** Yalnız test: son etkileşim türünü sıfırlar. */
export function klavyeOdagiSifirla() {
  sonKlavye = false;
}
