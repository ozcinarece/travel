// #308 (kanvas UX önerileri › "#308 Seyahat sayfası · v7": `Sayfa_v7_Seyahat_PlanModu`, `_GeziModu`, `_TekBos`): seyahat
// sayfasının v7 parçaları. Ölçüler ve renkler kanvastan birebir. Ekranda tek dolu turuncu düğme (KK5).
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { kadraj } from '@/components/harita/cekirdek/kamera';
import { HaritaCekirdegi } from '@/components/harita/HaritaCekirdegi';
import type { HaritaCizgisi, HaritaPini, Konum } from '@/components/harita/tipler';
import { Ikon } from '@/components/ui/Ikon';
import { t } from '@/i18n';
import { anaV5, durakCekmecesi, konumsuzDurak, renk, seyahatV7, yazi } from '@/theme';
import { gezidekilerEtiketi } from '@/features/davet/gezidekiler';
import { UST_DUGME_BOY, ustDugmeUstu, ustHaritaUstPayi } from '@/features/gezi/ustHarita';

// ---------------------------------------------------------------- KK1 üst harita (260 pt, köşesiz)

export const UST_HARITA_BOY = 260;

export function UstHarita(p: {
  merkez: Konum;
  pinler: HaritaPini[];
  cizgiler: HaritaCizgisi[];
  /** #532 KK1: kadraj noktaları (`ustHaritaVerisi.sigdir`); boşsa `merkez` zoom 13. */
  sigdir: Konum[];
  onHarita: () => void;
  onGeri: () => void;
  /** #454 çekmecesi; hesapsız oturumda yok. */
  onPaylas?: () => void;
  onMenu: () => void;
  /** #1614 KK2: sohbet alt menüden çıktı; sağ üstte simge. `sohbetNoktasi`: okunmamış mesaj var. */
  onSohbet?: () => void;
  sohbetNoktasi?: boolean;
}) {
  const ust = useSafeAreaInsets().top;
  const noktalar = p.sigdir;
  return (
    <View style={s.harita}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('seyahatV7.haritayiAc')} onPress={p.onHarita} style={StyleSheet.absoluteFill}>
        <HaritaCekirdegi statik merkez={p.merkez} zoom={13} katmanlar={[{ ad: 'gun', pinler: p.pinler, cizgiler: p.cizgiler }]} kadraj={kadraj(noktalar, ustHaritaUstPayi(ust), 24)} />
      </Pressable>
      <View style={[s.haritaUst, { paddingTop: ustDugmeUstu(ust) }]} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel={t('seyahatV7.geri')} onPress={p.onGeri} style={s.yuvarlak} hitSlop={2}>
          <Ikon ad="geri" boyut={20} renk={renk.metin} kalinlik={2.4} />
        </Pressable>
        <View style={s.sagDugmeler}>
          {p.onSohbet ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={p.sohbetNoktasi ? t('seyahatV7.sohbetOkunmamis') : t('seyahatV7.sohbet')}
              onPress={p.onSohbet}
              style={s.yuvarlak}
              hitSlop={2}
              testID="gezi-sohbet">
              <Ikon ad="sohbet" boyut={18} renk={renk.metin} kalinlik={2.2} />
              {p.sohbetNoktasi ? <View style={s.sohbetNoktasi} testID="gezi-sohbet-noktasi" /> : null}
            </Pressable>
          ) : null}
          {p.onPaylas ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('seyahatV7.paylas')} onPress={p.onPaylas} style={s.yuvarlak} hitSlop={2}>
              <Ikon ad="paylasV7" boyut={18} renk={renk.metin} kalinlik={2.2} />
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel={t('seyahatV7.menu')} onPress={p.onMenu} style={s.yuvarlak} hitSlop={2}>
            <Ikon ad="dahaV7" boyut={18} renk={renk.metin} kalinlik={2.2} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- KK2 başlık

/** #574 KK7: `kaynak` — arkadaş rotasından kurulan seyahatte alt satırın altında "Ayşe'nin rotasından" (aynı stil). */
export function Baslik({ ad, alt, kaynak }: { ad: string; alt: string; kaynak?: string | null }) {
  return (
    <View style={s.baslikKap}>
      <Text style={s.baslik} numberOfLines={2} accessibilityRole="header">
        {ad}
      </Text>
      <Text style={s.baslikAlt}>{alt}</Text>
      {kaynak ? <Text style={s.baslikAlt}>{kaynak}</Text> : null}
    </View>
  );
}

// ---------------------------------------------------------------- KK3 kişiler

export type KisiYuzu = { id: string; ad: string; foto: string | null; vardi: boolean };

function Yuz({ k, i }: { k: KisiYuzu; i: number }) {
  const zemin = seyahatV7.yuzler[i % seyahatV7.yuzler.length];
  // Gece zeminde beyaz, açık mavide Gece, Mandalinada Lacivert harf (kanvas).
  const harfRengi = i % seyahatV7.yuzler.length === 2 ? renk.zemin : i % seyahatV7.yuzler.length === 1 ? renk.ana : renk.metin;
  return (
    <View style={[s.yuz, { backgroundColor: zemin, marginLeft: i === 0 ? 0 : -8 }]}>
      {k.foto ? <Image source={{ uri: k.foto }} style={s.yuzFoto} /> : <Text style={[s.yuzHarf, { color: harfRengi }]}>{k.ad.trim().charAt(0).toLocaleUpperCase('tr') || '?'}</Text>}
      {k.vardi ? <View style={s.yesilNokta} /> : null}
    </View>
  );
}

export function KisilerSatiri(p: { kisiler: KisiYuzu[]; sag: string; sagYesil: boolean; onCagir: () => void; onYuzler: () => void; /** Bağlantı yokken davet pasif. */ pasif?: boolean }) {
  const cagirDurumu = {
    accessibilityHint: p.pasif ? t('geziSayfasi.cevrimdisi.baglantiYok') : undefined,
    accessibilityState: { disabled: !!p.pasif },
    disabled: p.pasif,
  };
  if (p.kisiler.length <= 1) {
    const ben = p.kisiler[0];
    return (
      <View style={s.kisiler}>
        <View style={s.tekKisi}>
          {ben ? <Yuz k={ben} i={0} /> : null}
          <Text style={s.kisiMetin}>{t('seyahatV7.yalnizSen')}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('seyahatV7.arkadasCagir')} {...cagirDurumu} onPress={p.onCagir} style={[s.cagir, p.pasif && s.pasif]} hitSlop={4}>
          <Ikon ad="artiV7" boyut={16} renk={renk.ana} kalinlik={2.4} />
          <Text style={s.cagirMetin}>{t('seyahatV7.arkadasCagir')}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={s.kisiler}>
      <View style={s.tekKisi}>
        <Pressable accessibilityRole="button" accessibilityLabel={gezidekilerEtiketi(p.kisiler.length)} onPress={p.onYuzler} style={s.yuzler}>
          {p.kisiler.slice(0, 4).map((k, i) => (
            <Yuz key={k.id} k={k} i={i} />
          ))}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('seyahatV7.arkadasCagir')} {...cagirDurumu} onPress={p.onCagir} style={[s.kesikArti, p.pasif && s.pasif]} hitSlop={6}>
          <Ikon ad="artiV7" boyut={16} renk={renk.ana} kalinlik={2.4} />
        </Pressable>
      </View>
      <Text style={[s.kisiMetin, p.sagYesil && s.kisiYesil]} numberOfLines={1}>
        {p.sag}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------- KK4 sohbet ipucu

export function SohbetIpucu({ kim, metin, onPress }: { kim: string | null; metin: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityHint={t('seyahatV7.sohbetiAc')} onPress={onPress} style={s.ipucu}>
      <Ikon ad="sohbetV7" boyut={18} renk={renk.ana} kalinlik={2} />
      <Text style={s.ipucuMetin} numberOfLines={2}>
        {kim ? <Text style={s.kalin}>{kim} </Text> : null}
        {metin}
      </Text>
      <Ikon ad="ileri" boyut={18} renk={anaV5.ok} kalinlik={2.4} />
    </Pressable>
  );
}

// ---------------------------------------------------------------- KK5 gövde

/** Bölüm başlığı + sağda bağlantı ("Günler · Planı aç ›", "Bugünün planı", "Bugün boş · Rehber ›"). */
export function BolumBasligi({ baslik, baglanti, onBaglanti }: { baslik: string; baglanti?: string; onBaglanti?: () => void }) {
  return (
    <View style={s.bolumBaslik}>
      <Text style={s.bolumMetin} accessibilityRole="header">
        {baslik}
      </Text>
      {baglanti && onBaglanti ? (
        <Pressable accessibilityRole="link" accessibilityLabel={okuyucuMetni(baglanti)} onPress={onBaglanti} hitSlop={12}>
          <Text style={s.baglanti}>{baglanti}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Ekran okuyucu "›" işaretini okumasın (#522 inceleme 8). */
function okuyucuMetni(metin: string): string {
  return metin.replace(/\s*›\s*$/, '');
}

/** Plan modunda "Günler" en çok bu kadar satır (#522 inceleme 2); fazlası "Planı aç ›". */
export const GUN_SINIRI = 3;

/** #580 değişiklik 3: "Gezdim" ✓ çizgisi (kanvas `Dalga1_DurakCekmecesi`). */
export const TIK_KALINLIK = 2.8;

/** Tek dolu turuncu düğme (52 pt). #580: durak çekmecesindeki "Gezdim" de bu düğme (✓, kanvasta çizgi 2,8). */
export function TuruncuDugme({ metin, ikon, onPress, pasif, mesgul, etiket }: { metin: string; ikon?: 'yolTarifiV7' | 'tik'; onPress: () => void; pasif?: boolean; mesgul?: boolean; /** Ekran okuyucu etiketi (verilmezse `metin`; #667 "+ Durak ekle" → "Durak ekle"). */ etiket?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiket ?? metin}
      accessibilityHint={pasif ? t('geziSayfasi.cevrimdisi.baglantiYok') : undefined}
      accessibilityState={{ disabled: !!pasif, busy: !!mesgul }}
      disabled={pasif || mesgul}
      onPress={onPress}
      style={[s.turuncu, pasif && s.pasif]}>
      {ikon ? <Ikon ad={ikon} boyut={18} renk={renk.metin} kalinlik={ikon === 'tik' ? TIK_KALINLIK : 2.4} /> : null}
      <Text style={s.turuncuMetin}>{metin}</Text>
    </Pressable>
  );
}

export function SiradakiAdimV7(p: { baslik: string; dugme: string; onPress: () => void; pasif?: boolean; mesgul?: boolean }) {
  return (
    <View style={s.odak}>
      <Text style={s.odakEtiket}>{t('seyahatV7.siradakiAdim')}</Text>
      <Text style={[s.odakBaslik, s.odakBaslikBosluk]} numberOfLines={2}>
        {p.baslik}
      </Text>
      <TuruncuDugme metin={p.dugme} onPress={p.onPress} pasif={p.pasif} mesgul={p.mesgul} />
    </View>
  );
}

export function SimdiV7(p: {
  etiket: string;
  ad: string;
  alt: string | null;
  onYolTarifi: () => void;
  /** #579 KK4: Yol tarifi'nin hemen altında "Bugüne yer ekle". */
  onBugunEkle?: () => void;
  /** #580 KK4: gecikme bandı (Şimdi bloğunun hemen üstünde). */
  gecikme?: { metin: string; onKaydir: () => void; pasif?: boolean } | null;
  /**
   * #329 KK4 (kanvas 24b-B): sıradaki durağın konumu yok — alt satır "Konum güncellenemedi · kalan yol hesaplanmıyor", sarı
   * ipucu ve iki düğme (Yol tarifi, Buradayım). `yolTarifiPasif`: ad yüklenmedi (yol tarifi adla açılır).
   */
  konumsuz?: { onBuradayim: () => void; buradayimMesgul?: boolean; buradayimPasif?: boolean; yolTarifiPasif: boolean } | null;
}) {
  return (
    <View style={s.odak}>
      {p.gecikme ? <GecikmeBandi metin={p.gecikme.metin} onKaydir={p.gecikme.onKaydir} pasif={p.gecikme.pasif} /> : null}
      <Text style={s.odakEtiket}>{p.etiket}</Text>
      <Text style={s.odakBaslik} numberOfLines={2}>
        {p.ad}
      </Text>
      {p.konumsuz ? (
        <KonumsuzSimdi ad={p.ad} onYolTarifi={p.onYolTarifi} {...p.konumsuz} />
      ) : (
        <>
          {p.alt ? <Text style={s.odakAlt}>{p.alt}</Text> : <View style={s.odakBaslikBosluk} />}
          <TuruncuDugme metin={t('seyahatV7.yolTarifi')} ikon="yolTarifiV7" onPress={p.onYolTarifi} />
        </>
      )}
      {p.onBugunEkle ? <ArtiSatiri metin={t('seyahatV7.bugunYerEkleSatiri')} onPress={p.onBugunEkle} /> : null}
    </View>
  );
}

/** #329 KK4: "Vardığında {dugme}'a bas." — düğme adı kalın (kanvas 24b-B). */
export function konumsuzIpucuParcalari(): { bas: string; son: string } {
  const [bas, son = ''] = t('seyahatV7.konumsuzIpucu').split('{dugme}');
  return { bas, son };
}

/** #329 KK4 (kanvas 24b-B): konumsuz sıradaki durağın Şimdi gövdesi. */
function KonumsuzSimdi(p: { ad: string; onYolTarifi: () => void; onBuradayim: () => void; buradayimMesgul?: boolean; buradayimPasif?: boolean; yolTarifiPasif: boolean }) {
  const ipucu = konumsuzIpucuParcalari();
  const buradayimKapali = !!p.buradayimMesgul || !!p.buradayimPasif;
  return (
    <>
      <View style={s.konumsuzAlt}>
        <Ikon ad="konumYok" boyut={13} renk={konumsuzDurak.metin} kalinlik={2.3} />
        <Text style={s.konumsuzAltMetin}>{t('seyahatV7.konumsuzAlt')}</Text>
      </View>
      <View style={s.konumsuzIpucu}>
        <Text style={s.konumsuzIpucuMetin}>
          {ipucu.bas}
          <Text style={s.konumsuzIpucuKalin}>{t('seyahatV7.buradayim')}</Text>
          {ipucu.son}
        </Text>
      </View>
      <View style={s.konumsuzDugmeler}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('program.kart.yolTarifiEtiket', { ad: p.ad })}
          accessibilityHint={p.yolTarifiPasif ? t('seyahatV7.yolTarifiAdYok') : undefined}
          accessibilityState={{ disabled: p.yolTarifiPasif }}
          disabled={p.yolTarifiPasif}
          onPress={p.onYolTarifi}
          style={({ pressed }) => [s.konumsuzDugme, s.konumsuzYolTarifi, p.yolTarifiPasif && s.pasif, pressed && { opacity: 0.85 }]}>
          <Text style={[s.konumsuzDugmeMetin, { color: konumsuzDurak.yolTarifiMetin }]}>{t('seyahatV7.yolTarifi')}</Text>
        </Pressable>
        <Pressable
          testID="buradayim"
          accessibilityRole="button"
          accessibilityLabel={t('seyahatV7.buradayimEtiket', { ad: p.ad })}
          accessibilityHint={p.buradayimPasif ? t('geziSayfasi.cevrimdisi.baglantiYok') : t('seyahatV7.buradayimIpucu')}
          accessibilityState={{ disabled: buradayimKapali, busy: !!p.buradayimMesgul }}
          disabled={buradayimKapali}
          onPress={p.onBuradayim}
          style={({ pressed }) => [s.konumsuzDugme, s.konumsuzBuradayim, buradayimKapali && s.pasif, pressed && { opacity: 0.85 }]}>
          <Text style={[s.konumsuzDugmeMetin, { color: konumsuzDurak.buradayimMetin }]}>{t('seyahatV7.buradayim')}</Text>
        </Pressable>
      </View>
    </>
  );
}

/**
 * #580 KK4 (kanvas `Dalga1_GecikmeBandi`): Şimdi'nin üstünde en az 44 pt bant — zemin #FFF4EB, köşe 12, sol 12 / sağ 6, saat
 * ikonu (18, #C25200), "N dk gerideyiz" 14/700 #8A3A00, sağda Gece "Saatleri kaydır" 14/800 (44 pt), altında 10.
 */
export function GecikmeBandi({ metin, onKaydir, pasif }: { metin: string; onKaydir: () => void; pasif?: boolean }) {
  return (
    <View style={s.gecikme}>
      <Ikon ad="saatD1" boyut={18} renk={durakCekmecesi.bantIkon} kalinlik={2.2} />
      <Text style={s.gecikmeMetin} accessibilityRole="text">
        {metin}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('durakCekmecesi.saatleriKaydir')}
        // #629 KK4: çevrimdışıyken pasif düğme nedenini söyler.
        accessibilityHint={pasif ? t('durakCekmecesi.saatleriKaydirCevrimdisi') : undefined}
        accessibilityState={{ disabled: !!pasif }}
        disabled={pasif}
        onPress={onKaydir}
        style={({ pressed }) => [s.gecikmeDugme, pasif && s.pasif, pressed && { opacity: 0.7 }]}
        testID="gecikme-kaydir">
        <Text style={s.gecikmeDugmeMetin}>{t('durakCekmecesi.saatleriKaydir')}</Text>
      </Pressable>
    </View>
  );
}

/**
 * #579 KK4 (kanvas `Dalga1_GeziModu`): "Bugüne yer ekle" satırı — eski Plan v7p "Bu güne yer ekle" satırının biçimi (o satır #674'te
 * kalktı): 28 pt çerçeveli (1,5 Gece) daire içinde 15 pt +, 15/700 Gece metin, aralık 12; dokunma alanı en az 48 pt.
 */
export function ArtiSatiri({ metin, onPress }: { metin: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={metin} onPress={onPress} style={({ pressed }) => [s.artiSatiri, pressed && { opacity: 0.8 }]}>
      <View style={s.artiDaire}>
        <Ikon ad="artiV7" boyut={15} renk={renk.ana} kalinlik={2.4} />
      </View>
      <Text style={s.artiMetin}>{metin}</Text>
    </Pressable>
  );
}

export type GunSatiriV7 = { id: string; renk: string; ust: string; alt: string };

export function GunlerV7({ satirlar, onGun }: { satirlar: GunSatiriV7[]; onGun: (id: string) => void }) {
  return (
    <>
      {satirlar.map((g) => (
        <Pressable key={g.id} accessibilityRole="button" accessibilityLabel={`${g.ust}, ${g.alt}`} onPress={() => onGun(g.id)} style={s.gunSatiri}>
          <View style={[s.gunCizgi, { backgroundColor: g.renk }]} />
          <View style={s.satirMetin}>
            <Text style={s.satirBaslik} numberOfLines={1}>
              {g.ust}
            </Text>
            <Text style={s.satirAlt} numberOfLines={2}>
              {g.alt}
            </Text>
          </View>
          <Ikon ad="ileri" boyut={18} renk={anaV5.ok} kalinlik={2.4} />
        </Pressable>
      ))}
    </>
  );
}

export function ListemSatiriV7({ alt, onPress }: { alt: string | null; onPress: () => void }) {
  return <GirisSatiriV7 ikon="kalpV7" baslik={t('seyahatV7.listem')} alt={alt} onPress={onPress} />;
}

/**
 * Gezi sayfasının giriş satırı ("Listem" ile aynı biçim: 44 pt, ikon 20 Gece, başlık 15/700, sağda 13 `#5B6178` alt metin ve ›).
 * #869 KK10: "Çanta · N/M hazır · K eşya üstlenilmedi ›" de bu satırla (alt metin tek satır, sığmazsa kısalır).
 */
export function GirisSatiriV7({ ikon, baslik, alt, etiket, onPress }: { ikon: 'kalpV7' | 'canta'; baslik: string; alt: string | null; etiket?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={etiket} onPress={onPress} style={s.gunSatiri}>
      <Ikon ad={ikon} boyut={20} renk={renk.ana} kalinlik={2} />
      <Text style={[s.satirBaslik, s.girisBaslik]}>{baslik}</Text>
      {alt ? (
        <Text style={[s.satirAlt, s.girisAlt]} numberOfLines={1}>
          {alt}
        </Text>
      ) : null}
      <Ikon ad="ileri" boyut={18} renk={anaV5.ok} kalinlik={2.4} />
    </Pressable>
  );
}

export type PlanSatiriV7 = { id: string; ad: string; alt: string; gezildi: boolean; sira: number | null; renk: string };

/**
 * "Bugünün planı": gezilenler yeşil tikli ve soluk, sıradaki gün renginde numaralı. #580 KK1 (kanvas `Dalga1_GeziModu`): her
 * satır dokunulur (en az 44 pt), sağda › (18, #9AA1B2); dokununca durak çekmecesi.
 */
export function BugununPlaniV7({ satirlar, onSatir }: { satirlar: PlanSatiriV7[]; onSatir?: (id: string) => void }) {
  return (
    <>
      {satirlar.map((d) => (
        <Pressable
          key={d.id}
          style={({ pressed }) => [s.planSatiri, pressed && onSatir && { opacity: 0.7 }]}
          accessible
          accessibilityRole={onSatir ? 'button' : undefined}
          accessibilityLabel={`${d.ad}, ${d.alt}`}
          accessibilityHint={onSatir ? t('durakCekmecesi.satirIpucu') : undefined}
          disabled={!onSatir}
          onPress={onSatir ? () => onSatir(d.id) : undefined}>
          {d.gezildi ? (
            <View style={[s.planDaire, { backgroundColor: seyahatV7.tikZemin }]}>
              <Ikon ad="tik" boyut={14} renk={renk.basari} kalinlik={2.4} />
            </View>
          ) : (
            <View style={[s.planDaire, { backgroundColor: d.renk }]}>
              <Text style={s.planNo}>{d.sira ?? ''}</Text>
            </View>
          )}
          <View style={s.satirMetin}>
            <Text style={[s.satirBaslik, d.gezildi && s.soluk]} numberOfLines={2}>
              {d.ad}
            </Text>
            <Text style={s.satirAlt}>{d.alt}</Text>
          </View>
          {onSatir ? <Ikon ad="okV7p" boyut={18} renk={anaV5.ok} kalinlik={2.4} /> : null}
        </Pressable>
      ))}
    </>
  );
}

export type BosGunYeri = { id: string; ad: string; alt: string; foto: string | null };

/** Boş gün: yakındaki 3 yer, artıyla bugüne eklenir (turuncu düğme yok). */
/**
 * `onEkle` yoksa (bugünün günü bulunamadı) artı düğmesi gösterilmez. #702 KK1: `guneBekleyen`deki yer listeye girdi ama güne
 * atanamadı — ✓ görünür (Yer ekle'deki gibi), düğme etkin kalır; dokunuş atamayı yeniden dener. #720 KK1: bu satır
 * "{ad}, güne eklenemedi. Tekrar dene." okunur (görünen ✓ ile okunan hal aynı; Yer ekle de aynı metni okur).
 */
export function BugunBosV7({ yerler, eklenenler, guneBekleyen, onEkle, pasif }: { yerler: BosGunYeri[]; eklenenler: Set<string>; guneBekleyen?: Set<string>; onEkle?: (id: string) => void; pasif?: boolean }) {
  return (
    <>
      {yerler.map((y) => {
        const bekliyor = !!guneBekleyen?.has(y.id);
        const eklendi = eklenenler.has(y.id) && !bekliyor;
        const tik = eklenenler.has(y.id);
        return (
          <View key={y.id} style={s.yerSatiri}>
            <View style={s.yerFoto}>{y.foto ? <Image source={{ uri: y.foto }} style={StyleSheet.absoluteFill} /> : <Ikon ad="kamera" boyut={22} renk={anaV5.ok} kalinlik={1.8} />}</View>
            <View style={s.satirMetin}>
              <Text style={s.satirBaslik} numberOfLines={2}>
                {y.ad}
              </Text>
              <Text style={s.satirAlt}>{y.alt}</Text>
            </View>
            {onEkle ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t(bekliyor ? 'seyahatV7.guneEklenemediTekrar' : eklendi ? 'seyahatV7.bugunEklendi' : 'seyahatV7.bugunEkle', { ad: y.ad })}
                accessibilityState={{ disabled: eklendi || !!pasif }}
                disabled={eklendi || pasif}
                onPress={() => onEkle(y.id)}
                hitSlop={6}
                style={[s.yerArti, pasif && s.pasif]}>
                <Ikon ad={tik ? 'tik' : 'artiV7'} boyut={16} renk={tik ? renk.basari : renk.metin} kalinlik={2.2} />
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </>
  );
}

const s = StyleSheet.create({
  harita: { height: UST_HARITA_BOY, backgroundColor: seyahatV7.haritaZemin, overflow: 'hidden' },
  haritaUst: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between' },
  sagDugmeler: { flexDirection: 'row', gap: 10 },
  // #1614 KK2 (not `nBavul55`): okunmamış noktası — Mandalina 8 pt iç, 2 pt beyaz halka (toplam 12), düğmenin sağ üstünde.
  sohbetNoktasi: { position: 'absolute', top: 0, right: 0, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: renk.zemin, backgroundColor: renk.vurgu },
  yuvarlak: {
    width: UST_DUGME_BOY,
    height: UST_DUGME_BOY,
    borderRadius: UST_DUGME_BOY / 2,
    backgroundColor: renk.zemin,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: renk.metin,
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  baslikKap: { paddingTop: 14, paddingHorizontal: 16, gap: 2 },
  baslik: { fontFamily: yazi.ekstra, fontSize: 24, letterSpacing: -0.24, lineHeight: 28, color: renk.metin },
  baslikAlt: { fontFamily: yazi.normal, fontSize: 15, color: anaV5.ikincil },
  kisiler: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, paddingHorizontal: 16, gap: 10 },
  tekKisi: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  yuzler: { flexDirection: 'row', minHeight: 44, alignItems: 'center' },
  yuz: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  yuzFoto: { width: 28, height: 28, borderRadius: 14 },
  yuzHarf: { fontFamily: yazi.ekstra, fontSize: 12 },
  yesilNokta: { position: 'absolute', right: -3, bottom: -3, width: 14, height: 14, borderRadius: 7, backgroundColor: renk.basari, borderWidth: 2, borderColor: renk.zemin },
  kesikArti: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: seyahatV7.kesikKenar, alignItems: 'center', justifyContent: 'center', marginLeft: -4 },
  kisiMetin: { flexShrink: 1, fontFamily: yazi.normal, fontSize: 14, color: anaV5.ikincil },
  kisiYesil: { fontFamily: yazi.yari, color: renk.basariMetin },
  cagir: { minHeight: 36, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 18, borderWidth: 1.5, borderColor: renk.ana, flexDirection: 'row', alignItems: 'center', gap: 6 },
  cagirMetin: { flexShrink: 1, fontFamily: yazi.kalin, fontSize: 14, color: renk.ana },
  ipucu: { marginTop: 12, marginHorizontal: 16, paddingVertical: 10, paddingHorizontal: 12, minHeight: 44, borderRadius: 14, backgroundColor: anaV5.satirZemin, flexDirection: 'row', alignItems: 'center', gap: 10 },
  ipucuMetin: { flex: 1, fontFamily: yazi.normal, fontSize: 14, color: renk.metin },
  kalin: { fontFamily: yazi.kalin },
  bolumBaslik: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 18, paddingBottom: 4 },
  bolumMetin: { fontFamily: yazi.ekstra, fontSize: 19, color: renk.metin },
  baglanti: { fontFamily: yazi.kalin, fontSize: 14, color: renk.ana },
  odak: { paddingTop: 18, paddingHorizontal: 16, gap: 4 },
  artiSatiri: { marginTop: 8, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch' },
  artiDaire: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, borderColor: renk.ana, alignItems: 'center', justifyContent: 'center' },
  artiMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.ana },
  odakEtiket: { fontFamily: yazi.ekstra, fontSize: 13, letterSpacing: 0.26, color: anaV5.adim },
  odakBaslik: { fontFamily: yazi.ekstra, fontSize: 22, letterSpacing: -0.22, color: renk.metin },
  odakBaslikBosluk: { paddingBottom: 10 },
  odakAlt: { fontFamily: yazi.normal, fontSize: 14, color: anaV5.ikincil, paddingBottom: 10 },
  turuncu: { minHeight: 52, paddingVertical: 12, paddingHorizontal: 20, borderRadius: 26, backgroundColor: renk.vurgu, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  turuncuMetin: { flexShrink: 1, textAlign: 'center', fontFamily: yazi.kalin, fontSize: 16, color: renk.metin },
  pasif: { opacity: 0.4 },
  // #329 KK4 (kanvas 24b-B): konumsuz Şimdi — alt satır 12/#4A5274, sarı ipucu 13/#5C3D00, iki düğme 48 pt (köşe 14, 15/700).
  konumsuzAlt: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  konumsuzAltMetin: { flexShrink: 1, fontFamily: yazi.normal, fontSize: 12, color: konumsuzDurak.metin },
  konumsuzIpucu: { marginTop: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: konumsuzDurak.ipucuZemin },
  konumsuzIpucuMetin: { fontFamily: yazi.normal, fontSize: 13, lineHeight: 18, color: konumsuzDurak.ipucuMetin },
  konumsuzIpucuKalin: { fontFamily: yazi.kalin },
  konumsuzDugmeler: { flexDirection: 'row', gap: 8, marginTop: 8, marginBottom: 4 },
  konumsuzDugme: { flex: 1, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  konumsuzYolTarifi: { backgroundColor: konumsuzDurak.yolTarifiZemin },
  konumsuzBuradayim: { backgroundColor: konumsuzDurak.buradayimZemin },
  konumsuzDugmeMetin: { fontFamily: yazi.kalin, fontSize: 15 },
  gunSatiri: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 44, borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  gunCizgi: { width: 4, height: 34, borderRadius: 2 },
  satirMetin: { flex: 1, gap: 1 },
  esnek: { flex: 1 },
  satirBaslik: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  satirAlt: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  // Başlık kısalmaz, boşluğu doldurur; uzun alt metin kısalır.
  girisBaslik: { flexGrow: 1, flexShrink: 0 },
  girisAlt: { flexShrink: 1 },
  soluk: { color: anaV5.ikincil },
  planSatiri: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, minHeight: 44 },
  planDaire: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  planNo: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.zemin },
  yerSatiri: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  yerFoto: { width: 52, height: 52, borderRadius: 12, overflow: 'hidden', backgroundColor: anaV5.fotoYok, alignItems: 'center', justifyContent: 'center' },
  gecikme: { marginBottom: 10, minHeight: 44, borderRadius: 12, backgroundColor: durakCekmecesi.bantZemin, paddingLeft: 12, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 10 },
  gecikmeMetin: { flex: 1, fontFamily: yazi.kalin, fontSize: 14, color: durakCekmecesi.bantMetin },
  gecikmeDugme: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' },
  gecikmeDugmeMetin: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.ana },
  yerArti: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, borderColor: seyahatV7.artiKenar, alignItems: 'center', justifyContent: 'center' },
});
