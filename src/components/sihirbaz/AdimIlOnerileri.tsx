// #401 KK5 → #835 KK8 (UX önerileri kanvası r38 "Harita v24 · ONAYLI", not `nHarita24`): ilin yayında listesi varsa sihirbazın
// "Neleri görmek istersin?" adımı Yer ekle ile aynı bölünmüş harita–liste düzenidir (`HaritaListe`): bölge hapları → sabit
// 300 pt harita → kategori sekmeleri → liste; aynı pin, satır, bölge ve kategori kuralları. Harita önizlemesi (büyüt) ve
// "Yakındaki diğer yerler" yok; satırda fotoğraf yok (KK9). Ada dokunma mekan panelini açar; + / ✓ listeye ekler / çıkarır.
// #920 (Harita v33): sabit 300 pt harita yerine tam ekran harita + üç yükseklikli alt sayfa (`HaritaListe`); pine dokunma yer kartı.
// #1056: Yer ekle ile aynı kurallar — `haritadan` (Google yerleri, küçük kart, bölge seçiliyken "Yakındaki diğer yerler");
// KK3: listedeki yerler satırda gizli ama haritada turuncu tikli (`listedekiler`), otel en üstte.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { HaritaPini } from '@/components/harita/tipler';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { doluKategoriler, ilYeriEklemeMekani, ilYeriMekani, kategoriAdi, type IlSekmesi, type IlYeri } from '@/features/icerik/ilOnerileri';
import { useKonaklamalar } from '@/features/konaklama/sorgular';
import { GunlukSinir, useOnbellekAdlari } from '@/features/yerler/api';
import { useMekanEkle, useMekanSil, type EklemeKaynagi } from '@/features/mekanlar/sorgular';
import type { OnerilenMekan } from '@/features/sihirbaz/onerilenler';
import { ilListesiYerleri, otelPini } from '@/features/yerler/haritaV24';
import type { IlKategori } from '@/features/yonetim/ilOneri';
import { tamdanOnerilen } from '@/features/yerler/haritadanEkle';
import { t } from '@/i18n';
import { haritaMerkezi, konumu, konumVar } from '@/lib/konum';
import type { Mekan, Seyahat } from '@/lib/tipler';

type Props = {
  seyahat: Seyahat;
  yerler: IlYeri[];
  havuz: Mekan[];
  /** KK2: "Tüm {il} · N" hapındaki il adı. */
  ilAdi: string;
  onHata: (m: string | null) => void;
  onAc: (m: OnerilenMekan) => void;
  /** Alt çubuğun payı (liste en altta çubuğun altında kalmasın). */
  altPay?: number;
  /** #920 KK5: sihirbazın geri dinleyicisi önce alt sayfaya sorar (kart kapanır / sayfa kısalır). */
  geriRef?: { current: (() => boolean) | null };
  /**
   * #964 KK4: `havuz` (mekanlar sorgusu) yüklendi mi — yüklenmeden görülen öneri "ilk görüldüğünde listede değildi" sayılmaz
   * (listedeki yer "Eklendi" diye kalmasın). Verilmezse yüklü.
   */
  listeHazir?: boolean;
  /** #1151: mekan paneli açık mı — açılıp kapanınca geç çözülen konumsuz satır paneli açmaz. Verilmezse izlenmez. */
  panelAcik?: boolean;
};

export function AdimIlOnerileri({ seyahat, yerler, havuz, ilAdi, onHata, onAc, altPay, geriRef, listeHazir, panelAcik }: Props) {
  const [sekme, setSekme] = useState<IlSekmesi>(null);
  const kategoriler = useMemo(() => doluKategoriler(yerler), [yerler]);
  const duzen = useMemo(() => ilListesiYerleri(yerler, (k) => kategoriAdi(k as IlKategori)), [yerler]);
  const ilIle = useMemo(() => new Map(yerler.flatMap((y) => (y.place_id ? [[y.place_id, y] as const] : []))), [yerler]);
  const havuzIle = useMemo(() => new Map(havuz.map((m) => [m.place_id, m])), [havuz]);
  const merkez = konumu(seyahat);
  const konaklamalar = useKonaklamalar(seyahat.id);
  const otel = konaklamalar.data?.find(konumVar) ?? null;
  const otelKonumu = otel ? { lat: otel.lat, lng: otel.lng } : null;
  const ilkMerkez = haritaMerkezi(otel, merkez, duzen.find((y) => typeof y.lat === 'number'));

  const ekle = useMekanEkle(seyahat.id);
  const sil = useMekanSil(seyahat.id);
  // #1144 öz-inceleme: süren her ekleme kendi çarkıyla (A'nın konum isteği sürerken B'ye dokunulunca A'nınki kaybolmaz, A bitince
  // B'ninki silinmez).
  const [mesgul, setMesgul] = useState<ReadonlySet<string>>(() => new Set());
  // #1056 KK3: bu adımda eklenen yerin adı (yalnız bellekte, PRD §7) — listedeki yerin pininde ad.
  const [adlar, setAdlar] = useState<ReadonlyMap<string, string>>(() => new Map());
  // #909 KK7: eklemede `yer_eklendi` olayı kaynağıyla yazılır (çıkarmada olay yok).
  // #1144: `mekan` eklenecek kayıt ya da onu hazırlayan iş (konumu boş il satırı: konum önce alınır). Hazırlık da düğmenin
  // çarkında; kayıt hazırlanamazsa sessiz kalınmaz, eklemedeki hata metni çıkar.
  // #1151 KK4: çift dokunuş kilidi (Yer ekle `cozulenKilit` deseni): `mesgul` bir sonraki çizime kadar eski kalır, kilit ref'te.
  // Hızlı çift dokunuşta tek `insert`; adına dokunuşun konum çözümü de aynı kilitle (satır başına tek iş).
  const kilit = useRef(new Set<string>());
  const acik = useRef(true);
  useEffect(() => {
    acik.current = true;
    return () => {
      acik.current = false;
    };
  }, []);
  const bitir = (placeId: string) => {
    kilit.current.delete(placeId);
    setMesgul((o) => {
      const y = new Set(o);
      y.delete(placeId);
      return y;
    });
  };
  const degistir = async (placeId: string, mekan: OnerilenMekan | (() => Promise<OnerilenMekan | null>), kaynak?: EklemeKaynagi) => {
    if (kilit.current.has(placeId)) return;
    kilit.current.add(placeId);
    onHata(null);
    setMesgul((o) => new Set(o).add(placeId));
    try {
      const kayit = havuzIle.get(placeId);
      if (kayit) await sil.mutateAsync(kayit.id);
      else {
        const m = typeof mekan === 'function' ? await mekan() : mekan;
        if (!m) throw new Error('eklenemez');
        if (m.ad) setAdlar((o) => new Map(o).set(m.place_id, m.ad));
        await ekle.mutateAsync({ place_id: m.place_id, primary_type: m.primary_type, lat: m.lat, lng: m.lng, default_minutes: m.dakika, kaynak });
      }
    } catch (e) {
      // places-light günlük sınırı (429): Keşfet satırındaki mevcut sınır metni; diğer hatalar genel "Eklenemedi".
      onHata(e instanceof GunlukSinir ? t('kesfet.v24.satirSinir') : t('sihirbaz.onerilenler.ekleHata'));
    } finally {
      bitir(placeId);
    }
  };
  // #1151 KK2: adına dokunuş (mekan paneli). Konumlu satır hemen açılır (istek yok); konumu boş satırın konumu "+ Ekle" ile aynı
  // yoldan (`ilYeriEklemeMekani`, ortak önbellek: satır başına en çok 1 istek) çözülür, sürerken satırda "+ Ekle"nin çarkı.
  // Çözülemezse 'Açılamadı' (#1360).
  // Öz-inceleme: her açma isteği (ve panelin açılıp kapanması) sırayı artırır; geç çözülen satır bu arada açılan başka bir
  // paneli ezmez, kapatılan panelin yerine de açılmaz.
  // #1360 KK1 · KK3: düşerse "Eklenemedi" değil "Açılamadı" (sihirbazda satır hatası yok: adımın hata satırı; yeniden dokunuş
  // aynı yoldan, önbellekteki yer için istek yok); çözüm sürerken ekran okuyucuya bir kez "Açılıyor" (`HaritaListe` `duyuru`).
  const [acilan, setAcilan] = useState<string | null>(null);
  const panelIstegi = useRef(0);
  useEffect(() => {
    panelIstegi.current += 1;
  }, [panelAcik]);
  const panelAc = async (y: HaritaListeYeri) => {
    const il = ilIle.get(y.place_id);
    if (!il) return;
    const hazir = ilYeriMekani(il, null);
    if (hazir) {
      panelIstegi.current += 1;
      return onAc(hazir);
    }
    // Aynı satırın çözümü sürerken ikinci dokunuş yok sayılır (sırayı da artırmaz: ilk dokunuşun paneli açılır).
    if (!il.place_id || kilit.current.has(y.place_id)) return;
    const istek = (panelIstegi.current += 1);
    kilit.current.add(y.place_id);
    onHata(null);
    setMesgul((o) => new Set(o).add(y.place_id));
    setAcilan(y.place_id);
    try {
      const m = await ilYeriEklemeMekani(il);
      if (!acik.current) return;
      if (m) {
        if (panelIstegi.current === istek) onAc(m);
      } else onHata(t('sihirbaz.onerilenler.acHata'));
    } catch (e) {
      if (acik.current) onHata(e instanceof GunlukSinir ? t('kesfet.v24.satirSinir') : t('sihirbaz.onerilenler.acHata'));
    } finally {
      bitir(y.place_id);
      if (acik.current) setAcilan((o) => (o === y.place_id ? null : o));
    }
  };
  // Otel ek pin. #964 KK4: listedeki (seçilen) yerler önerilerde (satır) gizli; #1056 KK3: haritada `listedekiler` ile turuncu tikli.
  const ekPinler = useCallback(
    (bicim: 'daire' | 'hap'): HaritaPini[] => (otel && konumVar(otel) ? [otelPini(`otel:${otel.id}`, { lat: otel.lat, lng: otel.lng }, bicim)] : []),
    [otel],
  );
  const listede = useCallback((id: string) => havuzIle.has(id), [havuzIle]);
  // #1056 KK3: listedeki yerler (plandaki duraklar da bunlardan) haritada turuncu tikli pinle — önerilerde gizli olsalar da. Ad bu
  // adımda eklenenden ya da bellekteki yer önbelleğinden (yeni istek yok); hiçbiri yoksa adsız pin.
  // #1065 KK8: ad önbelleğe adım açıkken sonradan girerse (ör. başka ekranın isteği) pin güncellenir; başka yerin adı girince
  // pinler yeniden kurulmaz (`useOnbellekAdlari` aynı nesneyi döner).
  const havuzKimlikleri = useMemo(() => havuz.map((m) => m.place_id), [havuz]);
  const onbellekAdlari = useOnbellekAdlari(havuzKimlikleri);
  const listedekiler = useMemo(
    () => havuz.map((m) => ({ place_id: m.place_id, ad: adlar.get(m.place_id) ?? onbellekAdlari.get(m.place_id) ?? null, lat: m.lat, lng: m.lng, primary_type: m.primary_type })),
    [havuz, adlar, onbellekAdlari],
  );

  return (
    <View style={s.kap}>
      <HaritaListe
        ipucuAnahtari="sihirbazIlOnerileri"
        yerler={duzen}
        kategoriler={kategoriler}
        kategori={sekme}
        onKategori={setSekme}
        ilAdi={ilAdi}
        otel={otelKonumu}
        merkez={merkez ?? null}
        ilkMerkez={ilkMerkez}
        ilkZoom={11}
        listede={listede}
        listeHazir={listeHazir}
        ekleDurumu={(id) => ({ mesgul: mesgul.has(id) })}
        duyuru={acilan ? t('kesfet.v24.satirAciliyor') : null}
        onDegistir={(y) => {
          const il = ilIle.get(y.place_id);
          // #909 KK7: sihirbaz eklemeleri de `yer_eklendi` yazar (il listesi `rehber`, Yer ekle'deki gibi) — haritadan olanlar `harita`.
          // #1144: konumu boş satır da eklenir (konum `ilYeriEklemeMekani` ile); önceden "+ Ekle" sessizce hiçbir şey yapmıyordu.
          if (il) void degistir(y.place_id, () => ilYeriEklemeMekani(il), 'rehber');
        }}
        onAc={(y) => void panelAc(y)}
        ekPinler={ekPinler}
        listedekiler={listedekiler}
        tz={seyahat.tz}
        listeAltPay={altPay}
        geriRef={geriRef}
        // #909: haritadaki Google yerine dokunup ekleme / çıkarma (sihirbazda gün yok: "Hangi güne koyalım?" çıkmaz, #903 kapsamı).
        haritadan={{
          onEkle: (y) => void degistir(y.place_id, tamdanOnerilen(y), 'harita'),
          onCikar: (y) => void degistir(y.place_id, tamdanOnerilen(y)),
          onAc: (y) => {
            panelIstegi.current += 1;
            onAc(tamdanOnerilen(y));
          },
          mesgul: (id) => mesgul.has(id),
          onHata: (m) => onHata(m),
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  kap: { flex: 1 },
});
