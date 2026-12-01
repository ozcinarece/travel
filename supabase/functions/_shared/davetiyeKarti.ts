// #667 KK2: davetiye kartının önizleme görseli (Open Graph, 1200×630) için saf yardımcılar. Deno'ya bağlı değil: istemci
// testleri (src/features/davet/__tests__/davetiyeGorsel667.test.ts) doğrudan içe aktarır ve uygulamanın kartıyla
// (`src/components/plan/DavetiyeKarti.tsx`, `src/features/plan/planHazir.ts`) karşılaştırır.
//
// Kart, uygulamadaki `DavetiyeKarti`'nin birebir kopyasıdır (kanvas `Plan_v13_Hazir`): ölçüler mantıksal birimde aynı,
// görselde `olcek` ile büyütülür; "Planın hazır" ekranındaki gibi beyaz zeminde, gölgeli, ortada. Metinler `tr.json`'daki
// karşılıklarıyla aynıdır (test denetler). Davet edenin adı ve yüzü görselde YOK: görsel WhatsApp gibi üçüncü tarafların
// sunucularına gider (#231 gizlilik kararı); kart bu durumda uygulamadaki "davet eden yok" haliyle çizilir (boş gün metni tek
// başına). Google verisi yok: kapak şehrin editör kapağı (Commons ya da kendi fotoğrafımız), metinler bizim verimiz.

/** Görünüm değişince artır: önbellek anahtarına girer, eski görseller yeniden üretilir. */
export const GORSEL_SURUMU = 'v2';
export const GORSEL = { genislik: 1200, yukseklik: 630 } as const;

/** tr.json karşılıkları (planV13.gunNo, planV13.hazir.*, plan.hepsiAtlandi, kapak.*). */
export const METIN = {
  gunNo: '{n}. gün',
  bos: 'Boş',
  cubukAlt: '{n} durak · {saat} sa',
  hepsiAtlandi: 'Hepsi atlandı',
  gunSayisi: '{n} gün',
  bosGunler: '{gunler} günü birlikte dolduralım',
  atif: 'Foto: {yazar}',
  atifLisans: '· {lisans}',
  atifTripmate: 'Foto: Tripmate',
} as const;

/** src/theme.ts karşılıkları. */
export const RENK = {
  zemin: '#ffffff',
  metin: '#0e1430',
  ana: '#152a6b',
  ikincil: '#5B6178',
  haritaZemin: '#EEF0F4',
  bosKenar: '#9AA6C8',
  cubukIz: '#E8EBF2',
  /** Gölge rengi (planV13.hazir.kartGolge: 0 6 24 %12). */
  golge: 'rgba(14,20,48,0.12)',
  atif: 'rgba(255,255,255,0.85)',
  kamera: '#9AA1B2',
  /** theme.gunRenkleri (#310 KK7). */
  gunler: ['#2350c4', '#7a3fc0', '#b3305e', '#0e6a85', '#6b5a1e', '#3e4a63'],
} as const;

/** SeyahatKapagi.KAPAK_TONLARI: [gökyüzü, toprak başı, toprak sonu]. */
export const KAPAK_TONLARI: readonly (readonly [string, string, string])[] = [
  ['#CFE0F2', '#E8D3BC', '#D9B894'],
  ['#D6E2F0', '#B9C7D9', '#8EA2BC'],
  ['#D8E7F3', '#C9DDC2', '#9FC08F'],
  ['#F3D9C4', '#E7B892', '#C98A5E'],
];

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const AYLAR_KISA = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const GUN_KAPASITE_SA = 8;
const SATIR_BASI = 3;

function yaz(kalip: string, d: Record<string, string | number>): string {
  return kalip.replace(/\{(\w+)\}/g, (_, k: string) => String(d[k] ?? ''));
}

/** `davet_ozeti` cevabının görselin kullandığı kısmı. */
export type OzetGirdisi = {
  trip_id: string;
  name: string | null;
  city_label: string;
  start_date: string | null;
  end_date: string | null;
  day_count: number;
  gunler: { index: number; durak: number; etkin?: number; dakika?: number }[];
  kart?: { index: number; durak: number; saat: number; oran: number; hepsi_atlandi: boolean }[] | null;
  kapak_url?: string | null;
  kapak_atif?: unknown;
};

export type GorselCubugu = { index: number; etiket: string; alt: string; oran: number; renk: string; bos: boolean };

export type KartModeli = {
  ad: string;
  tarih: string;
  cubuklar: GorselCubugu[];
  bosMetni: string | null;
  /** Kapak fotoğrafı adresi (izinli kaynak) ve atıf satırı; yoksa yer tutucu tonu. */
  kapak: { url: string; atif: string | null } | null;
  ton: number;
};

function tarihAraligi(start: string, end: string): string {
  const [by, ba, bg] = start.split('-').map(Number);
  const [sy, sa, sg] = end.split('-').map(Number);
  if (start === end) return `${bg} ${AYLAR[ba - 1]}`;
  if (by === sy && ba === sa) return `${bg}–${sg} ${AYLAR[ba - 1]}`;
  if (by === sy) return `${bg} ${AYLAR_KISA[ba - 1]} – ${sg} ${AYLAR_KISA[sa - 1]}`;
  return `${bg} ${AYLAR_KISA[ba - 1]} ${by} – ${sg} ${AYLAR_KISA[sa - 1]} ${sy}`;
}

function saatSayisi(saat: number): string {
  return String(saat).replace('.', ',');
}

/** planHazir.ozetCubuklari'nin aynısı (kart sayıları; kart eski ya da yoksa süre toplamı yedeği; durağı olmayan gün boş). */
export function gorselCubuklari(gunler: OzetGirdisi['gunler'], kart: OzetGirdisi['kart']): GorselCubugu[] {
  const kartta = new Map((kart ?? []).map((k) => [k.index, k]));
  const kur = (index: number, durak: number, saat: number, oran: number, bos: boolean, hepsiAtlandi: boolean): GorselCubugu => ({
    index,
    etiket: yaz(METIN.gunNo, { n: index }),
    alt: bos ? METIN.bos : hepsiAtlandi ? METIN.hepsiAtlandi : yaz(METIN.cubukAlt, { n: durak, saat: saatSayisi(saat) }),
    oran,
    renk: RENK.gunler[(index - 1) % RENK.gunler.length],
    bos,
  });
  return [...gunler]
    .sort((a, b) => a.index - b.index)
    .map((g) => {
      if (g.durak === 0) return kur(g.index, 0, 0, 0, true, false);
      const etkin = g.etkin ?? g.durak;
      const k = kartta.get(g.index);
      if (k && k.durak === etkin && k.hepsi_atlandi === (etkin === 0)) return kur(g.index, k.durak, k.saat, Math.min(1, Math.max(0, k.oran)), false, k.hepsi_atlandi);
      if (etkin === 0) return kur(g.index, 0, 0, 0, false, true);
      const saat = Math.round((g.dakika ?? 0) / 30) / 2;
      return kur(g.index, etkin, saat, Math.min(1, saat / GUN_KAPASITE_SA), false, false);
    });
}

/** planHazir.bosGunMetni'nin aynısı. */
export function bosGunMetni(cubuklar: Pick<GorselCubugu, 'index' | 'bos'>[]): string | null {
  const nolar = cubuklar.filter((c) => c.bos).map((c) => `${c.index}.`);
  if (nolar.length === 0) return null;
  const gunler = nolar.length === 1 ? nolar[0] : `${nolar.slice(0, -1).join(', ')} ve ${nolar[nolar.length - 1]}`;
  return yaz(METIN.bosGunler, { gunler });
}

/** kapakAtfi.lisansKisaAdi'nin aynısı. */
function lisansKisaAdi(lisans: string | null): string | null {
  const l = lisans?.trim();
  if (!l) return null;
  if (/^cc0\b/i.test(l)) return 'CC0';
  if (/^(pd\b|public domain)/i.test(l)) return 'PD';
  const cc = /^cc[- ]by(-sa)?\b/i.exec(l);
  if (cc) return cc[1] ? 'CC BY-SA' : 'CC BY';
  return l;
}

/** KapakAtfi'nin `sade` satırı: "Foto: Tripmate" ya da "Foto: {yazar} · {lisans}"; atıf bozuksa null. */
export function atifMetni(ham: unknown): string | null {
  if (!ham || typeof ham !== 'object' || Array.isArray(ham)) return null;
  const a = ham as Record<string, unknown>;
  const yazar = typeof a.yazar === 'string' ? a.yazar.trim() : '';
  if (!yazar) return null;
  const kaynak = typeof a.kaynak_url === 'string' && /^https:\/\//.test(a.kaynak_url) ? a.kaynak_url : null;
  if (yazar === 'Tripmate' && !kaynak) return METIN.atifTripmate;
  const kisa = lisansKisaAdi(typeof a.lisans === 'string' ? a.lisans : null);
  return [yaz(METIN.atif, { yazar }), kisa ? yaz(METIN.atifLisans, { lisans: kisa }) : null].filter(Boolean).join(' ');
}

/**
 * Kapak yalnız editörün kaynaklarından indirilir: Commons ya da kendi `icerik` kovamız (yönetim panelinin kuralı,
 * `bannerAdresiGecerli`). `depo`: bu projenin Supabase adresi. Başka adres (Google dahil) indirilmez, yer tutucu çizilir.
 */
export function kapakAdresiUygun(adres: string | null | undefined, depo: string): boolean {
  if (!adres || adres.length > 500 || !/^(?:[A-Za-z0-9._~/:(),-]|%[0-9A-Fa-f]{2})+$/.test(adres) || /(\.\.|%2e|%2f|%5c|%25|\\)/i.test(adres)) return false;
  const kova = `${depo.replace(/\/+$/, '')}/storage/v1/object/public/icerik/`;
  return adres.startsWith('https://upload.wikimedia.org/wikipedia/commons/') || (/^https:\/\//.test(kova) && adres.startsWith(kova));
}

/**
 * Commons küçük resmi en çok bu genişlikte indirilir: kart kapağı görselde ~600 px; 1280 iki kat payla yeter ve çözülen
 * görüntü wasm belleğinde küçük kalır.
 */
export const COMMONS_THUMB_EN_GENIS = 1280;
const COMMONS_THUMB = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+\/(?:(?:lossy|lossless)-)?(?:page\d+-)?(\d{2,5})px-[^/]+$/;

/**
 * Önizleme görselinde kapak yalnız boyutu bilinen kaynaktan indirilir: kendi `icerik` kovamız ya da Commons'un küçük resmi
 * (`/thumb/…/<genişlik>px-…`, en çok `COMMONS_THUMB_EN_GENIS`). Commons'un özgün dosyası (boyutu ve biçimi belirsiz;
 * WebP/TIFF, çok büyük JPEG) indirilmez, kart kapaksız (yer tutucuyla) çizilir. Önce `kapakAdresiUygun` (izin listesi).
 */
export function kapakIndirilebilir(adres: string | null | undefined, depo: string): boolean {
  if (!kapakAdresiUygun(adres, depo)) return false;
  if (!adres!.startsWith('https://upload.wikimedia.org/')) return true;
  const m = COMMONS_THUMB.exec(adres!);
  return !!m && Number(m[1]) <= COMMONS_THUMB_EN_GENIS;
}

/** SeyahatKapagi.kapakTonu'nun aynısı (seyahat kimliğinden kararlı ton). */
export function kapakTonu(kimlik: string): number {
  let h = 0;
  for (let i = 0; i < kimlik.length; i++) h = (h * 31 + kimlik.charCodeAt(i)) >>> 0;
  return h % KAPAK_TONLARI.length;
}

export function kartModeli(o: OzetGirdisi, depo: string): KartModeli {
  const cubuklar = gorselCubuklari(o.gunler, o.kart);
  const gun = yaz(METIN.gunSayisi, { n: o.day_count });
  const kapakUrl = typeof o.kapak_url === 'string' ? o.kapak_url : null;
  return {
    ad: o.name?.trim() || o.city_label,
    tarih: o.start_date && o.end_date ? `${tarihAraligi(o.start_date, o.end_date)} · ${gun}` : gun,
    cubuklar,
    bosMetni: bosGunMetni(cubuklar),
    kapak: kapakUrl && kapakIndirilebilir(kapakUrl, depo) ? { url: kapakUrl, atif: atifMetni(o.kapak_atif) } : null,
    ton: kapakTonu(o.trip_id),
  };
}

// ------------------------------------------------------------------ çizim ağacı (satori öğeleri; JSX yok)

export type Oge = { type: string; props: Record<string, unknown> & { style?: Record<string, unknown>; children?: unknown } };

const div = (style: Record<string, unknown>, children?: unknown): Oge => ({ type: 'div', props: { style: { display: 'flex', ...style }, children } });

/** Kartın mantıksal genişliği: 393 pt ekranda kenardan 24 (KK1). */
export const KART_GENISLIK = 345;
const SATIR = 1.2;

/** Kartın mantıksal yüksekliği (ölçek için). Ad iki satıra taşabilir; uzun adda iki satır sayılır. */
export function kartYuksekligi(m: KartModeli): number {
  const adSatir = m.ad.length > 26 ? 2 : 1;
  const satirlar = Math.max(1, Math.ceil(m.cubuklar.length / SATIR_BASI));
  const cubukSatiri = 13 * SATIR + 6 + 8 + 6 + 12 * SATIR;
  let govde = 14 + adSatir * 21 * SATIR + 2 + 14 * SATIR;
  if (m.cubuklar.length > 0) govde += satirlar * (14 + cubukSatiri);
  if (m.bosMetni) govde += 14 + 13 * SATIR;
  return 170 + govde + 16;
}

/** Görselde kartın büyütmesi: yükseklik 630'un içinde 24 kenar boşluğuyla, en çok 1,6. */
export function kartOlcegi(m: KartModeli): number {
  return Math.min(1.6, (GORSEL.yukseklik - 48) / kartYuksekligi(m));
}

const KAMERA_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="${RENK.kamera}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">` +
  '<path d="M4 8h3l1.5-2.5h7L17 8h3v11H4V8z"/><circle cx="12" cy="13.5" r="3.5"/></svg>';

/**
 * Satori ağacı. `kapakVerisi`: kapak fotoğrafının data: adresi (indirilemediyse null → yer tutucu). `yaziAilesi`: yüklenen
 * Figtree'nin adı (ağırlıklar 400/700/800).
 */
export function kartAgaci(m: KartModeli, kapakVerisi: string | null, yaziAilesi = 'Figtree'): Oge {
  const o = kartOlcegi(m);
  const px = (n: number) => Math.round(n * o * 100) / 100;
  const metin = (boyut: number, agirlik: number, renk: string, ek: Record<string, unknown> = {}) => ({
    fontFamily: yaziAilesi,
    fontSize: px(boyut),
    lineHeight: SATIR,
    fontWeight: agirlik,
    color: renk,
    ...ek,
  });
  const [gok, toprak1, toprak2] = KAPAK_TONLARI[m.ton];
  const kapak = kapakVerisi
    ? div({ position: 'relative', height: px(170), backgroundColor: RENK.haritaZemin }, [
        { type: 'img', props: { src: kapakVerisi, width: px(KART_GENISLIK), height: px(170), style: { width: px(KART_GENISLIK), height: px(170), objectFit: 'cover' } } },
        m.kapak?.atif
          ? div({ position: 'absolute', right: px(10), bottom: px(8), maxWidth: px(220) }, [
              { type: 'span', props: { style: metin(10, 400, RENK.atif, { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }), children: m.kapak.atif } },
            ])
          : null,
      ].filter(Boolean))
    : div({ position: 'relative', height: px(170), flexDirection: 'column', backgroundColor: gok }, [
        div({ height: '45%', backgroundColor: gok }),
        div({ height: '55%', backgroundImage: `linear-gradient(180deg, ${toprak1}, ${toprak2})` }),
        div({ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }, [
          { type: 'img', props: { src: `data:image/svg+xml;utf8,${encodeURIComponent(KAMERA_SVG)}`, width: px(22), height: px(22) } },
        ]),
      ]);
  const satirlar: GorselCubugu[][] = [];
  for (let i = 0; i < m.cubuklar.length; i += SATIR_BASI) satirlar.push(m.cubuklar.slice(i, i + SATIR_BASI));
  const cubuk = (c: GorselCubugu) =>
    div({ flex: 1, flexDirection: 'column', gap: px(6) }, [
      div({ justifyContent: 'center' }, [{ type: 'span', props: { style: metin(13, 700, RENK.metin), children: c.etiket } }]),
      c.bos
        ? div({ height: px(8), borderRadius: px(4), border: `${px(1.5)}px dashed ${RENK.bosKenar}` })
        : div({ height: px(8), borderRadius: px(4), backgroundColor: RENK.cubukIz, overflow: 'hidden' }, [
            div({ width: `${Math.round(c.oran * 100)}%`, height: px(8), backgroundColor: c.renk }),
          ]),
      div({ justifyContent: 'center' }, [{ type: 'span', props: { style: c.bos ? metin(12, 700, RENK.ana) : metin(12, 400, RENK.ikincil), children: c.alt } }]),
    ]);
  const govde = div({ flexDirection: 'column', paddingTop: px(14), paddingLeft: px(16), paddingRight: px(16), paddingBottom: px(16), gap: px(14) }, [
    div({ flexDirection: 'column', alignItems: 'center', gap: px(2) }, [
      { type: 'span', props: { style: metin(21, 800, RENK.metin, { textAlign: 'center', lineClamp: 2 }), children: m.ad } },
      { type: 'span', props: { style: metin(14, 400, RENK.ikincil), children: m.tarih } },
    ]),
    ...satirlar.map((satir) =>
      div({ flexDirection: 'row', gap: px(14) }, [
        ...satir.map(cubuk),
        ...(satirlar.length > 1 && satir.length < SATIR_BASI ? Array.from({ length: SATIR_BASI - satir.length }, () => div({ flex: 1 })) : []),
      ]),
    ),
    ...(m.bosMetni ? [{ type: 'span', props: { style: metin(13, 400, RENK.ikincil), children: m.bosMetni } }] : []),
  ]);
  const kart = div(
    { width: px(KART_GENISLIK), flexDirection: 'column', borderRadius: px(20), overflow: 'hidden', backgroundColor: RENK.zemin, boxShadow: `0 ${px(6)}px ${px(24)}px ${RENK.golge}` },
    [kapak, govde],
  );
  return div({ width: GORSEL.genislik, height: GORSEL.yukseklik, alignItems: 'center', justifyContent: 'center', backgroundColor: RENK.zemin }, [kart]);
}

/** Önbellek anahtarının girdisi: sürüm + kartın görünen her şeyi (kapak adresi dahil). */
export function onbellekGirdisi(m: KartModeli): string {
  return JSON.stringify([GORSEL_SURUMU, m]);
}
