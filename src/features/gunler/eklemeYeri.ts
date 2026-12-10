// #1322: güne eklenen yeni durağın sıradaki yeri. Yeni durak, günün yolunu en az uzatan noktaya girer (en ucuz ekleme, T7 ile
// aynı hesap: `enUcuzEklemeIndeksi`). Otomatik günde de böyle: §5.1 otelsiz günde ilk durağı başlangıç sayar, yeni yer sona
// eklenince ilk durak olamaz ve rota geri döner ("V"). Saf; ağ yok (yürüyüş matrisi verilmezse kuş uçuşu kestirimi).
import type { GunUcNoktalari } from '@/features/konaklama/plan';
import { konumu } from '@/lib/konum';
import type { Durak, Mekan } from '@/lib/tipler';
import { enUcuzEklemeIndeksi, type YuruyusKaynagi } from '@/schedule/program';

const hicYuruyus: YuruyusKaynagi = () => null;

/**
 * Dönen değer `useDuragaAta`'nın `ekleIndeksi`'dir: günün order_key'e göre sıralı bütün durakları (atlananlar dahil) içinde
 * yeni durağın gireceği indeks. Atlanan duraklar hesaba girmez; varılmış ya da tamamlanmış durakların önüne girilmez.
 * `undefined`: günün sonuna (`useDuragaAta` art arda eklemede anahtarı kendisi korur). #579 KK3 · #1339 KK1: yalnız seçilen gün
 * bugünse (`trips.tz` ile — `bugun`) yer günün sonuna girer: grubun o an yürüdüğü rotada "sıradaki durak" araya giren yerle
 * değişmez. Gezinin öbür günleri gezi öncesindeki gibi en ucuz yere. Bütün ekleme noktaları aynı kural.
 * #1339 KK2: gün dolu ama hesaba giren durağı yoksa (yer listesi henüz yüklenmemiş ya da bütün duraklar atlanmış) sona.
 */
export function gunEklemeIndeksi(p: {
  gunDuraklari: Durak[];
  mekanIle: ReadonlyMap<string, Mekan>;
  yeni: Pick<Mekan, 'id' | 'place_id' | 'lat' | 'lng'>;
  uclar?: GunUcNoktalari;
  yuruyus?: YuruyusKaynagi;
  /** Seçilen gün bugün mü (gezi sürüyor ve günün sırası `kacinciGun` ile aynı). */
  bugun?: boolean;
}): number | undefined {
  if (p.bugun) return undefined;
  const sirali = p.gunDuraklari.filter((d) => d.place_ref !== p.yeni.id).sort((a, b) => (a.order_key < b.order_key ? -1 : a.order_key > b.order_key ? 1 : 0));
  const aktif = sirali.filter((d) => !d.skipped && p.mekanIle.has(d.place_ref));
  if (!aktif.length && sirali.length) return undefined;
  let enAz = 0;
  aktif.forEach((d, i) => {
    if (d.arrived_at || d.completed_at) enAz = i + 1;
  });
  const bas = p.uclar?.baslangic ?? null;
  const bit = p.uclar?.bitis ?? null;
  const k = enUcuzEklemeIndeksi(
    aktif.map((d) => {
      const m = p.mekanIle.get(d.place_ref)!;
      return { key: m.place_id, konum: konumu(m) };
    }),
    { key: p.yeni.place_id, konum: konumu(p.yeni) },
    bas ? { lat: bas.lat, lng: bas.lng } : null,
    p.yuruyus ?? hicYuruyus,
    { otelKey: bas?.key, bitis: bit ? { key: bit.key, konum: { lat: bit.lat, lng: bit.lng } } : null },
    enAz,
  );
  const once = aktif[k - 1];
  return once ? sirali.indexOf(once) + 1 : 0;
}
