// #143 KK5 · #144 KK2: "Seyahatime al" akışı — alt sayfa (`SeyahatimeAl`), aktarım ve dönüş. Gezi sayfası ile Kaydettiklerim'deki
// gezi satırı aynı akışı kullanır; Kaydettiklerim yalnız slug bilir (`GeziAlYukleyici` detayı yükler). #193: "Yeni seyahat"
// sihirbaza gitmez — seyahat ve plan tek işlemde açılır (KK2–KK3). Dönüş: plan → o seyahatin Plan sekmesi, eklenen ilk gün
// seçili ve kısa bildirim (KK4 · KK7). Keşfet'e gidilmez. #408 KK6: "Yalnız mekanlar" yolu kalktı (tek durak satırın "+"sıyla).
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { HareketliModal } from '@/components/ui/HareketliModal';
import { Buton } from '@/components/ui/Buton';
import type { AktarmaPlani } from '@/features/icerik/aktar';
import { useGeziAktar, useGezidenSeyahatAc } from '@/features/icerik/aktarSorgu';
import { useIcerikCanli } from '@/features/icerik/fotolar';
import { useDavetGonder } from '@/features/davet/uygulamaIci';
import { eklemeHatasi, hepsiListedeBilgisi, type EklemeDurumu } from '@/features/ekleme/eklemeDurumu';
import { useArkadaslarim } from '@/features/arkadaslar/sorgular';
import { giristekiler, kimlerleKisileri, kimlerleSecilenIdleri, kimlerleSecilenler } from '@/features/geziKur/kimlerle';
import { useGezi } from '@/features/icerik/sorgular';
import { hedefSeyahatler, varsayilanHedef } from '@/features/icerik/yerEkle';
import { useSeyahatler } from '@/features/seyahatler/sorgular';
import { t } from '@/i18n';
import type { GeziDetay, GeziDuragi } from '@/lib/tipler';
import { renk, yazi } from '@/theme';

import { SeyahatimeAl, type AlSecenegi, type YeniSeyahatIstegi } from './SeyahatimeAl';

type Props = {
  /** #921: üst bileşen kapanış hareketi için sayfayı çizili tutar; `false` iken solarak kapanır. */
  acik?: boolean;
  gezi: GeziDetay;
  kimlik: (d: GeziDuragi) => string | null;
  /** Açılışta seçili seyahat; verilmezse aynı şehirdeki en yakın tarihli. */
  ilkHedefId?: string | null;
  onKapat: () => void;
  /** Gezi sayfası kendini Program'la değiştirir; sekmeden açılınca Program üstüne itilir. */
  gecis?: 'replace' | 'push';
  /** #681 KK1: "Değiştir" — seçici açık gelir; seçilen seyahat çağırana bildirilir. */
  seciciAcik?: boolean;
  onSeyahatSec?: (seyahatId: string) => void;
  /**
   * #1058 (#574): "Nasıl bir gezi?"de seçili yol arkadaşları (virgüllü kimlikler). Yalnız yeni seyahat açılınca onlara uygulama
   * içi davet gider (sihirbazdaki gibi); mevcut seyahate alınınca davet yok. Davet düşerse seyahat yine açılır, genel hata söylenir.
   */
  arkadas?: string;
};

/** #118 KK4: hiçbir şey eklenmediyse sebep (ilk çözülemeyen mekan ya da "hepsi zaten listende"). */
/** #118 KK4 → #388: hiçbir şey eklenmediyse sebep. Hepsi zaten listedeyse bilgi (KK3); sunucunun ham sebebi gösterilmez (KK2). */
function eklenmediSebebi(cozumsuzler: { ad: string; sebep: string }[]): EklemeDurumu {
  const ilkHata = cozumsuzler[0];
  if (!ilkHata) return hepsiListedeBilgisi();
  // #388 inceleme: hiç eklenmediyse yalnız ilk cümle (mekan adıyla ikinci cümle tekrar ediyordu).
  if (ilkHata.sebep === 'bulunamadi') return { metin: t('gezi.hicEklenmedi'), tur: 'hata' };
  return { metin: t('anasayfa.ekleHata'), tur: 'hata' };
}

export function GeziAl({ acik = true, gezi, kimlik, ilkHedefId, onKapat, gecis = 'replace', seciciAcik, onSeyahatSec, arkadas }: Props) {
  const seyahatler = useSeyahatler();
  const hedefler = useMemo(() => hedefSeyahatler(seyahatler.data), [seyahatler.data]);
  const ilk = ilkHedefId !== undefined ? ilkHedefId : (varsayilanHedef(hedefler, gezi.sehirler?.ad)?.id ?? null);
  const aktar = useGeziAktar();
  const yeni = useGezidenSeyahatAc();
  const [hata, setHata] = useState<EklemeDurumu | null>(null);
  // KK3: "plan kuruldu" süresi sayfanın açılışından ölçülür (sihirbazla aynı).
  const [acilis] = useState(() => Date.now());
  const davetGonder = useDavetGonder();
  // Yalnız birlikte gezilen, misafir olmayan kişiler (sunucu biri tutmazsa hiçbirini yazmaz). #1083 KK7: çekmecedeki gibi
  // `kimlerleSecilenIdleri` (#687); arkadaş listesi henüz gelmediyse girişteki kişiler sessizce atlanmaz, olduğu gibi davet alır.
  const arkadaslar = useArkadaslarim();
  const davetEt = async (seyahatId: string) => {
    const giris = giristekiler(arkadas);
    if (giris.length === 0) return;
    const secili = new Set(giris);
    const secilenler = kimlerleSecilenler(arkadaslar.data, kimlerleKisileri(arkadaslar.data, giris), giris, secili);
    const kisiler = kimlerleSecilenIdleri(arkadaslar.data, secilenler, giris, secili);
    if (kisiler.length === 0) return;
    await davetGonder.mutateAsync({ tripId: seyahatId, kisiler }).catch(() => Alert.alert(t('genel.hataBaslik'), t('genel.hataMetin')));
  };

  const git = (hedef: Parameters<typeof router.push>[0]) => {
    if (gecis === 'replace') router.replace(hedef);
    else router.push(hedef);
  };

  // Aktarım sonrası Plan, eklenen ilk gün seçili; saatler Plan açılınca yeniden hesaplanır.
  const al = async (seyahatId: string, plan: AktarmaPlani, secenek: AlSecenegi, ekGunler?: string[]) => {
    setHata(null);
    try {
      const sonuc = await aktar.mutateAsync({ seyahatId, geziId: gezi.id, sehirAdi: gezi.sehirler?.ad ?? '', plan, secenek, gunler: gezi.gezi_gunleri, ekGunler });
      // #118 KK4: sessiz başarısızlık yok — hiçbir şey eklenmediyse sayfa açık kalır ve sebep söylenir.
      if (sonuc.eklenenMekan === 0 && sonuc.eklenenDurak === 0) {
        setHata(eklenmediSebebi(sonuc.cozumsuzler));
        return;
      }
      onKapat();
      git({
        pathname: '/seyahat/[id]/(sekmeler)/program',
        params: { id: seyahatId, eklenenDurak: String(sonuc.eklenenDurak), eklenenMekan: String(sonuc.eklenenMekan + sonuc.zatenVar), atlanan: String(sonuc.cozumsuz), ...(sonuc.ilkGunIndex !== null ? { gun: String(sonuc.ilkGunIndex) } : {}) },
      });
    } catch (e) {
      setHata(eklemeHatasi(e, 'gezi-al', () => void al(seyahatId, plan, secenek, ekGunler)));
    }
  };
  // KK2–KK4: yeni seyahat akışın içinde; bitince Plan (1. gün).
  const yeniSeyahat = async (istek: YeniSeyahatIstegi) => {
    setHata(null);
    try {
      const sonuc = await yeni.mutateAsync({ gezi, ...istek, baslangicAni: acilis });
      if (!sonuc.seyahatId) {
        setHata(eklenmediSebebi(sonuc.cozumsuzler));
        return;
      }
      await davetEt(sonuc.seyahatId);
      onKapat();
      git({
        pathname: '/seyahat/[id]/(sekmeler)/program',
        params: { id: sonuc.seyahatId, gun: '1', eklenenGun: String(sonuc.gun), eklenenDurak: String(sonuc.eklenenDurak), atlanan: String(sonuc.cozumsuz) },
      });
    } catch (e) {
      setHata(eklemeHatasi(e, 'gezi-al-yeni', () => void yeniSeyahat(istek)));
    }
  };
  return <SeyahatimeAl acik={acik} gezi={gezi} seyahatler={hedefler} ilkHedefId={ilk} kimlik={kimlik} onKapat={onKapat} onAl={al} onYeni={yeniSeyahat} hata={hata} yukleniyor={seyahatler.isLoading} seciciAcik={seciciAcik} onSeyahatSec={onSeyahatSec} />;
}

/** #144 KK2: slug'dan gezi detayı ve durakların Google kimlikleri yüklenir, sonra aynı alt sayfa. */
export function GeziAlYukleyici({ slug, onKapat, ilkHedefId }: { slug: string; onKapat: () => void; /** #181: seyahatin Gezi sayfasından açılınca o seyahat seçili. */ ilkHedefId?: string }) {
  const gezi = useGezi(slug);
  const duraklar = useMemo(() => gezi.data?.gezi_gunleri.flatMap((g) => g.gezi_duraklari) ?? [], [gezi.data]);
  // #172: yalnız Google kimlikleri gerekir — fotoğraf istenmez (places-light çağrılmaz).
  const canli = useIcerikCanli(duraklar, () => gezi.data?.sehirler?.ad ?? '', !!gezi.data, { foto: false });
  const kimlik = useCallback((d: GeziDuragi) => canli.data?.get(d.id)?.place_id ?? d.place_id ?? null, [canli.data]);
  if (gezi.data) return <GeziAl gezi={gezi.data} kimlik={kimlik} ilkHedefId={ilkHedefId} onKapat={onKapat} gecis="push" />;
  return (
    <HareketliModal visible onRequestClose={onKapat} tur="solma">
      <Pressable style={s.perde} onPress={onKapat} accessibilityLabel={t('genel.vazgec')}>
        <View style={s.kutu}>
          {gezi.isError ? (
            <>
              <Text style={s.hata}>{t('gezi.hata')}</Text>
              <Buton baslik={t('genel.geri')} tur="ikincil" onPress={onKapat} />
            </>
          ) : (
            <ActivityIndicator color={renk.ana} />
          )}
        </View>
      </Pressable>
    </HareketliModal>
  );
}

const s = StyleSheet.create({
  perde: { flex: 1, backgroundColor: 'rgba(14,20,48,0.5)', alignItems: 'center', justifyContent: 'center', padding: 40 },
  kutu: { minWidth: 120, padding: 24, borderRadius: 22, backgroundColor: renk.zemin, alignItems: 'center', gap: 12 },
  hata: { fontFamily: yazi.yari, fontSize: 13, color: renk.uyari, textAlign: 'center' },
});
