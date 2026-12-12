// #1440: web'e özgü davranışın testleri (`*.web.test.tsx`): react-native-web, Gesture Handler'ın web uygulaması (işaretçi
// olayları) ve Reanimated'in web çalışması jsdom'da, taklitsiz. Uygulama testleri (iOS ön ayarı, taklitli jestler) package.json'da.
// `watchPlugins` yalnız kök ayarında geçerli (proje içinde uyarı verir).
const { watchPlugins: _izleme, ...web } = require('jest-expo/web/jest-preset.js');

module.exports = {
  ...web,
  displayName: 'web',
  rootDir: __dirname,
  transform: {
    ...web.transform,
    // jest-expo'nun iOS ön ayarındaki Babel ayarı, platform web.
    '\\.[jt]sx?$': [
      'babel-jest',
      { root: __dirname, presets: [require.resolve('expo/internal/babel-preset.js')], caller: { name: 'metro', bundler: 'metro', platform: 'web' } },
    ],
  },
  setupFiles: [...web.setupFiles, '<rootDir>/jest.web.setup.js'],
  testMatch: ['<rootDir>/src/**/__tests__/**/*.web.test.[jt]s?(x)'],
  testPathIgnorePatterns: ['/node_modules/', '/supabase/', '/e2e/'],
};
