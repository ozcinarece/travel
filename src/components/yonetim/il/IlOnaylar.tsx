import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Foto } from '@/components/ui/Foto';
import { MetinKutusu } from '@/components/yonetim/Form';
import type { IlYeri, YerDurumu } from '@/features/yonetim/ilCalisma';
import {
  DUZENLENIR,
  FOTO_SATIR_ADAY,
  ONAY_GRUPLARI,
  YENI_YER_ILK,
  duzenlemeDegeri,
  duzenlemeMetni,
  tanitimMetni,
  topluOnayAdaylari,
  type FotoBekleyen,
  type IlgiAlani,
  type OnayGrubu,
  type OnaySayilari,
  type TanitimAlani,
  type TanitimSatiri,
} from '@/features/yonetim/ilOnaylar';
import { kaynakEtiketi, type KapakOnerisi } from '@/features/yonetim/kapakOneri';
import { ty } from '@/features/yonetim/metin';
import { yerFotoAdaylariniReddet, yerFotoOnayla } from '@/features/yonetim/yerFotoSorgulari';
import { yazi } from '@/theme';

import { yRenk } from '../tema';
import { IlDugme, KATEGORI_RENGI, Rozet, SuzgecCipi, yCalisma } from './IlCalismaOrtak';

type Props = {
  yayinda: boolean;
  yerler: IlYeri[];
  yeni: IlYeri[];
  foto: FotoBekleyen[];
  adresler: Record<string, string>;
  tanitim: TanitimSatiri[];
  ilgi: IlgiAlani[];
  sayilar: OnaySayilari;
  onDurum: (id: string, d: YerDurumu) => Promise<void>;
  onFotoDegisti: () => Promise<unknown>;
  onTanitim: (alan: TanitimAlani, deger: unknown, duzenlendi: boolean) => Promise<void>;
  onIlgi: (id: string, karar: 'onay' | 'ret') => Promise<void>;
};

/**
 * #1574 B2b (kanvas UX önerileri r57 `BO_v54_Onaylar`, not `nBO54`): ilin bekleyen her kararı tek listede. Üstte süzgeç çipleri
 * (Hepsi · Yeni yer · Fotoğraf · Tanıtım · İlgi alanı) ve sağda yayın notu; altında gruplar: 14 köşe, 1 px #E4E7EE; başlık
 * #F6F7FA, 10/16, 13 px 800 .4 aralık + turuncu sayı rozeti; satır 10/16, üst çizgi, 14 px, ad sütunu 190 px kalın. Karar
 * verilen satır listeden düşer (sorgular tazelenir). Fotoğraf onayı #1318'in `yerFotoOnayla` / `yerFotoAdaylariniReddet`'i.
 */
export function IlOnaylar(p: Props) {
  const [grup, setGrup] = useState<OnayGrubu | null>(null);
  const gorunur = (g: OnayGrubu) => (!grup || grup === g) && p.sayilar[g] > 0;
  const hicbiri = !ONAY_GRUPLARI.some(gorunur);

  return (
    <View style={s.govde} testID="il-onaylar">
      <View style={s.cipler}>
        <SuzgecCipi etiket={ty('ilCalisma.hepsi', { n: p.sayilar.hepsi })} secili={!grup} onPress={() => setGrup(null)} />
        {ONAY_GRUPLARI.map((g) => (
          <SuzgecCipi
            key={g}
            etiket={ty('ilCalisma.durumSayi', {
              durum: ty(`ilCalisma.onaylar.cip.${g}`),
              n: p.sayilar[g],
            })}
            secili={grup === g}
            onPress={() => setGrup(grup === g ? null : g)}
          />
        ))}
        <Text style={s.yayinNotu}>{ty(p.yayinda ? 'ilCalisma.onaylar.yayinNotuYayinda' : 'ilCalisma.onaylar.yayinNotuTaslak')}</Text>
      </View>
      {hicbiri ? <Text style={s.bos}>{ty(p.sayilar.hepsi ? 'ilCalisma.onaylar.suzgecBos' : 'ilCalisma.onaylar.bos')}</Text> : null}
      {gorunur('yer') ? <YeniYerler yeni={p.yeni} onDurum={p.onDurum} /> : null}
      {gorunur('foto') ? <Fotograflar foto={p.foto} adresler={p.adresler} sayi={p.sayilar.foto} onFotoDegisti={p.onFotoDegisti} /> : null}
      {gorunur('tanitim') ? <Tanitim tanitim={p.tanitim} yerler={p.yerler} onTanitim={p.onTanitim} /> : null}
      {gorunur('ilgi') ? <IlgiAlanlari ilgi={p.ilgi} onIlgi={p.onIlgi} /> : null}
    </View>
  );
}

function Grup({ baslik, sayi, sag, children, testID }: { baslik: string; sayi: number; sag?: ReactNode; children: ReactNode; testID: string }) {
  return (
    <View style={s.grup} testID={testID}>
      <View style={s.grupBaslik}>
        <Text style={s.grupEtiket} accessibilityRole="header" aria-level={2}>
          {baslik.toLocaleUpperCase('tr-TR')}
        </Text>
        <Rozet metin={String(sayi)} renk="turuncu" />
        <View style={s.sag}>{sag}</View>
      </View>
      {children}
    </View>
  );
}

/** Satırın düğmesine basınca meşgul/hata durumu. Hata satırda kalır; başarıda satır sorgu tazelenince düşer. */
function useKarar() {
  const [mesgul, setMesgul] = useState<string | null>(null);
  const [hata, setHata] = useState(false);
  const calistir = async (anahtar: string, is: () => Promise<unknown>) => {
    if (mesgul) return;
    setMesgul(anahtar);
    setHata(false);
    try {
      await is();
    } catch {
      setHata(true);
    } finally {
      setMesgul(null);
    }
  };
  return { mesgul, hata, calistir };
}

function HataSatiri() {
  return (
    <Text style={s.hata} accessibilityRole="alert">
      {ty('ilCalisma.kaydedilemedi')}
    </Text>
  );
}

// ── Yeni yerler: Öneri · Aday · Ele ──────────────────────────────────────────────────────────────────────────────────────
const YENI_DUGMELER: readonly Exclude<YerDurumu, 'yeni'>[] = ['oneri', 'aday', 'elendi'];

function YeniYerler({ yeni, onDurum }: { yeni: IlYeri[]; onDurum: Props['onDurum'] }) {
  const [hepsi, setHepsi] = useState(false);
  const gorunen = hepsi ? yeni : yeni.slice(0, YENI_YER_ILK);
  const kalan = yeni.length - YENI_YER_ILK;
  return (
    <Grup
      testID="onay-yer"
      baslik={ty('ilCalisma.onaylar.baslik.yer')}
      sayi={yeni.length}
      sag={
        kalan > 0 ? (
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: hepsi }} onPress={() => setHepsi(!hepsi)} hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}>
            <Text style={s.baglanti}>{hepsi ? ty('ilCalisma.onaylar.dahaAz') : ty('ilCalisma.onaylar.dahaFazla', { n: kalan })}</Text>
          </Pressable>
        ) : null
      }>
      {gorunen.map((y) => (
        <YeniYerSatiri key={y.id} yer={y} onDurum={onDurum} />
      ))}
    </Grup>
  );
}

function YeniYerSatiri({ yer, onDurum }: { yer: IlYeri; onDurum: Props['onDurum'] }) {
  const { mesgul, hata, calistir } = useKarar();
  const renk = KATEGORI_RENGI[yer.kategori];
  return (
    <View style={s.satirKap}>
      <View style={s.satir}>
        <Text style={s.ad} numberOfLines={2}>
          {yer.ad}
        </Text>
        <View style={[s.kategori, { backgroundColor: renk.zemin }]}>
          <Text numberOfLines={1} style={[s.kategoriMetin, { color: renk.metin }]}>
            {ty(`ilOneri.kategori.${yer.kategori}`)}
          </Text>
        </View>
        <Text style={s.ilce} numberOfLines={1}>
          {yer.ilce ?? ''}
        </Text>
        <Text style={s.aciklama} numberOfLines={1}>
          {yer.neden ?? ''}
        </Text>
        <View style={s.dugmeler}>
          {YENI_DUGMELER.map((d) => (
            <IlDugme
              key={d}
              vurgu={d === 'oneri'}
              baslik={ty(`ilCalisma.onaylar.durumDugme.${d}`)}
              erisimEtiketi={ty('ilCalisma.panel.durumErisim', {
                ad: yer.ad,
                durum: ty(`ilCalisma.durum.${d}`),
              })}
              yukleniyor={mesgul === d}
              devreDisi={!!mesgul && mesgul !== d}
              onPress={() => void calistir(d, () => onDurum(yer.id, d))}
            />
          ))}
        </View>
      </View>
      {hata ? <HataSatiri /> : null}
    </View>
  );
}

// ── Fotoğraflar: aday seç → Onayla · Reddet; "Her yerde ilk adayı onayla" ─────────────────────────────────────────────────
function Fotograflar({
  foto,
  adresler,
  sayi,
  onFotoDegisti,
}: {
  foto: FotoBekleyen[];
  adresler: Record<string, string>;
  sayi: number;
  onFotoDegisti: () => Promise<unknown>;
}) {
  // Önizlemesi yüklenen aday (dosya yoluyla; imzalı adres her tazelemede değişir) → görüldü. Onay yalnız görülen adayda açık
  // (#882 kuralı); toplu onay da buna bakar.
  const [yuklenen, setYuklenen] = useState<Record<string, 'tamam' | 'hata'>>({});
  const [topluMesgul, setTopluMesgul] = useState(false);
  const [topluHata, setTopluHata] = useState<string | null>(null);
  // Satırda süren karar: toplu düğme o sırada kapalı (aynı yer iki kez onaylanmasın).
  const [satirMesgul, setSatirMesgul] = useState<Record<string, boolean>>({});
  const satirSuruyor = Object.values(satirMesgul).some(Boolean);
  const gorundu = (a: KapakOnerisi) => !!adresler[a.yol] && yuklenen[a.yol] === 'tamam';

  const toplu = async () => {
    const liste = topluOnayAdaylari(foto, gorundu);
    setTopluHata(null);
    if (!liste.length) {
      setTopluHata(ty('ilCalisma.onaylar.topluOnayYok'));
      return;
    }
    if (!window.confirm(ty('ilCalisma.onaylar.topluOnaySoru', { n: liste.length }))) return;
    setTopluMesgul(true);
    let hatali = 0;
    try {
      // Sırayla: her onay bir kopya + bir RPC; aynı anda onlarca istek atılmaz.
      for (const { yer, aday } of liste) {
        try {
          await yerFotoOnayla(
            aday,
            yer.oneri_id,
            yer.adaylar.map((a) => a.yol),
          );
        } catch {
          hatali += 1;
        }
      }
      await onFotoDegisti().catch(() => {});
    } finally {
      setTopluMesgul(false);
    }
    if (hatali) setTopluHata(ty('ilCalisma.onaylar.topluOnayHata', { n: hatali }));
  };

  return (
    <Grup
      testID="onay-foto"
      baslik={ty('ilCalisma.onaylar.baslik.foto', { n: foto.length })}
      sayi={sayi}
      sag={<IlDugme baslik={ty('ilCalisma.onaylar.topluOnay')} yukleniyor={topluMesgul} devreDisi={satirSuruyor} onPress={() => void toplu()} />}>
      {topluHata ? (
        <Text style={[s.hata, s.grupHata]} accessibilityRole="alert">
          {topluHata}
        </Text>
      ) : null}
      {foto.map((b) => (
        <FotoSatiri
          key={`${b.oneri_id}:${b.adaylar.map((a) => a.id).join()}`}
          yer={b}
          adresler={adresler}
          gorundu={gorundu}
          kapali={topluMesgul}
          onYuklendi={(yol, d) => setYuklenen((y) => ({ ...y, [yol]: d }))}
          onMesgul={(m) => setSatirMesgul((x) => ({ ...x, [b.oneri_id]: m }))}
          onFotoDegisti={onFotoDegisti}
        />
      ))}
    </Grup>
  );
}

function FotoSatiri({
  yer,
  adresler,
  gorundu,
  kapali,
  onYuklendi,
  onMesgul,
  onFotoDegisti,
}: {
  yer: FotoBekleyen;
  adresler: Record<string, string>;
  gorundu: (a: KapakOnerisi) => boolean;
  kapali: boolean;
  onYuklendi: (yol: string, d: 'tamam' | 'hata') => void;
  onMesgul: (mesgul: boolean) => void;
  onFotoDegisti: () => Promise<unknown>;
}) {
  const adaylar = yer.adaylar.slice(0, FOTO_SATIR_ADAY);
  const [seciliId, setSeciliId] = useState(adaylar[0]?.id ?? null);
  const { mesgul, hata, calistir } = useKarar();
  useEffect(() => {
    onMesgul(!!mesgul);
    return () => onMesgul(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnız meşguliyet değişince bildirilir
  }, [mesgul]);
  const secili = adaylar.find((a) => a.id === seciliId) ?? null;
  const yollar = yer.adaylar.map((a) => a.yol);
  return (
    <View style={s.satirKap}>
      <View style={s.satir}>
        <Text style={s.ad} numberOfLines={2}>
          {yer.ad}
        </Text>
        <View style={s.kucukler}>
          {adaylar.map((a) => {
            const uri = adresler[a.yol];
            const sec = a.id === seciliId;
            const yazar = a.yazar?.trim() || ty('ilCalisma.panel.anonim');
            return (
              <Pressable
                key={a.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: sec }}
                accessibilityLabel={ty('ilCalisma.panel.adayErisim', {
                  ad: yer.ad,
                  lisans: a.lisans,
                  yazar,
                })}
                onPress={() => setSeciliId(a.id)}
                style={s.kucuk}>
                {uri ? (
                  <Foto
                    source={{ uri }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    accessible={false}
                    testID={`onay-foto-${a.id}`}
                    onLoad={() => onYuklendi(a.yol, 'tamam')}
                    onError={() => onYuklendi(a.yol, 'hata')}
                  />
                ) : null}
                {sec ? <View style={s.seciliCerceve} pointerEvents="none" /> : null}
              </Pressable>
            );
          })}
        </View>
        {secili ? (
          <Text style={s.lisans} numberOfLines={1}>
            {`${secili.lisans} · ${ty(`ilCalisma.kaynak.${kaynakEtiketi(secili)}`)}`}
          </Text>
        ) : null}
        <View style={[s.dugmeler, s.sagaYasla]}>
          <IlDugme
            vurgu
            baslik={ty('ilCalisma.onaylar.onayla')}
            erisimEtiketi={ty('ilCalisma.onaylar.fotoOnaylaErisim', {
              ad: yer.ad,
            })}
            yukleniyor={mesgul === 'onay'}
            devreDisi={kapali || !!mesgul || !secili || !gorundu(secili)}
            onPress={() =>
              secili &&
              void calistir('onay', async () => {
                await yerFotoOnayla(secili, yer.oneri_id, yollar);
                await onFotoDegisti();
              })
            }
          />
          <IlDugme
            baslik={ty('ilCalisma.onaylar.reddet')}
            erisimEtiketi={ty('yerFoto.hepsiniReddetErisim', { ad: yer.ad })}
            yukleniyor={mesgul === 'ret'}
            devreDisi={kapali || !!mesgul}
            onPress={() => {
              const soru =
                yer.adaylar.length === 1
                  ? ty('yerFoto.reddetOnayTek', { ad: yer.ad })
                  : ty('yerFoto.reddetOnay', {
                      n: yer.adaylar.length,
                      ad: yer.ad,
                    });
              if (!window.confirm(soru)) return;
              void calistir('ret', async () => {
                await yerFotoAdaylariniReddet(yer.oneri_id, yollar);
                await onFotoDegisti();
              });
            }}
          />
        </View>
      </View>
      {hata ? (
        <Text style={s.hata} accessibilityRole="alert">
          {ty('kapakOneri.islemHata')}
        </Text>
      ) : null}
    </View>
  );
}

// ── Tanıtım: Onayla · Düzenle ────────────────────────────────────────────────────────────────────────────────────────────
function Tanitim({ tanitim, yerler, onTanitim }: { tanitim: TanitimSatiri[]; yerler: IlYeri[]; onTanitim: Props['onTanitim'] }) {
  const yerAdi = (id: string) => yerler.find((y) => y.id === id)?.ad ?? null;
  return (
    <Grup testID="onay-tanitim" baslik={ty('ilCalisma.onaylar.baslik.tanitim')} sayi={tanitim.length}>
      {tanitim.map((t) => (
        <TanitimSatir key={t.alan} satir={t} yerAdi={yerAdi} onTanitim={onTanitim} />
      ))}
    </Grup>
  );
}

function TanitimSatir({ satir, yerAdi, onTanitim }: { satir: TanitimSatiri; yerAdi: (id: string) => string | null; onTanitim: Props['onTanitim'] }) {
  const { mesgul, hata, calistir } = useKarar();
  const [duzen, setDuzen] = useState<{ metin: string; gun?: string } | null>(null);
  const etiket = ty(`ilCalisma.onaylar.alan.${satir.alan}`);
  const metin = tanitimMetni(satir.alan, satir.taslak, {
    ay: (i) => ty(`ilCalisma.onaylar.ay.${i}`),
    mevsim: (m) => ty(`ilCalisma.onaylar.mevsim.${m}`),
    yerAdi,
    gun: (n) => ty('ilCalisma.onaylar.gun', { n }),
  });
  const yeni = duzen ? duzenlemeDegeri(satir.alan, duzen.metin, duzen.gun) : satir.taslak;
  const gecersiz = !!duzen && yeni === null;
  return (
    <View style={s.satirKap}>
      <View style={s.satir}>
        <Text style={s.alanEtiket}>{etiket.toLocaleUpperCase('tr-TR')}</Text>
        {duzen ? (
          <View style={s.duzen}>
            {satir.alan === 'ideal_sure' ? (
              <MetinKutusu
                value={duzen.gun}
                onChangeText={(g) => setDuzen({ ...duzen, gun: g })}
                keyboardType="number-pad"
                maxLength={2}
                accessibilityLabel={`${etiket}: ${ty('ilCalisma.onaylar.gunEtiket')}`}
                placeholder={ty('ilCalisma.onaylar.gunEtiket')}
                style={s.gunKutusu}
                hatali={gecersiz}
              />
            ) : null}
            <MetinKutusu
              value={duzen.metin}
              onChangeText={(m) => setDuzen({ ...duzen, metin: m })}
              autoFocus
              maxLength={satir.alan === 'tema' ? 280 : satir.alan === 'ideal_sure' ? 120 : 200}
              accessibilityLabel={satir.alan === 'ideal_sure' ? `${etiket}: ${ty('ilCalisma.onaylar.notEtiket')}` : etiket}
              placeholder={
                satir.alan === 'tema' ? ty('ilCalisma.onaylar.temaYerTutucu') : satir.alan === 'ideal_sure' ? ty('ilCalisma.onaylar.notEtiket') : undefined
              }
              style={s.duzenKutusu}
              hatali={gecersiz}
            />
          </View>
        ) : (
          <Text style={s.deger}>{metin}</Text>
        )}
        <View style={s.dugmeler}>
          <IlDugme
            vurgu
            baslik={ty('ilCalisma.onaylar.onayla')}
            erisimEtiketi={ty('ilCalisma.onaylar.tanitimOnaylaErisim', {
              alan: etiket,
            })}
            yukleniyor={!!mesgul}
            devreDisi={gecersiz}
            onPress={() => void calistir('onay', () => onTanitim(satir.alan, yeni, !!duzen))}
          />
          {duzen ? (
            <IlDugme
              baslik={ty('ilCalisma.onaylar.vazgec')}
              erisimEtiketi={ty('ilCalisma.onaylar.vazgecErisim', { alan: etiket })}
              devreDisi={!!mesgul}
              onPress={() => setDuzen(null)}
            />
          ) : DUZENLENIR.includes(satir.alan) ? (
            <IlDugme
              baslik={ty('ilCalisma.onaylar.duzenle')}
              erisimEtiketi={ty('ilCalisma.onaylar.tanitimDuzenleErisim', {
                alan: etiket,
              })}
              devreDisi={!!mesgul}
              onPress={() => setDuzen(duzenlemeMetni(satir.alan, satir.taslak))}
            />
          ) : null}
        </View>
      </View>
      {gecersiz ? <Text style={s.hata}>{ty('ilCalisma.onaylar.gecersiz')}</Text> : null}
      {hata ? <HataSatiri /> : null}
    </View>
  );
}

// ── İlgi alanları: Onayla · Reddet ───────────────────────────────────────────────────────────────────────────────────────
function IlgiAlanlari({ ilgi, onIlgi }: { ilgi: IlgiAlani[]; onIlgi: Props['onIlgi'] }) {
  return (
    <Grup testID="onay-ilgi" baslik={ty('ilCalisma.onaylar.baslik.ilgi')} sayi={ilgi.length}>
      {ilgi.map((a) => (
        <IlgiSatiri key={a.id} alan={a} onIlgi={onIlgi} />
      ))}
    </Grup>
  );
}

function IlgiSatiri({ alan, onIlgi }: { alan: IlgiAlani; onIlgi: Props['onIlgi'] }) {
  const { mesgul, hata, calistir } = useKarar();
  return (
    <View style={s.satirKap}>
      <View style={s.satir}>
        <Text style={s.ad} numberOfLines={2}>
          {alan.ad}
        </Text>
        <Text style={s.aciklama} numberOfLines={1}>
          {alan.aciklama ?? ''}
        </Text>
        <Text style={s.ilce}>{ty('ilCalisma.onaylar.yerSayisi', { n: alan.yer_sayisi })}</Text>
        <View style={s.dugmeler}>
          <IlDugme
            vurgu
            baslik={ty('ilCalisma.onaylar.onayla')}
            erisimEtiketi={ty('ilCalisma.onaylar.ilgiOnaylaErisim', {
              ad: alan.ad,
            })}
            yukleniyor={mesgul === 'onay'}
            devreDisi={!!mesgul && mesgul !== 'onay'}
            onPress={() => void calistir('onay', () => onIlgi(alan.id, 'onay'))}
          />
          <IlDugme
            baslik={ty('ilCalisma.onaylar.reddet')}
            erisimEtiketi={ty('ilCalisma.onaylar.ilgiReddetErisim', {
              ad: alan.ad,
            })}
            yukleniyor={mesgul === 'ret'}
            devreDisi={!!mesgul && mesgul !== 'ret'}
            onPress={() => {
              if (!window.confirm(ty('ilCalisma.onaylar.ilgiReddetSoru', { ad: alan.ad }))) return;
              void calistir('ret', () => onIlgi(alan.id, 'ret'));
            }}
          />
        </View>
      </View>
      {hata ? <HataSatiri /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  govde: { gap: 12 },
  cipler: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  yayinNotu: {
    marginLeft: 'auto',
    fontFamily: yazi.normal,
    fontSize: 13,
    color: yCalisma.ikincil,
  },
  bos: { fontFamily: yazi.normal, fontSize: 14, color: yCalisma.ikincil },
  grup: {
    borderWidth: 1,
    borderColor: yCalisma.cizgi,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  grupBaslik: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: yCalisma.baslikZemin,
  },
  grupEtiket: {
    fontFamily: yazi.ekstra,
    fontSize: 13,
    letterSpacing: 0.4,
    color: yCalisma.ikincil,
  },
  grupHata: { paddingHorizontal: 16, paddingVertical: 8 },
  sag: { marginLeft: 'auto' },
  baglanti: { fontFamily: yazi.kalin, fontSize: 13, color: yCalisma.lacivert },
  satirKap: {
    borderTopWidth: 1,
    borderTopColor: yCalisma.cizgi,
    paddingVertical: 10,
    paddingHorizontal: 16,
    gap: 6,
  },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ad: {
    width: 190,
    flexShrink: 0,
    fontFamily: yazi.kalin,
    fontSize: 14,
    color: yCalisma.metin,
  },
  alanEtiket: {
    width: 190,
    flexShrink: 0,
    fontFamily: yazi.ekstra,
    fontSize: 12,
    letterSpacing: 0.4,
    color: yCalisma.ikincil,
  },
  kategori: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    justifyContent: 'center',
  },
  kategoriMetin: { fontFamily: yazi.ekstra, fontSize: 13 },
  ilce: {
    width: 80,
    fontFamily: yazi.normal,
    fontSize: 14,
    color: yCalisma.ikincil,
  },
  aciklama: {
    flex: 1,
    minWidth: 0,
    fontFamily: yazi.normal,
    fontSize: 13,
    color: yCalisma.ikincil,
  },
  deger: {
    flex: 1,
    minWidth: 0,
    fontFamily: yazi.normal,
    fontSize: 14,
    color: yCalisma.metin,
  },
  dugmeler: { flexDirection: 'row', gap: 6 },
  sagaYasla: { marginLeft: 'auto' },
  kucukler: { flexDirection: 'row', gap: 6 },
  kucuk: {
    width: 64,
    height: 46,
    borderRadius: 7,
    overflow: 'hidden',
    backgroundColor: yCalisma.notr,
    flexShrink: 0,
  },
  seciliCerceve: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 7,
    borderWidth: 3,
    borderColor: yCalisma.vurgu,
  },
  lisans: {
    flexShrink: 1,
    fontFamily: yazi.normal,
    fontSize: 12,
    color: yCalisma.ikincil,
  },
  duzen: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 8 },
  duzenKutusu: { flex: 1 },
  gunKutusu: { width: 72 },
  hata: { fontFamily: yazi.kalin, fontSize: 13, color: yRenk.hata },
});
