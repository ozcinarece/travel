// #1614 KK3 · KK6 (UX önerileri kanvası r58 `Bavul_v55_Benim` · `Bavul_v55_Ortak` · `Bavul_v55_SatirMenu`): bavulun iki bölümünün
// listeleri. Başlık, seçici ve "+ Eşya ekle" girişi ekrandan gelir (`ust`); liste onların altında kayar.
// - Benim bavulum: kategori grupları "KIYAFET  3 / 4"; satırda yuvarlak = "bavula koydum" (dokununca), sağda ⋯ (uzun basma da)
//   satır menüsünü açar. Getirdiğim ortak eşyalar en üstte kendi grubunda (işaret ortak listedekiyle aynı; menüsü yok, ortak
//   listeden yönetilir).
// - Ortak: önce "BOŞTA · KIMSE ALMADI" (her satırda "Ben getiririm"; yarış koruması ekranda), sonra "GETIRILENLER  4 / 6" (kişi baş
//   harfi, "Mert getiriyor · bavulunda" ve yeşil ✓). Kendi getirdiğimde sağdaki yuvarlak "bavula koydum"dur. Satıra dokununca
//   "Kim getirecek?" (değiştirebiliyorsam) ya da kimin getirdiği bildirimde. Kaydırınca "Sil" (yetkim varsa). Az önce taşınan satır
//   krem renkte.
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { KaydirilirSatir } from '@/components/listem/KaydirilirSatir';
import { Avatar } from '@/components/ui/Avatar';
import {
  geciciMi,
  getireniDegistirebilir,
  kategoriGruplari,
  ortakBolumleri,
  ortakSilinebilir,
  type CantaKisi,
  type CantaMaddesi,
  type OzelKategori,
} from '@/features/canta/canta';
import { t } from '@/i18n';
import { bavulV55, renk, yazi } from '@/theme';

import { BavulBos, BavulGrupBasligi, bavulStil, DahaDugmesi, YuvarlakOnay } from './BavulParcalari';

const grupSayi = (ogeler: readonly CantaMaddesi[]) => t('bavul.grupSayi', { n: ogeler.filter((m) => m.cantada).length, m: ogeler.length });

export function BenimBavulum({
  ust,
  maddeler,
  ustlendiklerim,
  ozelKategoriler,
  vurgulu,
  altBosluk,
  onIsaretle,
  onMenu,
}: {
  ust: ReactNode;
  maddeler: CantaMaddesi[];
  ustlendiklerim: CantaMaddesi[];
  ozelKategoriler: OzelKategori[];
  /** Menüsü açık satır (krem). */
  vurgulu: string | null;
  altBosluk: number;
  onIsaretle: (m: CantaMaddesi) => void;
  onMenu: (m: CantaMaddesi) => void;
}) {
  const gruplar = kategoriGruplari(maddeler, ozelKategoriler);
  const bos = maddeler.length + ustlendiklerim.length === 0;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: altBosluk }} showsVerticalScrollIndicator={false} testID="benim-cantam-liste">
      {ust}
      {bos ? <BavulBos baslik={t('bavul.bosBaslik')} metin={t('bavul.bosMetin')} /> : null}
      <View style={bavulStil.liste}>
        {ustlendiklerim.length > 0 ? (
          <View testID="grup-ustlenilen">
            <BavulGrupBasligi baslik={t('bavul.ustlendiklerin')} sayi={grupSayi(ustlendiklerim)} />
            {ustlendiklerim.map((m) => (
              <BenimSatiri key={m.id} m={m} onIsaretle={onIsaretle} />
            ))}
          </View>
        ) : null}
        {gruplar.map((g) => (
          <View key={g.anahtar}>
            <BavulGrupBasligi
              baslik={g.baslik}
              sayi={grupSayi(g.ogeler)}
              etiket={t('bavul.grupEtiketi', { kategori: g.baslik, n: g.ogeler.filter((m) => m.cantada).length, m: g.ogeler.length })}
            />
            {g.ogeler.map((m) => (
              <BenimSatiri key={m.id} m={m} vurgulu={vurgulu === m.id} onIsaretle={onIsaretle} onMenu={geciciMi(m) ? undefined : onMenu} />
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function BenimSatiri({ m, vurgulu, onIsaretle, onMenu }: { m: CantaMaddesi; vurgulu?: boolean; onIsaretle: (m: CantaMaddesi) => void; onMenu?: (m: CantaMaddesi) => void }) {
  const secenekler = t('bavul.secenekler', { ad: m.ad });
  return (
    <View style={[bavulStil.satir, vurgulu && bavulStil.kremSatir]} testID={`bavul-satir-${m.id}`}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: m.cantada, disabled: geciciMi(m) }}
        disabled={geciciMi(m)}
        accessibilityLabel={m.ad}
        accessibilityHint={onMenu ? t('bavul.satirIpucu') : undefined}
        onPress={() => onIsaretle(m)}
        onLongPress={onMenu ? () => onMenu(m) : undefined}
        accessibilityActions={onMenu ? [{ name: 'longpress', label: secenekler }] : undefined}
        onAccessibilityAction={(e) => {
          if (onMenu && e.nativeEvent.actionName === 'longpress') onMenu(m);
        }}
        style={s.onay}>
        <YuvarlakOnay isaretli={m.cantada} />
        <Text style={[bavulStil.ad, s.adEsnek, m.cantada && bavulStil.adBavulda]} numberOfLines={1}>
          {m.ad}
        </Text>
      </Pressable>
      {onMenu ? <DahaDugmesi etiket={secenekler} onPress={() => onMenu(m)} /> : null}
    </View>
  );
}

export function OrtakBavul({
  ust,
  ortak,
  kisiler,
  benId,
  yonetici,
  vurgulu,
  ustlenKapali,
  altBosluk,
  onUstlen,
  onIsaretle,
  onKimGetirecek,
  onKimGetiriyor,
  onSil,
}: {
  ust: ReactNode;
  ortak: CantaMaddesi[];
  kisiler: CantaKisi[];
  benId: string | undefined;
  yonetici: boolean;
  /** Az önce taşınan satır (krem). */
  vurgulu: string | null;
  /** #1053 KK5: az önce boşaltılan eşya; "Ben getiririm" kısa süre kapalı. */
  ustlenKapali: string | null;
  altBosluk: number;
  onUstlen: (m: CantaMaddesi) => void;
  onIsaretle: (m: CantaMaddesi) => void;
  onKimGetirecek: (m: CantaMaddesi) => void;
  onKimGetiriyor: (m: CantaMaddesi) => void;
  onSil: (m: CantaMaddesi) => void;
}) {
  const { ustlenilmedi: bosta, ustlenilen } = ortakBolumleri(ortak);
  const kisi = (id: string | null) => kisiler.find((k) => k.id === id);
  const kaydir = (m: CantaMaddesi, icerik: ReactNode) =>
    !geciciMi(m) && ortakSilinebilir(m, benId, yonetici, kisiler) ? (
      <KaydirilirSatir key={m.id} etiket={m.ad} metin={t('canta.listem.sil')} genislik={92} kose={0} ikon={false} onCikar={() => onSil(m)}>
        {icerik}
      </KaydirilirSatir>
    ) : (
      <View key={m.id}>{icerik}</View>
    );
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: altBosluk }} showsVerticalScrollIndicator={false} testID="ortak-liste">
      {ust}
      {ortak.length === 0 ? <BavulBos metin={t('bavul.ortakBos')} /> : null}
      <View style={bavulStil.liste}>
        {bosta.length > 0 ? (
          <>
            <BavulGrupBasligi baslik={t('bavul.bostaBaslik')} sayi={String(bosta.length)} />
            {bosta.map((m) => {
              const krem = vurgulu === m.id || (geciciMi(m) && vurgulu === m.id.slice(m.id.indexOf(':') + 1));
              return kaydir(
                m,
                <View style={[bavulStil.satir, s.ortakSatir, krem && bavulStil.kremSatir]} testID={`ortak-satir-${m.id}`}>
                  <View style={s.metinler}>
                    <Text style={[bavulStil.ad, s.bostaAd]} numberOfLines={1}>
                      {m.ad}
                    </Text>
                    {krem ? <Text style={bavulStil.altMetin}>{t('bavul.azOnceTasindi')}</Text> : null}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${t('canta.ortak.benGetiririm')} · ${m.ad}`}
                    accessibilityState={{ disabled: geciciMi(m) || ustlenKapali === m.id }}
                    disabled={geciciMi(m) || ustlenKapali === m.id}
                    onPress={() => onUstlen(m)}
                    hitSlop={4}
                    style={({ pressed }) => [s.benGetiririm, (geciciMi(m) || ustlenKapali === m.id) && { opacity: 0.5 }, pressed && { backgroundColor: bavulV55.krem }]}>
                    <Text style={s.benGetiririmMetin}>{t('canta.ortak.benGetiririm')}</Text>
                  </Pressable>
                </View>,
              );
            })}
          </>
        ) : null}
        {ustlenilen.length > 0 ? (
          <>
            <BavulGrupBasligi baslik={t('bavul.getirilenler')} sayi={t('bavul.grupSayi', { n: ustlenilen.length, m: ortak.length })} />
            {ustlenilen.map((m) => {
              const k = kisi(m.getiren_id);
              const benim = m.getiren_id === benId;
              const ad = k?.ad ?? t('canta.ortak.birUye');
              const kim = benim ? t('bavul.senGetiriyorsun') : t('bavul.getiriyor', { kisi: ad });
              const alt = m.cantada ? `${kim}${t('canta.v28.ayrac')}${t('bavul.bavulunda')}` : kim;
              const dokun = () => (getireniDegistirebilir(m, benId, yonetici) ? onKimGetirecek(m) : onKimGetiriyor(m));
              return kaydir(
                m,
                <View style={[bavulStil.satir, s.ortakSatir]} testID={`ortak-satir-${m.id}`}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${m.ad}, ${alt}`}
                    accessibilityHint={getireniDegistirebilir(m, benId, yonetici) ? t('canta.ortak.satirIpucuDokun') : undefined}
                    disabled={geciciMi(m)}
                    onPress={dokun}
                    style={s.getirilen}>
                    <Avatar ad={k?.ad ?? '?'} url={k?.foto ?? null} boyut={30} yuvarlak arkaPlan={k?.zemin ?? bavulV55.seciciZemin} harfRengi={k?.harf ?? renk.metin} harfBoyutu={13} gizli />
                    <View style={s.metinler}>
                      <Text style={bavulStil.ad} numberOfLines={1}>
                        {m.ad}
                      </Text>
                      <Text style={bavulStil.altMetin} numberOfLines={1}>
                        {alt}
                      </Text>
                    </View>
                  </Pressable>
                  {benim ? (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: m.cantada }}
                      accessibilityLabel={t('bavul.bavulundaIsaret', { ad: m.ad })}
                      onPress={() => onIsaretle(m)}
                      hitSlop={8}
                      style={s.sagOnay}>
                      {m.cantada ? <YesilTik /> : <YuvarlakOnay isaretli={false} />}
                    </Pressable>
                  ) : m.cantada ? (
                    <View style={s.sagOnay}>
                      <YesilTik />
                    </View>
                  ) : null}
                </View>,
              );
            })}
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

/** Getirilenlerde "bavulunda" onayı: 20 pt yeşil ✓ (çizgi 2,6). */
function YesilTik() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={bavulV55.yesil} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M5 12l4 4 10-10" />
    </Svg>
  );
}

const s = StyleSheet.create({
  onay: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  adEsnek: { flex: 1 },
  ortakSatir: { minHeight: 56 },
  metinler: { flex: 1 },
  bostaAd: { fontFamily: yazi.kalin },
  benGetiririm: { height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: renk.vurgu, paddingHorizontal: 14, justifyContent: 'center' },
  benGetiririmMetin: { fontFamily: yazi.kalin, fontSize: 14, color: bavulV55.benGetiririm },
  getirilen: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  sagOnay: { width: 32, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
