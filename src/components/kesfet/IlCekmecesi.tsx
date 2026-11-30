// #401 KK6 (Marka kimliği kanvası, `Ekran07cIlOnerileri` C): ilin yayında listesi olan şehirde Yer ekle çekmecesi. Başlık
// "{il}'de gezilecek yerler" (18/800); Turistik · Yemek · Kafe · ★ Rehberden çipleri yerine il listesinin altı çizili kategori
// sekmeleri (sihirbaz ve Şehir rehberiyle aynı bileşen); gövde il listesinin ortak gövdesi (`IlYerListesi`), en altta kapalı
// "Yakındaki diğer yerler · Sonuçlar: Google". Liste yoksa Keşfet'in bugünkü çekmecesi (`OneriCekmecesi`) kalır.
// #758 KK6 (UX önerileri kanvası `YerEkle_v18_Acilis`): başlık "{il}'da öne çıkanlar" (18/800), sağda "Listende N ›" hapı;
// tutamak 40 × 5 #D5DAE5; altında il listesinin kategori sekmeleri; satırlar v18 (`YerEkleSatiri`).
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { SayfaHali } from '@/components/harita/AltSayfa';
import { IlYerListesi } from '@/components/ortak/IlYerListesi';
import { KategoriSekmeleri } from '@/components/ortak/KategoriSekmeleri';
import { Ikon } from '@/components/ui/Ikon';
import { SayfaKaydirmasi, useSayfaKaydirma } from '@/components/ui/sayfaCekme';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import type { IlKategori } from '@/features/yonetim/ilOneri';
import { t } from '@/i18n';
import { bosluk, renk, yazi, yerEkleV18 } from '@/theme';

/** Üst şerit: tutamak, başlık; katlı halde yalnız başlık (dokununca yarım hal), açıkken altında kategori sekmeleri. */
export function IlCekmeceSeridi({
  hal,
  onHal,
  baslik,
  kategoriler,
  sekme,
  onSekme,
  sag,
  ustunde,
}: {
  hal: SayfaHali;
  onHal: (h: SayfaHali) => void;
  baslik: string;
  kategoriler: readonly IlKategori[];
  sekme: IlSekmesi;
  onSekme: (k: IlSekmesi) => void;
  /** #758 KK6: başlığın sağında ("Listende N ›"); aç/kapa düğmesinin DIŞINDA (dokunuşu çekmeceyi açıp kapatmaz). */
  sag?: ReactNode;
  /** #758 KK6: şeridin en üstünde (tam halde gün bağlamı hapı; çekmecenin üstündeki yüzen alan tam halde çizilmez). */
  ustunde?: ReactNode;
}) {
  const katli = hal === 'katli';
  return (
    <View style={s.serit}>
      {ustunde}
      <Pressable accessibilityRole="button" accessibilityLabel={t(katli ? 'kesfet.cekmece.ac' : 'kesfet.cekmece.kapat')} onPress={() => onHal(katli ? 'yari' : 'katli')} hitSlop={8} style={s.tutamakDokunma}>
        <View style={s.tutamak} />
      </Pressable>
      <View style={s.baslikSatir}>
        <Pressable accessibilityRole={katli ? 'button' : 'header'} disabled={!katli} onPress={() => onHal('yari')} style={s.baslikDugme}>
          <Text style={s.baslik} numberOfLines={1}>
            {baslik}
          </Text>
          {katli ? <Ikon ad="yukari" boyut={18} renk={renk.metin} kalinlik={2.2} /> : null}
        </Pressable>
        {sag}
      </View>
      {katli ? null : <KategoriSekmeleri ipucuAnahtari="kesfetIlCekmecesi" kategoriler={kategoriler} secili={sekme} onSec={onSekme} olcu={V18_SEKME} />}
    </View>
  );
}

/** Gövde: il listesi çekmecenin içinde kayar; liste en üstteyken aşağı çekiş çekmeceyi indirir (#164 KK7). */
export function IlCekmeceGovdesi({ yukseklik, ...p }: { yukseklik: number } & Omit<ComponentProps<typeof IlYerListesi>, 'stil' | 'onScroll' | 'cekmece' | 'ust'>) {
  const sayfaKaydirma = useSayfaKaydirma();
  return (
    <SayfaKaydirmasi>
      <IlYerListesi {...p} stil={{ height: yukseklik }} onScroll={sayfaKaydirma} cekmece />
    </SayfaKaydirmasi>
  );
}

/** #758 KK6 (kanvas `YerEkle_v18_Acilis`): sekmeler 14 px, 18 aralık, 2,5 pt alt çizgi. */
const V18_SEKME = { boyut: 14, aralik: 18, cizgi: 2.5 };

const s = StyleSheet.create({
  serit: { paddingBottom: 0 },
  tutamakDokunma: { alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 30 },
  tutamak: { width: 40, height: 5, borderRadius: 3, backgroundColor: yerEkleV18.tutamak },
  baslikSatir: { minHeight: 36, paddingHorizontal: bosluk.kenar, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  baslikDugme: { flex: 1, minWidth: 0, minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 10 },
  baslik: { flex: 1, minWidth: 0, fontFamily: yazi.ekstra, fontSize: 18, color: renk.metin },
});
