// #573 Uygulama içi davet: Davetler kutusu (UX önerileri kanvası, "Uygulama içi davet (#573)"; not `nDavet1`).
// Sunucu: `supabase/migrations/20261214100000_seyahat_davetleri.sql`. Yazma yalnız `security definer` fonksiyonlarla (istemci
// tabloya doğrudan yazamaz); gelen kutusu `davetlerim()`, davet edenin durum listesi tablodan (RLS: yalnız kendi satırları).
// Bildirim yok (KK6): davet yalnız uygulama açılınca (ya da yenileyince) görünür.
// Google'a istek yok.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { router } from 'expo-router';
import { AppState } from 'react-native';

import { olayYaz } from '@/features/icerik/sorgular';
import { t } from '@/i18n';
import { oturumdakiKullanici, useOturum } from '@/lib/oturum';
import { supabase } from '@/lib/supabase';
import { tarihAraligi } from '@/lib/takvim';
import type { DavetKatilim } from '@/lib/tipler';

import { davetSeyahatAdi, kisiYonelmeEki, yonelmeEki } from './katilim';

/** Seyahatin bir üyesi; kullanıcı kimliği yerine sıra numarası (yalnız liste anahtarı). */
export type DavetKisi = { sira: number; ad: string | null; foto: string | null };

/** `davetlerim()` satırı: bana gelen bekleyen davet. */
export type GelenDavet = {
  id: string;
  trip_id: string;
  davet_eden_ad: string | null;
  davet_eden_foto: string | null;
  ad: string | null;
  sehir: string;
  start_date: string | null;
  end_date: string | null;
  gun_sayisi: number;
  /** Seyahatin üyeleri; davet eden önde, sonra katılış sırası. Ad ilk kelime. */
  kisiler: DavetKisi[];
  olusturuldu: string;
};

/** Sunucudaki durum. `iptal`: sunucu kapattı (link yenilendi ya da üye çıktı; #605). */
export type DavetDurumu = 'bekliyor' | 'katildi' | 'reddetti' | 'iptal';
/** Davet edene gösterilen durum. `iptal` gösterilmez (kanvasta karşılığı yok): kişi listeden çıkar. */
export type GosterilenDurum = Exclude<DavetDurumu, 'iptal'>;

export const DAVETLERIM = ['davetlerim'] as const;
/** KK5: Davet eden taraf (gönderildi çekmecesi) kişi durumları. */
export const gonderilenAnahtari = (tripId: string | undefined) => ['davetler', 'gonderilen', tripId] as const;

/** KK4: "Hayır"dan sonra "Geri al" süresi; sonra `daveti_reddet` çağrılır. */
export const GERI_CEVIR_MS = 5000;

// ---------------------------------------------------------------- saf kurallar (test edilir)

/**
 * KK2 başlığı için şehir: "Urla" → "Urla'ya". KK3 başlığı için gezinin tam adı: son kelime küçük harfle başlıyorsa (cins
 * isim) kesme işareti yok ("Urla bağ rotası" → "Urla bağ rotasına"); özel adda var ("Kapadokya Gezisi" → "Gezisi'ne").
 */
export function adaYonelme(ad: string): string {
  const temiz = ad.trim();
  const son = temiz.split(/\s+/).pop() ?? '';
  const ilk = son.charAt(0);
  if (temiz.includes(' ') && ilk && ilk === ilk.toLocaleLowerCase('tr') && ilk !== ilk.toLocaleUpperCase('tr')) return yonelmeEki(temiz).replace("'", '');
  return yonelmeEki(temiz);
}

/** Ad yoksa "Bir arkadaşın". */
function davetEden(d: Pick<GelenDavet, 'davet_eden_ad'>): string {
  return d.davet_eden_ad?.trim() || t('davet.biri');
}

/** KK2: "{Ad} seni {şehir}'e çağırıyor". */
export function anaSayfaBasligi(d: Pick<GelenDavet, 'davet_eden_ad' | 'sehir'>): string {
  return t('davet.kutu.baslik', { ad: davetEden(d), yerEk: adaYonelme(d.sehir) });
}

/** KK3: başlıkta gezinin tam adı (ad yoksa şehir). */
export function gezilerimBasligi(d: Pick<GelenDavet, 'davet_eden_ad' | 'ad' | 'sehir'>): string {
  return t('davet.kutu.baslik', { ad: davetEden(d), yerEk: adaYonelme(davetSeyahatAdi({ name: d.ad, city_label: d.sehir })) });
}

/** KK8: ekran okuyucu "Davet: {görünen başlık}" — ana sayfada "Davet: {Ad} seni {şehir}'e çağırıyor". */
export function davetEtiketi(d: Pick<GelenDavet, 'davet_eden_ad' | 'sehir'>, baslik: string = anaSayfaBasligi(d)): string {
  return t('davet.kutu.etiket', { baslik });
}

/** #573 inceleme 9: Hayır / Katıl düğmelerinin bağlamı (şehir). */
export function dugmeIpuclari(d: Pick<GelenDavet, 'sehir'>): { hayir: string; katil: string } {
  return { hayir: t('davet.kutu.hayirIpucu', { sehir: d.sehir }), katil: t('davet.kutu.katilIpucu', { sehir: d.sehir }) };
}

/** KK2: "{tarih} · {n} gün"; tarih yoksa yalnız gün. Gün sayısı yoksa (0) yalnız tarih; ikisi de yoksa boş. */
export function davetAlt(d: Pick<GelenDavet, 'start_date' | 'end_date' | 'gun_sayisi'>): string {
  const parcalar: string[] = [];
  if (d.start_date && d.end_date) parcalar.push(tarihAraligi(d.start_date, d.end_date));
  if (d.gun_sayisi > 0) parcalar.push(t('seyahatlerim.gun', { n: d.gun_sayisi }));
  return parcalar.join(' · ');
}

/** "de / da" bağlacı: son ünlü kalınsa "da" ("Can da"), inceyse "de" ("Mert de"). */
export function deBaglaci(ad: string): string {
  const kucuk = ad.trim().toLocaleLowerCase('tr');
  for (let i = kucuk.length - 1; i >= 0; i--) {
    if ('aıou'.includes(kucuk[i])) return 'da';
    if ('eiöü'.includes(kucuk[i])) return 'de';
  }
  return 'de';
}

/**
 * KK3 alt satırı (kanvas `Davet_v1_Gezilerim`): "{tarih} · {n} gün · Mert de geliyor". Davet edenden başka katılan yoksa
 * kişi parçası yok; iki kişide "Mert ve Deniz de geliyor"; daha çoğunda "Mert ve 2 kişi daha geliyor".
 */
export function gezilerimAlt(d: Pick<GelenDavet, 'start_date' | 'end_date' | 'gun_sayisi' | 'kisiler'>): string {
  const digerleri = d.kisiler.slice(1).map((k) => k.ad?.trim()).filter((a): a is string => !!a);
  const parcalar = [davetAlt(d)].filter(Boolean);
  if (digerleri.length === 1) parcalar.push(t('davet.kutu.geliyorBir', { ad: digerleri[0], de: deBaglaci(digerleri[0]) }));
  else if (digerleri.length === 2) parcalar.push(t('davet.kutu.geliyorIki', { ad: digerleri[0], ad2: digerleri[1], de: deBaglaci(digerleri[1]) }));
  else if (digerleri.length > 2) parcalar.push(t('davet.kutu.geliyorCok', { ad: digerleri[0], n: digerleri.length - 1 }));
  return parcalar.join(' · ');
}

/** KK5: "Mert ve Deniz'e davet gitti." — adlar "," ve "ve" ile; yönelme eki sondakine. */
export function gittiMetni(adlar: readonly string[]): string {
  const temiz = adlar.map((a) => a.trim()).filter(Boolean);
  if (temiz.length === 0) return '';
  const son = kisiYonelmeEki(temiz[temiz.length - 1]);
  const bas = temiz.slice(0, -1);
  const liste = bas.length === 0 ? son : `${bas.join(', ')} ${t('davet.gonderildi.ve')} ${son}`;
  return t('davet.gonderildi.gitti', { adlar: liste });
}

/** #608 KK4: "Deniz ile Kaan" (kanvas `Davet_v2_Gonderildi`); üç ve daha çok adda "Deniz, Kaan ve Ece". */
function ileListesi(adlar: readonly string[]): string {
  if (adlar.length <= 1) return adlar[0] ?? '';
  if (adlar.length === 2) return `${adlar[0]} ${t('davet.gonderildi.ozet.ile')} ${adlar[1]}`;
  return `${adlar.slice(0, -1).join(', ')} ${t('davet.gonderildi.ve')} ${adlar[adlar.length - 1]}`;
}

/**
 * #608 KK4 (kanvas `Davet_v2_Gonderildi`): özet cümlesi duruma göre kurulur — "Mert geliyor, Ayşe gelemiyor. Deniz ile Kaan
 * henüz cevap vermedi." Kimse cevap vermediyse (herkes bekliyor) bugünkü "{Adlar}'e davet gitti." kalır.
 */
export function gonderildiOzeti(kisiler: readonly { ad: string; durum: GosterilenDurum }[]): string {
  const grup = (d: GosterilenDurum) => kisiler.filter((k) => k.durum === d).map((k) => k.ad.trim()).filter(Boolean);
  const gelen = grup('katildi');
  const gelemeyen = grup('reddetti');
  const bekleyen = grup('bekliyor');
  if (gelen.length === 0 && gelemeyen.length === 0) return gittiMetni(bekleyen);
  const cevaplar = [
    gelen.length ? t('davet.gonderildi.ozet.geliyor', { adlar: ileListesi(gelen) }) : null,
    gelemeyen.length ? t('davet.gonderildi.ozet.gelemiyor', { adlar: ileListesi(gelemeyen) }) : null,
  ].filter(Boolean);
  const ilk = `${cevaplar.join(', ')}.`;
  return bekleyen.length ? `${ilk} ${t('davet.gonderildi.ozet.bekliyor', { adlar: ileListesi(bekleyen) })}` : ilk;
}

/**
 * KK5: kişi durumu. Davet linkiyle katılmış kişi (üye) davet satırı hâlâ `bekliyor` olsa da "Katıldı" sayılır.
 */
export function kisiDurumu(durum: GosterilenDurum | undefined, uye: boolean): GosterilenDurum {
  if (uye || durum === 'katildi') return 'katildi';
  return durum ?? 'bekliyor';
}

export function durumMetni(d: GosterilenDurum): string {
  return t(`davet.gonderildi.durum.${d}`);
}

/**
 * KK5: kişi → en yeni davet satırının durumu (satırlar eskiden yeniye). En yeni satırı `iptal` olan kişi haritada yok
 * (#605 öz-inceleme 2): daha eski bir `katildi`/`reddetti` satırı öne çıkmaz.
 */
export function gonderilenDurumlari(satirlar: readonly { davet_edilen: string; durum: DavetDurumu }[]): Map<string, GosterilenDurum> {
  const harita = new Map<string, GosterilenDurum>();
  for (const r of satirlar) {
    if (r.durum === 'iptal') harita.delete(r.davet_edilen);
    else harita.set(r.davet_edilen, r.durum);
  }
  return harita;
}

// ---------------------------------------------------------------- sorgular

/** KK2 · KK3: bekleyen davetlerim. Misafir oturumda sorulmaz (sunucu da boş döner). */
export function useDavetlerim() {
  const { hesapli } = useOturum();
  const qc = useQueryClient();
  // KK6: bildirim yok; uygulama arka plandan dönünce kutu yeniden okunur (yeni davet görünür).
  useEffect(() => {
    if (!hesapli) return;
    const abonelik = AppState.addEventListener('change', (durum) => {
      if (durum === 'active') qc.invalidateQueries({ queryKey: DAVETLERIM });
    });
    return () => abonelik.remove();
  }, [hesapli, qc]);
  return useQuery({
    queryKey: DAVETLERIM,
    enabled: hesapli,
    staleTime: 60_000,
    queryFn: async (): Promise<GelenDavet[]> => {
      const { data, error } = await supabase.rpc('davetlerim');
      if (error) throw error;
      return (data as GelenDavet[] | null) ?? [];
    },
  });
}

/**
 * KK1: davet oluşturma — #574 "Geziyi oluştur" sonrası seçilen kişiler için çağırır. Sunucu yalnız birlikte gezilen,
 * misafir olmayan, henüz üye olmayan kişilere yazar; aynı kişiye ikinci bekleyen davet yazmaz. Dönen: yazılan davet sayısı.
 */
export function useDavetGonder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ tripId, kisiler }: { tripId: string; kisiler: string[] }) => {
      const { data, error } = await supabase.rpc('davet_gonder', { p_trip: tripId, p_kisiler: kisiler });
      if (error) throw error;
      return (data as number | null) ?? 0;
    },
    onSuccess: (_n, { tripId }) => qc.invalidateQueries({ queryKey: gonderilenAnahtari(tripId) }),
  });
}

/**
 * #1268 KK1: `davet_gonder` 7 gün ret beklemesinde kendi kodunu verir (P0002; "birlikte gezdiğin kişi" ve yetki 42501).
 * Ayrım yalnız koddan; sunucunun mesaj metnine bakılmaz.
 */
export const RET_BEKLEMESI_KODU = 'P0002';

/** Davet gönderilemediğinde gösterilecek metin: ret beklemesiyse kendi metni, değilse genel hata. */
export function davetHataMetni(e: unknown): string {
  return (e as { code?: unknown } | null)?.code === RET_BEKLEMESI_KODU ? t('davet.retBeklemesi') : t('genel.hataMetin');
}

/** KK5: davet edenin gönderdiği davetlerin durumu (kişi → durum; en yeni satır). RLS: yalnız kendi gönderdiklerim. */
export function useGonderilenDavetler(tripId: string | undefined) {
  const { session } = useOturum();
  return useQuery({
    queryKey: gonderilenAnahtari(tripId),
    enabled: !!session && !!tripId,
    staleTime: 30_000,
    queryFn: async (): Promise<Map<string, GosterilenDurum>> => {
      const { data, error } = await supabase
        .from('seyahat_davetleri')
        .select('davet_edilen, durum, created_at')
        .eq('trip_id', tripId!)
        .eq('davet_eden', session!.user.id)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return gonderilenDurumlari((data ?? []) as { davet_edilen: string; durum: DavetDurumu }[]);
    },
  });
}

/**
 * KK4 · Katıl: davet linkiyle katılmanın üyelik yolu (`davetle_katil`, sunucuda `davete_katil` içinden); `davet_katildi`
 * olayı (kanal app, kaynak uygulama içi). Seyahat listesi ve kutu yenilenir.
 */
export function useDaveteKatil() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (davetId: string) => {
      const { data, error } = await supabase.rpc('davete_katil', { p_davet: davetId });
      if (error) throw error;
      const sonuc = data as DavetKatilim;
      if (!sonuc.zaten_uye) await olayYaz('davet_katildi', sonuc.trip_id, { kanal: 'app', kaynak: 'uygulama_ici' });
      return sonuc;
    },
    // #1260 KK2: katılınan davet kutudan hemen düşer; kutu yeniden okunmadan aynı satıra dönülüp dokunulamaz.
    onSuccess: (_sonuc, davetId) => {
      qc.setQueryData<GelenDavet[]>(DAVETLERIM, (eski) => eski?.filter((d) => d.id !== davetId));
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['seyahatler'] });
      qc.invalidateQueries({ queryKey: DAVETLERIM });
    },
  });
}

// #573 inceleme 10: reddi bekleyen davet kimlikleri ekranlar arası ortak (modül düzeyi). Ana sayfada "Hayır"a basılıp 5 sn
// içinde Gezilerim'de kutu yeniden okunsa da satır orada da görünmez.
let reddiBekleyenler: readonly string[] = [];
// #607 KK8: listenin ait olduğu kullanıcı. Çıkışta ya da başka hesaba geçişte liste sıfırlanır; yoksa önceki kişinin "Hayır"ı
// yeni oturumda aynı kimlikli daveti gizler.
let reddiSahibi: string | null = null;
const dinleyiciler = new Set<() => void>();
function reddiBekleyenleriDegistir(f: (eski: readonly string[]) => readonly string[]) {
  reddiBekleyenler = f(reddiBekleyenler);
  dinleyiciler.forEach((d) => d());
}
function abone(d: () => void) {
  dinleyiciler.add(d);
  return () => {
    dinleyiciler.delete(d);
  };
}
function reddiSahibineBagla(kullanici: string | null) {
  if (kullanici === reddiSahibi) return;
  reddiSahibi = kullanici;
  if (reddiBekleyenler.length > 0) reddiBekleyenleriDegistir(() => []);
}
/** Reddi bekleyen (Geri al süresindeki) davet kimlikleri; bütün ekranlar aynı listeyi görür. Oturum değişince boşalır (#607 KK8). */
export function useReddiBekleyenler(): readonly string[] {
  const kullanici = useOturum().session?.user.id ?? null;
  useEffect(() => reddiSahibineBagla(kullanici), [kullanici]);
  return useSyncExternalStore(abone, () => reddiBekleyenler, () => reddiBekleyenler);
}

/** Daveti kutu önbelleğine geri koyar (en yeni önde). Geri al ve düşen ret (#607 KK3) kullanır. */
// Önbellek yoksa (ör. oturum değişiminde `qc.clear()` sonrası) yazılmaz: önceki kişinin daveti yeni oturuma taşınmaz.
function kutuyaGeriKoy(qc: ReturnType<typeof useQueryClient>, davet: GelenDavet) {
  qc.setQueryData<GelenDavet[]>(DAVETLERIM, (eski) => {
    if (eski === undefined) return eski;
    const liste = eski.filter((d) => d.id !== davet.id);
    return [...liste, davet].sort((x, y) => y.olusturuldu.localeCompare(x.olusturuldu));
  });
}

/**
 * KK4 · Hayır: satır hemen kalkar (kutu önbelleğinden çıkar ve ortak "reddi bekleyen" listesine girer; ana sayfa ve Gezilerim
 * ikisi de görür), altta 5 sn "Daveti geri çevirdin · Geri al". "Geri al" satırı geri koyar, sunucuya bir şey gitmez. Bant
 * kapanınca (5 sn, ekrandan çıkış ya da uygulama arka plana gidince) `daveti_reddet` çağrılır; davet edene bildirim gitmez. Aynı
 * anda tek bekleyen; başka bir davete "Hayır" öncekini hemen kesinleştirir, aynı davete ikinci dokunuş bir şey yapmaz. Hata olursa davet
 * önbelleğe hemen geri konur (#607 KK3: çevrimdışında yeniden okuma beklemede kalsa da satır ekrana döner), kutu yeniden okunur ve
 * bir kez `onHata` (ekranın kısa bildirimi).
 */
export function useDavetGeriCevir(onHata?: () => void) {
  const qc = useQueryClient();
  const [bekleyen, setBekleyen] = useState<GelenDavet | null>(null);
  const ref = useRef<{ davet: GelenDavet; zaman: ReturnType<typeof setTimeout>; kullanici: string | null } | null>(null);
  const onHataRef = useRef(onHata);
  useEffect(() => {
    onHataRef.current = onHata;
  });
  // #607 KK8: oturum değişince (çıkış ya da başka hesap) bekleyen "Hayır" sunucuya gitmeden düşer; bant kalkar. Yeni oturumla
  // `daveti_reddet` çağrılmaz, düşen ret önceki kişinin davetini yeni kutuya geri koymaz.
  const kullanici = useOturum().session?.user.id ?? null;
  const kullaniciRef = useRef(kullanici);
  useEffect(() => {
    kullaniciRef.current = kullanici;
    const b = ref.current;
    if (!b || b.kullanici === kullanici) return;
    clearTimeout(b.zaman);
    ref.current = null;
    setBekleyen(null);
  }, [kullanici]);

  const kesinlestir = useCallback(() => {
    const b = ref.current;
    if (!b) return;
    clearTimeout(b.zaman);
    ref.current = null;
    setBekleyen(null);
    if (b.kullanici !== kullaniciRef.current) return;
    // #1260 KK1: ekran çıkışla aynı karede kapanırsa temizlik eski `kullaniciRef`i görür. Oturum artık başka (ya da yok) ise ret
    // sunucuya gitmez ve sessizce bırakılır: kutuya bir şey yazılmaz, `onHata` yok; davet bir sonraki girişte yine kutuda.
    const anlik = oturumdakiKullanici();
    if (anlik !== undefined && anlik !== b.kullanici) {
      reddiBekleyenleriDegistir((l) => l.filter((id) => id !== b.davet.id));
      return;
    }
    // Bant sürerken kutu yeniden okunduysa satır önbelleğe geri gelmiş olabilir: kesinleşince yine çıkar.
    qc.setQueryData<GelenDavet[]>(DAVETLERIM, (eski) => eski?.filter((d) => d.id !== b.davet.id));
    const bitti = (hata: boolean) => {
      reddiBekleyenleriDegistir((l) => l.filter((id) => id !== b.davet.id));
      if (hata) {
        kutuyaGeriKoy(qc, b.davet);
        qc.invalidateQueries({ queryKey: DAVETLERIM });
        onHataRef.current?.();
      }
    };
    supabase.rpc('daveti_reddet', { p_davet: b.davet.id }).then(
      ({ error }) => bitti(!!error),
      () => bitti(true),
    );
  }, [qc]);

  const reddet = useCallback(
    (davet: GelenDavet) => {
      // #605 inceleme 2: aynı davete ikinci dokunuş (aynı karede çift dokunuş) ilk reddi kesinleştirmesin; "Geri al" geçerli kalır.
      if (ref.current?.davet.id === davet.id) return;
      kesinlestir();
      reddiBekleyenleriDegistir((l) => [...l.filter((id) => id !== davet.id), davet.id]);
      qc.setQueryData<GelenDavet[]>(DAVETLERIM, (eski) => eski?.filter((d) => d.id !== davet.id));
      ref.current = { davet, zaman: setTimeout(kesinlestir, GERI_CEVIR_MS), kullanici: kullaniciRef.current };
      setBekleyen(davet);
    },
    [kesinlestir, qc],
  );

  const geriAl = useCallback(() => {
    const b = ref.current;
    if (!b) return;
    clearTimeout(b.zaman);
    ref.current = null;
    setBekleyen(null);
    reddiBekleyenleriDegistir((l) => l.filter((id) => id !== b.davet.id));
    kutuyaGeriKoy(qc, b.davet);
  }, [qc]);

  useEffect(() => () => kesinlestir(), [kesinlestir]);
  useEffect(() => {
    const abonelik = AppState.addEventListener('change', (durum) => {
      if (durum !== 'active') kesinlestir();
    });
    return () => abonelik.remove();
  }, [kesinlestir]);

  return { bekleyen, reddet, geriAl };
}

/**
 * KK2 · KK3 · KK4: ana sayfa ve Gezilerim'in ortak davet eylemleri. `davetler` geri alınabilir "Hayır" bekleyenini içermez
 * (bu sürede kutu yeniden okunsa da satır geri gelmez). Katıl: üyelik, sonra seyahatin içi (Gezi) 3c "Katıldın" çekmecesiyle
 * (`katildin: '1'`, davet linkiyle aynı; başlıktaki ad davet edenin adı: `davetEden`). Davet artık geçerli değilse (P0002) satır kalkar ve kısa bildirim; ağ hatasında
 * #137'nin hata metni.
 */
export function useDavetEylemleri(onBildirim: (metin: string) => void) {
  const liste = useDavetlerim();
  const katil = useDaveteKatil();
  // #607 KK4: ret düşerse kendi metni ("Davet geri çevrilemedi, tekrar dene."), genel "Güncellenemedi" değil.
  const geriCevir = useDavetGeriCevir(() => onBildirim(t('davet.kutu.reddedilemedi')));
  const reddiBekleyenler = useReddiBekleyenler();
  const [katilan, setKatilan] = useState<string | null>(null);
  // #607 KK2: kilit ref'te. `katilan` state'i aynı karedeki ikinci dokunuşta henüz eski (null) okunur; ikinci `davete_katil`
  // P0002 ile "Bu davet artık geçerli değil" gösterirdi.
  const katilKilidi = useRef(false);
  const davetler = (liste.data ?? []).filter((d) => !reddiBekleyenler.includes(d.id));
  const katilVer = useCallback(
    async (d: GelenDavet) => {
      if (katilKilidi.current) return;
      katilKilidi.current = true;
      setKatilan(d.id);
      try {
        const sonuc = await katil.mutateAsync(d.id);
        router.push({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: { id: sonuc.trip_id, katildin: '1', davetEden: d.davet_eden_ad ?? '' } });
      } catch (e) {
        onBildirim((e as { code?: string } | null)?.code === 'P0002' ? t('davet.kutu.gecersiz') : t('davet.hata'));
      } finally {
        katilKilidi.current = false;
        setKatilan(null);
      }
    },
    [katil, onBildirim],
  );
  // #1000 KK2: iskeletli ekranlar davetleri de bekler (ilk yükleme; kapalı sorgu beklenmez).
  return { davetler, yukleniyor: liste.isLoading, yenile: liste.refetch, katil: katilVer, katilan, reddet: geriCevir.reddet, geriAl: geriCevir.geriAl, bekleyen: geriCevir.bekleyen };
}
