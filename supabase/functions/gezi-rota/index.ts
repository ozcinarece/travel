// gezi-rota — #192: önerilen gezinin bir günü için GERÇEK yol (Routes API computeRoutes WALK, ara noktalı tek istek). İstek:
// { gezi_gun_id }. Günün ardışık durakları arasındaki bacakların hepsi önbellekte (gezi_rota_onbellek, ≤ 30 gün) varsa Google'a
// gidilmez; biri bile eksik ya da eskiyse gün tek istekte yeniden hesaplanır ve yazılır (service_role). #311 KK2: varış durağının
// `gelis`'i doluysa bacak modu odur ("arac" → DRIVE, "yuru" → WALK); boşsa yürüyüşü 40 dk'yı aşan bacak DRIVE (mevcut bacak
// modu kuralı; route-legs ile aynı eşik). DRIVE bacağı ayrıca araç rotasıyla alınır. Yayınlı gezide herkes (anon dahil)
// çağırabilir; yayınlanmamış gezide (BO önizleme) yalnız admin. Cevap yalnız çağırana döner.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { GoogleHatasi, hataLogu } from '../_shared/google.ts';
import { govde, hata, json, onKontrol } from '../_shared/http.ts';
import { GEZI_ROTA_DURAK_SUTUNLARI, gelisleCelisir, geziBacakModu, geziRotaCiftleri, rotaSatiriAlanlari, type GeziDuraklari } from '../_shared/geziRotaCiftleri.ts';
import { gunRotasi, rotaBacagi, type Nokta } from '../_shared/routes.ts';
import { sayacli } from '../_shared/sayac.ts';

type Istek = { gezi_gun_id: string };

/** gezi_rota_onbellek satırı (istemciye aynı biçimde döner). */
type Satir = {
  gezi_gun_id: string;
  kimden_durak_id: string;
  kime_durak_id: string;
  mod: 'WALK' | 'DRIVE';
  polyline: string;
  saniye: number;
  metre: number;
  arac_saniye: number | null;
  arac_metre: number | null;
  arac_polyline: string | null;
  fetched_at: string;
};

const ONBELLEK_GUN = 30;
const SUTUNLAR = 'gezi_gun_id, kimden_durak_id, kime_durak_id, mod, polyline, saniye, metre, arac_saniye, arac_metre, arac_polyline, fetched_at';

Deno.serve(sayacli('gezi-rota', async (istek) => {
  const on = onKontrol(istek);
  if (on) return on;
  const g = await govde<Istek>(istek);
  const gunId = typeof g.gezi_gun_id === 'string' ? g.gezi_gun_id : '';
  if (!/^[0-9a-f-]{36}$/.test(gunId)) return hata('gezi_gun_id geçersiz');

  const url = Deno.env.get('SUPABASE_URL')!;
  const servis = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  // Gün + duraklar (sıralı) ve yetki: yayınlı gezi herkese, taslak yalnız admine. #709 KK2: durak sütunları açık listeyle
  // (`gelis` dahil); fonksiyon migration'dan sonra dağıtıldığı için sütun her zaman var.
  const { data: gun, error: gunHata } = await servis
    .from('gezi_gunleri')
    .select(`id, gezi_id, gezi_duraklari!gezi_duraklari_gezi_gun_id_fkey(${GEZI_ROTA_DURAK_SUTUNLARI})`)
    .eq('id', gunId)
    .maybeSingle();
  if (gunHata) return hata('sunucu hatası', 500);
  if (!gun) return hata('gün bulunamadı', 404);
  const { data: yayinda } = await servis.rpc('gezi_yayinda', { p_gezi: gun.gezi_id });
  if (!yayinda) {
    const kullanici = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: istek.headers.get('authorization')! } } });
    const { data: admin } = await kullanici.rpc('is_admin');
    if (admin !== true) return hata('gün bulunamadı', 404);
  }

  // #205 Parça 1: konumu boşalmış durak (gece temizliği) rotaya girmez; yalnız iki ucu da konumlu ardışık çiftler hesaplanır.
  const { konumlu, ciftler } = geziRotaCiftleri((gun.gezi_duraklari ?? []) as GeziDuraklari[]);
  if (ciftler.length === 0) return json({ bacaklar: [] });

  // Önbellek. Hesap gerekmez: (a) bütün bacaklar taze, ya da (b) gün bu 30 gün içinde hesaplanmış — satırların hepsi taze ve
  // güncel çiftlere ait (duraklar değişince tetikleyici günü boşaltır) ama bazı bacakların yolu Google'da çıkmamış. (b) olmasa
  // yolu olmayan bacak her açılışta Google'a yeniden sorulurdu (KK8).
  const sinir = Date.now() - ONBELLEK_GUN * 24 * 60 * 60 * 1000;
  const { data: eski } = await servis.from('gezi_rota_onbellek').select(SUTUNLAR).eq('gezi_gun_id', gunId);
  const anahtar = (k: string, z: string) => `${k}>${z}`;
  const guncel = new Set(ciftler.map((c) => anahtar(c.a.id, c.b.id)));
  const onceki = (eski ?? []) as Satir[];
  const taze = onceki.filter((s) => Date.parse(s.fetched_at) >= sinir);
  // #311: satırın modu durağın `gelis`'iyle çelişiyorsa (gelis sonradan yazıldı) o satır yok sayılır, gün yeniden hesaplanır.
  const gelisi = new Map(ciftler.map((c) => [anahtar(c.a.id, c.b.id), c.b.gelis]));
  const uyumlu = taze.filter((s) => !gelisleCelisir(gelisi.get(anahtar(s.kimden_durak_id, s.kime_durak_id)), s.mod));
  const bilinen = new Map(uyumlu.map((s) => [anahtar(s.kimden_durak_id, s.kime_durak_id), s]));
  const hazir = ciftler.map((c) => bilinen.get(anahtar(c.a.id, c.b.id)));
  const tamam = hazir.every(Boolean);
  const hesaplanmis = onceki.length > 0 && uyumlu.length === onceki.length && onceki.every((s) => guncel.has(anahtar(s.kimden_durak_id, s.kime_durak_id)));
  if (tamam || hesaplanmis) return json({ bacaklar: hazir.filter(Boolean), onbellek: true, ...(tamam ? {} : { eksik: true }) });

  // Gün tek istekte (11 bacaktan uzunsa parçalı) yeniden hesaplanır; DRIVE bacağı (gelis "arac" ya da gelis boşken 40 dk'yı aşan)
  // için ayrıca araç rotası (alınamazsa yürüyüş yolu yine yazılır; istemci araç bacağını araç hızıyla tahmin eder, #311 KK3).
  // #709 KK3: `gelis: "arac"` bacağının yürüyüş yolu çıkmasa da araç rotası istenir. Ek istek o bacak için günün yeniden
  // hesaplandığı turda en çok 1; satır yazıldığı için 30 gün yeniden sorulmaz.
  try {
    const nokta = (d: { id: string; lat: number; lng: number }): Nokta => ({ key: d.id, lat: d.lat, lng: d.lng });
    const yuruyus = await gunRotasi(konumlu.map(nokta), 'WALK');
    const simdi = new Date().toISOString();
    const satirlar = (
      await Promise.all(
        ciftler.map(async ({ a, b, bacak }): Promise<Satir | null> => {
          const w = yuruyus[bacak];
          const mod = geziBacakModu(b.gelis, w?.seconds ?? null);
          if (!w && mod !== 'DRIVE') return null;
          let arac: Awaited<ReturnType<typeof rotaBacagi>> = null;
          if (mod === 'DRIVE') {
            try {
              arac = await rotaBacagi(nokta(a), nokta(b), 'DRIVE');
            } catch (e) {
              if (!(e instanceof GoogleHatasi)) throw e;
              hataLogu('gezi-rota google (DRIVE)', e);
            }
          }
          // route-legs ile aynı anlam: mode öneridir (gelis ya da 40 dk kuralı); araç yolu ayrı sütunlarda.
          const alanlar = rotaSatiriAlanlari(mod, w, arac);
          if (!alanlar) return null;
          return { gezi_gun_id: gunId, kimden_durak_id: a.id, kime_durak_id: b.id, ...alanlar, fetched_at: simdi };
        }),
      )
    ).filter((x): x is Satir => !!x);
    // Günün eski satırları (sırası değişmiş çiftler dahil) atılır, yenileri yazılır. Yazılamazsa cevap yine döner.
    // Aynı anda açan iki kişi yarışırsa upsert çakışmaz (son yazan kalır).
    const { error: silHata } = await servis.from('gezi_rota_onbellek').delete().eq('gezi_gun_id', gunId);
    const { error: yazHata } =
      silHata || satirlar.length === 0 ? { error: silHata } : await servis.from('gezi_rota_onbellek').upsert(satirlar, { onConflict: 'gezi_gun_id,kimden_durak_id,kime_durak_id' });
    // #1426 KK2: PostgREST metni girilen değeri taşıyabilir; loga yalnız kod.
    if (yazHata) console.error('gezi-rota yazım', yazHata.code ?? 'kodsuz');
    return json({ bacaklar: satirlar, onbellek: false, ...(satirlar.length < ciftler.length ? { eksik: true } : {}) });
  } catch (e) {
    if (e instanceof GoogleHatasi) {
      hataLogu('gezi-rota google', e);
      // Kısmi önbellek varsa onu döndür; istemci eksik bacakları düz çizgiyle gösterir.
      return json({ bacaklar: hazir.filter(Boolean), onbellek: true, eksik: true });
    }
    hataLogu('gezi-rota', e);
    return hata('sunucu hatası', 500);
  }
}));
