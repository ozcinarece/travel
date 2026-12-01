import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Alan, AlanSatiri, MetinKutusu } from '@/components/yonetim/Form';
import { Hap } from '@/components/yonetim/Hap';
import { Aciklama, YonetimSayfasi } from '@/components/yonetim/Kabuk';
import { Kart, KartEtiketi, KayitDurumu } from '@/components/yonetim/Ortak';
import { yRenk } from '@/components/yonetim/tema';
import { ty } from '@/features/yonetim/metin';
import {
  benzinKurusu,
  ciftAlanlari,
  ciftFormu,
  ciftSirasi,
  ogrenmeMetni,
  tarihMetni,
  tlMetni,
  tuketime,
  tuketimMetni,
  YOL_TURLERI,
  type CiftFormu,
  type YolAyarlari,
  type YolCifti,
  type YolCiftIstatistigi,
  type YolTuru,
} from '@/features/yonetim/yolFiyat';
import {
  YOL_AYARLARI,
  YOL_CIFTLERI,
  useYolAyarlari,
  useYolCiftIstatistikleri,
  useYolCiftleri,
  yolAyarlariKaydet,
  yolCiftiEkle,
  yolCiftiKaydet,
  yolCiftiSil,
} from '@/features/yonetim/yolFiyatSorgulari';
import { onayIste } from '@/lib/onay';
import { yerelTarih } from '@/lib/zaman';
import { yazi } from '@/theme';

const IST = 'Europe/Istanbul';
const bugun = () => yerelTarih(new Date(), IST);

type Durum = 'kaydedildi' | 'hata' | null;

// #737 KK16: /yonetim/ayarlar/yol-fiyatlari. Genel ayarlar (benzin ₺/L, varsayılan L/100 km, güncelleme tarihi) ve şehir çifti
// kayıtları (köprü/otoyol otomobil tek yön; tren/otobüs/uçak kişi başı tek yön fiyat aralığı, kapıdan kapıya süre, isteğe bağlı
// alt satır; güncelleme tarihi). Çift yönsüz. Yalnız mevcut BO bileşenleri (Kart, Alan, MetinKutusu, Hap, KayitDurumu).
// #788 KK4: her çiftin başlığının altında tek metin satırı "Kesinleşen N · ortanca gerçek · ortanca sapma ±%" (yalnız toplam;
// N < 3 ise "—"). #801 KK1: sayılar alınamazsa satır kaybolmaz, "Kesinleşen: alınamadı · Yeniden dene" (eski metin; Genel bakış kalıbı);
// fiyat düzenleme etkilenmez. #811 KK3: hata satırı ve "Yeniden dene" sayfanın üstünde tek; kartlarda yalnız "Kesinleşen: —".
// #844 KK3: üst satır bağlamlı: "Çiftlerin kesinleşen sayıları alınamadı".
export default function YolFiyatlariSayfasi() {
  const ayarlar = useYolAyarlari();
  const ciftler = useYolCiftleri();
  const istatistik = useYolCiftIstatistikleri();
  const sirali = useMemo(() => [...(ciftler.data ?? [])].sort(ciftSirasi), [ciftler.data]);

  return (
    <YonetimSayfasi baslik={ty('yol.baslik')}>
      {ayarlar.isError || ciftler.isError ? <Aciklama>{ty('yol.yuklenemedi')}</Aciklama> : null}
      {istatistik.isError && !istatistik.data && sirali.length > 0 ? (
        <View style={s.ogrenmeHata}>
          <Aciklama>{ty('yol.ogrenmeHata')}</Aciklama>
          <Hap kucuk baslik={ty('genel.yeniden')} yukleniyor={istatistik.isFetching} onPress={() => void istatistik.refetch()} />
        </View>
      ) : null}
      {/* K5: key yalnız kimlik — kayıttan sonra yeniden yüklenen veri formu sıfırlamaz, "Kaydedildi" görünür kalır. */}
      {ayarlar.data ? <GenelAyarlar ayarlar={ayarlar.data} /> : null}
      {ciftler.data ? <YeniCift /> : null}
      {sirali.map((c) => (
        <CiftKarti
          key={c.id}
          cift={c}
          istatistik={istatistik.data ? (istatistik.data.get(c.id) ?? null) : undefined}
          istatistikHatasi={istatistik.isError}
        />
      ))}
      {ciftler.data ? <Aciklama>{ty('yol.yardim')}</Aciklama> : null}
      {ciftler.data && istatistik.data ? <Aciklama>{ty('yol.ogrenmeYardim')}</Aciklama> : null}
    </YonetimSayfasi>
  );
}

function GenelAyarlar({ ayarlar }: { ayarlar: YolAyarlari }) {
  const qc = useQueryClient();
  const [benzin, setBenzin] = useState(tlMetni(ayarlar.benzin_kurus));
  const [tuketim, setTuketim] = useState(tuketimMetni(ayarlar.tuketim_l_100km));
  const [durum, setDurum] = useState<Durum>(null);
  const [mesgul, setMesgul] = useState(false);
  const b = benzinKurusu(benzin);
  const t = tuketime(tuketim);

  const kaydet = async () => {
    if (b === undefined || t === undefined) return;
    setMesgul(true);
    try {
      await yolAyarlariKaydet({ benzin_kurus: b, tuketim_l_100km: t, guncellendi: bugun() });
      setDurum('kaydedildi');
    } catch {
      setDurum('hata');
    }
    setMesgul(false);
    await qc.invalidateQueries({ queryKey: YOL_AYARLARI });
  };

  return (
    <Kart style={s.kart}>
      <KartEtiketi>{ty('yol.genel')}</KartEtiketi>
      <AlanSatiri>
        <Alan etiket={ty('yol.benzin')} genislik={200}>
          <MetinKutusu value={benzin} onChangeText={setBenzin} hatali={b === undefined} inputMode="decimal" accessibilityLabel={ty('yol.benzin')} />
        </Alan>
        <Alan etiket={ty('yol.tuketim')} genislik={200}>
          <MetinKutusu value={tuketim} onChangeText={setTuketim} hatali={t === undefined} inputMode="decimal" accessibilityLabel={ty('yol.tuketim')} />
        </Alan>
      </AlanSatiri>
      <View style={s.alt}>
        <Aciklama>{ty('yol.guncellendi', { tarih: tarihMetni(ayarlar.guncellendi) })}</Aciklama>
        <View style={s.eylemler}>
          {durum ? <KayitDurumu metin={ty(`yol.${durum}`)} hata={durum === 'hata'} /> : null}
          <Hap kucuk tur="birincil" baslik={ty('yol.kaydet')} yukleniyor={mesgul} onPress={() => void kaydet()} />
        </View>
      </View>
    </Kart>
  );
}

function YeniCift() {
  const qc = useQueryClient();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [hata, setHata] = useState<string | null>(null);
  const [eklenen, setEklenen] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState(false);
  // Çift dokunma koruması: istek sürerken ikinci çağrı yok sayılır (durum güncellenmeden önce de).
  const suruyor = useRef(false);
  const ekle = async () => {
    if (suruyor.current || !a.trim() || !b.trim()) return;
    suruyor.current = true;
    setMesgul(true);
    setHata(null);
    setEklenen(null);
    try {
      await yolCiftiEkle(a, b);
      setEklenen(ty('yol.eklendi', { cift: `${a.trim()} – ${b.trim()}` }));
      setA('');
      setB('');
    } catch (e) {
      const kod = (e as { code?: string } | null)?.code;
      setHata(ty(kod === '23505' ? 'yol.ciftVar' : kod === '23514' ? 'yol.ayniSehir' : 'yol.kaydedilemedi'));
    }
    await qc.invalidateQueries({ queryKey: YOL_CIFTLERI });
    suruyor.current = false;
    setMesgul(false);
  };
  return (
    <Kart style={s.kart}>
      <KartEtiketi>{ty('yol.ciftler')}</KartEtiketi>
      <AlanSatiri>
        <Alan etiket={ty('yol.sehir1')} genislik={200}>
          <MetinKutusu value={a} onChangeText={setA} maxLength={60} placeholder={ty('yol.sehirYerTutucu')} accessibilityLabel={ty('yol.sehir1')} />
        </Alan>
        <Alan etiket={ty('yol.sehir2')} genislik={200}>
          <MetinKutusu value={b} onChangeText={setB} maxLength={60} onSubmitEditing={() => void ekle()} accessibilityLabel={ty('yol.sehir2')} />
        </Alan>
        <View style={s.ekleDugme}>
          <Hap kucuk tur="birincil" baslik={ty('yol.ciftEkle')} yukleniyor={mesgul} onPress={() => void ekle()} />
        </View>
      </AlanSatiri>
      {hata ? <Text style={s.hata}>{hata}</Text> : null}
      {eklenen && !hata ? <KayitDurumu metin={eklenen} /> : null}
    </Kart>
  );
}

/**
 * `istatistik`: undefined = sayılar yok (yükleniyorsa satır çıkmaz; okunamadıysa `istatistikHatasi` ile "Kesinleşen: —", #811
 * KK3: hata ve "Yeniden dene" sayfanın üstünde tek); null = bu çiftte kesinleşme yok.
 */
function CiftKarti({
  cift,
  istatistik,
  istatistikHatasi,
}: {
  cift: YolCifti;
  istatistik: YolCiftIstatistigi | null | undefined;
  istatistikHatasi: boolean;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState<CiftFormu>(() => ciftFormu(cift));
  const [hatalar, setHatalar] = useState<string[]>([]);
  const [durum, setDurum] = useState<Durum>(null);
  const [mesgul, setMesgul] = useState(false);
  const ad = `${cift.ad_a} – ${cift.ad_b}`;

  const tur = (t: YolTuru, alan: keyof CiftFormu[YolTuru], deger: string) => setForm((f) => ({ ...f, [t]: { ...f[t], [alan]: deger } }));
  const kaydet = async () => {
    const sonuc = ciftAlanlari(form);
    if ('hatalar' in sonuc) {
      setHatalar(sonuc.hatalar);
      return;
    }
    setHatalar([]);
    setMesgul(true);
    try {
      await yolCiftiKaydet(cift.id, { ...sonuc.alanlar, guncellendi: bugun() });
      setDurum('kaydedildi');
    } catch {
      setDurum('hata');
    }
    setMesgul(false);
    await qc.invalidateQueries({ queryKey: YOL_CIFTLERI });
  };
  const sil = async () => {
    if (!(await onayIste(ty('yol.silBaslik', { cift: ad }), ty('yol.silMetin'), ty('yol.sil'), ty('yol.vazgec')))) return;
    try {
      await yolCiftiSil(cift.id);
    } catch {
      setDurum('hata');
    }
    await qc.invalidateQueries({ queryKey: YOL_CIFTLERI });
  };

  return (
    <Kart style={s.kart}>
      <View style={s.ust}>
        <KartEtiketi>{ad}</KartEtiketi>
        <Aciklama>{ty('yol.guncellendi', { tarih: tarihMetni(cift.guncellendi) })}</Aciklama>
      </View>
      {istatistik !== undefined ? (
        <Aciklama>{ogrenmeMetni(istatistik)}</Aciklama>
      ) : istatistikHatasi ? (
        <Aciklama>{ty('yol.ogrenmeYok')}</Aciklama>
      ) : null}
      <AlanSatiri>
        <Alan etiket={ty('yol.kopru')} genislik={200}>
          <MetinKutusu
            value={form.kopru}
            onChangeText={(v) => setForm((f) => ({ ...f, kopru: v }))}
            hatali={hatalar.includes('kopru')}
            inputMode="decimal"
            placeholder={ty('yol.bos')}
            accessibilityLabel={ty('yol.kopru')}
          />
        </Alan>
      </AlanSatiri>
      {YOL_TURLERI.map((t) => (
        <AlanSatiri key={t}>
          <Alan etiket={ty('yol.enAz', { tur: ty(`yol.tur.${t}`) })} genislik={130}>
            <MetinKutusu value={form[t].min} onChangeText={(v) => tur(t, 'min', v)} hatali={hatalar.includes(`${t}.min`)} inputMode="decimal" accessibilityLabel={ty('yol.enAz', { tur: ty(`yol.tur.${t}`) })} />
          </Alan>
          <Alan etiket={ty('yol.enCok')} genislik={110}>
            <MetinKutusu value={form[t].max} onChangeText={(v) => tur(t, 'max', v)} hatali={hatalar.includes(`${t}.max`)} inputMode="decimal" accessibilityLabel={ty('yol.enCokEtiket', { tur: ty(`yol.tur.${t}`) })} />
          </Alan>
          <Alan etiket={ty('yol.sure')} genislik={110}>
            <MetinKutusu value={form[t].dakika} onChangeText={(v) => tur(t, 'dakika', v)} hatali={hatalar.includes(`${t}.dakika`)} inputMode="numeric" accessibilityLabel={ty('yol.sureEtiket', { tur: ty(`yol.tur.${t}`) })} />
          </Alan>
          <Alan etiket={ty('yol.altSatir')}>
            <MetinKutusu value={form[t].alt} onChangeText={(v) => tur(t, 'alt', v)} hatali={hatalar.includes(`${t}.alt`)} maxLength={80} accessibilityLabel={ty('yol.altSatirEtiket', { tur: ty(`yol.tur.${t}`) })} />
          </Alan>
        </AlanSatiri>
      ))}
      {hatalar.length ? <Text style={s.hata}>{ty('yol.hatali')}</Text> : null}
      <View style={s.eylemler}>
        {durum ? <KayitDurumu metin={ty(`yol.${durum}`)} hata={durum === 'hata'} /> : null}
        <Hap kucuk baslik={ty('yol.sil')} onPress={() => void sil()} />
        <Hap kucuk tur="birincil" baslik={ty('yol.kaydet')} yukleniyor={mesgul} onPress={() => void kaydet()} />
      </View>
    </Kart>
  );
}

const s = StyleSheet.create({
  kart: { maxWidth: 820, gap: 14 },
  ust: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  alt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  eylemler: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 10 },
  ekleDugme: { justifyContent: 'flex-end' },
  ogrenmeHata: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  hata: { fontFamily: yazi.kalin, fontSize: 13, color: yRenk.hata },
});
