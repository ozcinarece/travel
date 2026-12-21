import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Foto } from '@/components/ui/Foto';
import { kapakAtfiOku } from '@/features/icerik/kapakAtfi';
import { PANEL_DURUMLARI, type IlYeri, type YerDurumu } from '@/features/yonetim/ilCalisma';
import type { IlOneriAlanlari } from '@/features/yonetim/ilOneriSorgulari';
import { kaynakEtiketi, type KapakOnerisi } from '@/features/yonetim/kapakOneri';
import { ty } from '@/features/yonetim/metin';
import { KopyaSilinemedi, yerFotoAdaylariniReddet, yerFotoKaldir, yerFotoOnayla } from '@/features/yonetim/yerFotoSorgulari';
import { yazi } from '@/theme';

import { yRenk } from '../tema';
import { IlDugme, MetinBaglanti, Rozet, UstEtiket, yCalisma } from './IlCalismaOrtak';
import { IlOneriAyrinti } from './IlOneriTablosu';
import { DURUM_RENGI } from './IlYerTablosu';

/** #1318 hattı GitHub Actions'ta (`icerik.yml`, adım `yer-foto-oneri`). BO'da token yok: düğme yalnız iş akışı sayfasını açar. */
export const YER_FOTO_IS_AKISI = 'https://github.com/ozcinarece/travel/actions/workflows/icerik.yml';

type Props = {
  yer: IlYeri;
  /** Yerin bekleyen adayları (hattın sırasıyla) ve imzalı önizleme adresleri (#1318 sorgusu). */
  adaylar: KapakOnerisi[];
  adresler: Record<string, string>;
  onDurum: (durum: YerDurumu) => Promise<void>;
  onDegis: (alanlar: IlOneriAlanlari) => void;
  onSil: () => void;
  /** Fotoğraf kararından sonra adaylar ve yerler yeniden okunur. */
  onFotoDegisti: () => Promise<unknown>;
  /** #1337: Kaldır'da yer temizlendi ama herkese açık kopya silinemedi; hata panel değişse de görünsün diye sayfada tutulur. */
  onKopyaSilinemedi: (k: { yol: string; ad: string }) => void;
};

/**
 * #1574 B2a (kanvas `BO_v54_Yerler` sağ panel, 392 px): yer adı 18/800 + durum rozeti; FOTOĞRAF ADAYLARI · n (112 × 84, 10 köşe;
 * seçili 3 px #FF7A1A çerçeve + ✓; altında lisans · kaynak ve "Foto: yazar"); Seçileni onayla · Hepsini reddet; ↻ Yeni aday ara;
 * NEDEN GİDİLİR; Tüm ayrıntılar ›; en altta Öneri · Aday bırak · Ele. Onay ve ret mantığı #1318/#1331'in (`yerFotoOnayla`,
 * `yerFotoAdaylariniReddet`, `yerFotoKaldir`); yeniden yazılmadı. Fotoğrafı onaylı yerde aynı kutuda onaylı fotoğraf ve Kaldır.
 */
export function IlYerPaneli({ yer, adaylar, adresler, onDurum, onDegis, onSil, onFotoDegisti, onKopyaSilinemedi }: Props) {
  const [ayrinti, setAyrinti] = useState(false);
  const [durumMesgul, setDurumMesgul] = useState<YerDurumu | null>(null);
  const [durumHata, setDurumHata] = useState(false);
  const durumYaz = async (d: YerDurumu) => {
    if (d === yer.durum || durumMesgul) return;
    setDurumMesgul(d);
    setDurumHata(false);
    try {
      await onDurum(d);
    } catch {
      setDurumHata(true);
    } finally {
      setDurumMesgul(null);
    }
  };
  // Yeni yerde birincil öneri "Öneri"; diğerlerinde bulunulan durum vurgulu.
  const vurgulu: YerDurumu = yer.durum === 'yeni' ? 'oneri' : yer.durum;

  return (
    <View style={s.panel} testID="il-yer-paneli">
      <View style={s.ust}>
        <Text style={s.ad} accessibilityRole="header" aria-level={2} numberOfLines={2}>
          {yer.ad}
        </Text>
        <Rozet metin={ty(`ilCalisma.durum.${yer.durum}`)} renk={DURUM_RENGI[yer.durum]} />
      </View>
      {yer.konum_dogrulanamadi ? <Text style={s.uyari}>{ty('ilCalisma.panel.konumDogrulanamadi')}</Text> : null}

      {yer.foto_url ? (
        <OnayliBolum key={yer.id} yer={yer} onFotoDegisti={onFotoDegisti} onKopyaSilinemedi={onKopyaSilinemedi} />
      ) : (
        <AdayBolumu key={`${yer.id}:${adaylar.map((a) => a.id).join()}`} yer={yer} adaylar={adaylar} adresler={adresler} onFotoDegisti={onFotoDegisti} />
      )}

      <View style={s.ayrintilar}>
        {/* Ayrıntı açıkken NEDEN düzenleyicide; iki kez görünmesin. */}
        {!ayrinti ? (
          <View style={s.alan}>
            <UstEtiket>{ty('ilCalisma.panel.neden')}</UstEtiket>
            <Text style={s.alanMetin}>{yer.neden?.trim() || ty('ilCalisma.panel.bos')}</Text>
          </View>
        ) : null}
        <MetinBaglanti
          baslik={ty(ayrinti ? 'ilCalisma.panel.ayrintiKapat' : 'ilCalisma.panel.ayrintiAc')}
          erisimEtiketi={ty('ilCalisma.panel.ayrintiErisim', { ad: yer.ad })}
          onPress={() => setAyrinti((a) => !a)}
        />
        {ayrinti ? <IlOneriAyrinti key={yer.id} oneri={yer} onDegis={onDegis} onSil={onSil} gomulu /> : null}
      </View>

      {durumHata ? (
        <Text style={s.hata} accessibilityRole="alert">
          {ty('ilCalisma.kaydedilemedi')}
        </Text>
      ) : null}
      <View style={s.dugmeler}>
        {PANEL_DURUMLARI.map((d) => (
          <IlDugme
            key={d}
            baslik={ty(`ilCalisma.panel.durumDugme.${d}`)}
            erisimEtiketi={ty('ilCalisma.panel.durumErisim', { ad: yer.ad, durum: ty(`ilCalisma.durum.${d}`) })}
            vurgu={d === vurgulu}
            secili={d === yer.durum}
            yukleniyor={durumMesgul === d}
            devreDisi={!!durumMesgul && durumMesgul !== d}
            onPress={() => void durumYaz(d)}
          />
        ))}
      </View>
    </View>
  );
}

/** Adaylar: birini seç → Seçileni onayla; Hepsini reddet. Onay yalnız önizlemesi yüklenmiş (görülmüş) adayda açık (#882 kuralı). */
function AdayBolumu({
  yer,
  adaylar,
  adresler,
  onFotoDegisti,
}: {
  yer: IlYeri;
  adaylar: KapakOnerisi[];
  adresler: Record<string, string>;
  onFotoDegisti: () => Promise<unknown>;
}) {
  const [seciliId, setSeciliId] = useState<string | null>(adaylar[0]?.id ?? null);
  const [yuklenen, setYuklenen] = useState<Record<string, 'tamam' | 'hata'>>({});
  const [mesgul, setMesgul] = useState<'onay' | 'ret' | null>(null);
  const [hata, setHata] = useState(false);
  const [akisAcildi, setAkisAcildi] = useState(false);
  const secili = adaylar.find((a) => a.id === seciliId) ?? null;
  const yollar = adaylar.map((a) => a.yol);
  const calistir = async (tur: 'onay' | 'ret', is: () => Promise<void>) => {
    setMesgul(tur);
    setHata(false);
    try {
      await is();
      await onFotoDegisti();
    } catch {
      setHata(true);
    } finally {
      setMesgul(null);
    }
  };
  const seciliGorundu = !!secili && !!adresler[secili.yol] && yuklenen[adresler[secili.yol]] === 'tamam';

  return (
    <View style={s.bolum} testID="il-yer-adaylar">
      <View style={s.etiketSatir}>
        <UstEtiket>{ty('ilCalisma.panel.adaylar', { n: adaylar.length })}</UstEtiket>
        {adaylar.length ? <Text style={s.etiketNot}>{ty('ilCalisma.panel.lisansNotu')}</Text> : null}
      </View>
      {adaylar.length ? (
        <>
          <View style={s.adaylar}>
            {adaylar.map((a) => {
              const uri = adresler[a.yol];
              const sec = a.id === seciliId;
              const yazar = a.yazar?.trim() || ty('ilCalisma.panel.anonim');
              return (
                <Pressable
                  key={a.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: sec }}
                  accessibilityLabel={ty('ilCalisma.panel.adayErisim', { ad: yer.ad, lisans: a.lisans, yazar })}
                  onPress={() => setSeciliId(a.id)}
                  style={s.aday}>
                  <View style={s.adayResim}>
                    {uri ? (
                      <Foto
                        source={{ uri }}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                        accessible={false}
                        testID={`aday-foto-${a.id}`}
                        onLoad={() => setYuklenen((y) => ({ ...y, [uri]: 'tamam' }))}
                        onError={() => setYuklenen((y) => ({ ...y, [uri]: 'hata' }))}
                      />
                    ) : null}
                    {!uri || yuklenen[uri] === 'hata' ? (
                      <View style={s.resimHata}>
                        <Text style={s.resimHataMetin}>{ty('kapakOneri.onizlemeYuklenemedi')}</Text>
                      </View>
                    ) : null}
                    {sec ? (
                      <>
                        <View style={s.seciliCerceve} pointerEvents="none" />
                        <View style={s.tik} pointerEvents="none">
                          <Text style={s.tikMetin}>{ty('ilCalisma.panel.tik')}</Text>
                        </View>
                      </>
                    ) : null}
                  </View>
                  <Text style={s.adayAtif} numberOfLines={3}>
                    <Text style={s.adayLisans}>{a.lisans}</Text>
                    {` · ${ty(`ilCalisma.kaynak.${kaynakEtiketi(a)}`)}\n${ty('kapakAtfi.atif', { yazar })}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {hata ? (
            <Text style={s.hata} accessibilityRole="alert">
              {ty('kapakOneri.islemHata')}
            </Text>
          ) : null}
          <View style={s.dugmeler}>
            <IlDugme
              vurgu
              baslik={ty('ilCalisma.panel.seciliOnayla')}
              erisimEtiketi={ty('yerFoto.onaylaErisim', { ad: yer.ad })}
              yukleniyor={mesgul === 'onay'}
              devreDisi={!!mesgul || !seciliGorundu}
              onPress={() => secili && void calistir('onay', () => yerFotoOnayla(secili, yer.id, yollar))}
            />
            <IlDugme
              baslik={ty('yerFoto.hepsiniReddet')}
              erisimEtiketi={ty('yerFoto.hepsiniReddetErisim', { ad: yer.ad })}
              yukleniyor={mesgul === 'ret'}
              devreDisi={!!mesgul}
              onPress={() => {
                const soru = adaylar.length === 1 ? ty('yerFoto.reddetOnayTek', { ad: yer.ad }) : ty('yerFoto.reddetOnay', { n: adaylar.length, ad: yer.ad });
                if (!window.confirm(soru)) return;
                void calistir('ret', () => yerFotoAdaylariniReddet(yer.id, yollar));
              }}
            />
          </View>
        </>
      ) : (
        <Text style={s.alanMetin}>{ty('ilCalisma.panel.adayYok')}</Text>
      )}
      <MetinBaglanti
        baslik={ty('ilCalisma.panel.yeniAday')}
        erisimEtiketi={ty('ilCalisma.panel.yeniAdayErisim')}
        onPress={() => {
          setAkisAcildi(true);
          void Linking.openURL(YER_FOTO_IS_AKISI);
        }}
      />
      {akisAcildi ? <Text style={s.etiketNot}>{ty('ilCalisma.panel.yeniAdayNot', { il: yer.il_slug, kategori: yer.kategori })}</Text> : null}
    </View>
  );
}

/** Fotoğrafı onaylı yer: onaylı fotoğraf (adaylarla aynı ölçü), atıf ve Kaldır (#1331 KK2; onayı soran burası). */
function OnayliBolum({
  yer,
  onFotoDegisti,
  onKopyaSilinemedi,
}: {
  yer: IlYeri;
  onFotoDegisti: () => Promise<unknown>;
  onKopyaSilinemedi: (k: { yol: string; ad: string }) => void;
}) {
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const atif = kapakAtfiOku(yer.foto_atif);
  return (
    <View style={s.bolum} testID="il-yer-onayli">
      <UstEtiket>{ty('ilCalisma.panel.onayli')}</UstEtiket>
      <View style={s.aday}>
        <View style={s.adayResim}>
          <Foto
            source={{ uri: yer.foto_url! }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            accessibilityLabel={ty('yerFoto.onayliOnizleme', { ad: yer.ad, atif: atif ? ty('kapakAtfi.atif', { yazar: atif.yazar }) : '' })}
          />
        </View>
        {atif ? (
          <Text style={s.adayAtif} numberOfLines={3}>
            {atif.lisans ? <Text style={s.adayLisans}>{atif.lisans}</Text> : null}
            {`${atif.lisans ? '\n' : ''}${ty('kapakAtfi.atif', { yazar: atif.yazar })}`}
          </Text>
        ) : null}
      </View>
      {hata ? (
        <Text style={s.hata} accessibilityRole="alert">
          {hata}
        </Text>
      ) : null}
      <View style={s.dugmeler}>
        <IlDugme
          baslik={ty('yerFoto.kaldir')}
          erisimEtiketi={ty('yerFoto.kaldirErisim', { ad: yer.ad })}
          yukleniyor={mesgul}
          onPress={() => {
            if (!window.confirm(ty('yerFoto.kaldirOnay', { ad: yer.ad }))) return;
            void (async () => {
              setMesgul(true);
              setHata(null);
              try {
                await yerFotoKaldir(yer.id);
              } catch (e) {
                // Yalnız dosya silinemediyse yer fotoğrafsız kaldı, bölüm aday görünümüne döner: hata sayfa düzeyinde
                // "Yeniden dene" ile kalır (#1337). Diğer hatalarda yer değişmedi, hata burada.
                if (e instanceof KopyaSilinemedi || (e as Error | null)?.name === 'KopyaSilinemedi') onKopyaSilinemedi({ yol: (e as KopyaSilinemedi).yol, ad: yer.ad });
                else setHata(ty('kapakOneri.islemHata'));
              } finally {
                await onFotoDegisti();
                setMesgul(false);
              }
            })();
          }}
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  panel: { borderWidth: 1, borderColor: yCalisma.cizgi, borderRadius: 14, padding: 16, gap: 12, backgroundColor: '#FFFFFF' },
  ust: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ad: { flex: 1, fontFamily: yazi.ekstra, fontSize: 18, color: yCalisma.metin },
  uyari: { fontFamily: yazi.kalin, fontSize: 13, color: yCalisma.rozet.turuncu.metin },
  bolum: { gap: 10 },
  etiketSatir: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  etiketNot: { marginLeft: 'auto', fontFamily: yazi.yari, fontSize: 12, color: yCalisma.ikincil },
  adaylar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  aday: { width: 112, gap: 5 },
  adayResim: { width: 112, height: 84, borderRadius: 10, overflow: 'hidden', backgroundColor: yCalisma.notr },
  resimHata: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', padding: 6 },
  resimHataMetin: { fontFamily: yazi.kalin, fontSize: 11, color: yRenk.hata, textAlign: 'center' },
  seciliCerceve: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 10, borderWidth: 3, borderColor: yCalisma.vurgu },
  tik: {
    position: 'absolute',
    right: 6,
    top: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: yCalisma.vurgu,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tikMetin: { fontFamily: yazi.ekstra, fontSize: 12, color: yCalisma.metin },
  adayAtif: { fontFamily: yazi.normal, fontSize: 11, lineHeight: 14.3, color: yCalisma.ikincil },
  adayLisans: { fontFamily: yazi.kalin, color: yCalisma.metin },
  dugmeler: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ayrintilar: { borderTopWidth: 1, borderTopColor: yCalisma.cizgi, paddingTop: 10, gap: 8 },
  alan: { gap: 2 },
  alanMetin: { fontFamily: yazi.normal, fontSize: 14, lineHeight: 19.6, color: yCalisma.metin },
  hata: { fontFamily: yazi.kalin, fontSize: 13, color: yRenk.hata },
});
