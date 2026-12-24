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
// (computeRoutes DRIVE, #759 KK5: ayrı `yol` sayacında 1; kullanıcı başına günde 20); yalnız metre ve saniye `yol_mesafeleri`ne yazılır (≤ 30 gün).
// #1396 KK1: loglara yalnız etiket + hata kodu / HTTP durumu / hata türü girer (`arkaPlan.ts` gibi); hata metni, Google cevabı,
// ham hata nesnesi yazılmaz.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { arkaPlandaYaz, hataTuru } from '../_shared/arkaPlan.ts';
import { GoogleHatasi } from '../_shared/google.ts';
import { govde, hata, json, kullaniciDogrula, type Kullanici } from '../_shared/http.ts';
import { anahtarAl, noktalariCoz, noktalariOku } from '../_shared/rotaNoktalari.ts';
import { rotaBacagi, sehirlerArasiYol, type Nokta, type RotaBacagi, type RotaModu } from '../_shared/routes.ts';
import {
  arabaHemenMi,
  onbellekSuzgeci,
  rotaIstekPlani,
  rotaYokArabaSorulacak,
  rotaYokArgumani,
  sorulacaklar,
  TAKSI_ESIGI_SN,
  yeniBacakYolu,
  type OnbellekSatiri,
} from '../_shared/rotaYok.ts';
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
  // #1330 KK4: üye olmayan istekte de ~4 DB okuması yapılır (sonuçları kullanılmadan atılır) — gecikme kazancı için bilinçli kabul.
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
  // aşınca çıkan araba isteği ayrıca 1 sayılır, sığmazsa yalnız yürüyüş döner. Plan saf yardımcıda (`rotaIstekPlani`, Jest sınar).
  const plan = rotaIstekPlani(
    bacaklar.map((b) => ({ cift: `${b.from.key}>${b.to.key}`, from: b.from, to: b.to })),
    { bilinen: karar.bilinen, rotaYokSatirlari, arabaSecili, aracIstendi },
  );
  if (plan.onceden > 0) {
    const sinir = await sinirKontrol(k, 'rota', plan.onceden);
    if (sinir) return sinir;
  }
  const onceSayildi = (b: IstekBacagi) => plan.onceSayildi(`${b.from.key}>${b.to.key}`);
  // #1321: yürüyüşü Google'a sorulacak ve kuş uçuşu yürüyüşü zaten 40 dk'nın üstüne çıkaran bacakların araba yolu kesin
  // istenecek (`aracGerekli`): yürüyüşün cevabını beklemeden onunla aynı anda istenir. Bu istekler eskiden yürüyüş geldikten sonra
  // tek tek sayılırdı; şimdi önceden, ayrı sayılır (aynı sayı). Sığmazsa eskisi gibi: araba yolu yürüyüşten sonra, sayılırsa alınır.
  const paralelAraba = plan.kesinAraba.length > 0 && !(await sinirKontrol(k, 'rota', plan.kesinAraba.length));
  const arabaHemen = (b: IstekBacagi) => arabaHemenMi(plan, `${b.from.key}>${b.to.key}`, paralelAraba);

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
  // #1400 KK3: Google dışı hata çalışma ortamına (ham mesajla) fırlatılmaz; türü loglanır, bütün bacaklar bitince (ve başarılı
  // bacaklar önbelleğe yazılınca, #1411 KK1) 500 döner.
  let beklenmeyenHata = false;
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
        if (!satir) {
          // #1321: araba yolu kesin gerekecekse (istendi, seçili ya da `kesinAraba`) yürüyüşle aynı anda istenir; `undefined` =
          // istenmedi. mode = otomatik öneri (40 dk üstü araba). #1330 KK1: aynı anda gelen araba yolu yürüyüş ≤ 40 dk olsa da
          // satıra yazılır (istek sayıldı, ücretlendi); ek Google isteği yok. #1348 KK1: akış `yeniBacakYolu`nda (Jest sınar).
          const y = await yeniBacakYolu({
            from_key: b.from.key,
            to_key: b.to.key,
            iste: (mod) => rotaBacagi(b.from, b.to, mod),
            arabaHemen: arabaHemen(b),
            aracGerekli: (sn) => aracGerekli(b, sn),
            // Yeni yürüyüş 40 dk'yı aştıysa ve araba yolu aynı anda istenmediyse bu araba isteği önceden sayılmadı.
            arabaSayildi: async () => onceSayildi(b) || !(await sinirKontrol(k, 'rota', 1)),
          });
          if (!y.satir) {
            const arac = y.arac;
            yeniRotaYok.push(cift);
            // #1025 KK5: araba seçiliyse araba yolu yine alınır (önceden 1 + 1 sayıldı; seçili bacakta yürüyüşle aynı anda geldi).
            if (arabaSecili.has(cift)) rotasizArabaEkle(b, -1, -1, arac !== undefined ? arac : await rotaBacagi(b.from, b.to, 'DRIVE'));
            // #1321: araba yolu istendiyse (seçici açık, `arac`) yürüyüşle aynı anda gelen yol cevaba da girer (seçicide araba süresi).
            else if (aracIstendi) rotasizArabaEkle(b, -1, -1, arac ?? null);
            // #1321: kesin araba bacağında aynı anda alınan yol boşa gitmez — cevaba girmez (araba ne seçili ne istendi) ama bayraklı
            // satırın araba yolu önbelleğine yazılır; bacakta sonra araba seçilirse Google'a yeniden gidilmez.
            else if (arac) yeniAraba.push(rotasizBacak(b, -1, -1, arac.seconds, arac.meters, arac.polyline));
            return;
          }
          yeni.push(y.satir);
          return;
        }
        // Önbellekteki bacak: araba yolu gerekip eksikse alınır (önceden sayıldı, `rotaIstekPlani`).
        if (!aracGerekli(b, satir.seconds) || satir.drive_polyline) return;
        const arac = await rotaBacagi(b.from, b.to, 'DRIVE');
        if (arac) satir = { ...satir, drive_seconds: arac.seconds, drive_meters: arac.meters, drive_polyline: arac.polyline };
        yeni.push(satir);
      } catch (e) {
        if (e instanceof GoogleHatasi) {
          // #1396 KK1: loga yalnız HTTP durumu; Google'ın hata metni (istek gövdesi, kimlik) yazılmaz.
          console.error('route-legs google', e.durum);
          eksikler.push(cift);
        } else {
          console.error('route-legs', hataTuru(e));
          beklenmeyenHata = true;
        }
      }
    }),
  );
  // #1411 KK1: beklenmeyen hatada da bu istekte Google'dan başarıyla gelen bacaklar (`yeni`, `yeniAraba`, "rota yok") aşağıda
  // önbelleğe yazılır (istemci yeniden denerse Google'a tekrar gidilmez); cevap yine sabit metinli 500 (en sonda).
  for (const s of yeni) bilinen.set(`${s.from_key}>${s.to_key}`, s);
  if (yeni.length > 0) {
    const simdi = new Date().toISOString();
    // Gerçek yol gelince "rota yok" bayrağı kalkar. #1046 KK1: önbellekten gelen bacağa (yalnız araba yolu eklendi) damgalar
    // korunur: süre/mesafe matrisin yaşında, yol en eski parçasının (yürüme yolu) yaşında kalır; araba yolu en geç onunla boşalır.
    // #1375 KK2: yazım cevabı bekletmez (`arkaPlandaYaz`, Edge Runtime `waitUntil`); düşerse cevap aynı döner, loga yalnız hata
    // kodu girer. Satırlar cevaptan önce hazırlanır; bu çiftler bu istekte "rota yok" ya da araba güncellemesine girmez.
    const satirlar = yeni.map((s) => {
      const eski = karar.bilinen.get(`${s.from_key}>${s.to_key}`);
      return { trip_id: tripId, ...s, fetched_at: eski?.fetched_at ?? simdi, yol_fetched_at: eski?.yol_fetched_at ?? simdi, rota_yok_at: null };
    });
    arkaPlandaYaz('walk_cache upsert (route-legs)', () => servis.from('walk_cache').upsert(satirlar, { onConflict: 'trip_id,from_key,to_key' }));
  }
  if (yeniRotaYok.length > 0) {
    // Satır yoksa yalnız anahtar + bayrak; varsa yalnız bayrak (route-matrix'in süresi ve yaşı korunur).
    const { error } = await servis.rpc('walk_cache_rota_yok', { p_trip: tripId, p_ciftler: rotaYokArgumani(yeniRotaYok) });
    if (error) console.error('walk_cache_rota_yok (route-legs)', error.code ?? 'kodsuz');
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
        if (error) console.error('walk_cache araba (route-legs, rota yok)', error.code ?? 'kodsuz');
      }),
    );
  }
  if (beklenmeyenHata) return hata('sunucu hatası', 500);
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

  // #759 KK5: kalkış istemciden gelen serbest bir şehir; şehir çifti başına ayrı, küçük günlük sınır (`yol`, sinir.ts).
  const sinir = await sinirKontrol(k, 'yol', 1);
  if (sinir) return sinir;
  try {
    const yol = await sehirlerArasiYol(cift.yer_a, cift.yer_b);
    const satir = { ...cift, metre: yol?.meters ?? null, saniye: yol?.seconds ?? null, fetched_at: new Date().toISOString() };
    // Yazılamazsa cevap yine döner (Google faturalandı); yalnız hata kodu loglanır (#1396 KK1: mesaj değil). Sıra kuralı CHECK'le
    // aynı: ciftAnahtari JS `<` (kod birimi), sütunlar collate "C".
    const { error } = await servis.from('yol_mesafeleri').upsert(satir, { onConflict: 'yer_a,yer_b' });
    if (error) console.error('yol_mesafeleri upsert', error.code ?? 'kodsuz');
    return json({ yol: yolCevabi(satir), onbellek: false });
  } catch (e) {
    if (e instanceof GoogleHatasi) {
      console.error('route-legs yol google', e.durum);
      // Süresi geçmiş satır sunulmaz (Ö2); istemci yolu bilemez, kart "yüklenemedi" gösterir (Parça 2).
      return json({ yol: null, onbellek: false, eksik: true });
    }
    // #1396 KK1: ham hata değil, yalnız türü (`TypeError` gibi).
    console.error('route-legs yol', hataTuru(e));
    return hata('sunucu hatası', 500);
  }
}
