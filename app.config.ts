import type { ExpoConfig } from 'expo/config';

// Anahtarlar ve alan adı ortam değişkeninden gelir (bkz. .env.example); repoya yazılmaz.
const appDomain = process.env.APP_DOMAIN;
// Apple girişi Apple Developer hesabı gelene kadar kapalı; açılınca iOS yetkisi ve eklentisi devreye girer.
const appleAcik = process.env.EXPO_PUBLIC_APPLE_SIGN_IN === '1';

// EAS projesi: @eceoz1/gezi (https://expo.dev/accounts/eceoz1/projects/gezi). Kimlik gizli değildir.
const easProjectId = process.env.EAS_PROJECT_ID ?? 'ce63656a-1090-42c8-9de9-8c9a8388a3fe';
// EAS Update: EXPO_GO_UPDATE=1 ile yayınlanan güncelleme Expo Go'nun çalışma zamanına (exposdk:57.0.0) gider;
// yerel derlemeler uygulama sürümüne bağlı çalışma zamanı kullanır.
const expoGoIcin = process.env.EXPO_GO_UPDATE === '1';
// #550: `WEB_GIRIS=davet` yalnız web yayınındaki ikinci `expo export -p web` içindir: rota kökü `src/davet-web` (yalnız
// /r/{token} ve /r/g/{token}). Değişken yokken (uygulama, EAS build, eas-update, ilk web derlemesi) yapılandırma aynı kalır.
const davetWebGirisi = process.env.WEB_GIRIS === 'davet';
if (process.env.WEB_GIRIS && process.env.EAS_BUILD) {
  // Güvence: davet girişinin rota kökü yalnız web derlemesi içindir; yerel pakete asla girmesin.
  throw new Error('WEB_GIRIS yalnız web derlemesinde kullanılır; EAS build ile birlikte tanımlanamaz.');
}

const config: ExpoConfig = {
  // #136 KK7: görünen ad çalışma adı Tripmate (mağaza adı sonra); slug/EAS projesi değişmez.
  name: 'Tripmate',
  slug: 'gezi',
  owner: 'eceoz1',
  // #931: native değişiklik (gömülü açılış ekranı logosuz) → 0.2.0. `runtimeVersion` politikası `appVersion`: bu sürüm yeni
  // EAS build ister, OTA ile 0.1.0'a gitmez. `src/lib/acilisKorumasi.ts` animasyonu bu sürümden itibaren oynatır.
  // #1562: native değişiklik (react-native-webview, 3B ada haritası) → 0.3.0; yeni EAS build ister, OTA ile gitmez.
  version: '0.3.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'gezi',
  userInterfaceStyle: 'light',
  ios: {
    bundleIdentifier: process.env.IOS_BUNDLE_ID ?? 'app.gezi.dev',
    usesAppleSignIn: appleAcik,
    associatedDomains: appDomain ? [`applinks:${appDomain}`] : [],
  },
  android: {
    package: process.env.ANDROID_PACKAGE ?? 'app.gezi.dev',
    adaptiveIcon: {
      backgroundColor: '#152A6B',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    intentFilters: appDomain
      ? [
          {
            action: 'VIEW',
            autoVerify: true,
            data: [{ scheme: 'https', host: appDomain, pathPrefix: '/r/' }],
            category: ['BROWSABLE', 'DEFAULT'],
          },
        ]
      : [],
  },
  web: {
    output: 'static',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    davetWebGirisi ? ['expo-router', { root: './src/davet-web', sitemap: false }] : 'expo-router',
    'expo-localization',
    [
      'expo-splash-screen',
      {
        // #931 KK4: yalnız Gece zemin; logoyu JS'teki açılış animasyonu boş zeminden çizer. Görsel saydam (480 × 288, boş):
        // eklenti görselsiz yapılandırmada Android'de `splashscreen_logo` çizilebilirini üretmez, Android 12+ de boş simgede
        // uygulama ikonunu gösterir. Saydam görselle iki platformda da ekranda yalnız zemin kalır.
        backgroundColor: '#152A6B',
        image: './assets/images/splash-bos.png',
        imageWidth: 120,
      },
    ],
    [
      // iOS'ta da Google haritası: Places verisi Google haritası dışında gösterilemez (teknik not §1).
      'react-native-maps',
      {
        iosGoogleMapsApiKey: process.env.GOOGLE_MAPS_IOS_KEY,
        androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_KEY,
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission: 'Profil fotoğrafın için galerine erişmek istiyoruz.',
        cameraPermission: false,
      },
    ],
    [
      // #42 KK7: gezi gününde canlı ilerleme için ön plan konumu; arka plan izni v1'de istenmez.
      'expo-location',
      {
        locationWhenInUsePermission: 'Gezi günü haritada yerini ve sıradaki durağa kalan süreyi göstermek için konumunu kullanıyoruz.',
        isAndroidBackgroundLocationEnabled: false,
        isIosBackgroundLocationEnabled: false,
      },
    ],
    ...(appleAcik ? ['expo-apple-authentication'] : []),
  ],
  experiments: {
    // #550: davet girişi derlemesi uygulamanın rota tiplerini (.expo/types) kendi küçük rota ağacıyla ezmesin.
    typedRoutes: !davetWebGirisi,
    reactCompiler: true,
  },
  // #98: `appDomain` davet linkinin alan adı (istemci lib/davetLinki okur).
  extra: { appDomain, eas: { projectId: easProjectId } },
  updates: { url: `https://u.expo.dev/${easProjectId}` },
  runtimeVersion: expoGoIcin ? 'exposdk:57.0.0' : { policy: 'appVersion' },
};

export default config;
