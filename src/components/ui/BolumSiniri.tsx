import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';
import { hataBildir } from '@/lib/hataRaporu';
import { useOlayDuyurusu, webCanliBolge } from '@/lib/duyuru';
import { hataOzeti, ilkBilesen, sonHatayiSakla } from '@/lib/izler';
import { minDokunma, renk, yazi } from '@/theme';

type Props = {
  /** Raporda ve son hata kaydında bölümün adı (ör. "gezi-harita"). */
  ad: string;
  children: ReactNode;
  /** Kart yerine gösterilecek yedek (ör. üstte açılan pencerede kapatılabilir kart); yoksa küçük "açılamadı" kartı. */
  yedek?: (yenidenDene: () => void) => ReactNode;
  /** Değişince hata unutulur ve bölüm yeniden denenir (ör. haritada seçili gün). */
  sifirla?: string | number;
};
type Durum = { hata: Error | null };

/**
 * #199 KK3: sayfa BÖLÜMÜ hata sınırı — bir bölüm (harita, plan, yazı…) render'da hata verirse yalnız o bölüm küçük bir
 * "açılamadı · Tekrar dene" (#403) kartına döner, sayfanın geri kalanı çalışır. Hata Sentry'ye gider ve cihazda son hata olarak
 * saklanır (Profil → Son hata). Kökteki HataSiniri'nin bölüm hali.
 * #403 KK2: yayında kartta yalnız tr.json'daki genel metin ve "Tekrar dene"; hata özeti (message) yalnız `__DEV__`'de.
 */
export class BolumSiniri extends Component<Props, Durum> {
  state: Durum = { hata: null };

  static getDerivedStateFromError(hata: Error): Durum {
    return { hata };
  }

  componentDidCatch(hata: Error, bilgi: ErrorInfo) {
    const bilesen = ilkBilesen(bilgi.componentStack);
    hataBildir(hata, `bolum: ${this.props.ad}${bilesen ? ` · ${bilesen}` : ''}`);
    sonHatayiSakla(hata, `${this.props.ad}${bilesen ? ` · ${bilesen}` : ''}`, bilgi.componentStack ?? null);
  }

  componentDidUpdate(onceki: Props) {
    if (this.state.hata && onceki.sifirla !== this.props.sifirla) this.setState({ hata: null });
  }

  yenidenDene = () => this.setState({ hata: null });

  render() {
    if (!this.state.hata) return this.props.children;
    if (this.props.yedek) return this.props.yedek(this.yenidenDene);
    return <BolumHataKarti ad={this.props.ad} hata={this.state.hata} onTekrar={this.yenidenDene} />;
  }
}

/** #403 KK2 · KK3: bölüm kartı. Metin iki platformda da bir kez duyurulur; "Tekrar dene" en az 44 pt. */
function BolumHataKarti({ ad, hata, onTekrar }: { ad: string; hata: Error; onTekrar: () => void }) {
  useOlayDuyurusu(t('genel.bolumHata'), hata);
  return (
    <View style={s.kart} testID={`bolum-hata:${ad}`}>
      <Text style={s.metin} {...webCanliBolge}>
        {t('genel.bolumHata')}
      </Text>
      {__DEV__ ? (
        <Text style={s.kod} selectable testID="bolum-hata-kodu">
          {hataOzeti(hata)}
        </Text>
      ) : null}
      <Pressable accessibilityRole="button" onPress={onTekrar} hitSlop={{ left: 8, right: 8 }} style={s.dugmeAlan}>
        <Text style={s.dugme}>{t('genel.tekrarDene')}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  kart: { padding: 14, borderRadius: 16, borderWidth: 1.5, borderColor: renk.ayrac, backgroundColor: renk.zemin, gap: 6 },
  metin: { fontFamily: yazi.yari, fontSize: 13, color: renk.metin },
  kod: { fontFamily: yazi.normal, fontSize: 11, lineHeight: 15, color: renk.ikincil },
  // 44 pt dokunma alanı; yazı satırı kadar yer kaplasın diye alan dikeyde taşar (kartın iç boşluğu içinde kalır).
  dugmeAlan: { minHeight: minDokunma, justifyContent: 'center', alignSelf: 'flex-start', marginVertical: -12 },
  dugme: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana },
});
