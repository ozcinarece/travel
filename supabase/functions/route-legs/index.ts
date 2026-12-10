// route-legs — #33: seçili günün bacakları için GERÇEK yol (Routes API computeRoutes, WALK; polyline).
// İstek: { trip_id, bacaklar: [{ from: {key}, to: {key} }] } (≤ 12 bacak; key = place_id | stay:<id> | 'hotel').
// #246 KK1: koordinat istemciden alınmaz; anahtar bu seyahatin noktası olmalı, koordinat DB'den okunur (gövdedeki lat/lng yok
// sayılır). Seyahatte olmayan anahtar → 400, Google'a gidilmez. KK2: her computeRoutes isteği `rota` sayacında 1 eleman.
// Yürüyüş > 40 dk olan bacak için aynı bacak DRIVE ile de alınır (mode 'DRIVE' = otomatik araba önerisi).
// #101 KK4: araba yolu ayrıca `arac: true` istenince (seçici açıldı) ya da bacak `bacak_modlari`nda araba seçiliyse alınır;
// `polyline` her zaman yürüme, `drive_polyline` araba (24 sa istemci / 30 gün sunucu önbelleği).
// Önbellek: walk_cache satırı (route-matrix ile aynı anahtar) polyline/mode/drive_* sütunlarıyla; ≤ 30 gün.
// #1046 KK1: yolun yaşı `yol_fetched_at` (route-matrix `fetched_at`'i tazeler ama yola dokunmaz); taze/eski kararı ona göre.
// Yalnızca polyline'ı eksik bacaklar (ya da arabası gerekip eksik olanlar) Google'a sorulur; service_role ile yazılır.
// #926 KK1: Google rota döndürmezse bacak "rota yok" işaretlenir (`rota_yok_at`, RPC `walk_cache_rota_yok`; var olan satırın
// süresi korunur), 7 gün yeniden sorulmaz. Önbellek kararı `_shared/rotaYok.ts` `sorulacaklar`da.
// #1025 KK5: bayrak yalnız yürüyüşü kapatır. Araba seçili bacakta araba yolu bayraktan bağımsız alınır (günlük sınıra girer) ve
// bayraklı satırın drive_* sütunlarına yazılır; cevapta bu bacak `polyline: ''` ile döner (yürüme yolu yok; seconds -1 = süre yok).
// #737 KK3 `yol` işlemi: { trip_id, yol: { kalkis_place_id } } → kalkış şehri ile seyahatin şehri (trips.city_place_id, DB'den)
// arasındaki araç yolu: { yol: { metre, saniye } | null, onbellek }. Şehir çifti (yönsüz) başına Google'a bir kez gidilir
// (computeRoutes DRIVE, `rota` sayacında 1 eleman); yalnız metre ve saniye `yol_mesafeleri`ne yazılır (≤ 30 gün).
import { createClient } from 'npm:@supabase/supabase-js@2';

import { GoogleHatasi } from '../_shared/google.ts';
import { govde, hata, json, kullaniciDogrula, type Kullanici } from '../_shared/http.ts';
import { anahtarAl, noktalariCoz, noktalariOku } from '../_shared/rotaNoktalari.ts';
import { rotaBacagi, sehirlerArasiYol, type Nokta, type RotaBacagi, type RotaModu } from '../_shared/routes.ts';
import { arabaKesin, onbellekSuzgeci, rotaYokArabaSorulacak, rotaYokArgumani, sorulacaklar, type OnbellekSatiri } from '../_shared/rotaYok.ts';
import { sayacli } from '../_shared/sayac.ts';
import { sinirKontrol } from '../_shared/sinir.ts';
import { ciftAnahtari, placeIdGecerli, tazeMi, yolCevabi, type YolSatiri } from '../_shared/yolMesafesi.ts';

type IstekBacagi = { from: Nokta; to: Nokta };
type Istek = { trip_id: string; bacaklar: unknown[]; arac?: boolean; yol?: { kalkis_place_id?: unknown } };

type CevapBacagi = {
  from_key: string;
  to_key: string;
  /** Yürüyüş süresi/mesafesi (matrisle aynı anlam). */
  seconds: number;
  meters: number;
  mode: RotaModu;
  /** `mode`'a ait kodlu polyline. */
  polyline: string;
  /** Araç süresi/mesafesi — otomatik (> 40 dk), istenmiş (`arac`) ya da seçilmiş bacakta; yoksa null. */
  drive_seconds: number | null;
  drive_meters: number | null;
  /** #101: araba yolu (kodlu). */
  drive_polyline: string | null;
};

const EN_FAZLA_BACAK = 12;
/** PRD §5.1 (güncel #33): bu süreyi aşan yürüyüş bacağı araçla alınır. */
const TAKSI_ESIGI_SN = 40 * 60;

Deno.serve(sayacli('route-legs', async (istek) => {
  const k = await kullaniciDogrula(istek);
  if (k instanceof Response) return k;
  const g = await govde<Istek>(istek);
  const tripId = typeof g.trip_id === 'string' ? g.trip_id : '';
  if (!/^[0-9a-f-]{36}$/.test(tripId)) return hata('trip_id geçersiz');
  if (g.yol !== undefined) return yolIslemi(istek, k, tripId, g.yol?.kalkis_place_id);
  const ciftler = (Array.isArray(g.bacaklar) ? g.bacaklar : [])
    .map((b) => ({ from: anahtarAl((b as { from?: unknown } | null)?.from), to: anahtarAl((b as { to?: unknown } | null)?.to) }))
    .filter((b): b is { from: string; to: string } => b.from !== null && b.to !== null && b.from !== b.to)
    .filter((b, i, dizi) => dizi.findIndex((x) => x.from === b.from && x.to === b.to) === i);
  if (ciftler.length === 0) return json({ bacaklar: [] });
  if (ciftler.length > EN_FAZLA_BACAK) return hata(`en fazla ${EN_FAZLA_BACAK} bacak`);
  const aracIstendi = g.arac === true;

  const url = Deno.env.get('SUPABASE_URL')!;
  const kullanici = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: istek.headers.get('authorization')! } },
  });
  const servis = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const anahtarlar = [...new Set(ciftler.flatMap((b) => [b.from, b.to]))];
  const simdiMs = Date.now();
  // #1321: üyelik, noktalar, önbellek ve araba seçimleri birbirini beklemez — dört okuma aynı anda (sırayla dört tur yerine bir
  // tur). Sonuçlar yalnız üyelik doğrulandıktan sonra kullanılır; üye olmayana hiçbir satır dönmez, Google'a gidilmez.
  const [uyelik, dbOkuma, onbellek, secimler] = await Promise.all([
    kullanici.from('trips').select('id').eq('id', tripId).maybeSingle(),
    // #246 KK1: koordinat DB'den; seyahatte olmayan anahtar varsa Google'a gidilmez.
    noktalariOku(servis, tripId, anahtarlar).then(
      (db) => ({ db }),
      () => null,
    ),
    servis
      .from('walk_cache')
      .select('from_key, to_key, seconds, meters, mode, polyline, drive_seconds, drive_meters, drive_polyline, fetched_at, yol_fetched_at, rota_yok_at')
      .eq('trip_id', tripId)
      .in('from_key', anahtarlar)
      .in('to_key', anahtarlar)
      .or(onbellekSuzgeci(simdiMs)),
    // #101: araba seçili bacaklar (bacak_modlari) — araba yolu bunlar için de alınır.
    servis.from('bacak_modlari').select('from_key, to_key, mod').eq('trip_id', tripId).eq('mod', 'araba'),
  ]);
  if (uyelik.error) return hata('seyahat okunamadı', 500);
  if (!uyelik.data) return hata('seyahat bulunamadı', 404);
  if (!dbOkuma) return hata('seyahat noktaları okunamadı', 500);
  const cozum = noktalariCoz(anahtarlar, dbOkuma.db);
  if ('bilinmeyen' in cozum) return hata('nokta bu seyahatte yok');
  const dbNoktalari = cozum.noktalar;
  const bacaklar: IstekBacagi[] = ciftler.map((b) => ({ from: dbNoktalari.get(b.from)!, to: dbNoktalari.get(b.to)! }));

  const { data: eski, error: onbellekHatasi } = onbellek;
  if (onbellekHatasi) return hata('önbellek okunamadı', 500);

  // #926 KK1: ≤ 30 günlük gerçek yol bilinir; "rota yok" bayraklı bacaklar (≤ 7 gün) Google'a sorulmaz, cevapta da yer almaz
  // (istemcide çizgi tahmini).
  const karar = sorulacaklar(ciftler.map((c) => `${c.from}>${c.to}`), (eski ?? []) as OnbellekSatiri[], simdiMs);
  const rotaYok = karar.rotaYok;
  const rotaYokSatirlari = karar.rotaYokSatirlari;
  const bilinen = new Map<string, CevapBacagi>();
  for (const [cift, s] of karar.bilinen) {
    bilinen.set(cift, {
      from_key: s.from_key,
      to_key: s.to_key,
      seconds: s.seconds,
      meters: s.meters,
      mode: (s.mode ?? 'WALK') as RotaModu,
      polyline: s.polyline!,
      drive_seconds: s.drive_seconds,
      drive_meters: s.drive_meters,
      drive_polyline: s.drive_polyline ?? null,
    });
  }

  const arabaSecili = new Set((secimler.data ?? []).map((x: { from_key: string; to_key: string }) => `${x.from_key}>${x.to_key}`));
  const aracGerekli = (b: IstekBacagi, yuruyusSn: number) => yuruyusSn > TAKSI_ESIGI_SN || aracIstendi || arabaSecili.has(`${b.from.key}>${b.to.key}`);

  // #246 KK2: önceden bilinen istekler (eksik yürüyüş + gerekeceği belli araba yolu) tek seferde sayılır; yürüyüş 40 dk'yı
  // aşınca çıkan araba isteği ayrıca 1 sayılır, sığmazsa yalnız yürüyüş döner.
  let onceden = 0;
  for (const b of bacaklar) {
    const cift = `${b.from.key}>${b.to.key}`;
    if (rotaYok.has(cift)) {
      // #1025 KK5: rotasız bacakta yalnız araba seçiliyse ve araba yolu önbellekte yoksa 1 istek.
      if (rotaYokArabaSorulacak(rotaYokSatirlari.get(cift), arabaSecili.has(cift))) onceden += 1;
      continue;
    }
    const s = bilinen.get(`${b.from.key}>${b.to.key}`);
    if (!s) onceden += 1 + (aracIstendi || arabaSecili.has(`${b.from.key}>${b.to.key}`) ? 1 : 0);
    else if (aracGerekli(b, s.seconds) && !s.drive_polyline) onceden += 1;
  }
  if (onceden > 0) {
    const sinir = await sinirKontrol(k, 'rota', onceden);
    if (sinir) return sinir;
  }
  const onceSayildi = (b: IstekBacagi) => aracIstendi || arabaSecili.has(`${b.from.key}>${b.to.key}`);
  // #1321: yürüyüşü Google'a sorulacak ve kuş uçuşu yürüyüşü zaten 40 dk'nın üstüne çıkaran bacakların araba yolu kesin
  // istenecek (`aracGerekli`): yürüyüşün cevabını beklemeden onunla aynı anda istenir. Bu istekler eskiden yürüyüş geldikten sonra
  // tek tek sayılırdı; şimdi önceden, ayrı sayılır (aynı sayı). Sığmazsa eskisi gibi: araba yolu yürüyüşten sonra, sayılırsa alınır.
  const kesinAraba = bacaklar.filter((b) => {
    const cift = `${b.from.key}>${b.to.key}`;
    return !rotaYok.has(cift) && !bilinen.has(cift) && !onceSayildi(b) && arabaKesin(b.from, b.to);
  });
  const paralelAraba = kesinAraba.length > 0 && !(await sinirKontrol(k, 'rota', kesinAraba.length));
  const arabaHemen = (b: IstekBacagi) => onceSayildi(b) || (paralelAraba && kesinAraba.includes(b));

  // #926 KK2: Google hatası veren bacaklar (`eksikler`); "rota yok" bacakları eksik sayılmaz.
  const eksikler: string[] = [];
  const yeni: CevapBacagi[] = [];
  const yeniRotaYok: string[] = [];
  // #1025 KK5: rotasız (yürüyüşü yok) bacakların araba yolu — cevaba girer; `yeniAraba` drive_* olarak walk_cache'e yazılır.
  const rotasizAraba = new Map<string, CevapBacagi>();
  const yeniAraba: CevapBacagi[] = [];
  const rotasizArabaEkle = (b: IstekBacagi, seconds: number, meters: number, arac: RotaBacagi | null) => {
    if (!arac) return;
    const bacak = rotasizBacak(b, seconds, meters, arac.seconds, arac.meters, arac.polyline);
    rotasizAraba.set(`${b.from.key}>${b.to.key}`, bacak);
    yeniAraba.push(bacak);
  };
  const rotasizArabaAl = async (b: IstekBacagi, seconds: number, meters: number) => rotasizArabaEkle(b, seconds, meters, await rotaBacagi(b.from, b.to, 'DRIVE'));
  await Promise.all(
    bacaklar.map(async (b) => {
      const cift = `${b.from.key}>${b.to.key}`;
      try {
        if (rotaYok.has(cift)) {
          // #1025 KK5: yürüyüş sorulmaz; araba seçiliyse araba yolu önbellekten ya da (önceden sayıldı) Google'dan.
          if (!arabaSecili.has(cift)) return;
          const s = rotaYokSatirlari.get(cift)!;
          if (!rotaYokArabaSorulacak(s, true)) {
            rotasizAraba.set(cift, rotasizBacak(b, s.seconds, s.meters, s.drive_seconds ?? 0, s.drive_meters ?? 0, s.drive_polyline!));
            return;
          }
          await rotasizArabaAl(b, s.seconds, s.meters);
          return;
        }
        let satir = bilinen.get(cift);
        const yeniYuruyus = !satir;
        // #1321: araba yolu kesin gerekecekse (istendi, seçili ya da `kesinAraba`) yürüyüşle aynı anda istenir; `undefined` = istenmedi.
        let arac: RotaBacagi | null | undefined;
        if (!satir) {
          const [yuruyus, erkenArac] = await Promise.all([
            rotaBacagi(b.from, b.to, 'WALK'),
            arabaHemen(b) ? rotaBacagi(b.from, b.to, 'DRIVE') : Promise.resolve(undefined),
          ]);
          arac = erkenArac;
          if (!yuruyus) {
            yeniRotaYok.push(cift);
            // #1025 KK5: araba seçiliyse araba yolu yine alınır (önceden 1 + 1 sayıldı; seçili bacakta yürüyüşle aynı anda geldi).
            if (arabaSecili.has(cift)) rotasizArabaEkle(b, -1, -1, arac !== undefined ? arac : await rotaBacagi(b.from, b.to, 'DRIVE'));
            // #1321: yürüyüşle aynı anda alınan araba yolu boşa gitmez — cevaba girmez (araba seçili değil) ama bayraklı satırın
            // araba yolu önbelleğine yazılır; bacakta sonra araba seçilirse Google'a yeniden gidilmez.
            else if (arac) yeniAraba.push(rotasizBacak(b, -1, -1, arac.seconds, arac.meters, arac.polyline));
            return;
          }
          satir = {
            from_key: b.from.key,
            to_key: b.to.key,
            seconds: yuruyus.seconds,
            meters: yuruyus.meters,
            // mode = otomatik öneri: 40 dk üstü araba.
            mode: yuruyus.seconds > TAKSI_ESIGI_SN ? 'DRIVE' : 'WALK',
            polyline: yuruyus.polyline,
            drive_seconds: null,
            drive_meters: null,
            drive_polyline: null,
          };
        } else if (!aracGerekli(b, satir.seconds) || satir.drive_polyline) return;
        if (aracGerekli(b, satir.seconds) && !satir.drive_polyline) {
          if (arac === undefined) {
            // Yeni yürüyüş 40 dk'yı aştıysa ve araba yolu aynı anda istenmediyse bu araba isteği önceden sayılmadı.
            const sayildi = !yeniYuruyus || onceSayildi(b) || !(await sinirKontrol(k, 'rota', 1));
            arac = sayildi ? await rotaBacagi(b.from, b.to, 'DRIVE') : null;
          }
          if (arac) satir = { ...satir, drive_seconds: arac.seconds, drive_meters: arac.meters, drive_polyline: arac.polyline };
        }
        yeni.push(satir);
      } catch (e) {
        if (e instanceof GoogleHatasi) {
          console.error('route-legs google', e.durum, e.message);
          eksikler.push(cift);
        } else throw e;
      }
    }),
  );
  for (const s of yeni) bilinen.set(`${s.from_key}>${s.to_key}`, s);
  if (yeni.length > 0) {
    const simdi = new Date().toISOString();
    // Gerçek yol gelince "rota yok" bayrağı kalkar. #1046 KK1: önbellekten gelen bacağa (yalnız araba yolu eklendi) damgalar
    // korunur: süre/mesafe matrisin yaşında, yol en eski parçasının (yürüme yolu) yaşında kalır; araba yolu en geç onunla boşalır.
    const { error } = await servis.from('walk_cache').upsert(
      yeni.map((s) => {
        const eski = karar.bilinen.get(`${s.from_key}>${s.to_key}`);
        return { trip_id: tripId, ...s, fetched_at: eski?.fetched_at ?? simdi, yol_fetched_at: eski?.yol_fetched_at ?? simdi, rota_yok_at: null };
      }),
      { onConflict: 'trip_id,from_key,to_key' },
    );
    if (error) console.error('walk_cache upsert (route-legs)', error.message);
  }
  if (yeniRotaYok.length > 0) {
    // Satır yoksa yalnız anahtar + bayrak; varsa yalnız bayrak (route-matrix'in süresi ve yaşı korunur).
    const { error } = await servis.rpc('walk_cache_rota_yok', { p_trip: tripId, p_ciftler: rotaYokArgumani(yeniRotaYok) });
    if (error) console.error('walk_cache_rota_yok (route-legs)', error.message);
  }
  if (yeniAraba.length > 0) {
    // #1025 KK5: bayrak yazıldıktan SONRA (RPC bayrağı tazelerken drive_*'ı boşaltır): yalnız araba sütunları; seconds, meters,
    // fetched_at ve bayrak değişmez. #1046: `yol_fetched_at` da değişmez (satırdaki eski yürüme yolu taze görünmesin); bayraklı
    // satırın araba yolu bayrakla yaşar (≤ 7 gün, `rota_yok_temizle`), `rota_yolu_temizle` ona dokunmaz.
    await Promise.all(
      yeniAraba.map(async (a) => {
        const { error } = await servis
          .from('walk_cache')
          .update({ drive_seconds: a.drive_seconds, drive_meters: a.drive_meters, drive_polyline: a.drive_polyline })
          .eq('trip_id', tripId)
          .eq('from_key', a.from_key)
          .eq('to_key', a.to_key)
          // RPC düştüyse bayraksız satıra araba yolu yazılmaz (7 günlük temizlik yalnız bayraklı satırı görür).
          .not('rota_yok_at', 'is', null);
        if (error) console.error('walk_cache araba (route-legs, rota yok)', error.message);
      }),
    );
  }
  return json({
    bacaklar: bacaklar.map((b) => bilinen.get(`${b.from.key}>${b.to.key}`) ?? rotasizAraba.get(`${b.from.key}>${b.to.key}`)).filter(Boolean),
    ...(eksikler.length > 0 ? { eksik: true, eksikler } : {}),
  });
}));

/** #1025 KK5: yürüyüş yolu olmayan (rota yok) bacağın cevabı — yalnız araba yolu; seconds -1 = yürüyüş süresi bilinmiyor. */
function rotasizBacak(b: IstekBacagi, seconds: number, meters: number, driveSn: number, driveM: number, drivePolyline: string): CevapBacagi {
  return {
    from_key: b.from.key,
    to_key: b.to.key,
    seconds,
    meters,
    mode: 'WALK',
    polyline: '',
    drive_seconds: driveSn,
    drive_meters: driveM,
    drive_polyline: drivePolyline,
  };
}

/** #737 KK3: kalkış şehrinden seyahatin şehrine araç yolu (yönsüz şehir çifti başına bir Google isteği, 30 gün önbellek). */
async function yolIslemi(istek: Request, k: Kullanici, tripId: string, kalkis: unknown): Promise<Response> {
  const url = Deno.env.get('SUPABASE_URL')!;
  const kullanici = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: istek.headers.get('authorization')! } },
  });
  // RLS: üye değilse satır dönmez. Varış şehri istemciden alınmaz.
  const { data: seyahat, error: uyelikHatasi } = await kullanici.from('trips').select('id, city_place_id').eq('id', tripId).maybeSingle();
  if (uyelikHatasi) return hata('seyahat okunamadı', 500);
  if (!seyahat) return hata('seyahat bulunamadı', 404);
  // K2: seyahatin şehri tanımsızsa (kimliği yok ya da biçimi tanınmıyor) istemcinin yolladığı değer suçlanmaz.
  if (!placeIdGecerli(seyahat.city_place_id)) return hata('seyahatin şehri tanımsız', 422);
  if (!placeIdGecerli(kalkis)) return hata('kalkış şehri geçersiz');
  const cift = ciftAnahtari(kalkis, seyahat.city_place_id);
  // Aynı şehir: yol yok, Google'a gidilmez (Parça 2'de giriş zaten gizli, KK1).
  if (!cift) return json({ yol: null, onbellek: true, ayni_sehir: true });

  const servis = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: eski, error: okumaHatasi } = await servis
    .from('yol_mesafeleri')
    .select('metre, saniye, fetched_at')
    .eq('yer_a', cift.yer_a)
    .eq('yer_b', cift.yer_b)
    .maybeSingle();
  if (okumaHatasi) return hata('önbellek okunamadı', 500);
  // ≤ 30 günlük satır sayaçtan önce döner: günlük sınır doluyken de önbellekteki yol verilir (K2). Süresi geçmiş satır hiçbir
  // yolda istemciye dönmez (Ö2).
  if (tazeMi(eski as YolSatiri | null, Date.now())) return json({ yol: yolCevabi(eski as YolSatiri), onbellek: true });

  const sinir = await sinirKontrol(k, 'rota', 1);
  if (sinir) return sinir;
  try {
    const yol = await sehirlerArasiYol(cift.yer_a, cift.yer_b);
    const satir = { ...cift, metre: yol?.meters ?? null, saniye: yol?.seconds ?? null, fetched_at: new Date().toISOString() };
    // Yazılamazsa cevap yine döner (Google faturalandı); hata kodu loglanır (içerik değil). Sıra kuralı CHECK'le aynı: ciftAnahtari
    // JS `<` (kod birimi), sütunlar collate "C".
    const { error } = await servis.from('yol_mesafeleri').upsert(satir, { onConflict: 'yer_a,yer_b' });
    if (error) console.error('yol_mesafeleri upsert', error.code ?? '', error.message);
    return json({ yol: yolCevabi(satir), onbellek: false });
  } catch (e) {
    if (e instanceof GoogleHatasi) {
      console.error('route-legs yol google', e.durum, e.message);
      // Süresi geçmiş satır sunulmaz (Ö2); istemci yolu bilemez, kart "yüklenemedi" gösterir (Parça 2).
      return json({ yol: null, onbellek: false, eksik: true });
    }
    console.error('route-legs yol', e);
    return hata('sunucu hatası', 500);
  }
}
