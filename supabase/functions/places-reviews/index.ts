// places-reviews — #80 KK8: mekan panelinin Yorumlar sekmesi. Yalnız sekmeye dokununca çağrılır; Google en fazla 5 yorum
// verir (ek sayfa yok). #321 KK1: yorumlar sunucuda tutulmaz (ne izolat belleğinde ne DB'de; PRD §7); istemci yalnız bellekte.
// #142 KK3: Google'a gitmeden önce günlük sınır (yorum_kotasi: api_sayac × panel ayarı `yorum_gunluk_sinir`); doluysa
// boş bir yorum özeti + `sinir: true` döner (eski uygulama sürümleri de çökmeden boş sekme gösterir; yenisi "Google'da aç").
// Kota cevabı izolatta 60 sn tutulur. Bilinçli olarak gevşek (fail-open): kota okunamazsa ya da ayar tamsayı değilse istek
// engellenmez; birden çok izolat aynı anda çalışırsa sınır birkaç istek aşılabilir.
import { GoogleHatasi, yorumDetay } from '../_shared/google.ts';
import { govde, hata, json, kullaniciDogrula } from '../_shared/http.ts';
import { sayacli } from '../_shared/sayac.ts';
import { sinirKontrol } from '../_shared/sinir.ts';

type Istek = { id: string };

const KOTA_TTL_MS = 60 * 1000;
let kota: { zaman: number; kullanilan: number; sinir: number | null } | null = null;
// Bu izolatın henüz sayaca yazılmamış istekleri de sayılır (kota okumasından sonra yapılanlar).
let kotaSonrasi = 0;

const kotaSonucu = () => !kota || kota.sinir === null || kota.kullanilan + kotaSonrasi < kota.sinir;

async function kotaVar(): Promise<boolean> {
  const simdi = Date.now();
  if (kota && simdi - kota.zaman < KOTA_TTL_MS) return kotaSonucu();
  const url = Deno.env.get('SUPABASE_URL');
  const anahtar = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anahtar) return true;
  try {
    const cevap = await fetch(`${url}/rest/v1/rpc/yorum_kotasi`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: anahtar, authorization: `Bearer ${anahtar}` },
      body: '{}',
    });
    if (!cevap.ok) throw new Error(`${cevap.status}`);
    const k = (await cevap.json()) as { kullanilan: number; sinir: number | null };
    kota = { zaman: simdi, kullanilan: k.kullanilan, sinir: k.sinir };
    kotaSonrasi = 0;
    return kotaSonucu();
  } catch (e) {
    // Kota okunamazsa yorumlar engellenmez (sayaç yine yazılır).
    console.error('yorum_kotasi', e);
    return true;
  }
}

Deno.serve(sayacli('places-reviews', async (istek) => {
  const k = await kullaniciDogrula(istek);
  if (k instanceof Response) return k;
  const g = await govde<Istek>(istek);
  if (typeof g.id !== 'string' || !g.id) return hata('id gerekli');
  const sinir = await sinirKontrol(k, 'details');
  if (sinir) return sinir;
  if (!(await kotaVar())) return json({ place_id: g.id, puan: null, puan_sayisi: null, yorumlar: [], sinir: true });
  try {
    kotaSonrasi += 1;
    return json(await yorumDetay(g.id));
  } catch (e) {
    if (e instanceof GoogleHatasi) {
      console.error('places-reviews google', e.durum, e.message);
      return hata('yorumlar şu an alınamıyor', 502);
    }
    console.error('places-reviews', e);
    return hata('sunucu hatası', 500);
  }
}));
