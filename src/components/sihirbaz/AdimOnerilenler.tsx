// #98 KK6 → #139 → #835 KK10 (UX önerileri kanvası r38 "Harita v24 · ONAYLI"): il listesi yayında olmayan şehirde sihirbazın
// "Neleri görmek istersin?" adımı da il listesindeki gibi bölünmüş harita–liste (`HaritaListe`, KK8): eldeki Google önerileri
// (çip listeleri, `useOnerilenler`) aynı numaralı satır ve pinle; bölge hapı yalnız "Bu alanda · N"; sekmeler mevcut çipler
// (Görmen gerekenler · Yemek · Kafe · Manzara · Rehberden). Mini harita ve kartlar kalkar; satırda fotoğraf yok (KK9).
// Ada dokunma mekan panelini açar; + / ✓ listeye ekler / çıkarır. Yeni Google isteği yok: çip listeleri bugünkü gibi.
// #920 (Harita v33): düzen tam ekran harita + üç yükseklikli alt sayfa (`HaritaListe`); sekmeler sayfanın başlığında.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { kadraj } from '@/components/harita/cekirdek/kamera';
import type { HaritaPini, HaritaSigdirma } from '@/components/harita/tipler';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { useKonaklamalar } from '@/features/konaklama/sorgular';
import { useOnbellekAdlari } from '@/features/yerler/api';
import { useMekanEkle, useMekanSil, type EklemeKaynagi } from '@/features/mekanlar/sorgular';
import { cipeUyar, CIPLER, useOnerilenler, type OnerilenCipi, type OnerilenMekan } from '@/features/sihirbaz/onerilenler';
import { konumluYer, numaraAta, oneriYerleri, otelPini } from '@/features/yerler/haritaV24';
import { tamdanOnerilen } from '@/features/yerler/haritadanEkle';
import { t } from '@/i18n';
import { kategoriEtiketi } from '@/lib/kategori';
import { haritaMerkezi, konumu, konumVar } from '@/lib/konum';
import type { Mekan, Sehir, Seyahat } from '@/lib/tipler';

type Props = {
  seyahat: Seyahat;
  rehberSehir: Sehir | undefined;
  havuz: Mekan[];
  onHata: (m: string | null) => void;
  /** #121 KK3: ada dokunma → mekan paneli. */
  onAc: (m: OnerilenMekan) => void;
  /** Alt çubuğun payı (liste en altta çubuğun altında kalmasın). */
  altPay?: number;
  /** #920 KK5: sihirbazın geri dinleyicisi önce alt sayfaya sorar (kart kapanır / sayfa kısalır). */
  geriRef?: { current: (() => boolean) | null };
  /** #948 KK1: sihirbaz sekmesi odakta mı (başka sekmenin klavyesi bu sayfayı kısaya indirmesin). */
  ekranOdakta?: boolean;
  /**
   * #848 inceleme: öneriler alınamadı (hata ya da günlük sınır; liste "Öneriler alınamadı. Haritadan devam edebilirsin.") —
   * sihirbaz alt çubuğu o sırada "Haritaya geç"li eski çubuğa döner. Adım kapanınca false.
   */
  onOneriHata?: (hata: boolean) => void;
  /**
   * #964 KK4: `havuz` (mekanlar sorgusu) yüklendi mi — yüklenmeden görülen öneri "ilk görüldüğünde listede değildi" sayılmaz
   * (listedeki yer "Eklendi" diye kalmasın). Verilmezse yüklü.
   */
  listeHazir?: boolean;
};

/** KK10: `useOnerilenler` listedekileri süzmez (sabit boş küme); #964 KK4: listedekileri `HaritaListe` gizler. */
const GIZLENEN_YOK: Set<string> = new Set();

export function AdimOnerilenler({ seyahat, rehberSehir, havuz, onHata, onAc, altPay, onOneriHata, geriRef, ekranOdakta, listeHazir }: Props) {
  const [seciliCip, setCip] = useState<OnerilenCipi>('gormen');
  const merkezVar = !!konumu(seyahat);
  // #883 KK2: merkez yokken Google çipleri (Yemek · Kafe · Manzara) boş kalır, çizilmez. "Görmen gerekenler" rehberli şehirde rehber
  // yerlerini taşır, rehbersiz şehirde merkezsiz boş metni gösterir; rehber merkezi yedek yapılmaz (yeni Google isteği doğurur).
  const cipler = CIPLER.filter((c) => (c === 'rehber' ? !!rehberSehir : c === 'gormen' || merkezVar));
  // Seçili çip artık çizilmiyorsa (merkez sonradan boşaldı) ilk çip.
  const cip: OnerilenCipi = cipler.includes(seciliCip) ? seciliCip : 'gormen';
  const { liste, yukleniyor, hata, tamami = true, merkezsizBos = false } = useOnerilenler(seyahat, rehberSehir, cip, GIZLENEN_YOK, GIZLENEN_YOK);
  // #854 KK1: merkezsiz seyahatte öneri yoksa da çıkış yolu ("Haritaya geç"li eski çubuk) açılır.
  const cikmaz = hata || merkezsizBos;
  useEffect(() => {
    onOneriHata?.(cikmaz);
  }, [cikmaz, onOneriHata]);
  useEffect(() => () => onOneriHata?.(false), [onOneriHata]);
  // KK10 → #850 KK2 (kanvas `YerEkle_v24_BolgeKategori`: sekmede numara değişmez): numara adım boyu ilk görülme sırası (ilk
  // çipte rehber + öne çıkanlar + puan sırası); başka çipe geçince eldeki numaralar korunur, yeni yerler sona eklenir.
  const [numaralar, setNumaralar] = useState<ReadonlyMap<string, number>>(() => new Map());
  const guncelNumaralar = numaraAta(numaralar, liste.filter(konumluYer));
  if (guncelNumaralar !== numaralar) setNumaralar(guncelNumaralar);
  const duzen = useMemo(() => oneriYerleri(liste, kategoriEtiketi, guncelNumaralar), [liste, guncelNumaralar]);
  const listeIle = useMemo(() => new Map(liste.map((m) => [m.place_id, m] as const)), [liste]);
  const havuzIle = useMemo(() => new Map(havuz.map((m) => [m.place_id, m])), [havuz]);
  const merkez = konumu(seyahat);
  const konaklamalar = useKonaklamalar(seyahat.id);
  const otel = konaklamalar.data?.find(konumVar) ?? null;
  const otelKonumu = otel ? { lat: otel.lat, lng: otel.lng } : null;
  const ilkMerkez = haritaMerkezi(otel, merkez, duzen.find((y) => typeof y.lat === 'number'));
  // #848 inceleme: Keşfet'teki kural (#835 KK10) — açılışta harita bir kez önerilerin hepsine sığar; liste görünen alana
  // süzüldüğü için ilk görünümün dışındaki öneriler gizli kalmasın. Sonraki sekme değişimleri haritayı oynatmaz. Etkide (#854
  // KK2'den beri HaritaListe ilk çizimdeki `sigdir`'i de uygular; etki yine de hepsi sonuçlanınca bir kez verir).
  const [sigdirme, setSigdirme] = useState<HaritaSigdirma | undefined>();
  const sigdirildi = useRef(false);
  useEffect(() => {
    // Kısmi listeye sığdırılmaz: "Görmen gerekenler" üç kaynaktan gelir, hepsi sonuçlanınca bir kez.
    if (sigdirildi.current || !tamami || duzen.length === 0) return;
    sigdirildi.current = true;
    const noktalar = duzen.flatMap((y) => (typeof y.lat === 'number' && typeof y.lng === 'number' ? [{ lat: y.lat, lng: y.lng }] : []));
    // Bir kezlik kamera isteği; HaritaListe kurulduktan sonra verilmeli (yukarıdaki not), o yüzden çizimde değil etkide.
    const k = kadraj(noktalar, 40, 16);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (k) setSigdirme(k);
  }, [duzen, tamami]);

  const ekle = useMekanEkle(seyahat.id);
  const sil = useMekanSil(seyahat.id);
  const [mesgul, setMesgul] = useState<string | null>(null);
  // #1056 KK3: bu adımda eklenen yerin adı (yalnız bellekte, PRD §7) — listedeki yerin pininde ad.
  const [adlar, setAdlar] = useState<ReadonlyMap<string, string>>(() => new Map());
  // #909 KK7: eklemede `yer_eklendi` olayı kaynağıyla yazılır (çıkarmada olay yok).
  const degistir = async (m: OnerilenMekan, kaynak?: EklemeKaynagi) => {
    onHata(null);
    setMesgul(m.place_id);
    try {
      const kayit = havuzIle.get(m.place_id);
      if (kayit) await sil.mutateAsync(kayit.id);
      else {
        if (m.ad) setAdlar((o) => new Map(o).set(m.place_id, m.ad));
        await ekle.mutateAsync({ place_id: m.place_id, primary_type: m.primary_type, lat: m.lat, lng: m.lng, default_minutes: m.dakika, kaynak });
      }
    } catch {
      onHata(t('sihirbaz.onerilenler.ekleHata'));
    } finally {
      setMesgul(null);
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
    // #1065 KK5: seçili sekmeye uyanlar (Yemek'te müze tiki yok).
    () =>
      havuz
        .filter((m) => cipeUyar(cip, m.primary_type))
        .map((m) => ({ place_id: m.place_id, ad: adlar.get(m.place_id) ?? onbellekAdlari.get(m.place_id) ?? null, lat: m.lat, lng: m.lng, primary_type: m.primary_type })),
    [havuz, adlar, onbellekAdlari, cip],
  );
  // #883 KK1: merkez yokken boş liste sebebi konumun olmaması; "Bu kategoride öneri bulunamadı" merkez varken (ve konuma bağlı
  // olmayan "Rehberden" çipinde).
  const bos = hata ? t('sihirbaz.onerilenler.hata') : liste.length > 0 ? null : merkezVar || cip === 'rehber' ? t('sihirbaz.onerilenler.bos') : t('sihirbaz.onerilenler.konumYok');

  return (
    <View style={s.kap}>
      <HaritaListe
        ipucuAnahtari="sihirbazOneriler"
        yerler={duzen}
        kategoriler={null}
        sekmeler={{ ogeler: cipler.map((c) => ({ id: c, baslik: t(`sihirbaz.onerilenler.cip.${c}`) })), secili: cip, onSec: (id) => setCip(id as OnerilenCipi) }}
        kategori={null}
        onKategori={() => undefined}
        ilAdi={null}
        yukleniyor={yukleniyor}
        bosMetni={bos}
        otel={otelKonumu}
        merkez={merkez ?? null}
        ilkMerkez={ilkMerkez}
        ilkZoom={11}
        sigdir={sigdirme}
        listede={listede}
        listeHazir={listeHazir}
        ekleDurumu={(id) => ({ mesgul: mesgul === id })}
        onDegistir={(y: HaritaListeYeri) => {
          const m = listeIle.get(y.place_id);
          // #909 KK7: sihirbaz eklemeleri de `yer_eklendi` yazar (öneriler `oneri`, Yer ekle'deki gibi) — haritadan olanlar `harita`.
          if (m) void degistir(m, m.neden === 'rehber' ? 'rehber' : 'oneri');
        }}
        onAc={(y: HaritaListeYeri) => {
          const m = listeIle.get(y.place_id);
          if (m) onAc(m);
        }}
        ekPinler={ekPinler}
        listedekiler={listedekiler}
        tz={seyahat.tz}
        listeAltPay={altPay}
        geriRef={geriRef}
        ekranOdakta={ekranOdakta}
        // #909: haritadaki Google yerine dokunup ekleme / çıkarma (sihirbazda gün yok: "Hangi güne koyalım?" çıkmaz, #903 kapsamı).
        haritadan={{
          onEkle: (y) => void degistir(tamdanOnerilen(y), 'harita'),
          onCikar: (y) => void degistir(tamdanOnerilen(y)),
          onAc: (y) => onAc(tamdanOnerilen(y)),
          mesgul: (id) => mesgul === id,
          onHata: (m) => onHata(m),
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  kap: { flex: 1 },
});
