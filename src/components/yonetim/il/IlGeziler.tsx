import { useQueryClient } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Foto } from '@/components/ui/Foto';
import { GEZI_LISTESI, geziOlustur } from '@/features/yonetim/geziSorgulari';
import { geziSirasi, ortalamaGunMetni, planDurakSayisi, yerAdlari, type IlGeziOzeti, type IlGezisi } from '@/features/yonetim/ilGeziler';
import { OrnekGeziHatasi, ornekPlandanGezi } from '@/features/yonetim/ilGeziSorgulari';
import type { OrnekPlan } from '@/features/yonetim/ornekPlan';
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
  /** İlgi alanları sekmesindeki örnek plan (B4); yüklenmediyse ya da plan boşsa "Örnek plandan" kartı çizilmez. */
  ornekPlan?: OrnekPlan | null;
};

type YolAnahtari = 'bos' | 'ornek';

const editorYolu = (id: string) => `/yonetim/geziler?id=${encodeURIComponent(id)}&sekme=yazi` as Href;

/**
 * #1574 B5 (kanvas UX önerileri r56 `BO_v53_Geziler`, not `nBO53`): ilin hazır gezileri ve kullanıcı gezilerinin toplu özeti.
 * Sol: "İL GEZİLERİ" + "+ Yeni gezi" (yol kartı: 14 köşe, 14 boşluk, seçili 2 px #FF7A1A + #FFFAF5), satırlar 84 × 56 kapak
 * (10 köşe), 15 px 800 başlık, 13 px gri alt satır, durum rozeti, Düzenle. Sağ 340 px: toplu özet ve boşluk kutuları (14 köşe,
 * 14/16 boşluk). "Boş başla" bugünkü gezi editörünü açar. #1574 B4b: "Örnek plandan" İlgi alanları sekmesindeki örnek planı
 * taslak geziye çevirir (`ornekPlandanGezi`); planda durak yoksa kart çizilmez. "Sorularla oluştur" (gezi yaratıcı #1570) o iş
 * gelene kadar hiç çizilmez (Ürün #1586: soluk kart yok, sadelik). Kart dururken kanvastaki seçilmemiş görünüm (1 px #E4E7EE,
 * beyaz), basılı ya da çalışırken seçili görünüm.
 */
export function IlGeziler({ ilAdi, sehirId, geziler, ozet, ozetHata, ornekPlan }: Props) {
  const qc = useQueryClient();
  const { session } = useOturum();
  const [yollarAcik, setYollarAcik] = useState(false);
  const [mesgul, setMesgul] = useState<YolAnahtari | null>(null);
  // State yeniden çizilmeden gelen ikinci basış ikinci taslağı açmasın.
  const kilit = useRef(false);
  const [hata, setHata] = useState<'genel' | 'taslakKalmis' | 'durakYok' | null>(null);
  // Örnek plandan açılan gezide konumu olmayan yer eklenemediyse editöre geçilmez; sonuç burada yazılır.
  const [eksik, setEksik] = useState<{ id: string; durak: number; konumsuz: number } | null>(null);
  const sirali = geziSirasi(geziler);
  const ornekDurak = ornekPlan ? planDurakSayisi(ornekPlan.gunler) : 0;

  const yap = async (anahtar: YolAnahtari) => {
    if (!sehirId || kilit.current) return;
    kilit.current = true;
    setMesgul(anahtar);
    setHata(null);
    setEksik(null);
    try {
      const yazar = kullaniciEtiketi(session?.user.user_metadata?.full_name as string | undefined, session?.user.email).ad.split(' ')[0] || null;
      if (anahtar === 'bos') {
        const id = await geziOlustur(sehirId, yazar);
        await qc.invalidateQueries({ queryKey: GEZI_LISTESI });
        router.push(editorYolu(id));
      } else if (ornekPlan) {
        const sonuc = await ornekPlandanGezi({ sehirId, yazar, baslik: ty('ilCalisma.geziler.ornekBaslik', { il: ilAdi }), plan: ornekPlan });
        const { id } = sonuc;
        if (!id) setHata('durakYok');
        else {
          await qc.invalidateQueries({ queryKey: GEZI_LISTESI });
          if (sonuc.konumsuz) setEksik({ ...sonuc, id });
          else router.push(editorYolu(id));
        }
      }
    } catch (e) {
      setHata(e instanceof OrnekGeziHatasi && e.taslakKalmisOlabilir ? 'taslakKalmis' : 'genel');
      void qc.invalidateQueries({ queryKey: GEZI_LISTESI });
    } finally {
      kilit.current = false;
      setMesgul(null);
    }
  };

  const yollar: YolAnahtari[] = ornekDurak ? ['bos', 'ornek'] : ['bos'];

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
                key={y}
                testID={`il-gezi-yol-${y}`}
                accessibilityRole="button"
                accessibilityState={{ disabled: !!mesgul, busy: mesgul === y }}
                disabled={!!mesgul}
                onPress={() => void yap(y)}
                style={({ pressed }) => [s.yol, pressed || mesgul === y ? s.yolSecili : s.yolDuz]}>
                <View style={s.yolUst}>
                  <Text style={s.yolBaslik}>{ty(`ilCalisma.geziler.yol.${y}.baslik`)}</Text>
                  {mesgul === y ? <ActivityIndicator size="small" color={yCalisma.metin} /> : null}
                </View>
                <Text style={s.yolAciklama}>{ty(`ilCalisma.geziler.yol.${y}.aciklama`)}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {hata ? (
          <Text style={s.hata} accessibilityRole="alert">
            {ty(hata === 'taslakKalmis' ? 'ilCalisma.geziler.ornekTaslakKalmis' : hata === 'durakYok' ? 'ilCalisma.geziler.ornekDurakYok' : 'ilCalisma.geziler.olusturulamadi')}
          </Text>
        ) : null}
        {eksik ? (
          <View style={s.eksik} accessibilityRole="alert" testID="il-gezi-eksik">
            <Text style={s.eksikMetin}>{ty('ilCalisma.geziler.ornekEksik', { durak: eksik.durak, konumsuz: eksik.konumsuz })}</Text>
            <IlDugme
              baslik={ty('ilCalisma.geziler.duzenle')}
              erisimEtiketi={ty('ilCalisma.geziler.duzenleErisim', { baslik: ty('ilCalisma.geziler.ornekBaslik', { il: ilAdi }) })}
              onPress={() => router.push(editorYolu(eksik.id))}
            />
          </View>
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
  yolDuz: { borderWidth: 1, borderColor: yCalisma.cizgi, backgroundColor: '#FFFFFF' },
  yolSecili: { borderWidth: 2, borderColor: yCalisma.vurgu, backgroundColor: yCalisma.seciliSatir },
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
  eksik: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  eksikMetin: { flex: 1, fontFamily: yazi.normal, fontSize: 13, lineHeight: 18, color: yCalisma.ikincil },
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
