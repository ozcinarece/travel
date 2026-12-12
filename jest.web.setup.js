/* global jest */
// #1440: web testleri (jest.web.config.js). jsdom'da olmayan tarayıcı parçaları; Gesture Handler ve Reanimated taklit edilmez.
window.matchMedia =
  window.matchMedia ||
  ((media) => ({ matches: false, media, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }));
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
// react-native-web'in gölge uyarısı: gölgeler kanvastaki gibi `shadow*` ile tanımlı (native'de geçerli); web çıktısını bozmaz.
const uyar = console.warn;
console.warn = (...a) => {
  if (typeof a[0] === 'string' && a[0].includes('"shadow*" style props are deprecated')) return;
  uyar(...a);
};
