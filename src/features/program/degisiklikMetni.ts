// #137: Grup penceresi ve (#141) Son değişiklikler — `changes` satırını kısa Türkçe cümleye çevirir (eski grup.tsx'ten taşındı).
import { paraMetni } from '@/features/harcama/hesap';
import { t } from '@/i18n';
import type { Degisiklik } from '@/lib/tipler';

/** #1549 KK2: Son değişiklikler'de harcamanın güncel adı (kesin harcama); listede yoksa (silinmiş) adsız cümle. */
export type HarcamaKaynagi = (harcamaId: string) => { aciklama?: string | null; taslak?: boolean } | undefined;

// #1549 KK1: bütün cümleler `tr.json` `degisiklik.*`'tan.
export function degisiklikMetni(d: Degisiklik, mekanAdi: (placesId: string | null | undefined) => string, harcama?: HarcamaKaynagi): string {
  const yeni = d.new as Record<string, unknown> | null;
  const eski = d.old as Record<string, unknown> | null;
  // #1553 KK1: ekleme ve silme yalnız satır kaydında (`field` boş); alan kaydında `old`/`new` alanın değeridir, boşluğu ekleme ya da silme değildir.
  const satirKaydi = d.field == null;
  const ekle = satirKaydi && !eski && yeni;
  const sil = satirKaydi && eski && !yeni;
  switch (d.entity) {
    case 'places':
      if (ekle) return t('degisiklik.mekanEkledi', { ad: mekanAdi(d.entity_id) });
      if (sil) return t('degisiklik.mekanCikardi');
      if (d.field === 'note') return t('degisiklik.mekanNot', { ad: mekanAdi(d.entity_id) });
      if (d.field === 'default_minutes') return t('degisiklik.mekanSure', { ad: mekanAdi(d.entity_id), dk: String(d.new) });
      return t('degisiklik.mekanDegistirdi', { ad: mekanAdi(d.entity_id) });
    case 'stops': {
      const ref = String((yeni ?? eski)?.place_ref ?? '');
      if (ekle) return t('degisiklik.durakEkledi', { ad: mekanAdi(ref) });
      if (sil) return t('degisiklik.durakCikardi');
      if (d.field === 'arrived_at') return t(d.new ? 'degisiklik.durakVardi' : 'degisiklik.varisGeri');
      if (d.field === 'completed_at') return t(d.new ? 'degisiklik.durakTamamladi' : 'degisiklik.tamamlamaGeri');
      if (d.field === 'skipped') return t(d.new ? 'degisiklik.durakAtladi' : 'degisiklik.atlamaGeri');
      if (d.field === 'day_id') return t('degisiklik.durakBaskaGune');
      if (d.field === 'order_key') return t('degisiklik.siraDegisti');
      if (d.field === 'minutes') return t('degisiklik.durakSure', { dk: String(d.new) });
      return t('degisiklik.durakDegistirdi');
    }
    case 'days':
      if (ekle) return t('degisiklik.gunEkledi');
      if (sil) return t('degisiklik.gunSildi');
      if (d.field === 'start_time') return t('degisiklik.gunBaslangic', { saat: String(d.new ?? '').slice(0, 5) });
      if (d.field === 'order_manual') return t(d.new ? 'degisiklik.siraElle' : 'degisiklik.enKisaRota');
      if (d.field === 'start_stay_id' || d.field === 'end_stay_id') return t('degisiklik.gunOteli');
      return t('degisiklik.gunDegistirdi');
    case 'stays':
      if (ekle) return t('degisiklik.otelEkledi');
      if (sil) return t('degisiklik.otelKaldirdi');
      return t('degisiklik.otelDegistirdi');
    case 'members':
      if (ekle) return t('degisiklik.uyeKatildi');
      if (sil) return t('degisiklik.uyeAyrildi');
      return t('degisiklik.uyelikDegisti');
    case 'trips':
      if (d.field?.startsWith('hotel')) return t('degisiklik.seyahatOteli');
      return t('degisiklik.seyahatDegistirdi');
    // #200: Günlere dağıt tek kayıt (eklenen duraklar, kısalan süreler, uzayan günler birlikte geri alınır).
    case 'dagit': {
      const o = (yeni ?? {}) as { mekan?: number; kisalt?: boolean; uzat?: boolean };
      return [t('degisiklik.dagitti', { n: o.mekan ?? 0 }), o.kisalt ? t('degisiklik.dagitKisalt') : null, o.uzat ? t('degisiklik.dagitUzat') : null]
        .filter(Boolean)
        .join(' · ');
    }
    case 'dagit_geri':
      return t('degisiklik.dagitGeri');
    // #905 KK5: gün kaldırma ve geri alması tek kayıt (sunucu `gunu_kaldir`); sohbete düşmez, yalnız Son değişiklikler'de.
    case 'gun_kaldir':
      return t('degisiklik.gunKaldirdi', { n: Number((yeni as { index?: number } | null)?.index ?? 0) });
    case 'gun_kaldir_geri':
      return t('degisiklik.gunKaldirmaGeri', { n: Number((yeni as { index?: number } | null)?.index ?? 0) });
    // #517 KK1: link oluştu (yeni true) ya da kapandı (yeni false); kayıtta token yok.
    case 'gezi_paylasim':
      return d.new === false ? t('degisiklik.paylasimKapandi') : t('degisiklik.paylasimAcildi');
    // #183: harcama ve ödeşme (paylar akışta ayrıca gösterilmez; harcamayla birlikte geri alınır).
    case 'harcamalar': {
      const satir = (yeni ?? eski) as { aciklama?: string; tl_kurus?: number; taslak?: boolean } | null;
      const adMetni = satir?.aciklama?.trim();
      // #1522 KK2: taslak (silmede `old.taslak`, eklemede `new.taslak`) "taslak" diye geçer (#1515 tek ad kuralı).
      if (satir?.taslak === true && (ekle || sil)) {
        const cumle = ekle
          ? adMetni ? t('degisiklik.taslakEkledi', { ad: adMetni }) : t('degisiklik.taslakEklediAdsiz')
          : adMetni ? t('degisiklik.taslakSildi', { ad: adMetni }) : t('degisiklik.taslakSildiAdsiz');
        return ekle && satir.tl_kurus ? `${cumle} · ${paraMetni(satir.tl_kurus)}` : cumle;
      }
      // #1532 KK2–KK3: kesin harcama metinleri `tr.json`'da; adsız ekleme "bir harcama ekledi".
      if (ekle) {
        const cumle = adMetni ? t('degisiklik.harcamaEkledi', { ad: adMetni }) : t('degisiklik.harcamaEklediAdsiz');
        return satir?.tl_kurus ? `${cumle} · ${paraMetni(satir.tl_kurus)}` : cumle;
      }
      if (sil) return adMetni ? t('degisiklik.harcamaSildi', { ad: adMetni }) : t('degisiklik.harcamaSildiAdsiz');
      // #1549 KK2: alan kaydında satır yok; kesin harcamanın adı güncel listeden (ekleme ve silmedeki tırnakla).
      // #1553 KK5: ad, değişiklik anındaki değil bugünkü harcamadan gelir (sonradan yeniden adlandırılırsa yeni ad görünür).
      const h = harcama?.(d.entity_id);
      const ad = h && h.taslak !== true ? h.aciklama?.trim() : undefined;
      return ad ? t('degisiklik.harcamaDegistirdiAdli', { ad }) : t('degisiklik.harcamaDegistirdi');
    }
    case 'odesmeler':
      if (ekle) return yeni?.tl_kurus ? `${t('degisiklik.odesmeIsaretledi')} · ${paraMetni(Number(yeni.tl_kurus))}` : t('degisiklik.odesmeIsaretledi');
      if (sil) return t('degisiklik.odesmeGeri');
      return t('degisiklik.odesmeDegistirdi');
    default:
      return t('degisiklik.varsayilan');
  }
}

/**
 * #141 KK6: aynı işlemde (aynı an, aynı kişi, aynı satır) yazılan alan değişiklikleri tek cümle olur — "Mert Kurşunlu
 * Külliyesi mekanını 2. güne taşıdı". Sunucu geri almayı da aynı grup üzerinden yapar (degisikligi_geri_al).
 */
export type DegisiklikGrubu = {
  id: number;
  kim: string | null;
  at: string;
  entity: string;
  entity_id: string;
  satirlar: Degisiklik[];
  /** #1544 KK2: sorgu limiti doldu; listenin en altındaki grubun satırları pencerenin dışında kalmış olabilir. */
  eksik?: true;
};

/**
 * #714 KK5: değişikliği yapanın adı. `ad` üyenin bulunan adı (bulunamadıysa boş). Seyahatten ayrılan ya da hesabı silinen kişide
 * her yerdeki söz "Ayrılan üye"; üyelik satırında ise özne tekrarı olmasın diye "Bir üye" ("Bir üye ayrıldı", "Bir üye katıldı").
 */
export function degisiklikKimi(entity: string, ad: string | null | undefined): string {
  if (ad) return ad;
  return t(entity === 'members' ? 'degisiklik.birUye' : 'harcama.ayrilan');
}

/** #160 KK1: profilde ad değişince her seyahatin üyelik satırı güncellenir; bu kayıt akışta görünmez. */
export function akistaGorunur(d: Degisiklik): boolean {
  return !(d.entity === 'members' && d.field === 'display_name');
}

/** #160 (#354 inceleme): yükleme bitmiş ve akışta görünecek kayıt yoksa "değişiklik yok" gösterilir (yalnız ad değişikliği de dahil). */
export function degisiklikYok(liste: Degisiklik[] | undefined): boolean {
  return liste !== undefined && !liste.some(akistaGorunur);
}

/**
 * #1544 KK2: `sinir` sorgunun limitidir. Liste limiti doldurduysa en alttaki grup pencerenin sınırında kesilmiş olabilir
 * (aynı işlemin daha eski `id`'li satırları dışarıda kalır); o grup `eksik` işaretlenir ve geri alınmaz.
 */
export function degisiklikGruplari(liste: Degisiklik[], sinir?: number): DegisiklikGrubu[] {
  const gruplar: DegisiklikGrubu[] = [];
  for (const d of liste) {
    if (!akistaGorunur(d)) continue;
    const son = gruplar[gruplar.length - 1];
    if (son && son.at === d.at && son.kim === d.user_id && son.entity === d.entity && son.entity_id === d.entity_id) son.satirlar.push(d);
    else gruplar.push({ id: d.id, kim: d.user_id, at: d.at, entity: d.entity, entity_id: d.entity_id, satirlar: [d] });
  }
  const son = gruplar[gruplar.length - 1];
  // En alttaki satır akışta görünmüyorsa (#160) son grup kesik değildir.
  if (son && sinir !== undefined && liste.length >= sinir && akistaGorunur(liste[liste.length - 1])) son.eksik = true;
  return gruplar;
}

/**
 * Grubun cümlesi: taşıma ("… mekanını 2. güne taşıdı") öne alınır; diğerlerinde ilk anlamlı satırın cümlesi. Alan değişikliği
 * satırında place_ref yoktur — durağın mekanı `durakMekani` ile (güncel durak listesinden) bulunur.
 */
export function grupMetni(
  g: DegisiklikGrubu,
  k: {
    mekanAdi: (placesId: string | null | undefined) => string;
    gunNo: (dayId: string) => number | null;
    durakMekani: (durakId: string) => string | null;
    harcama?: HarcamaKaynagi;
  },
): string {
  const tasima = g.satirlar.find((d) => d.entity === 'stops' && d.field === 'day_id');
  if (tasima) {
    const ad = k.mekanAdi(k.durakMekani(g.entity_id));
    const n = k.gunNo(String(tasima.new ?? ''));
    return n ? t('degisiklik.tasidi', { ad, n }) : t('degisiklik.baskaGuneAldi', { ad });
  }
  const ana = g.satirlar.find((d) => d.field !== 'order_key') ?? g.satirlar[0];
  return degisiklikMetni(ana, k.mekanAdi, k.harcama);
}

/**
 * Geri alınabilen gruplar: plan verisi (mekan, durak, gün alanları); varış/tamamlanma (otomatik) ve üyelik değil. #183: harcama
 * (ekleme · silme · düzenleme) ve ödeşme (işaretleme · geri alma) — sunucu yetkiyi ayrıca denetler (ekleyen ya da sahip; ödeşmede
 * iki taraf). #1531: taslağın kesinleştirilmesi harcama düzenlemesi sayılmaz, geri alınmaz.
 */
export function geriAlinabilir(g: DegisiklikGrubu): boolean {
  // #1544 KK2: limitle bölünmüş olabilen grupta eksik satır (ör. `taslak`) görünmeyebilir; düğme çıkmaz.
  if (g.eksik) return false;
  const ilk = g.satirlar[0];
  // #1531: taslağın kesinleştirilmesi (grupta `taslak` alan satırı) kimse için geri alınmaz; sunucu 22023 verir (#737 Ö1).
  if (g.entity === 'harcamalar') return !g.satirlar.some((d) => d.field === 'taslak');
  if (g.entity === 'odesmeler' || g.entity === 'dagit') return true;
  if (g.entity === 'places' || g.entity === 'stops') {
    if (!ilk.field) return true;
    return g.satirlar.some((d) => d.field && !['arrived_at', 'arrived_by', 'completed_at', 'completed_by', 'auto_completed'].includes(d.field));
  }
  if (g.entity === 'days') return !!ilk.field && g.satirlar.some((d) => d.field === 'start_time' || d.field === 'order_manual');
  return false;
}

/**
 * #183: harcama / ödeşme grubunu bu kişi geri alabilir mi (sunucudaki kuralın aynısı; düğme boşuna görünmesin). Harcama: sahip
 * ya da ekleyen (satır kaydında `olusturan`; alan kaydında değişikliği yapan). Ödeşme: iki taraftan biri. Diğer varlıklarda kısıt yok.
 */
export function geriAlmaYetkisi(g: DegisiklikGrubu, benId: string | null, sahip: boolean): boolean {
  const satir = (g.satirlar[0].old ?? g.satirlar[0].new) as Record<string, unknown> | null;
  const nesne = satir && typeof satir === 'object' ? satir : null;
  if (g.entity === 'harcamalar') {
    if (sahip) return true;
    if (!benId) return false;
    // #1522 KK3: satır kaydında (ekleme/silme) sunucu `olusturan`a bakar; silen sürücü ekleyen değilse 42501. Alan kaydında
    // satır yok; harcamayı yalnız ekleyen ya da sahip düzenleyebildiği için değişikliği yapan ekleyendir.
    return nesne ? nesne.olusturan === benId : g.kim === benId;
  }
  if (g.entity === 'odesmeler') return !!benId && (nesne?.kimden === benId || nesne?.kime === benId);
  return true;
}

export function zamanMetni(iso: string, simdi = Date.now()): string {
  const fark = Math.max(0, simdi - Date.parse(iso));
  const dk = Math.round(fark / 60_000);
  if (dk < 1) return t('degisiklik.zamanSimdi');
  if (dk < 60) return t('degisiklik.zamanDk', { n: dk });
  const sa = Math.round(dk / 60);
  if (sa < 24) return t('degisiklik.zamanSa', { n: sa });
  return t('degisiklik.zamanGun', { n: Math.round(sa / 24) });
}
