// #401 KK5 (Marka kimliği kanvası, `Ekran07cIlOnerileri` A–B): ilin yayında listesi varsa sihirbazın 3. adımı. Üstte
// altı çizili kategori sekmeleri (Hepsi + dolu kategoriler), altında 132 px mini harita; liste ve harita seçili sekmeye göre
// birlikte süzülür, sıra her zaman `sira`. Satır v5 sade yer satırı ("Kategori · İlçe · N km" + neden). En altta kapalı
// "Yakındaki diğer yerler": dokununca o sekmenin Google yakın araması çalışır (kapalıyken 0 istek), satırlarda ★ puan kalır;
// alınamazsa hata metni ve "Tekrar dene". Listede olanlar gizlenmez (✓ ile kalır); karta dokunma mekan panelini açar.
// #443 inceleme 1: sekme satırı listenin dışında, başlığın altında sabit; kayan yalnız harita ve liste.
// #401 KK6: liste gövdesi Yer ekle ve Şehir rehberiyle ortak (`IlYerListesi`).
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { IlYerListesi } from '@/components/ortak/IlYerListesi';
import { KategoriSekmeleri } from '@/components/ortak/KategoriSekmeleri';
import { doluKategoriler, sekmeyeGore, type IlSekmesi, type IlYeri } from '@/features/icerik/ilOnerileri';
import { useMekanEkle, useMekanSil } from '@/features/mekanlar/sorgular';
import type { OnerilenMekan } from '@/features/sihirbaz/onerilenler';
import { t } from '@/i18n';
import { haritaMerkezi, konumu, konumVar } from '@/lib/konum';
import type { Mekan, Seyahat } from '@/lib/tipler';

import { SecimHaritasi, type HaritaNoktasi } from './SecimHaritasi';

export { FOTO_PARCASI } from '@/components/ortak/IlYerListesi';

type Props = {
  seyahat: Seyahat;
  yerler: IlYeri[];
  havuz: Mekan[];
  onTut: (placeId: string) => void;
  onHata: (m: string | null) => void;
  onAc: (m: OnerilenMekan) => void;
};

export function AdimIlOnerileri({ seyahat, yerler, havuz, onTut, onHata, onAc }: Props) {
  const [sekme, setSekme] = useState<IlSekmesi>(null);
  const [odakId, setOdakId] = useState<string | null>(null);
  const kategoriler = useMemo(() => doluKategoriler(yerler), [yerler]);
  const gorunen = useMemo(() => sekmeyeGore(yerler, sekme), [yerler, sekme]);
  const havuzIle = useMemo(() => new Map(havuz.map((m) => [m.place_id, m])), [havuz]);
  const merkez = konumu(seyahat);

  const ekle = useMekanEkle(seyahat.id);
  const sil = useMekanSil(seyahat.id);
  const [mesgul, setMesgul] = useState<string | null>(null);
  const degistir = async (m: OnerilenMekan) => {
    onHata(null);
    setMesgul(m.place_id);
    setOdakId(m.place_id);
    try {
      const kayit = havuzIle.get(m.place_id);
      if (kayit) await sil.mutateAsync(kayit.id);
      else {
        await ekle.mutateAsync({ place_id: m.place_id, primary_type: m.primary_type, lat: m.lat, lng: m.lng, default_minutes: m.dakika });
        onTut(m.place_id);
      }
    } catch {
      onHata(t('sihirbaz.onerilenler.ekleHata'));
    } finally {
      setMesgul(null);
    }
  };

  // Harita: seçilenler (havuz) + seçili sekmenin listede olmayan yerleri.
  const secilenler = useMemo<HaritaNoktasi[]>(
    () => havuz.filter(konumVar).map((m) => ({ id: m.place_id, lat: m.lat, lng: m.lng, ad: yerler.find((y) => y.place_id === m.place_id)?.ad ?? '', primary_type: m.primary_type })),
    [havuz, yerler],
  );
  const haritadakiler = useMemo<HaritaNoktasi[]>(
    () => gorunen.flatMap((y) => (y.place_id && konumVar(y) && !havuzIle.has(y.place_id) ? [{ id: y.place_id, lat: y.lat, lng: y.lng, ad: y.ad, primary_type: y.primary_type }] : [])),
    [gorunen, havuzIle],
  );

  const ust = (
    <View style={s.harita}>
      <SecimHaritasi kisa secilenler={secilenler} digerleri={haritadakiler} odakId={odakId && havuzIle.has(odakId) ? odakId : null} merkez={haritaMerkezi(seyahat, secilenler[0], haritadakiler[0])} baslik={seyahat.name ?? seyahat.city_label} />
    </View>
  );

  return (
    <View style={s.kap}>
      <KategoriSekmeleri ipucuAnahtari="sihirbazIlOnerileri" kategoriler={kategoriler} secili={sekme} onSec={setSekme} />
      <IlYerListesi
        yerler={yerler}
        sekme={sekme}
        anahtar={seyahat.id}
        merkez={merkez}
        listede={(id) => havuzIle.has(id)}
        mesgulId={mesgul}
        onDegistir={degistir}
        onAc={(m) => {
          setOdakId(m.place_id);
          onAc(m);
        }}
        ust={ust}
      />
    </View>
  );
}

const s = StyleSheet.create({
  kap: { flex: 1 },
  harita: { marginTop: 12, paddingBottom: 4 },
});
