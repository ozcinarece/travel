import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { t } from '@/i18n';
import { renk, yazi } from '@/theme';

// #1562: ada sayfası WebView'da. Dış bağlantılar (Google Haritalar, Enuygun) tarayıcıda açılır.
// Not: `onShouldStartLoadWithRequest` kullanılmaz. Android'de yeni mimaride ilk yüklemeyi kilitleyebiliyor (Ece 16 Aralık:
// "döndü döndü yüklenmedi"). Dış bağlantılar bunun yerine sayfaya eklenen küçük betikle yakalanıp mesajla gelir.
const DIS_BAGLANTI = `(function(){
  function gonder(u){try{window.ReactNativeWebView.postMessage(JSON.stringify({type:'tripmate:disLink',url:String(u)}))}catch(e){}}
  function dis(u){try{var x=new URL(u,location.href);return /^https?:$/.test(x.protocol)&&x.origin!==location.origin}catch(e){return false}}
  document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(a&&dis(a.href)){e.preventDefault();e.stopPropagation();gonder(a.href)}},true);
  var ac=window.open;window.open=function(u){if(u&&dis(u)){gonder(new URL(u,location.href).href);return null}return ac.apply(window,arguments)};
})();true;`;

// Bu sürede yüklenmezse kullanıcıya durum ve tarayıcıda açma seçeneği gösterilir.
const ZAMAN_ASIMI_MS = 20000;

export function AdaGorunumu({ adres, zemin }: { adres: string; zemin: string }) {
  const [durum, setDurum] = useState<'yukleniyor' | 'hazir' | 'hata'>('yukleniyor');
  const [ayrinti, setAyrinti] = useState<string | null>(null);
  const [deneme, setDeneme] = useState(0);
  const hazirRef = useRef(false);

  useEffect(() => {
    hazirRef.current = false;
    const z = setTimeout(() => {
      if (!hazirRef.current) {
        setAyrinti(t('ada.zamanAsimi'));
        setDurum('hata');
      }
    }, ZAMAN_ASIMI_MS);
    return () => clearTimeout(z);
  }, [deneme]);

  const hazir = () => {
    hazirRef.current = true;
    setDurum('hazir');
  };
  const hata = (metin: string) => {
    hazirRef.current = true;
    setAyrinti(metin);
    setDurum('hata');
  };
  const mesaj = (e: WebViewMessageEvent) => {
    try {
      const o = JSON.parse(e.nativeEvent.data) as { type?: string; url?: string };
      if (o.type === 'tripmate:disLink' && o.url && /^https?:\/\//.test(o.url)) void Linking.openURL(o.url);
    } catch {
      // Sayfanın kendi olayları (plan, seçim) şimdilik kullanılmıyor.
    }
  };

  return (
    <View style={[s.kap, { backgroundColor: zemin }]}>
      <WebView
        key={deneme}
        source={{ uri: adres }}
        style={[s.kap, { backgroundColor: zemin }]}
        javaScriptEnabled
        domStorageEnabled
        injectedJavaScriptBeforeContentLoaded={DIS_BAGLANTI}
        onMessage={mesaj}
        overScrollMode="never"
        bounces={false}
        onLoadEnd={hazir}
        onError={(e) => hata(`${e.nativeEvent.description || e.nativeEvent.code}`)}
        onHttpError={(e) => hata(`HTTP ${e.nativeEvent.statusCode}`)}
        onRenderProcessGone={() => hata(t('ada.cokme'))}
      />
      {durum === 'yukleniyor' ? (
        <View style={s.ortu} pointerEvents="none">
          <ActivityIndicator color={renk.zemin} />
        </View>
      ) : null}
      {durum === 'hata' ? (
        <View style={[s.ortu, { backgroundColor: zemin }]}>
          <Text style={s.baslik}>{t('ada.yuklenmedi')}</Text>
          {ayrinti ? <Text style={s.ayrinti}>{ayrinti}</Text> : null}
          <View style={s.dugmeler}>
            <Pressable
              accessibilityRole="button"
              style={[s.dugme, s.ana]}
              onPress={() => {
                setAyrinti(null);
                setDurum('yukleniyor');
                setDeneme((d) => d + 1);
              }}
            >
              <Text style={s.anaMetin}>{t('ada.tekrarDene')}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={s.dugme} onPress={() => void Linking.openURL(adres)}>
              <Text style={s.ikinciMetin}>{t('ada.tarayicidaAc')}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  kap: { flex: 1 },
  ortu: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', padding: 24 },
  baslik: { fontFamily: yazi.kalin, fontSize: 17, color: renk.zemin, textAlign: 'center' },
  ayrinti: { fontFamily: yazi.normal, fontSize: 13, color: renk.zemin, opacity: 0.75, textAlign: 'center', marginTop: 6 },
  dugmeler: { flexDirection: 'row', gap: 10, marginTop: 18 },
  dugme: { height: 44, paddingHorizontal: 18, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: renk.zemin },
  ana: { backgroundColor: renk.zemin },
  anaMetin: { fontFamily: yazi.kalin, fontSize: 15, color: '#1e4a58' },
  ikinciMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.zemin },
});
