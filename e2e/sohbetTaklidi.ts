// #657 KK3: katıldıktan sonra sohbet (mesaj, canlılık) ve fotoğraf yükleme için Supabase taklidinin seyahat ekleri. Sentetik
// "Test · davet-550" seyahati, iki üye, durumlu `mesajlar` tablosu, `sohbet` kovası ve realtime (Phoenix) yuvası. Gerçek veri
// ve Google verisi yok (konum boş). `supabaseTaklidi`'nden SONRA kurulur: Playwright son kurulan yönlendirmeyi önce dener;
// burada karşılanmayan istek `fallback` ile genel taklide düşer.
import type { Page, WebSocketRoute } from '@playwright/test';

import { DAVET_TOKENI, DAVET_OZETI, SEYAHAT, SUPABASE, oturum } from './supabaseTaklidi';

export const DIGER_KULLANICI = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';

const SEYAHAT_SATIRI = {
  id: SEYAHAT,
  name: DAVET_OZETI.name,
  city_label: DAVET_OZETI.city_label,
  city_place_id: null,
  country_code: 'TR',
  lat: null,
  lng: null,
  tz: 'Europe/Istanbul',
  start_date: DAVET_OZETI.start_date,
  end_date: DAVET_OZETI.end_date,
  day_start: '09:00:00',
  day_end: '21:00:00',
  invite_token: DAVET_TOKENI,
  kaynak_paylasim: null,
};

const UYELER = [
  { trip_id: SEYAHAT, user_id: DIGER_KULLANICI, guest: false, display_name: 'Deneme', role: 'owner', joined_at: '2026-11-01T10:00:00Z', joined_via: 'app', landed_at: null },
  { trip_id: SEYAHAT, user_id: oturum().user.id, guest: false, display_name: 'Test Kişi', role: 'member', joined_at: '2026-11-02T10:00:00Z', joined_via: 'web', landed_at: null },
];

export type Mesaj = { id: string; trip_id: string; user_id: string | null; tur: string; metin: string; place_id: string | null; oylama_id: string | null; foto_yolu: string | null; created_at: string; silindi_at: string | null };
export type Dosya = { kova: string; yol: string; tur: string; govde: Buffer };
/** Realtime yuvasına gelen katılım (phx_join) ve kanal başına sunucunun verdiği postgres_changes kimlikleri. */
export type Kanal = { topic: string; joinRef: string | null; tablolar: { id: number; table: string; event: string; filter?: string }[] };

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

export type SohbetTaklidi = {
  mesajlar: Mesaj[];
  dosyalar: Dosya[];
  kanallar: Kanal[];
  /** Başka bir üyenin mesajını tabloya yazar ve realtime ile `INSERT` olayını yayınlar (gerçek sunucudaki gibi). */
  digerYazar: (metin: string) => void;
};

let sayac = 0;
const yeniMesaj = (m: Partial<Mesaj> & { user_id: string | null }): Mesaj => ({
  id: `00000000-0000-4000-8000-${String(++sayac).padStart(12, '0')}`,
  trip_id: SEYAHAT,
  tur: 'metin',
  metin: '',
  place_id: null,
  oylama_id: null,
  foto_yolu: null,
  created_at: new Date().toISOString(),
  silindi_at: null,
  ...m,
});

/** Phoenix serileştirmesi: vsn 2.0.0 dizi `[join_ref, ref, topic, event, payload]`, vsn 1.0.0 nesne. */
function coz(ham: string | Buffer): { joinRef: string | null; ref: string | null; topic: string; event: string; payload: Record<string, unknown>; dizi: boolean } | null {
  try {
    const v = JSON.parse(String(ham));
    if (Array.isArray(v)) return { joinRef: v[0], ref: v[1], topic: v[2], event: v[3], payload: v[4] ?? {}, dizi: true };
    return { joinRef: v.join_ref ?? null, ref: v.ref ?? null, topic: v.topic, event: v.event, payload: v.payload ?? {}, dizi: false };
  } catch {
    return null;
  }
}
const yaz = (dizi: boolean, joinRef: string | null, ref: string | null, topic: string, event: string, payload: unknown) =>
  JSON.stringify(dizi ? [joinRef, ref, topic, event, payload] : { join_ref: joinRef, ref, topic, event, payload });

export async function sohbetTaklidi(page: Page): Promise<SohbetTaklidi> {
  const mesajlar: Mesaj[] = [];
  const dosyalar: Dosya[] = [];
  const kanallar: Kanal[] = [];
  const yuvalar: { ws: WebSocketRoute; dizi: boolean }[] = [];

  await page.route(`${SUPABASE}/**`, async (route) => {
    const istek = route.request();
    const url = new URL(istek.url());
    const yol = url.pathname;
    const yontem = istek.method();
    const json = (govde: unknown, status = 200) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(govde) });
    if (yontem === 'OPTIONS') return route.fallback();
    const tek = (istek.headers()['accept'] ?? '').includes('vnd.pgrst.object');
    if (yol === '/rest/v1/trips' && url.searchParams.get('id') === `eq.${SEYAHAT}`) return json(tek ? SEYAHAT_SATIRI : [SEYAHAT_SATIRI]);
    if (yol === '/rest/v1/members') return json(UYELER);
    if (yol === '/rest/v1/mesajlar') {
      if (yontem === 'POST') {
        const govde = istek.postDataJSON() as Partial<Mesaj> | Partial<Mesaj>[];
        const yeniler = (Array.isArray(govde) ? govde : [govde]).map((m) => yeniMesaj({ ...m, user_id: oturum().user.id }));
        for (const m of yeniler) mesajlar.unshift(m);
        // #227: `insert().select('id').single()` eklenen satırı ister (Geri al gerçek kimliği siler).
        if (url.searchParams.get('select')) return route.fulfill({ status: 201, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(tek ? yeniler[0] : yeniler) });
        return route.fulfill({ status: 201, headers: CORS, body: '' });
      }
      if (yontem === 'GET') return json(mesajlar.filter((m) => m.trip_id === SEYAHAT));
    }
    // storage-js: yükleme POST /object/{kova}/{yol}, imzalı adres POST /object/sign/{kova}/{yol}, dosya GET o adres.
    const imza = yol.match(/^\/storage\/v1\/object\/sign\/([^/]+)\/(.+)$/);
    if (imza && yontem === 'POST') return json({ signedURL: `/object/sign/${imza[1]}/${imza[2]}?token=taklit` });
    if (imza && yontem === 'GET') {
      const d = dosyalar.find((f) => f.kova === imza[1] && f.yol === decodeURIComponent(imza[2]));
      return d ? route.fulfill({ status: 200, headers: { ...CORS, 'content-type': d.tur }, body: d.govde }) : json({ error: 'not_found' }, 404);
    }
    const yukleme = yol.match(/^\/storage\/v1\/object\/([^/]+)\/(.+)$/);
    if (yukleme && (yontem === 'POST' || yontem === 'PUT')) {
      const [, kova, dosyaYolu] = yukleme;
      dosyalar.push({ kova, yol: decodeURIComponent(dosyaYolu), tur: istek.headers()['content-type'] ?? '', govde: istek.postDataBuffer() ?? Buffer.alloc(0) });
      return json({ Id: `dosya-${dosyalar.length}`, Key: `${kova}/${dosyaYolu}` });
    }
    if (yol === '/storage/v1/object/sohbet' && yontem === 'DELETE') return json([]);
    return route.fallback();
  });

  // Realtime: supabase-js'in Phoenix yuvası (wss://…/realtime/v1/websocket). Katılım (phx_join) postgres_changes bağlarına
  // sunucu kimliği verilerek yanıtlanır; yürek atışı (heartbeat) yanıtlanır.
  await page.routeWebSocket(/\/realtime\/v1\/websocket/, (ws) => {
    const yuva = { ws, dizi: true };
    yuvalar.push(yuva);
    ws.onMessage((ham) => {
      const m = coz(ham);
      if (!m) return;
      yuva.dizi = m.dizi;
      if (m.event === 'heartbeat') return ws.send(yaz(m.dizi, null, m.ref, m.topic, 'phx_reply', { status: 'ok', response: {} }));
      if (m.event === 'phx_join') {
        const baglar = ((m.payload.config as { postgres_changes?: { event: string; schema: string; table: string; filter?: string }[] })?.postgres_changes ?? []).map((b, i) => ({
          ...b,
          id: kanallar.length * 100 + i + 1,
        }));
        kanallar.push({ topic: m.topic, joinRef: m.joinRef, tablolar: baglar.map(({ id, table, event, filter }) => ({ id, table, event, filter })) });
        return ws.send(yaz(m.dizi, m.joinRef, m.ref, m.topic, 'phx_reply', { status: 'ok', response: { postgres_changes: baglar } }));
      }
      if (m.event === 'phx_leave') return ws.send(yaz(m.dizi, m.joinRef, m.ref, m.topic, 'phx_reply', { status: 'ok', response: {} }));
      // access_token vb.: yanıt beklenmez.
    });
  });

  const digerYazar = (metin: string) => {
    const kayit = yeniMesaj({ user_id: DIGER_KULLANICI, metin });
    mesajlar.unshift(kayit);
    for (const k of kanallar) {
      const baglar = k.tablolar.filter((b) => b.table === 'mesajlar').map((b) => b.id);
      if (!baglar.length) continue;
      const payload = {
        ids: baglar,
        data: { schema: 'public', table: 'mesajlar', commit_timestamp: kayit.created_at, type: 'INSERT', record: kayit, columns: [], errors: null },
      };
      for (const y of yuvalar) y.ws.send(yaz(y.dizi, k.joinRef, null, k.topic, 'postgres_changes', payload));
    }
  };

  return { mesajlar, dosyalar, kanallar, digerYazar };
}
