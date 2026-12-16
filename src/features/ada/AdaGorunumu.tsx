import { useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { renk } from '@/theme';

// #1562: ada sayfası WebView'da; sayfanın dışına giden bağlantılar (Google Haritalar, Enuygun) tarayıcıda açılır.
export function AdaGorunumu({ adres, zemin }: { adres: string; zemin: string }) {
  const [hazir, setHazir] = useState(false);
  const koken = new URL(adres).origin;
  const disariMi = (r: WebViewNavigation) => !r.url.startsWith(koken) && /^https?:/.test(r.url);
  return (
    <View style={[s.kap, { backgroundColor: zemin }]}>
      <WebView
        source={{ uri: adres }}
        style={[s.kap, { backgroundColor: zemin }]}
        originWhitelist={['https://*']}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        overScrollMode="never"
        bounces={false}
        onLoadEnd={() => setHazir(true)}
        onShouldStartLoadWithRequest={(r) => {
          if (!disariMi(r)) return true;
          void Linking.openURL(r.url);
          return false;
        }}
      />
      {hazir ? null : (
        <View style={s.yukleniyor} pointerEvents="none">
          <ActivityIndicator color={renk.zemin} />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  kap: { flex: 1 },
  yukleniyor: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
});
