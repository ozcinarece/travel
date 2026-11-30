// #800 KK7 (UX önerileri kanvası `Canta_v20_Ortak`): ortak liste — "N/M ortak eşya çantada" ve çubuk; "Üstlenilmedi (N)" üstte
// (32 pt kesik daire, ad 16/700, "Ben getiririm"); "Üstlenilenler (x/y çantada)": yüz, ad, getirenin adı ("Sen"), sağda
// "Çantasında" (yeşil ✓) ya da "Henüz çantada değil". Kendi satırımda "Çantamda" hapı; çantada değilse "Çantama koydum" (kanvasta
// çizili değil: "Ben getiririm" düğmesinin biçimi, tasarım bekliyor). Satıra dokun = "Kim getirecek?" (KK8); uzun bas = "Başkasına
// ver" (KK9); kaydır = sil (#806 KK+P2-1: bantta "Geri al"). Altta "+ Ortak listeye ekle". Hata ve Geri al alttaki koyu bantta
// (`bant`, #806 KK+P2-2: Benim çantam ile aynı).
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { KaydirilirSatir } from '@/components/listem/KaydirilirSatir';
import { Ikon } from '@/components/ui/Ikon';
import { ortakBolumleri, ortakOzeti, type CantaKisi, type CantaMaddesi } from '@/features/canta/canta';
import { t } from '@/i18n';
import { cantaV20, renk, yazi } from '@/theme';

import { AltAlan, GrupBasligi, IlerlemeCubugu, KisiYuzu, TuruncuDugme, useBantBoslugu } from './CantaParcalari';

type Props = {
  ortak: CantaMaddesi[];
  kisiler: CantaKisi[];
  benId: string | undefined;
  /** Başlık ve seçici (ekran verir). */
  ust: ReactNode;
  /** Alttaki koyu bant (hata ya da Geri al; `CantaBandi`). */
  bant?: ReactNode;
  onUstlen: (m: CantaMaddesi) => void;
  onIsaretle: (m: CantaMaddesi) => void;
  onAc: (m: CantaMaddesi) => void;
  onVer: (m: CantaMaddesi) => void;
  onSil: (m: CantaMaddesi) => void;
  onEkle: () => void;
};

export function OrtakListe({ ortak, kisiler, benId, ust, bant, onUstlen, onIsaretle, onAc, onVer, onSil, onEkle }: Props) {
  const ozet = ortakOzeti(ortak);
  const { ustlenilmedi, ustlenilen } = ortakBolumleri(ortak);
  const kisi = (id: string | null) => kisiler.find((k) => k.id === id);
  // #822 KK3: bant görünürken son satır bandın altında kalmasın.
  const { altBosluk, onBantYuksekligi } = useBantBoslugu(bant);
  return (
    <View style={s.ekran}>
      {ust}
      <ScrollView contentContainerStyle={{ paddingBottom: altBosluk }} showsVerticalScrollIndicator={false}>
        <IlerlemeCubugu metin={t('canta.ortak.ilerleme', { n: ozet.cantada, m: ozet.toplam })} cantada={ozet.cantada} toplam={ozet.toplam} oran={ozet.oran} />

        {ustlenilmedi.length > 0 ? (
          <View>
            <GrupBasligi baslik={t('canta.ortak.ustlenilmedi')} sayi={String(ustlenilmedi.length)} ustBosluk={16} />
            {ustlenilmedi.map((m) => (
              <Satir
                key={m.id}
                m={m}
                kim={t('canta.ortak.ustlenilmedi')}
                onAc={onAc}
                onVer={onVer}
                onSil={onSil}
                sol={
                  <>
                    <View style={s.kesikDaire} />
                    <Text style={[s.ad, s.adKalin, s.esnek]}>{m.ad}</Text>
                  </>
                }>
                <Pressable accessibilityRole="button" accessibilityLabel={`${t('canta.ortak.benGetiririm')} · ${m.ad}`} onPress={() => onUstlen(m)} hitSlop={{ top: 5, bottom: 5 }} style={s.cerceveDugme}>
                  <Text style={s.cerceveMetin}>{t('canta.ortak.benGetiririm')}</Text>
                </Pressable>
              </Satir>
            ))}
          </View>
        ) : null}

        {ustlenilen.length > 0 ? (
          <View>
            <GrupBasligi
              baslik={t('canta.ortak.ustlenilenler')}
              sayi={t('canta.ortak.ustlenilenSayi', { n: ustlenilen.filter((m) => m.cantada).length, m: ustlenilen.length })}
              ustBosluk={16}
            />
            {ustlenilen.map((m) => {
              const k = kisi(m.getiren_id);
              const benim = !!benId && m.getiren_id === benId;
              return (
                <Satir
                  key={m.id}
                  m={m}
                  kim={benim ? t('canta.ortak.sen') : (k?.ad ?? t('canta.ortak.birUye'))}
                  onAc={onAc}
                  onVer={onVer}
                  onSil={onSil}
                  sol={
                    <>
                      {k ? <KisiYuzu kisi={k} boyut={32} /> : <View style={s.kesikDaire} />}
                      <View style={s.metinler}>
                        <Text style={[s.ad, m.cantada ? s.adCantada : s.adKalin]}>{m.ad}</Text>
                        <Text style={s.kim} numberOfLines={1}>
                          {benim ? t('canta.ortak.sen') : (k?.ad ?? t('canta.ortak.birUye'))}
                        </Text>
                      </View>
                    </>
                  }>
                  {benim ? (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: m.cantada }}
                      accessibilityLabel={`${m.cantada ? t('canta.ortak.cantamda') : t('canta.ortak.cantamaKoydum')} · ${m.ad}`}
                      onPress={() => onIsaretle(m)}
                      hitSlop={{ top: 7, bottom: 7 }}
                      style={m.cantada ? s.cantamda : s.cerceveDugme}>
                      {m.cantada ? (
                        <>
                          <Ikon ad="tik" boyut={13} renk={cantaV20.yesil} kalinlik={3} />
                          <Text style={s.cantamdaMetin}>{t('canta.ortak.cantamda')}</Text>
                        </>
                      ) : (
                        <Text style={s.cerceveMetin}>{t('canta.ortak.cantamaKoydum')}</Text>
                      )}
                    </Pressable>
                  ) : m.cantada ? (
                    <View style={s.durum}>
                      <Ikon ad="tik" boyut={13} renk={cantaV20.yesil} kalinlik={3} />
                      <Text style={s.cantasinda}>{t('canta.ortak.cantasinda')}</Text>
                    </View>
                  ) : (
                    <Text style={s.degil}>{t('canta.ortak.henuzDegil')}</Text>
                  )}
                </Satir>
              );
            })}
          </View>
        ) : null}
      </ScrollView>

      <AltAlan bant={bant} onBantYuksekligi={onBantYuksekligi}>
        <TuruncuDugme metin={t('canta.ortak.ekle')} arti onPress={onEkle} />
      </AltAlan>
    </View>
  );
}

/**
 * Satır: dokun = "Kim getirecek?", uzun bas = "Başkasına ver", kaydır = "Sil". 12/16 iç boşluk, alt çizgi. Sağdaki düğme (`children`)
 * satırın dokunma alanının kardeşi: ekran okuyucu ikisine ayrı ayrı ulaşır.
 */
function Satir({
  m,
  kim,
  sol,
  children,
  onAc,
  onVer,
  onSil,
}: {
  m: CantaMaddesi;
  /** Getirenin adı ("Sen") ya da "Üstlenilmedi": ekran okuyucu etiketine girer. */
  kim: string;
  sol: ReactNode;
  children: ReactNode;
  onAc: (m: CantaMaddesi) => void;
  onVer: (m: CantaMaddesi) => void;
  onSil: (m: CantaMaddesi) => void;
}) {
  return (
    <KaydirilirSatir etiket={m.ad} metin={t('canta.listem.sil')} genislik={92} kose={0} onCikar={() => onSil(m)}>
      <View style={s.satir}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('canta.ortak.satirEtiketi', { ad: m.ad, kim })}
          accessibilityHint={t('canta.ortak.satirIpucu')}
          accessibilityActions={[{ name: 'longpress', label: t('canta.ver.baslik') }]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'longpress') onVer(m);
          }}
          onPress={() => onAc(m)}
          onLongPress={() => onVer(m)}
          style={s.satirSol}>
          {sol}
        </Pressable>
        {children}
      </View>
    </KaydirilirSatir>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi, backgroundColor: renk.zemin },
  satirSol: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  kesikDaire: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: cantaV20.kesik, flexShrink: 0 },
  metinler: { flex: 1 },
  ad: { fontFamily: yazi.normal, fontSize: 16, color: renk.metin },
  esnek: { flex: 1 },
  adKalin: { fontFamily: yazi.kalin },
  adCantada: { textDecorationLine: 'line-through', color: cantaV20.ikincil },
  kim: { fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil },
  cerceveDugme: { height: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1.5, borderColor: renk.ana, justifyContent: 'center', flexShrink: 0 },
  cerceveMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana },
  cantamda: { height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: cantaV20.yesilZemin, flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  cantamdaMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: cantaV20.yesil },
  durum: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  cantasinda: { fontFamily: yazi.kalin, fontSize: 13, color: cantaV20.yesil },
  degil: { fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil, flexShrink: 0 },
});
