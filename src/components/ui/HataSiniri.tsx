import * as SplashScreen from 'expo-splash-screen';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';
import { useOlayDuyurusu, webCanliBolge } from '@/lib/duyuru';
import { hataBildir } from '@/lib/hataRaporu';
import { hataOzeti, ilkBilesen, sonHatayiSakla, sonIzler } from '@/lib/izler';
import { webAcilisiKaldir } from '@/lib/webAcilis';
import { baslikStili, bosluk, renk, yazi } from '@/theme';

type Props = { children: ReactNode };
type Durum = { hata: Error | null; bilesen: string | null };

/**
 * #85 KK3: uygulama kökünde hata sınırı — yakalanmamış render hatasında gri boş ekran yerine "Bir şeyler ters gitti ·
 * Tekrar dene" kartı (#403); hata Sentry'ye gider (hataBildir). "Tekrar dene" ağacı yeniden kurar (durum sıfırlanır).
 */
export class HataSiniri extends Component<Props, Durum> {
  state: Durum = { hata: null, bilesen: null };

  static getDerivedStateFromError(hata: Error): Partial<Durum> {
    return { hata };
  }

  componentDidCatch(hata: Error, bilgi: ErrorInfo) {
    // #552: açılış kararından önce çökerse web davet katmanı (#549) kartın üstünde sonsuza dek kalmasın.
    webAcilisiKaldir();
    // #1185 KK2: açılış katmanı ya da kapı yüklenirken çökerse kart gömülü açılış ekranının (Gece zemin) arkasında kalmasın.
    SplashScreen.hideAsync().catch(() => {});
    const bilesen = ilkBilesen(bilgi.componentStack);
    this.setState({ bilesen });
    hataBildir(hata, `hata-siniri${bilesen ? `: ${bilesen}` : ''}`);
    // #120 KK4: son hata cihazda saklanır (Profil → "Son hata"): kart kapansa da kök neden kaybolmaz.
    sonHatayiSakla(hata, bilesen, bilgi.componentStack ?? null);
  }

  yenidenDene = () => this.setState({ hata: null, bilesen: null });

  render() {
    if (!this.state.hata) return this.props.children;
    return <HataKarti hata={this.state.hata} bilesen={this.state.bilesen} onYenidenDene={this.yenidenDene} />;
  }
}

/**
 * Hata kartı; kök hata sınırı ve kök düzenin `ErrorBoundary`'si (#552) ortak kullanır.
 * #403 KK2: yayında yalnız tr.json'daki genel metin ve "Tekrar dene"; hata özeti, bileşen ve son izler yalnız `__DEV__`'de
 * (yayında Sentry'ye `hataBildir` ve Profil → Son hata kaydıyla gider). KK3: metin iki platformda da bir kez duyurulur.
 */
export function HataKarti({ hata, bilesen, onYenidenDene }: { hata: Error; bilesen?: string | null; onYenidenDene: () => void }) {
  // #557: web'de "uygulamayı kapatıp aç" yerine "sayfayı yenile".
  const metin = t(Platform.OS === 'web' ? 'genel.hataMetinWeb' : 'genel.hataMetin');
  useOlayDuyurusu(`${t('genel.hataBaslik')}. ${metin}`, hata);
  const izler = __DEV__ ? sonIzler(8) : [];
  return (
    <View style={s.ekran}>
      <View style={s.kart}>
        <Text style={s.baslik}>{t('genel.hataBaslik')}</Text>
        <Text style={s.metin} {...webCanliBolge}>
          {metin}
        </Text>
        {__DEV__ ? (
          <Text style={s.kod} selectable testID="hata-kodu">
            {hataOzeti(hata)}
            {bilesen ? ` · ${bilesen}` : ''}
          </Text>
        ) : null}
        {izler.length > 0 ? (
          <Text style={s.izler} selectable testID="hata-izler">
            {izler.map((i) => `${new Date(i.zaman).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} ${i.kategori}: ${i.mesaj}`).join('\n')}
          </Text>
        ) : null}
        <Pressable accessibilityRole="button" onPress={onYenidenDene} style={({ pressed }) => [s.dugme, pressed && { opacity: 0.85 }]}>
          <Text style={s.dugmeMetin}>{t('genel.tekrarDene')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.yuzey, alignItems: 'center', justifyContent: 'center', padding: bosluk.kenar },
  kart: { width: '100%', maxWidth: 360, padding: 20, borderRadius: 18, backgroundColor: renk.zemin, gap: 10 },
  baslik: { ...baslikStili(18), color: renk.metin },
  metin: { fontFamily: yazi.normal, fontSize: 13, lineHeight: 19, color: renk.ikincil },
  kod: { fontFamily: yazi.yari, fontSize: 11, lineHeight: 15, color: renk.ikincil },
  izler: { fontFamily: yazi.normal, fontSize: 10, lineHeight: 14, color: renk.soluk },
  dugme: { marginTop: 6, height: 48, borderRadius: 999, backgroundColor: renk.metin, alignItems: 'center', justifyContent: 'center' },
  dugmeMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.zemin },
});
