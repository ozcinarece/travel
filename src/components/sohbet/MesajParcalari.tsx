// #184 KK1 · KK4 (kanvas 26): sohbetin parçaları — tarih ayracı, balon (benim mesajım sağda Gece, diğerleri solda beyaz + avatar ve
// ad; altında saat ve kendi mesajımda "okundu"), gri ortalı sistem satırı ("Mert Kurşunlu Külliyesi'ni 2. güne taşıdı · Geri al").
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/Avatar';
import { t } from '@/i18n';
import { oturumGecisindeTemizle } from '@/lib/oturumGecisi';
import { renk, yazi } from '@/theme';

export function TarihAyraci({ metin }: { metin: string }) {
  return (
    <View style={s.ayrac}>
      <Text style={s.ayracMetin}>{metin}</Text>
    </View>
  );
}

type BalonProps = {
  benim: boolean;
  ad: string;
  avatarRenk: string;
  foto: string | null;
  /** Aynı kişinin art arda mesajlarında avatar ve ad yalnız ilkinde. */
  ust: boolean;
  metin: string;
  silindi: boolean;
  saat: string;
  okundu: boolean;
  /** Mekan kartı, oylama, fotoğraf. */
  ek?: ReactNode;
  onUzunBas?: () => void;
  /** #737 KK10: "Nasıl gidelim?" kartı dokununca yol ekranını açar. */
  onPress?: () => void;
  ipucu?: string;
  /** #780 KK4: ekran okuyucu etiketi (yol kartının özeti). */
  etiket?: string;
  /**
   * #227 KK4: saatin altında (kendi mesajımda bir kez "basılı tut" ipucu). #775 KK1: balonun Pressable'ının dışında, kardeş öge:
   * ekran okuyucu ipucuna ve Tamam'a ayrı odaklanır, ipucuna uzun basmak silme menüsünü açmaz.
   */
  alt?: ReactNode;
  /**
   * #1291 KK1: gönderilemeyen mesaj — saat satırının yerinde "Gönderilemedi · Tekrar dene" (sohbetin sistem satırındaki
   * "· Geri al" ile aynı dil: 11 pt ikincil metin + kalın Gece eylem). Balonun Pressable'ının dışında, kendi düğmesi.
   */
  onTekrarDene?: () => void;
  /** #1304 KK1: "Gönderilemedi" duyurusu mesaj başına bir kez (FlatList satırı yeniden mount edilince tekrar okunmaz). */
  mesajId?: string;
};

/** #797 KK3: dokunma ipucu (yol kartı) uzun bas (silme) ipucunu silmez, ikisi birlikte okunur. */
export function birlesikIpucu(ipucu: string | undefined, uzunBasilir: boolean): string | undefined {
  const uzun = uzunBasilir ? t('sohbet.uzunBas') : undefined;
  if (ipucu && uzun) return t('sohbet.ipucuBirlesik', { ipucu, uzun });
  return ipucu ?? uzun;
}

export function MesajBalonu({ benim, ad, avatarRenk, foto, ust, metin, silindi, saat, okundu, ek, onUzunBas, onPress, ipucu, etiket, alt, onTekrarDene, mesajId }: BalonProps) {
  const metinVar = silindi || metin.trim().length > 0;
  const govde = (
    <View style={[s.sutun, { alignItems: benim ? 'flex-end' : 'flex-start' }]}>
      {metinVar ? (
        <View style={[s.balon, benim ? s.benim : s.diger]}>
          {!benim && ust ? <Text style={s.ad}>{ad}</Text> : null}
          <Text style={[s.metin, benim && { color: renk.zemin }, silindi && s.silindi]}>{silindi ? t('sohbet.silindi') : metin}</Text>
        </View>
      ) : !benim && ust ? (
        <Text style={[s.ad, { marginLeft: 2 }]}>{ad}</Text>
      ) : null}
      {!silindi ? ek : null}
      {onTekrarDene ? null : <Text style={s.saat}>{okundu ? `${saat} · ${t('sohbet.okundu')}` : saat}</Text>}
    </View>
  );
  const balon = (
    <Pressable
      onPress={onPress}
      onLongPress={onUzunBas}
      delayLongPress={350}
      disabled={!onUzunBas && !onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={etiket}
      accessibilityHint={birlesikIpucu(ipucu, !!onUzunBas)}>
      {benim ? (
        govde
      ) : (
        <View style={s.satir}>
          <View style={{ width: 28 }}>{ust ? <Avatar ad={ad} url={foto} boyut={28} arkaPlan={avatarRenk} /> : null}</View>
          {govde}
        </View>
      )}
    </Pressable>
  );
  const altIcerik = onTekrarDene ? <GonderilemediSatiri mesajId={mesajId} onTekrarDene={onTekrarDene} /> : alt;
  if (!altIcerik) return balon;
  // Görünüm aynı: saatin 4 px altında, balonla aynı hizada (diğerlerinde avatar 28 + 8 boşluk kadar içeride).
  return (
    <View style={s.altli}>
      {balon}
      <View style={[s.alt, { alignItems: benim ? 'flex-end' : 'flex-start', paddingLeft: benim ? 0 : 36 }]}>{altIcerik}</View>
    </View>
  );
}

/**
 * #1304 KK1: duyurusu yapılmış gönderilemeyen mesajlar. Satır kaydırılıp geri gelince (yeniden mount) aynı duyuru tekrarlanmaz;
 * "Tekrar dene"ye basılınca kimlik düşer, yeniden gönderim de başarısız olursa bir kez daha duyurulur.
 * #1324 KK5: oturum kapanınca (çıkış ya da kullanıcı değişince) küme boşalır.
 */
const duyurulanlar = new Set<string>();
oturumGecisindeTemizle(() => duyurulanlar.clear());

/** #1291 KK1: "Gönderilemedi · Tekrar dene" — görününce ekran okuyucuya duyurulur (Android canlı bölge, iOS duyuru). */
function GonderilemediSatiri({ mesajId, onTekrarDene }: { mesajId?: string; onTekrarDene: () => void }) {
  // #1304 KK1: bu mesaj daha önce duyurulmadıysa ilk görünüş; iki platformda da kümeye yazılır (Android'de canlı bölge yalnız ilk
  // görünüşte "polite", yeniden mount edilen satırda "none"; iOS'ta duyuru yalnız ilk görünüşte).
  const [ilk] = useState(() => mesajId === undefined || !duyurulanlar.has(mesajId));
  useEffect(() => {
    if (!ilk) return;
    if (mesajId !== undefined) duyurulanlar.add(mesajId);
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(t('sohbet.balonTekrarDeneEtiket'));
  }, [ilk, mesajId]);
  const tekrarDene = () => {
    if (mesajId !== undefined) duyurulanlar.delete(mesajId);
    onTekrarDene();
  };
  return (
    <View testID="sohbet-gonderilemedi" style={s.hataSatir} accessibilityLiveRegion={ilk ? 'polite' : 'none'}>
      <Text style={s.saat}>{`${t('sohbet.balonGonderilemedi')} · `}</Text>
      <Pressable testID="sohbet-tekrar-dene" accessibilityRole="button" accessibilityLabel={t('sohbet.balonTekrarDeneEtiket')} onPress={tekrarDene} hitSlop={{ top: 15, bottom: 15, left: 8, right: 8 }}>
        <Text style={[s.saat, s.geriAl]}>{t('sohbet.balonTekrarDene')}</Text>
      </Pressable>
    </View>
  );
}

export function SistemSatiri({ kim, cumle, geriAl, onGeriAl }: { kim: string; cumle: string; geriAl: boolean; onGeriAl: () => void }) {
  return (
    <Text style={s.sistem}>
      <Text style={s.kalin}>{kim}</Text> {cumle}
      {geriAl ? (
        <>
          {' · '}
          <Text accessibilityRole="button" onPress={onGeriAl} style={s.geriAl}>
            {t('davet.grup.geriAl')}
          </Text>
        </>
      ) : null}
    </Text>
  );
}

const s = StyleSheet.create({
  ayrac: { alignSelf: 'center', height: 24, paddingHorizontal: 10, borderRadius: 8, backgroundColor: '#e4e8f3', justifyContent: 'center' },
  ayracMetin: { fontFamily: yazi.ekstra, fontSize: 11, color: renk.ikincil },
  satir: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  sutun: { gap: 4, maxWidth: 290 },
  altli: { gap: 4 },
  alt: { maxWidth: 290 },
  balon: { maxWidth: 280, paddingVertical: 10, paddingHorizontal: 12 },
  benim: { backgroundColor: renk.ana, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomLeftRadius: 16, borderBottomRightRadius: 4 },
  diger: { backgroundColor: renk.zemin, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomRightRadius: 16, borderBottomLeftRadius: 4 },
  ad: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.ana, marginBottom: 2 },
  metin: { fontFamily: yazi.normal, fontSize: 14, lineHeight: 19, color: renk.metin },
  silindi: { fontStyle: 'italic', color: renk.soluk },
  saat: { fontFamily: yazi.normal, fontSize: 11, color: renk.ikincil },
  sistem: { alignSelf: 'center', maxWidth: 300, textAlign: 'center', fontFamily: yazi.normal, fontSize: 12, lineHeight: 16, color: renk.ikincil },
  kalin: { fontFamily: yazi.ekstra },
  geriAl: { fontFamily: yazi.ekstra, color: renk.ana },
  hataSatir: { flexDirection: 'row', alignItems: 'center' },
});
