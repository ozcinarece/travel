// #667 KK2 (#231): Open Graph görseli (Edge Function `davetiye-gorsel`) uygulamadaki davetiye kartının aynısını çizer.
// `_shared/davetiyeKarti.ts` Deno'da çalıştığı için uygulamanın modüllerini içe aktaramaz; bu test, kopyaların (metinler,
// renkler, çubuk ve tarih hesabı, kapak tonu, atıf, kapak izin listesi) uygulamayla aynı kaldığını denetler.
import { describe, expect, it } from '@jest/globals';

import { KAPAK_TONLARI as UYGULAMA_TONLARI, kapakTonu as uygulamaTonu } from '@/components/seyahatler/SeyahatKapagi';
import { davetiyeKartiModeli } from '@/features/davet/davetiyeKarti';
import { lisansKisaAdi } from '@/features/icerik/kapakAtfi';
import { bannerAdresiGecerli } from '@/features/yonetim/anaSayfa';
import { t } from '@/i18n';
import type { DavetOzeti } from '@/lib/tipler';
import { anaV5, gunRenkleri, planV13, renk } from '@/theme';

import {
  atifMetni,
  GORSEL,
  KAPAK_TONLARI,
  kapakAdresiUygun,
  kapakTonu,
  kartAgaci,
  kartModeli,
  kartOlcegi,
  METIN,
  onbellekGirdisi,
  RENK,
  type Oge,
} from '../../../../supabase/functions/_shared/davetiyeKarti';

const DEPO = 'https://xwqeobelyeuzoxyuvauw.supabase.co';

const ozet = (ek: Partial<DavetOzeti> = {}): DavetOzeti => ({
  trip_id: '11111111-2222-4333-8444-555555555555',
  name: 'İzmir Kaçamağı',
  city_label: 'İzmir',
  start_date: '2027-01-07',
  end_date: '2027-01-09',
  member_count: 2,
  place_count: 6,
  day_count: 3,
  inviter_name: 'Ece Özçınar',
  inviter_photo: 'https://ornek/ece.jpg',
  uye: false,
  gunler: [
    { index: 1, date: '2027-01-07', durak: 4, etkin: 4, dakika: 240 },
    { index: 2, date: '2027-01-08', durak: 2, etkin: 2, dakika: 120 },
    { index: 3, date: '2027-01-09', durak: 0, etkin: 0, dakika: 0 },
  ],
  kart: [
    { index: 1, durak: 4, saat: 5, oran: 0.625, hepsi_atlandi: false },
    { index: 2, durak: 3, saat: 4, oran: 0.5, hepsi_atlandi: false },
  ],
  kapak_url: `${DEPO}/storage/v1/object/public/icerik/kapak/commons/abc.jpg`,
  kapak_atif: { yazar: 'Ahmet Yılmaz', lisans: 'CC BY-SA 4.0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:X.jpg' },
  ...ek,
});

/** Ağaçtaki bütün metinler ve görsel adresleri. */
function topla(o: unknown, metinler: string[] = [], adresler: string[] = []): { metinler: string[]; adresler: string[] } {
  if (typeof o === 'string') metinler.push(o);
  else if (Array.isArray(o)) o.forEach((x) => topla(x, metinler, adresler));
  else if (o && typeof o === 'object') {
    const d = o as Oge;
    if (d.type === 'img') adresler.push(String(d.props.src));
    topla(d.props?.children, metinler, adresler);
  }
  return { metinler, adresler };
}

describe('#667 KK2 önizleme görseli = uygulamadaki kart', () => {
  it('metinler tr.json, renkler tema ile aynı', () => {
    expect(METIN).toEqual({
      gunNo: t('planV13.gunNo', { n: '{n}' }),
      bos: t('planV13.hazir.bos'),
      cubukAlt: t('planV13.hazir.cubukAlt', { n: '{n}', saat: '{saat}' }),
      hepsiAtlandi: t('plan.hepsiAtlandi'),
      gunSayisi: t('planV13.hazir.gunSayisi', { n: '{n}' }),
      bosGunler: t('planV13.hazir.bosGunler', { gunler: '{gunler}' }),
      atif: t('kapak.atif', { yazar: '{yazar}' }),
      atifLisans: t('kapak.atifLisans', { lisans: '{lisans}' }),
      atifTripmate: t('kapak.atifTripmate'),
    });
    expect(RENK).toMatchObject({
      zemin: renk.zemin,
      metin: renk.metin,
      ana: renk.ana,
      ikincil: anaV5.ikincil,
      haritaZemin: planV13.haritaZemin,
      bosKenar: planV13.bosKenar,
      cubukIz: planV13.hazir.cubukIz,
      gunler: [...gunRenkleri],
    });
    expect(planV13.hazir.kartGolge).toBe(`0 6px 24px ${RENK.golge}`);
    expect(KAPAK_TONLARI).toEqual(UYGULAMA_TONLARI);
  });

  it.each([
    ['kart güncel', {}],
    ['kart yok (yedek)', { kart: null }],
    ['tarihsiz, adsız, uzun gezi', { name: null, start_date: null, end_date: null, day_count: 7, gunler: Array.from({ length: 7 }, (_, i) => ({ index: i + 1, date: null, durak: i === 5 ? 0 : 2, etkin: i === 3 ? 0 : 2, dakika: 200 })) }],
    ['yıl dönümü', { start_date: '2026-12-30', end_date: '2027-01-02', day_count: 4 }],
  ])('model uygulamanın kartıyla aynı: %s', (_ad, ek) => {
    const o = ozet(ek as Partial<DavetOzeti>);
    const uygulama = davetiyeKartiModeli(o);
    const gorsel = kartModeli(o, DEPO);
    expect(gorsel.ad).toBe(uygulama.ad);
    expect(gorsel.tarih).toBe(uygulama.tarih);
    expect(gorsel.bosMetni).toBe(uygulama.bosMetni);
    expect(gorsel.cubuklar).toEqual(uygulama.cubuklar.map((c) => ({ index: c.index, etiket: c.etiket, alt: c.alt, oran: c.oran, renk: c.renk, bos: c.bos })));
    expect(gorsel.ton).toBe(uygulamaTonu(o.trip_id));
    expect(kapakTonu('abc')).toBe(uygulamaTonu('abc'));
  });

  it('kapak: atıf satırı KapakAtfi (sade) ile aynı; yalnız Commons ve kendi kovamızdan', () => {
    expect(atifMetni({ yazar: 'Ahmet', lisans: 'CC BY-SA 4.0' })).toBe(`${t('kapak.atif', { yazar: 'Ahmet' })} ${t('kapak.atifLisans', { lisans: lisansKisaAdi('CC BY-SA 4.0')! })}`);
    expect(atifMetni({ yazar: 'Ahmet', lisans: 'CC0 1.0' })).toBe('Foto: Ahmet · CC0');
    expect(atifMetni({ yazar: 'Ahmet' })).toBe('Foto: Ahmet');
    expect(atifMetni({ yazar: 'Tripmate' })).toBe(t('kapak.atifTripmate'));
    expect(atifMetni({ yazar: ' ' })).toBeNull();
    for (const adres of [
      `${DEPO}/storage/v1/object/public/icerik/kapak/a.jpg`,
      'https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg',
      'https://maps.googleapis.com/maps/api/place/photo?x=1',
      'https://lh3.googleusercontent.com/p/abc',
      `${DEPO}/storage/v1/object/public/avatars/u/avatar.jpg`,
      `${DEPO}/storage/v1/object/public/icerik/../avatars/a.jpg`,
      'http://upload.wikimedia.org/wikipedia/commons/a.jpg',
    ]) {
      expect([adres, kapakAdresiUygun(adres, DEPO)]).toEqual([adres, bannerAdresiGecerli(adres)]);
    }
    expect(kartModeli(ozet({ kapak_url: 'https://lh3.googleusercontent.com/p/abc' }), DEPO).kapak).toBeNull();
  });

  it('görselde davet edenin adı ve yüzü yok; görsel adresi yalnız verilen kapak ya da yer tutucu (dış adres yok)', () => {
    const m = kartModeli(ozet(), DEPO);
    const { metinler, adresler } = topla(kartAgaci(m, 'data:image/jpeg;base64,AAAA'));
    expect(metinler).toEqual(expect.arrayContaining(['İzmir Kaçamağı', '7–9 Ocak · 3 gün', '1. gün', '4 durak · 5 sa', '2 durak · 2 sa', 'Boş', '3. günü birlikte dolduralım', 'Foto: Ahmet Yılmaz · CC BY-SA']));
    expect(metinler.join(' ')).not.toMatch(/Ece|çağırıyor/);
    expect(JSON.stringify(m)).not.toMatch(/Ece|ece\.jpg/);
    expect(adresler).toEqual(['data:image/jpeg;base64,AAAA']);
    // Kapak inmediyse yer tutucu (kamera çizgisi, satır içi SVG).
    const yerTutucu = topla(kartAgaci(m, null)).adresler;
    expect(yerTutucu).toHaveLength(1);
    expect(yerTutucu[0]).toMatch(/^data:image\/svg\+xml/);
  });

  it('kart 1200×630 içine sığar; uzun gezide küçülür; önbellek anahtarı kart değişince değişir', () => {
    const kisa = kartModeli(ozet(), DEPO);
    expect(kartOlcegi(kisa)).toBeCloseTo(1.6);
    const uzun = kartModeli(ozet({ day_count: 14, gunler: Array.from({ length: 14 }, (_, i) => ({ index: i + 1, date: null, durak: 1, etkin: 1, dakika: 60 })) }), DEPO);
    expect(kartOlcegi(uzun)).toBeLessThan(1.2);
    const agac = kartAgaci(kisa, null);
    expect(agac.props.style).toMatchObject({ width: GORSEL.genislik, height: GORSEL.yukseklik });
    expect(onbellekGirdisi(kisa)).toBe(onbellekGirdisi(kartModeli(ozet(), DEPO)));
    expect(onbellekGirdisi(kisa)).not.toBe(onbellekGirdisi(kartModeli(ozet({ kart: null }), DEPO)));
    // Davet edenin adı ya da üye sayısı değişince görsel değişmez (görselde yoklar).
    expect(onbellekGirdisi(kisa)).toBe(onbellekGirdisi(kartModeli(ozet({ inviter_name: 'Başka', member_count: 9 }), DEPO)));
  });
});
