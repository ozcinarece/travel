import { useQueryClient } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Foto } from '@/components/ui/Foto';
import { GEZI_LISTESI, geziOlustur } from '@/features/yonetim/geziSorgulari';
import { geziSirasi, ortalamaGunMetni, yerAdlari, type IlGeziOzeti, type IlGezisi } from '@/features/yonetim/ilGeziler';
import { kullaniciEtiketi } from '@/features/yonetim/menu';
import { ty } from '@/features/yonetim/metin';
import { useOturum } from '@/lib/oturum';
import { yRenk } from '@/components/yonetim/tema';
import { yazi } from '@/theme';

import { IlDugme, Rozet, yCalisma } from './IlCalismaOrtak';

type Props = {
  ilAdi: string;
  /** İlin şehir kaydı (`sehirler.slug = il_slug`); yoksa yeni gezi açılamaz. */
  sehirId: string | null;
  geziler: IlGezisi[];
  ozet: IlGeziOzeti | undefined;
  ozetHata: boolean;
};

const editorYolu = (id: string) => `/yonetim/geziler?id=${encodeURIComponent(id)}&sekme=yazi` as Href;

/**
 * #1574 B5 (kanvas UX önerileri r56 `BO_v53_Geziler`, not `nBO53`): ilin hazır gezileri ve kullanıcı gezilerinin toplu özeti.
 * Sol: "İL GEZİLERİ" + "+ Yeni gezi" (üç yol kartı: 14 köşe, 14 boşluk, seçili 2 px #FF7A1A + #FFFAF5), satırlar 84 × 56 kapak
 * (10 köşe), 15 px 800 başlık, 13 px gri alt satır, durum rozeti, Düzenle. Sağ 340 px: toplu özet ve boşluk kutuları (14 köşe,
 * 14/16 boşluk). "Boş başla" bugünkü gezi editörünü açar; "Sorularla oluştur" gezi yaratıcıyı (#1570), "Örnek plandan" B4'ü bekler.
 */
export function IlGeziler({ ilAdi, sehirId, geziler, ozet, ozetHata }: Props) {
  const qc = useQueryClient();
  const { session } = useOturum();
  const [yollarAcik, setYollarAcik] = useState(false);
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState(false);
  const sirali = geziSirasi(geziler);

  const bosBasla = async () => {
    if (!sehirId || mesgul) return;
    setMesgul(true);
    setHata(false);
    try {
      const yazar = kullaniciEtiketi(session?.user.user_metadata?.full_name as string | undefined, session?.user.email).ad.split(' ')[0] || null;
      const id = await geziOlustur(sehirId, yazar);
      await qc.invalidateQueries({ queryKey: GEZI_LISTESI });
      router.push(editorYolu(id));
    } catch {
      setHata(true);
    } finally {
      setMesgul(false);
    }
  };

  const yollar = [
    { anahtar: 'sorular', acik: false, onPress: undefined },
    { anahtar: 'bos', acik: !!sehirId, onPress: () => void bosBasla() },
    { anahtar: 'ornek', acik: false, onPress: undefined },
  ] as const;

  return (
    <View style={s.izgara}>
      <View style={s.sol}>
        <View style={s.solBaslik}>
          <Text style={s.solEtiket}>{ty('ilCalisma.geziler.baslik', { il: ilAdi }).toLocaleUpperCase('tr-TR')}</Text>
          <View style={s.sag}>
            <IlDugme
              vurgu
              baslik={ty('ilCalisma.geziler.yeni')}
              erisimEtiketi={ty(yollarAcik ? 'ilCalisma.geziler.yeniKapat' : 'ilCalisma.geziler.yeni')}
              devreDisi={!sehirId}
              onPress={() => setYollarAcik(!yollarAcik)}
            />
          </View>
        </View>
        {yollarAcik ? (
          <View style={s.yollar}>
            {yollar.map((y) => (
              <Pressable
                key={y.anahtar}
                accessibilityRole="button"
                accessibilityState={{ disabled: !y.acik || mesgul, busy: y.anahtar === 'bos' && mesgul }}
                accessibilityHint={y.acik ? undefined : ty('ilCalisma.geziler.yakinda')}
                disabled={!y.acik || mesgul}
                onPress={y.onPress}
                style={[s.yol, y.acik ? s.yolSecili : s.yolKapali]}>
                <View style={s.yolUst}>
                  <Text style={s.yolBaslik}>{ty(`ilCalisma.geziler.yol.${y.anahtar}.baslik`)}</Text>
                  {y.anahtar === 'bos' && mesgul ? <ActivityIndicator size="small" color={yCalisma.metin} /> : null}
                </View>
                <Text style={s.yolAciklama}>{ty(`ilCalisma.geziler.yol.${y.anahtar}.aciklama`)}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {hata ? (
          <Text style={s.hata} accessibilityRole="alert">
            {ty('ilCalisma.geziler.olusturulamadi')}
          </Text>
        ) : null}
        {!sehirId ? <Text style={s.bos}>{ty('ilCalisma.geziler.sehirYok')}</Text> : !sirali.length ? <Text style={s.bos}>{ty('ilCalisma.geziler.bos')}</Text> : null}
        {sirali.map((g) => (
          <View key={g.id} style={s.satir} testID={`il-gezi-${g.id}`}>
            <View style={s.kapak}>{g.kapak_url ? <Foto source={{ uri: g.kapak_url }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} /> : null}</View>
            <View style={s.satirMetin}>
              <Text style={s.geziBaslik} numberOfLines={1}>
                {g.baslik}
              </Text>
              <Text style={s.altSatir} numberOfLines={1}>
                {[ty('ilCalisma.geziler.olcu', { gun: g.gun_sayisi, durak: g.mekan_sayisi }), g.ozet?.trim()].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Rozet metin={ty(g.yayin ? 'ilCalisma.yayinda' : 'ilCalisma.taslak')} renk={g.yayin ? 'yesil' : 'turuncu'} />
            <View style={s.duzenle}>
              <IlDugme
                baslik={ty('ilCalisma.geziler.duzenle')}
                erisimEtiketi={ty('ilCalisma.geziler.duzenleErisim', { baslik: g.baslik })}
                onPress={() => router.push(editorYolu(g.id))}
              />
            </View>
          </View>
        ))}
      </View>

      <View style={s.sagSutun}>
        <View style={s.kutu} testID="il-gezi-ozeti">
          <Text style={s.kutuBaslik}>{ty('ilCalisma.geziler.ozet.baslik', { gun: ozet?.gun ?? 90 }).toLocaleUpperCase('tr-TR')}</Text>
          {ozetHata ? (
            <Text style={s.hata}>{ty('ilCalisma.geziler.ozet.yuklenemedi')}</Text>
          ) : !ozet ? (
            <Text style={s.not}>{ty('ilCalisma.yukleniyor')}</Text>
          ) : (
            <>
              <View style={s.sayilar}>
                <Text style={s.sayiEtiket}>{ty('ilCalisma.geziler.ozet.kurulan')}</Text>
                <Text style={s.sayi}>{ozet.kurulan ?? ty('ilCalisma.geziler.ozet.azKisi')}</Text>
              </View>
              <View style={s.sayilar}>
                <Text style={s.sayiEtiket}>{ty('ilCalisma.geziler.ozet.ortalamaGun')}</Text>
                <Text style={s.sayi}>{ortalamaGunMetni(ozet.ortalama_gun)}</Text>
              </View>
              {ozet.en_cok_eklenen.length ? (
                <>
                  <Text style={s.altBaslik}>{ty('ilCalisma.geziler.ozet.enCokEklenen').toLocaleUpperCase('tr-TR')}</Text>
                  <Text style={s.yerler}>{yerAdlari(ozet.en_cok_eklenen)}</Text>
                </>
              ) : null}
              <Text style={s.not}>{ty('ilCalisma.geziler.ozet.gizlilik')}</Text>
            </>
          )}
        </View>
        {ozet?.bosluk.length ? (
          <View style={s.kutu} testID="il-gezi-bosluk">
            <Text style={s.kutuBaslik}>{ty('ilCalisma.geziler.bosluk.baslik').toLocaleUpperCase('tr-TR')}</Text>
            <Text style={s.boslukMetin}>
              {ty('ilCalisma.geziler.bosluk.on')}
              <Text style={s.kalin}>{yerAdlari(ozet.bosluk)}</Text>
              {ty('ilCalisma.geziler.bosluk.son')}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  izgara: { flexDirection: 'row', alignItems: 'flex-start', gap: 18 },
  sol: { flex: 1, minWidth: 0 },
  solBaslik: { flexDirection: 'row', alignItems: 'center' },
  solEtiket: { fontFamily: yazi.ekstra, fontSize: 13, letterSpacing: 0.4, color: yCalisma.ikincil },
  sag: { marginLeft: 'auto' },
  yollar: { flexDirection: 'row', gap: 10, marginTop: 12, marginBottom: 6 },
  yol: { flex: 1, borderRadius: 14, padding: 14 },
  yolSecili: { borderWidth: 2, borderColor: yCalisma.vurgu, backgroundColor: yCalisma.seciliSatir },
  yolKapali: { borderWidth: 1, borderColor: yCalisma.cizgi, backgroundColor: '#FFFFFF', opacity: 0.55 },
  yolUst: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  yolBaslik: { fontFamily: yazi.ekstra, fontSize: 15, color: yCalisma.metin },
  yolAciklama: { fontFamily: yazi.normal, fontSize: 13, lineHeight: 18, color: yCalisma.ikincil, marginTop: 4 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: yCalisma.cizgi },
  kapak: { width: 84, height: 56, borderRadius: 10, overflow: 'hidden', backgroundColor: yCalisma.notr, flexShrink: 0 },
  satirMetin: { flex: 1, minWidth: 0 },
  geziBaslik: { fontFamily: yazi.ekstra, fontSize: 15, color: yCalisma.metin },
  altSatir: { fontFamily: yazi.normal, fontSize: 13, color: yCalisma.ikincil, marginTop: 2 },
  duzenle: { marginLeft: 10 },
  bos: { fontFamily: yazi.normal, fontSize: 14, color: yCalisma.ikincil, paddingVertical: 12 },
  hata: { fontFamily: yazi.kalin, fontSize: 13, color: yRenk.hata, marginTop: 6 },
  sagSutun: { width: 340, flexShrink: 0, gap: 14 },
  kutu: { borderWidth: 1, borderColor: yCalisma.cizgi, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16 },
  kutuBaslik: { fontFamily: yazi.ekstra, fontSize: 13, letterSpacing: 0.4, color: yCalisma.ikincil, marginBottom: 10 },
  sayilar: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 6 },
  sayiEtiket: { fontFamily: yazi.normal, fontSize: 14, color: yCalisma.metin },
  sayi: { fontFamily: yazi.kalin, fontSize: 14, color: yCalisma.metin },
  altBaslik: { fontFamily: yazi.ekstra, fontSize: 12, letterSpacing: 0.4, color: yCalisma.ikincil, marginTop: 6, marginBottom: 6 },
  yerler: { fontFamily: yazi.normal, fontSize: 14, lineHeight: 22, color: yCalisma.metin },
  not: { fontFamily: yazi.normal, fontSize: 12, color: yCalisma.ikincil, marginTop: 8 },
  boslukMetin: { fontFamily: yazi.normal, fontSize: 14, lineHeight: 21, color: yCalisma.metin },
  kalin: { fontFamily: yazi.kalin },
});
