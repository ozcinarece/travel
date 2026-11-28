// #106 KK1: yönetim paneli (src/app/(yonetim)) yalnız `YONETIM=1` ile derlenir. Expo Router'ın require.context'i
// `.web.tsx` rotalarını da android/ios paketine aldığından platform uzantısı yetmez; değişken yoksa grup Metro'nun
// dosya haritasından çıkarılır → mobil paketin (expo export --platform android) çıktısı değişmez.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// #643 KK2: web fontları woff2 alt küme (src/components/kok/fontlar.web.ts). Yalnız web paketi içe aktarır; native paket TTF.
if (!config.resolver.assetExts.includes('woff2')) config.resolver.assetExts = [...config.resolver.assetExts, 'woff2'];

if (process.env.YONETIM !== '1') {
  const mevcut = config.resolver.blockList;
  config.resolver.blockList = [
    ...(Array.isArray(mevcut) ? mevcut : mevcut ? [mevcut] : []),
    /[\\/]src[\\/]app[\\/]\(yonetim\)[\\/].*/,
  ];
}

// #657 KK1: web davet girişinde (`WEB_GIRIS=davet`, scripts/web-derle.sh) supabase-js'in realtime ve storage modülleri ilk
// açılış paketine girmez: supabase-js'in bu iki içe aktarması tembel karşılıklarına (src/lib/supabaseTembel) yönlenir; gerçek
// modüller gerekince ayrı parça olarak iner. Değişken yokken (tam uygulama, native, eas-update) çözümleme aynı kalır.
if (process.env.WEB_GIRIS === 'davet') {
  const path = require('node:path');
  const TEMBEL = {
    '@supabase/realtime-js': path.resolve(__dirname, 'src/lib/supabaseTembel/realtime.ts'),
    '@supabase/storage-js': path.resolve(__dirname, 'src/lib/supabaseTembel/storage.ts'),
  };
  const supabaseJs = /[\\/]node_modules[\\/]@supabase[\\/]supabase-js[\\/]/;
  const onceki = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    const hedef = TEMBEL[moduleName];
    if (hedef && platform === 'web' && supabaseJs.test(context.originModulePath)) return { type: 'sourceFile', filePath: hedef };
    return onceki ? onceki(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
  };
}

module.exports = config;
