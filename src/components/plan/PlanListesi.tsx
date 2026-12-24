// #534 Plan v7p'den kalan ortak parçalar (UX önerileri kanvası `Plan_v7p_*`): saat sütunlu durak satırları ve aralarındaki bacak
// satırı (`DurakSatirlari`; Plan v13 gün detayı kullanır), "Listem · N yer gün bekliyor ›" ve ölçü sabitleri. #674 KK5: v7p'nin
// dış kabuğu (`PlanListesi`: başlık, gün sekmeleri, özet) Plan v13'le (#667) kullanılmaz oldu, kaldırıldı.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { baskaGuneTasiIpucu } from '@/components/plan/tasiIpucu';
import { Avatar } from '@/components/ui/Avatar';
import { Ikon } from '@/components/ui/Ikon';
import { t } from '@/i18n';
import type { KonumsuzHal } from '@/lib/konum';
import { okunurAyrac, okunurSure } from '@/lib/okunur';
import { anaV5, konumsuzDurak, renk, seyahatV7, yazi } from '@/theme';

/** #582: satırın ekran okuyucu özel eylemi. */
export const TASI_EYLEMI = 'baskaGuneTasi';
/** Kanvas `Plan_v7p_*`: yuvarlak düğme zemini ("Atlandı" hapı da). */
const DUGME_ZEMIN = '#F2F4F8';
/** #554 (kanvas `Plan_v7p_Haller` 2): atlanan durağın kesik çizgili dairesi. */
const ATLANAN_KENAR = anaV5.ok;

export type PlanSatirGorunumu = {
  id: string;
  mekanId: string;
  numara: number | null;
  numaraRengi: string;
  /** Varış saati ("09:00"); atlananda null. */
  saat: string | null;
  ad: string;
  /** "tür · süre" (gezildiyse "· gezildi"; #862 KK2: konumsuz satırda yok). */
  alt: string;
  /** #582: `alt`'ın başındaki tür parçası (yoksa null) — uyarılı satırda sığmazsa önce bu "…" ile kısalır. */
  altTur?: string | null;
  /** Önceki noktadan bacak: "9 dk · 3,2 km"; yoksa null. */
  gelis: { metin: string; araba: boolean } | null;
  /** #329 KK3 (kanvas 24b-A): önceki durak konumsuz — bacakta süre yerine "Yol süresi bilinmiyor", kesik çizgi. */
  gelisBilinmiyor?: boolean;
  /** #329 KK1 (kanvas 24b-A): koordinatı yok — rozet kesik çerçeveli, alt satır (`alt`) üstü çizili konum ikonuyla. */
  konumsuz?: KonumsuzHal | null;
  /** Gezi modunda şu anki (buradasın / sıradaki) durak. */
  vurgulu: boolean;
  /** #558: vurgulu durak "buradasın" durumunda (sıradaki değil). */
  buradasin: boolean;
  gecildi: boolean;
  atlandi: boolean;
  /** #582 KK3: açılış saatine göre o gün kapalı — "Pzt kapalı"; değilse (ya da saat bilinmiyorsa) null. */
  kapali?: string | null;
  /** #582: ekran okuyucu için gün adı tam — "Pazartesi kapalı". */
  kapaliUzun?: string | null;
  /** #582: taşınabilecek (kapalı olmayan başka) gün var mı; yoksa "Başka güne taşı" gösterilmez, uyarı kalır. */
  tasinabilir?: boolean;
  /** #1071 (kanvas `Plan_v40_NedenBuGun`): otomatik plan kapalılık yüzünden bu güne aldıysa "Kapalı olduğu için bu güne alındı…"; yoksa null. */
  neden?: string | null;
  /** #667 KK4: durağı ekleyen üye (`places.added_by`); ekran okuyucu etiketin sonunda "{ad} ekledi". */
  yuz?: { ad: string; url: string | null; zemin: string; harf: string; etiket: string } | null;
};

/** #667: durak ve bacak satırları — v13 gün detayı (`PlanGunDetayi`) kullanır (v7p kabuğu #674 KK5'te kalktı). `yuz` verilen satırın
 * sağında durağı ekleyenin yüzü (KK4). */
export function DurakSatirlari(p: {
  satirlar: PlanSatirGorunumu[];
  bugun: boolean;
  onDurak: (mekanId: string) => void;
  onDurakUzunBas: (mekanId: string) => void;
  onBaskaGuneTasi?: (durakId: string) => void;
}) {
  return (
    <>
      {p.satirlar.map((r, i) => {
        const soluk = r.gecildi || r.atlandi;
        // #1184 KK1: atlanan durakta "neden bu gün" satırı gizli (yalnız görünüm; atlama geri alınınca döner).
        const neden = r.atlandi ? null : r.neden;
        const daire = daireTuru(r, p.bugun);
        // #570 KK3: vurgulu durakta SIRADAKİ ya da BURADASIN (aynı biçim, yalnız biri).
        const rozet = rozetAnahtari(r);
        // #582 KK3: "Başka güne taşı" yalnız uyarı varsa ve taşınacak gün varsa.
        const tasi = r.kapali && r.tasinabilir && p.onBaskaGuneTasi ? () => p.onBaskaGuneTasi?.(r.id) : null;
        const parca = r.kapali ? altParcala(r) : null;
        return (
          <View key={r.id}>
            {/* #554 KK2 (pano 2): atlanan durağa bacak bilgisi yok; kısa kesik çizgi. */}
            {!r.gelis && r.atlandi && i > 0 ? (
              <View style={s.bacak}>
                <View style={s.saatSutunu} />
                <View style={[s.kesikSutun, { height: 12 }]}>
                  {[0, 1].map((i) => (
                    <View key={i} style={s.kesik} />
                  ))}
                </View>
              </View>
            ) : null}
            {r.gelisBilinmiyor && !r.gelis ? (
              // #329 KK3 (kanvas 24b-A): konumsuz durağın ardındaki bacak — süre ve mesafe yok, kesik çizgi; dokunulmaz.
              <View testID={`yolBilinmiyor:${r.id}`} style={s.bacak} accessible accessibilityLabel={t('plan.yolBilinmiyor')}>
                <View style={s.saatSutunu} />
                <View style={s.bilinmiyorSutun}>
                  {[0, 1, 2].map((i) => (
                    <View key={i} style={s.bilinmiyorKesik} />
                  ))}
                </View>
                <Text style={s.bilinmiyorMetin}>{t('plan.yolBilinmiyor')}</Text>
              </View>
            ) : null}
            {r.gelis ? (
              <View style={s.bacak} accessible accessibilityLabel={`${t(r.gelis.araba ? 'plan.bacakArac' : 'plan.bacakYuru')} ${okunurAyrac(okunurSure(r.gelis.metin))}`}>
                <View style={s.saatSutunu} />
                <View style={s.kesikSutun}>
                  {[0, 1, 2, 3].map((i) => (
                    <View key={i} style={s.kesik} />
                  ))}
                </View>
                <View style={s.bacakBilgi}>
                  <Ikon ad={r.gelis.araba ? 'arabaV7p' : 'yuruV7p'} boyut={14} renk={anaV5.ikincil} kalinlik={1.8} />
                  <Text style={s.bacakMetin}>{r.gelis.metin}</Text>
                </View>
              </View>
            ) : null}
            <Pressable
              // #553 KK2: sıradaki/şu anki durak `selected` değil (seçim anlamı taşır); durum etiketin sonunda.
              accessibilityRole="button"
              accessibilityLabel={r.yuz ? okunurAyrac(`${durakEtiketi(r)}, ${r.yuz.etiket}`) : durakEtiketi(r)}
              // #582: iç bağlantıya ekran okuyucu ulaşamaz (satır tek öğe) — "Başka güne taşı" satırın özel eylemi.
              accessibilityActions={tasi ? [{ name: TASI_EYLEMI, label: t('plan.baskaGuneTasi') }] : undefined}
              // #582: eylem menüsünü açmayan kullanıcı da duysun. #1096 KK2: ipucu eylemin adını tekrarlamaz, eyleme nasıl ulaşılacağını tarif eder; #1122 KK1: TalkBack ve VoiceOver için ayrı metin.
              accessibilityHint={tasi ? baskaGuneTasiIpucu() : undefined}
              onAccessibilityAction={
                tasi
                  ? (e) => {
                      if (e.nativeEvent.actionName === TASI_EYLEMI) tasi();
                    }
                  : undefined
              }
              onPress={() => p.onDurak(r.mekanId)}
              onLongPress={() => p.onDurakUzunBas(r.mekanId)}
              style={({ pressed }) => [s.durak, pressed && { opacity: 0.85 }]}>
              <Text style={[s.saat, r.vurgulu && { color: renk.metin }]}>{r.saat ?? ''}</Text>
              {daire === 'tik' ? (
                <View style={[s.no, { backgroundColor: seyahatV7.tikZemin }]}>
                  <Ikon ad="tik" boyut={15} renk={renk.basari} kalinlik={2.4} />
                </View>
              ) : daire === 'kesik' ? (
                // #570 KK2 (pano 2, sürüm 54): atlanan durak numarasız; kesik dairenin içi boş.
                <View style={[s.no, s.noKesik]} />
              ) : daire === 'konumsuz' ? (
                // #329 KK1 (kanvas 24b-A): numara korunur; gün renginde kesik çerçeve, içi boş. İnceleme 2: numara metin renginde
                // (`cerceve` emsali) — gün renginde 6 günün 4'ünde kontrast 4,5:1'in altında kalıyordu.
                <View testID={`konumsuzRozet:${r.id}`} style={[s.no, s.noKonumsuz, { borderColor: r.numaraRengi }]}>
                  <Text style={[s.noMetin, { color: renk.metin }]}>{r.numara ?? '–'}</Text>
                </View>
              ) : daire === 'cerceve' ? (
                <View style={[s.no, s.noCerceve, { borderColor: r.numaraRengi }]}>
                  <Text style={[s.noMetin, { color: renk.metin }]}>{r.numara ?? '–'}</Text>
                </View>
              ) : (
                <View style={[s.no, { backgroundColor: r.numaraRengi }]}>
                  <Text style={[s.noMetin, { color: renk.zemin }]}>{r.numara ?? '–'}</Text>
                </View>
              )}
              {/* #582: bağlantının hitSlop'u Android'de üst kabı aşamaz — uyarılı satırda sütun durağın tam yüksekliğine uzar (görünüş aynı). */}
              <View style={[s.icerik, tasi && s.icerikTam]}>
                {rozet ? <Text style={s.rozet}>{t(rozet)}</Text> : null}
                <Text style={[s.ad, soluk && { color: anaV5.ikincil }]} numberOfLines={2}>
                  {r.ad}
                </Text>
                {r.kapali && parca ? (
                  // #582 (Ürün değişiklik 1; kanvas emsali `Ekran24Plan` "Müze · Pzt kapalı"): uyarı alt satırın içinde, tek satır —
                  // "{tür} · {süre} · Pzt kapalı · Başka güne taşı ›". Sığmazsa önce tür, sonra süre "…" ile kısalır; uyarı ve bağlantı kesilmez.
                  <View style={s.altSatir}>
                    {parca.tur ? (
                      <Text style={[s.alt, s.kisalir]} numberOfLines={1}>
                        {parca.tur}
                      </Text>
                    ) : null}
                    {parca.ara ? (
                      <Text style={[s.alt, s.araKisalir]} numberOfLines={1}>
                        {parca.ara}
                      </Text>
                    ) : null}
                    <Text style={[s.alt, s.sabit, s.kapali]} numberOfLines={1}>
                      {r.kapali}
                    </Text>
                    {tasi ? (
                      <>
                        <Text style={[s.alt, s.sabit]}>{AYRAC}</Text>
                        {/* Dokunma alanı 44 pt: satır yüksekliği değişmesin diye hitSlop ile. */}
                        {/* #1096 KK1: ekran okuyucu bağlantıya ayrıca odaklanmaz; satırın özel eylemi yeterli (çift odak yok). */}
                        <Pressable
                          testID={`baskaGuneTasi:${r.id}`}
                          accessible={false}
                          focusable={false}
                          importantForAccessibility="no"
                          onPress={tasi}
                          hitSlop={TASI_HITSLOP}
                          style={s.sabit}>
                          <Text style={[s.alt, s.kapali, s.tasi]} numberOfLines={1}>
                            {t('plan.baskaGuneTasiBag')}
                          </Text>
                        </Pressable>
                      </>
                    ) : null}
                  </View>
                ) : r.konumsuz ? (
                  // #329 KK1 (kanvas 24b-A): "Konum güncellenemedi · haritada yok", önünde üstü çizili konum ikonu.
                  <View style={s.konumsuzSatir}>
                    <Ikon ad="konumYok" boyut={13} renk={konumsuzDurak.metin} kalinlik={2.3} />
                    <Text style={s.konumsuzMetin} numberOfLines={1}>
                      {r.alt}
                    </Text>
                  </View>
                ) : r.alt ? (
                  <Text style={s.alt} numberOfLines={1}>
                    {r.alt}
                  </Text>
                ) : null}
                {/* #1071 (kanvas `Plan_v40_NedenBuGun`): alt satırın altında, aynı stil (13/18, ikincil), en çok 2 satır; üst boşluk `icerik` gap'i (1). */}
                {neden ? (
                  <Text testID={`nedenBuGun:${r.id}`} style={s.alt} numberOfLines={2}>
                    {neden}
                  </Text>
                ) : null}
              </View>
              {r.atlandi ? (
                <View style={s.hap}>
                  <Text style={s.hapMetin}>{t('plan.atlandi')}</Text>
                </View>
              ) : null}
              {/* #667 KK4 (kanvas `Plan_v13_Gun`): sağda durağı ekleyenin 24 pt yüzü (10/800). */}
              {r.yuz ? <Avatar ad={r.yuz.ad} url={r.yuz.url} boyut={24} yuvarlak arkaPlan={r.yuz.zemin} harfRengi={r.yuz.harf} harfBoyutu={10} /> : null}
            </Pressable>
          </View>
        );
      })}
    </>
  );
}

/** #534 KK7: "Listem · N yer gün bekliyor ›"; liste ve (#553 KK5) harita görünümünün paneli ortak kullanır. #562 KK4: `kapBosluklu`
 * — üst kap boşluğu zaten veriyorsa (harita panelinin boş gün hali, `gap: 10`) satır kendi üst boşluğunu eklemez; boşluk tek kalır. */
export function ListemBekliyorSatiri({ n, onPress, bosGun, kapBosluklu }: { n: number; onPress: () => void; bosGun?: boolean; kapBosluklu?: boolean }) {
  return (
    <Pressable
      testID="listemBekliyor"
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [s.listem, bosGun && { marginTop: 22 }, kapBosluklu && { marginTop: 0 }, pressed && { opacity: 0.8 }]}>
      <Ikon ad="kalpV7" boyut={20} renk={renk.ana} kalinlik={2} />
      <Text style={s.listemBaslik}>{t('plan.listem')}</Text>
      <Text style={s.listemAlt}>{t('plan.listemBekliyor', { n })}</Text>
      <Ikon ad="okV7p" boyut={18} renk={anaV5.ok} kalinlik={2.4} />
    </Pressable>
  );
}

/** #582: alt satır ayracı (kanvas "Müze · Pzt kapalı"). */
const AYRAC = ' · ';
/** #582: alt satırın satır yüksekliği (uyarılı ve uyarısız aynı). */
export const ALT_SATIR_YUKSEKLIK = 18;
/** #582: "Başka güne taşı ›" dokunma alanı — 18 + 18 + 8 = 44 pt; satır yüksekliği değişmez. Altta durağın 8 pt dolgusu var
 * (Android'de hitSlop üst kabı aşamaz), fazlası üstte (ad satırının üzerinde; bağlantı z-sırasında sonra gelir). */
export const TASI_HITSLOP = { top: 18, bottom: 8, left: 8, right: 8 };

/** #582: uyarılı alt satırın parçaları — kısalabilen tür ve sabit kalan "· süre ·" ara metni. */
export function altParcala(r: { alt: string; altTur?: string | null }): { tur: string | null; ara: string } {
  const tur = r.altTur && r.alt.startsWith(r.altTur) ? r.altTur : null;
  const kalan = (tur ? r.alt.slice(tur.length) : r.alt).replace(/^ · /, '');
  return { tur, ara: `${tur ? AYRAC : ''}${kalan ? kalan + AYRAC : ''}` };
}

/** #562 KK3: Program'daki "Haritaya dön" düğmesinin dokunma alanı (görünen hap 36 pt kalır; üst kap hitSlop'a izin vermez). */
export const HARITAYA_DON_ALAN = 44;
/** #562 KK3: görünen hap (kanvas 11: 36 pt); "Kaydedildi" varken 44 pt alanın üstüne yaslı. */
export const HARITAYA_DON_HAP = 36;
/** #562 KK3: "Kaydedildi" hapın alt kenarından 4 pt aşağıda (kanvas 11'deki `gap: 4`). */
export const KAYDEDILDI_UST = HARITAYA_DON_HAP + 4;
export const KAYDEDILDI_SATIR = 13;
/** #140 (kanvas 11): Program liste başlığı satırı; "Kaydedildi" bu satırın dışına taşmaz. */
export const LISTE_BASLIK_YUKSEKLIK = 58;
export const LISTE_BASLIK_UST_BOSLUK = 2;
/** #562 KK3: "Kaydedildi" büyük sistem yazısında da başlık satırından taşmasın (2 + 40 + 13 × 1,2 ≤ 58). */
export const KAYDEDILDI_YAZI_CARPANI = 1.2;
/** #562 KK3 (kanvas 11'deki flex davranışı): "Kaydedildi" yokken hap satırda ortalı (gün karesiyle aynı merkez); varken
 * sütun satırın üstüne, hap 44 pt alanın üstüne yaslanır ve "Kaydedildi" hapın 4 pt altında satırın içinde kalır. */
export function haritayaDonYerlesimi(kaydedildiVar: boolean): {
  kap: { alignItems: 'flex-end'; alignSelf: 'center' | 'flex-start' };
  alan: { height: number; justifyContent: 'center' | 'flex-start' };
} {
  const hiza = kaydedildiVar ? 'flex-start' : 'center';
  return { kap: { alignItems: 'flex-end', alignSelf: hiza }, alan: { height: HARITAYA_DON_ALAN, justifyContent: hiza } };
}

/** #553 KK2: ekran okuyucu etiketi — saat, ad, alt satır; vurgulu durakta "şu an buradasın" ya da "sıradaki durak";
 * #554 KK2: atlananda "Atlandı" hapı da okunur (alt satırdaki "· atlandı" kalktı). */
export function durakEtiketi(r: {
  saat: string | null;
  ad: string;
  alt: string | null;
  vurgulu: boolean;
  buradasin?: boolean;
  atlandi?: boolean;
  kapali?: string | null;
  kapaliUzun?: string | null;
  neden?: string | null;
  gecildi?: boolean;
  konumsuz?: KonumsuzHal | null;
}): string {
  const durum = r.vurgulu ? t(r.buradasin ? 'plan.buradasinDurak' : 'plan.siradakiDurak') : r.atlandi ? t('plan.atlandi') : null;
  // #862 KK2: konumsuz satırın alt satırında "· gezildi" yok (✓ rozeti taşıyor); ekran okuyucu yine okur.
  const gezildi = r.konumsuz && r.gecildi ? t('plan.gezildi') : null;
  // #582: ekran okuyucu gün adını tam okur ("Pazartesi kapalı").
  // #1071: "neden bu gün" satırı da okunur (alt satırdan sonra); #1184 KK1: atlanan durakta okunmaz.
  const neden = r.atlandi ? null : r.neden;
  return okunurAyrac([r.saat, r.ad, r.alt, gezildi, r.kapaliUzun ?? r.kapali, neden, durum].filter(Boolean).join(', '));
}

/** #570 KK6: gün özetinin durak parçası — bütün duraklar atlandıysa (atlanan numarasız) "Hepsi atlandı", yoksa numaralı durak sayısı. */
export function durakOzeti(satirlar: { numara: number | null }[]): string {
  const n = satirlar.filter((r) => r.numara !== null).length;
  return satirlar.length > 0 && n === 0 ? t('plan.hepsiAtlandi') : t('plan.durakSayisi', { n });
}

/** #570 KK3: vurgulu durağın üst etiketi; ekran okuyucu metni `durakEtiketi`'nde kalır. */
export function rozetAnahtari(r: { vurgulu: boolean; buradasin: boolean }): 'plan.buradasinRozet' | 'plan.siradakiRozet' | null {
  if (!r.vurgulu) return null;
  return r.buradasin ? 'plan.buradasinRozet' : 'plan.siradakiRozet';
}

/**
 * #554 KK1–KK2 (kanvas `Plan_v7p_Haller` 1–2): numara dairesi. Gezilen yeşil ✓; atlanan kesik çizgili gri; bugünde şu anki /
 * sıradaki durak gün renginde dolu, sonrakiler gün rengi çerçeveli beyaz; plan gününde hepsi dolu (`Plan_v7p_Gun`).
 */
export function daireTuru(
  r: { gecildi: boolean; atlandi: boolean; vurgulu: boolean; konumsuz?: KonumsuzHal | null },
  bugun: boolean,
): 'tik' | 'kesik' | 'konumsuz' | 'dolu' | 'cerceve' {
  if (r.gecildi) return 'tik';
  if (r.atlandi) return 'kesik';
  // #329 KK1: konumsuz durak (gezilmemiş, atlanmamış) gün renginde kesik çerçeve.
  if (r.konumsuz) return 'konumsuz';
  if (bugun && !r.vurgulu) return 'cerceve';
  return 'dolu';
}

const s = StyleSheet.create({
  saatSutunu: { width: 44 },
  durak: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, minHeight: 44 },
  saat: { width: 44, fontFamily: yazi.kalin, fontSize: 14, color: anaV5.ikincil, fontVariant: ['tabular-nums'] },
  no: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  noMetin: { fontFamily: yazi.ekstra, fontSize: 13 },
  noKesik: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: ATLANAN_KENAR, backgroundColor: renk.zemin },
  noCerceve: { borderWidth: 2, backgroundColor: renk.zemin },
  noKonumsuz: { borderWidth: 2, borderStyle: 'dashed', backgroundColor: renk.zemin },
  konumsuzSatir: { flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0, marginTop: 4 },
  konumsuzMetin: { flexShrink: 1, fontFamily: yazi.normal, fontSize: 12, lineHeight: ALT_SATIR_YUKSEKLIK, color: konumsuzDurak.metin },
  // Kanvas: 18 px yüksek tek 2 px kesik çizgi (#B4BBD3) — Android'de tek kenar kesik çerçeve güvenilir olmadığı için parçalı.
  bilinmiyorSutun: { width: 28, height: 18, marginVertical: 2, alignItems: 'center', justifyContent: 'space-between' },
  bilinmiyorKesik: { width: 2, height: 4, backgroundColor: konumsuzDurak.bacakCizgi },
  bilinmiyorMetin: { fontFamily: yazi.kalin, fontSize: 12, color: konumsuzDurak.metin },
  rozet: { fontFamily: yazi.ekstra, fontSize: 12, letterSpacing: 0.24, color: anaV5.adim },
  hap: { height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: DUGME_ZEMIN, justifyContent: 'center' },
  hapMetin: { fontFamily: yazi.kalin, fontSize: 12, color: anaV5.ikincil },
  ad: { fontFamily: yazi.kalin, fontSize: 16, color: renk.metin },
  alt: { fontFamily: yazi.normal, fontSize: 13, lineHeight: ALT_SATIR_YUKSEKLIK, color: anaV5.ikincil },
  icerik: { flex: 1, minWidth: 0, gap: 1 },
  icerikTam: { alignSelf: 'stretch', justifyContent: 'center', marginVertical: -8, paddingVertical: 8 },
  // #582: uyarılı alt satır — boyut alt satırla aynı; "Pzt kapalı" normal, "Başka güne taşı ›" yarı kalın, ikisi #C25200.
  altSatir: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  // Kısalma sırası: önce tür (çok yüksek ağırlık), sonra süre; uyarı ve bağlantı hiç.
  kisalir: { flexShrink: 1000 },
  araKisalir: { flexShrink: 1 },
  sabit: { flexShrink: 0 },
  kapali: { color: anaV5.adim },
  tasi: { fontFamily: yazi.yari },
  bacak: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  kesikSutun: { width: 28, height: 22, alignItems: 'center', gap: 3 },
  kesik: { width: 2, height: 3, backgroundColor: anaV5.cizgi },
  bacakBilgi: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bacakMetin: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  listem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, marginTop: 10, borderTopWidth: 1, borderTopColor: anaV5.cizgi },
  listemBaslik: { flex: 1, fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  listemAlt: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
});
