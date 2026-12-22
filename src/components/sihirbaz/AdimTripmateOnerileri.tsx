// #1571 KK3–KK5 (UX önerileri kanvası r55 `Kur_v52_KendimOneriler`, not `nKur52`): "Kendim yapacağım" yolunun 3/3 adımı, ilin
// yayında listesi varsa. Hızlı seçim: harita yok (KK3). Başlık ve "TRIPMATE ÖNERİLERİ" rozeti sihirbaz kabuğunda (`AdimKabugu`).
// - Sekmeler (KK4): "Hepsi N" + yalnız ilde en az 1 önerisi olan kategoriler, sayılı, çoktan aza (eşitlikte kanvas sırası). Boş
//   sekme hiç çıkmaz. Seçili sekme 15/800 #0E1430 + 3 pt alt çizgi; diğerleri 15/600 #5B6178; sayı 12 (%70). Satırın altında 1 pt
//   #E4E7EE çizgi.
// - Satır (KK5): iç 10/0, alt çizgi; 56 pt kutu (köşe 12; onaylı kendi fotoğrafımız ya da kategori renginde düz kutu + ikon), ad
//   16/800 (tek satır), alt satır 13 #5B6178 ("Doğa · Tatvan · 45 km"); sağda 38 pt "+ Seç" (2 pt Gece kenar) ya da "✓ Seçildi"
//   (#FFF4EB zemin, #B3500A). Seç / Seçildi listeye ekler / çıkarır; ada dokunma mekan panelini açar (#1605: konumu boş satırda
//   da — konum "Seç" ile aynı yoldan çözülür, #1151 KK2–KK4 · #1360).
// - Alt çubuk (`SecimCubugu`, KK5): "N yer seçtin" 17/800 + "{il} · N gün" 13 #5B6178, sağda 54 pt Mandalina "Planı kur".
// Google: bu ekranda yeni istek türü yok; konumu boş satır "Seç"te ya da adına dokununca bugünkü yoldan (`ilYeriEklemeMekani`,
// ortak hafif önbellek: satır başına en çok 1 `places-light`) çözülür.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Foto } from '@/components/ui/Foto';
import { ilYeriAltSatiri, ilYeriEklemeMekani, ilYeriMekani, kategoriAdi, sekmeyeGore, type IlSekmesi, type IlYeri } from '@/features/icerik/ilOnerileri';
import { useMekanEkle, useMekanSil } from '@/features/mekanlar/sorgular';
import type { OnerilenMekan } from '@/features/sihirbaz/onerilenler';
import { GunlukSinir } from '@/features/yerler/api';
import { V37_GLIFLER } from '@/features/yerler/haritaV37';
import { v40Gorunumu } from '@/features/yerler/haritaV40';
import { SUZGEC_SIRASI, type IlKategori } from '@/features/yonetim/ilOneri';
import { t } from '@/i18n';
import { useOlayDuyurusu, webCanliBolge } from '@/lib/duyuru';
import type { Mekan, Seyahat } from '@/lib/tipler';
import { minDokunma, yazi } from '@/theme';
import { GORUNMEZ } from '@/ui/Iskelet';

/** Kanvas renkleri (`Kur_v52_KendimOneriler`). */
export const TM = {
  metin: '#0E1430',
  ikincil: '#5B6178',
  cizgi: '#E4E7EE',
  lacivert: '#152A6B',
  turuncu: '#FF7A1A',
  rozetZemin: '#FFF4EB',
  rozetMetin: '#B3500A',
  beyaz: '#FFFFFF',
} as const;

export type TmSekmesi = { id: IlSekmesi; baslik: string; sayi: number };

/** KK4: "Hepsi" + dolu kategoriler, çoktan aza (eşitlikte kanvas sırası `SUZGEC_SIRASI`). Boş kategori yok. */
export function tmSekmeleri(yerler: readonly Pick<IlYeri, 'kategori'>[]): TmSekmesi[] {
  const say = new Map<IlKategori, number>();
  for (const y of yerler) say.set(y.kategori, (say.get(y.kategori) ?? 0) + 1);
  const kategoriler = SUZGEC_SIRASI.filter((k) => (say.get(k) ?? 0) > 0).sort((a, b) => say.get(b)! - say.get(a)!);
  return [
    { id: null, baslik: t('sihirbaz.tm.hepsi'), sayi: yerler.length },
    ...kategoriler.map((k) => ({
      id: k,
      baslik: kategoriAdi(k),
      sayi: say.get(k)!,
    })),
  ];
}

type Props = {
  seyahat: Seyahat;
  yerler: IlYeri[];
  havuz: Mekan[];
  onHata: (m: string | null) => void;
  onAc: (m: OnerilenMekan) => void;
  /** Seçilenler (`havuz`) yüklendi mi; yüklenmeden Seç pasif (seçili yer "+ Seç" görünüp iki kez eklenmesin). Verilmezse yüklü. */
  listeHazir?: boolean;
  /** "Planı kur" sürerken seçim değişmez. */
  kilitli?: boolean;
  /** Mekan paneli açık mı. Açılıp kapanması süren konum çözümünü geçersiz kılar (geç dönen sonuç paneli ezmez, kapatılanı açmaz). */
  panelAcik?: boolean;
};

export function AdimTripmateOnerileri({ seyahat, yerler: hepsi, havuz, onHata, onAc, listeHazir = true, kilitli = false, panelAcik = false }: Props) {
  // #846 KK6 · #1546: kimliksiz satır seçilemez, listede ve sayılarda yok (Nereye'deki "İl · N öneri" ile aynı sayı).
  const yerler = useMemo(() => hepsi.filter((y) => !!y.place_id), [hepsi]);
  const [sekme, setSekme] = useState<IlSekmesi>(null);
  const sekmeler = useMemo(() => tmSekmeleri(yerler), [yerler]);
  // Liste değişip seçili kategori boşalırsa "Hepsi"ye dönülür (boş sekme gösterilmez).
  const gecerliSekme = sekmeler.some((x) => x.id === sekme) ? sekme : null;
  const gorunen = useMemo(() => sekmeyeGore(yerler, gecerliSekme), [yerler, gecerliSekme]);
  const havuzIle = useMemo(() => new Map(havuz.map((m) => [m.place_id, m])), [havuz]);
  const ekle = useMekanEkle(seyahat.id);
  const sil = useMekanSil(seyahat.id);
  const [mesgul, setMesgul] = useState<ReadonlySet<string>>(() => new Set());
  // Çift dokunuş kilidi (#1151 deseni): `mesgul` bir sonraki çizime kadar eski kalır, kilit ref'te.
  const kilit = useRef(new Set<string>());
  const acik = useRef(true);
  useEffect(() => {
    acik.current = true;
    return () => {
      acik.current = false;
    };
  }, []);

  const degistir = async (y: IlYeri) => {
    const id = y.place_id;
    if (!id || kilit.current.has(id)) return;
    kilit.current.add(id);
    onHata(null);
    setMesgul((o) => new Set(o).add(id));
    try {
      const kayit = havuzIle.get(id);
      if (kayit) await sil.mutateAsync(kayit.id);
      else {
        const m = await ilYeriEklemeMekani(y);
        if (!m) throw new Error('eklenemez');
        // #909 KK7: il listesinden eklemeler `rehber` kaynağıyla.
        await ekle.mutateAsync({
          place_id: m.place_id,
          primary_type: m.primary_type,
          lat: m.lat,
          lng: m.lng,
          default_minutes: m.dakika,
          kaynak: 'rehber',
        });
      }
    } catch (e) {
      if (acik.current) onHata(e instanceof GunlukSinir ? t('kesfet.v24.satirSinir') : t('sihirbaz.onerilenler.ekleHata'));
    } finally {
      kilit.current.delete(id);
      if (acik.current)
        setMesgul((o) => {
          const n = new Set(o);
          n.delete(id);
          return n;
        });
    }
  };

  // #1605 (#1151 KK2–KK4 · #1360): adına dokunuş mekan panelini açar. Konumlu satır hemen açılır (istek yok); konumu boş satırın
  // konumu "Seç" ile aynı yoldan (`ilYeriEklemeMekani`, ortak önbellek) çözülür, sürerken "Seç"in çarkı ve bir kez "Açılıyor"
  // duyurusu. Aynı satırın çözümü sürerken ikinci dokunuş yok sayılır (ortak kilit). Çözülemezse "Açılamadı. Tekrar dene."
  // Her açma isteği ve panelin açılıp kapanması sırayı artırır: geç çözülen satır bu arada açılan başka paneli ezmez.
  const [acilan, setAcilan] = useState<string | null>(null);
  const panelIstegi = useRef(0);
  useEffect(() => {
    panelIstegi.current += 1;
  }, [panelAcik]);
  const panelAc = async (y: IlYeri) => {
    const hazir = ilYeriMekani(y, null);
    if (hazir) {
      panelIstegi.current += 1;
      return onAc(hazir);
    }
    const id = y.place_id;
    if (!id || kilit.current.has(id)) return;
    const istek = (panelIstegi.current += 1);
    kilit.current.add(id);
    onHata(null);
    setMesgul((o) => new Set(o).add(id));
    setAcilan(id);
    try {
      const m = await ilYeriEklemeMekani(y);
      if (!acik.current) return;
      // Öz-inceleme: geride kalan isteğin sonucu (panel ya da hata) bu arada açılan paneli ezmez.
      if (panelIstegi.current !== istek) return;
      if (m) onAc(m);
      else onHata(t('sihirbaz.onerilenler.acHata'));
    } catch (e) {
      if (acik.current && panelIstegi.current === istek) onHata(e instanceof GunlukSinir ? t('kesfet.v24.satirSinir') : t('sihirbaz.onerilenler.acHata'));
    } finally {
      kilit.current.delete(id);
      if (acik.current) {
        setMesgul((o) => {
          const n = new Set(o);
          n.delete(id);
          return n;
        });
        setAcilan((o) => (o === id ? null : o));
      }
    }
  };
  const duyuru = acilan ? t('kesfet.v24.satirAciliyor') : null;
  useOlayDuyurusu(duyuru, acilan);

  return (
    <View style={s.kap}>
      {/* #1605: web'de "Açılıyor" görünmez canlı bölgeden okunur (native'de `useOlayDuyurusu`). */}
      {Platform.OS === 'web' ? (
        <Text testID="tm-duyuru" style={GORUNMEZ} {...webCanliBolge}>
          {duyuru ?? ''}
        </Text>
      ) : null}
      <View style={s.sekmeSatiri}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.sekmeler} accessibilityRole="tablist">
          {sekmeler.map((x) => {
            const secili = x.id === gecerliSekme;
            return (
              <Pressable
                key={x.id ?? 'hepsi'}
                accessibilityRole="tab"
                accessibilityState={{ selected: secili }}
                accessibilityLabel={`${x.baslik}, ${x.sayi}`}
                onPress={() => setSekme(x.id)}
                hitSlop={{ top: 10, bottom: 4 }}
                style={[s.sekme, secili && s.sekmeSecili]}
                testID={`tm-sekme-${x.id ?? 'hepsi'}`}>
                <Text style={[s.sekmeMetin, secili && s.sekmeMetinSecili]}>
                  {x.baslik} <Text style={s.sekmeSayi}>{x.sayi}</Text>
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <FlatList
        data={gorunen}
        keyExtractor={(y) => y.id}
        contentContainerStyle={s.liste}
        renderItem={({ item }) => {
          const secildi = !!item.place_id && havuzIle.has(item.place_id);
          return (
            <TmSatiri
              yer={item}
              secildi={secildi}
              mesgul={!!item.place_id && mesgul.has(item.place_id)}
              pasif={!listeHazir || kilitli}
              onSec={item.place_id ? () => void degistir(item) : undefined}
              onAc={item.place_id ? () => void panelAc(item) : undefined}
            />
          );
        }}
      />
    </View>
  );
}

function TmSatiri({ yer, secildi, mesgul, pasif, onSec, onAc }: { yer: IlYeri; secildi: boolean; mesgul: boolean; pasif: boolean; onSec?: () => void; onAc?: () => void }) {
  const gorunum = v40Gorunumu(yer.kategori, yer.primary_type);
  const foto = yer.foto_atif ? yer.foto_url?.trim() || null : null;
  const alt = ilYeriAltSatiri(yer);
  return (
    <View style={s.satir} testID={`tm-satir-${yer.id}`}>
      <Pressable
        accessibilityRole={onAc ? 'button' : undefined}
        accessibilityLabel={`${yer.ad}, ${alt}`}
        accessibilityState={onAc ? { busy: mesgul } : undefined}
        disabled={!onAc}
        onPress={onAc}
        style={s.satirSol}
        testID={`tm-ac-${yer.id}`}>
        <View style={[s.kutu, !foto && { backgroundColor: gorunum.renk }]}>
          {foto ? (
            <Foto source={{ uri: foto }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
          ) : (
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={TM.beyaz} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {V37_GLIFLER[gorunum.glif].map((d) => (
                <Path key={d} d={d} />
              ))}
            </Svg>
          )}
        </View>
        <View style={s.metin}>
          <Text style={s.ad} numberOfLines={1}>
            {yer.ad}
          </Text>
          <Text style={s.alt} numberOfLines={1}>
            {alt}
          </Text>
        </View>
      </Pressable>
      {onSec ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={secildi ? t('sihirbaz.tm.secildiEtiket', { ad: yer.ad }) : t('sihirbaz.tm.secEtiket', { ad: yer.ad })}
          accessibilityState={{ checked: secildi, busy: mesgul, disabled: pasif }}
          disabled={pasif}
          onPress={onSec}
          hitSlop={4}
          style={({ pressed }) => [s.dugme, secildi ? s.dugmeSecildi : s.dugmeSec, pressed && { opacity: 0.8 }]}
          testID={`tm-sec-${yer.id}`}>
          {mesgul ? (
            <ActivityIndicator color={secildi ? TM.rozetMetin : TM.lacivert} />
          ) : (
            <>
              <Svg
                width={14}
                height={14}
                viewBox="0 0 24 24"
                fill="none"
                stroke={secildi ? TM.rozetMetin : TM.lacivert}
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden>
                <Path d={secildi ? 'M5 12.5l4.5 4.5L19 7.5' : 'M12 5v14M5 12h14'} />
              </Svg>
              <Text style={[s.dugmeMetin, secildi && s.dugmeMetinSecildi]}>{secildi ? t('sihirbaz.tm.secildi') : t('sihirbaz.tm.sec')}</Text>
            </>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

/** KK5: alt çubuk — "N yer seçtin" + "{il} · N gün" + Mandalina "Planı kur" (seçim yokken pasif). */
export function SecimCubugu({ secilen, il, gun, onPlaniKur, yukleniyor }: { secilen: number; il: string; gun: number; onPlaniKur: () => void; yukleniyor?: boolean }) {
  const pasif = secilen === 0 || !!yukleniyor;
  return (
    <View style={s.cubuk} testID="tm-cubuk">
      <View style={{ flex: 1 }}>
        <Text style={s.cubukBaslik} accessibilityLiveRegion="polite">
          {secilen > 0 ? t('sihirbaz.tm.secilen', { n: secilen }) : t('sihirbaz.tm.secilenYok')}
        </Text>
        <Text style={s.cubukAlt}>{t('sihirbaz.tm.ilGun', { il, gun })}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: pasif, busy: !!yukleniyor }}
        disabled={pasif}
        onPress={onPlaniKur}
        style={({ pressed }) => [s.planiKur, secilen === 0 && s.planiKurPasif, pressed && { opacity: 0.9 }]}
        testID="tm-plani-kur">
        {yukleniyor ? <ActivityIndicator color={TM.metin} /> : <Text style={s.planiKurMetin}>{t('sihirbaz.onerilenler.planiKur')}</Text>}
      </Pressable>
    </View>
  );
}

/** KK3: başlığın üstündeki "TRIPMATE ÖNERİLERİ" rozeti (26 pt, köşe 13, #FFF4EB, 12/800 #B3500A, 12 pt yıldız). */
export function TripmateRozeti() {
  return (
    <View style={s.rozet} testID="tm-rozet" accessible accessibilityLabel={t('sihirbaz.tm.rozetEtiket')}>
      <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={TM.rozetMetin} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <Path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z" />
      </Svg>
      <Text style={s.rozetMetin}>{t('sihirbaz.tm.rozet')}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  kap: { flex: 1 },
  sekmeSatiri: {
    marginTop: 8,
    marginLeft: 20,
    borderBottomWidth: 1,
    borderBottomColor: TM.cizgi,
  },
  sekmeler: { gap: 18, paddingRight: 20 },
  sekme: {
    paddingBottom: 10,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  sekmeSecili: { borderBottomColor: TM.metin },
  sekmeMetin: { fontFamily: yazi.yari, fontSize: 15, color: TM.ikincil },
  sekmeMetinSecili: { fontFamily: yazi.ekstra, color: TM.metin },
  sekmeSayi: { fontSize: 12, opacity: 0.7 },
  liste: { paddingHorizontal: 20, paddingBottom: 16 },
  satir: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: TM.cizgi,
  },
  satirSol: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: minDokunma,
  },
  kutu: {
    width: 56,
    height: 56,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metin: { flex: 1, minWidth: 0 },
  ad: { fontFamily: yazi.ekstra, fontSize: 16, color: TM.metin },
  alt: {
    fontFamily: yazi.normal,
    fontSize: 13,
    color: TM.ikincil,
    marginTop: 2,
  },
  dugme: {
    height: 38,
    minWidth: 84,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  dugmeSec: { paddingHorizontal: 14, borderWidth: 2, borderColor: TM.lacivert },
  dugmeSecildi: { paddingHorizontal: 12, backgroundColor: TM.rozetZemin },
  dugmeMetin: { fontFamily: yazi.ekstra, fontSize: 14, color: TM.lacivert },
  dugmeMetinSecildi: { color: TM.rozetMetin },
  cubuk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 12,
    paddingBottom: 4,
    borderTopWidth: 1,
    borderTopColor: TM.cizgi,
    marginHorizontal: -20,
    paddingHorizontal: 20,
  },
  cubukBaslik: { fontFamily: yazi.ekstra, fontSize: 17, color: TM.metin },
  cubukAlt: { fontFamily: yazi.normal, fontSize: 13, color: TM.ikincil },
  planiKur: {
    height: 54,
    paddingHorizontal: 24,
    borderRadius: 16,
    backgroundColor: TM.turuncu,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planiKurPasif: { opacity: 0.4 },
  // #1575 inceleme 1: Mandalina üstünde koyu yazı (ana düğme bileşeni `Buton` vurgu ile aynı).
  planiKurMetin: { fontFamily: yazi.ekstra, fontSize: 17, color: TM.metin },
  rozet: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    backgroundColor: TM.rozetZemin,
    marginBottom: 6,
  },
  rozetMetin: { fontFamily: yazi.ekstra, fontSize: 12, color: TM.rozetMetin },
});
