/* global jest */
// AsyncStorage'ın yerel modülü jest'te yok: resmi bellek içi taklit (izler son hata kaydı, içerik place_id önbelleği, supabase oturumu).
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

// #164: gesture-handler jestleri (alt sayfaların içerikten çekilmesi) jest ortamında taklit edilir.
require('react-native-gesture-handler/jestSetup');

// #870: Reanimated 4 ve worklets jest'te yerel modülsüz; resmi taklitler. Taklitte `useReducedMotion` yok, testler değiştirebilsin
// diye `jest.fn` (varsayılan: hareketi azalt kapalı).
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: jest.fn(() => false) }));
