// #71: harita işaretçi planı — hangi pin hangi işaretçilerle (PNG daire / iğne, ad etiketi, görünüm) ve HANGİ ANAHTARLA çizilir.
// Anahtar görünüm durumunu içerir (PNG adı, seçili): react-native-maps Android'de `image` / `anchor` yerinde güncellenirken eski
// işaretçi kalabiliyordu (çift pin, hayalet ad); durum değişince işaretçi yeniden kurulur (bitmap yakalaması yok, ucuz) ve
// eskisi kaldırılır. Aynı place_id için en fazla bir pin + bir ad (KK1).
import type { ImageRequireSource } from 'react-native';

import { seciliGorunum } from './cekirdek/pinler';
import { detayGoster, isaretciImzasi, KUYRUK_NOKTA_PIN_ON, type GizliEtiketler } from './geo';
import { pinGorselAdi, pinGorseli } from './PinIcerigi';
import type { HaritaPini } from './tipler';

export type Isaretci =
  | { tur: 'png'; anahtar: string; pin: HaritaPini; gorsel: ImageRequireSource; detay: boolean }
  | { tur: 'ad'; anahtar: string; pin: HaritaPini; detay: boolean }
  | { tur: 'gorunum'; anahtar: string; pin: HaritaPini; detay: boolean; etiketGizli: boolean };

/**
 * `seciliId` (#75): seçim pin listesinden ayrı gelir — listede ve `gizli` hesabında seçili yoktur; burada yalnız o pine
 * `secili` işlenir (adı hep görünür, ★ satırı açık). Böylece seçim değişince yalnız eski + yeni seçilinin anahtarları değişir.
 */
export function isaretciPlani(gorunen: HaritaPini[], gizli: GizliEtiketler, zoom: number, gorsellerHazir: boolean, seciliId: string | null = null): Isaretci[] {
  const plan: Isaretci[] = [];
  const gorulen = new Set<string>();
  for (const ham of gorunen) {
    // KK1: aynı kimlik iki kez gelirse (üst katman hatası) ikincisi çizilmez.
    if (gorulen.has(ham.id)) continue;
    gorulen.add(ham.id);
    // #908 KK1: seçili Yer ekle pini iki satırlı lacivert hap (`seciliGorunum`, tek çekirdek kuralı).
    const secimli = seciliGorunum(seciliId !== null && ham.id === seciliId && !ham.secili ? { ...ham, secili: true } : ham);
    // #964 KK2: sağa sığmayan kategori pini adı dairenin solunda (seçili pinde lacivert hap hep sağa uzanır).
    const p = gizli.sol?.has(secimli.id) && !secimli.secili ? { ...secimli, adSolda: true } : secimli;
    const detay = detayGoster(p, zoom) && !gizli.detay.has(p.id);
    const etiketGizli = gizli.etiket.has(p.id) && !p.secili;
    const gorsel = pinGorseli(p);
    if (!gorsel) {
      // #77: görünümlü işaretçinin anahtarı görünüm imzasını taşır (numara, renk, seçili, ad, puan…): görünüm değişince
      // işaretçi yeniden kurulur, eskisi kaldırılır — Android'de yerinde ikon güncellemesi eski bitmap'i bırakıyordu
      // (diğer güne geçince numaralı pin, seçilince altında kalan daire, çift ad).
      plan.push({ tur: 'gorunum', anahtar: `${p.id}|g|${isaretciImzasi(p, etiketGizli, detay)}`, pin: p, detay, etiketGizli });
      continue;
    }
    // PNG işaretçileri görseller belleğe alınmadan hiç çizilmez (#61 §6).
    if (!gorsellerHazir) continue;
    plan.push({ tur: 'png', anahtar: `${p.id}|${pinGorselAdi(p)}|${p.secili ? 's' : ''}`, pin: p, gorsel, detay });
    if (p.ad && !etiketGizli) plan.push({ tur: 'ad', anahtar: `${p.id}|ad|${p.secili ? 's' : ''}`, pin: p, detay });
  }
  return plan;
}

/**
 * #71 KK2: bu pinin işaretçisi (PNG, görünüm ya da yalnız-ad) dokunuşu `onPinBas`'a iletir mi? Rota hapı ve kullanıcı konumu
 * hariç hepsi. Android `MapMarker`'da `tappable` olmadığından pinin üstündeki ad işaretçisi de iletmek ZORUNDA — yoksa
 * dokunuş onda biter (Google Maps alttaki işaretçiye düşürmez).
 */
export function dokunusuIletir(p: HaritaPini): boolean {
  // #1057 D1: kuyruğa dokunuş da iletilir; harita onu sahibi pine çevirir (`kuyrukSahibi` / `kuyrukSahibiId`).
  // #1118 KK3: seçili pinin gerçek konum noktası (`kn:`) dokunulmaz — yığın hapının üstünde, hapa dokunuşu yutmasın.
  // #1285 KK6c: uzaktaki bölge adı yalnız yazı (dokunulmaz) ve artık noktaların üstünde: dokunuşu alttaki noktaya bıraksın (web
  // `clickable`, iOS `tappable`).
  return p.tur !== 'etiket' && p.tur !== 'konum' && p.v40Bicim !== 'bolgeAdi' && !p.id.startsWith(KUYRUK_NOKTA_PIN_ON);
}

/**
 * #75 KK2: iki plan arasında yeniden kurulan / kaldırılan / eklenen işaretçi sayısı — anahtarı değişen (pin, tür) yuvaları
 * (eski seçilinin pini ve adı, yeni seçilinin pini ve adı → en çok 4). Anahtarı aynı kalan işaretçiye dokunulmaz.
 */
export function planFarki(onceki: Isaretci[], yeni: Isaretci[]): number {
  const a = new Set(onceki.map((i) => i.anahtar));
  const b = new Set(yeni.map((i) => i.anahtar));
  const yuvalar = new Set<string>();
  for (const i of onceki) if (!b.has(i.anahtar)) yuvalar.add(`${i.pin.id}|${i.tur}`);
  for (const i of yeni) if (!a.has(i.anahtar)) yuvalar.add(`${i.pin.id}|${i.tur}`);
  return yuvalar.size;
}

/**
 * #965: iki pin aynı görünür mü — bütün alanlar aynı (konum gibi iç içe nesneler alan alan). İşaretçi bileşenleri bununla
 * memo'lanır: harita kaydırılınca, sekme ya da sayfa yüksekliği değişince pin nesnesi yeniden üretilse de değeri aynıysa
 * işaretçi yeniden çizilmez (yerel özellik güncellemesi ve görünüm çizimi yok). Bir alan farklıysa (ya da birinde eksikse)
 * farklı sayılır.
 */
export function pinAyni(a: HaritaPini, b: HaritaPini): boolean {
  if (a === b) return true;
  const anahtarlar = Object.keys(a) as (keyof HaritaPini)[];
  if (anahtarlar.length !== Object.keys(b).length) return false;
  for (const k of anahtarlar) {
    if (!Object.hasOwn(b, k)) return false;
    const x: unknown = a[k];
    const y: unknown = b[k];
    if (x === y) continue;
    if (!x || !y || typeof x !== 'object' || typeof y !== 'object' || !duzAyni(x as Record<string, unknown>, y as Record<string, unknown>)) return false;
  }
  return true;
}

function duzAyni(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => Object.hasOwn(b, k) && a[k] === b[k]);
}
