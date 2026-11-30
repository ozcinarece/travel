// #401 KK5–KK6 (`Ekran07cIlOnerileri`): il listesinin kategori satırı — v5 altı çizili sekme (Ana sayfa ve Şehir rehberiyle
// aynı: seçili 700 ve Mürekkep alt çizgi, diğerleri 500 gri), 15 px, 22 aralık; yatayda kayar, dokunma alanı 44 px.
// Sıra: Hepsi + yalnız dolu kategoriler (BO `SUZGEC_SIRASI`). Sihirbaz (başlığın altında sabit), Yer ekle çekmecesi ve
// Şehir rehberi › Gezilecek yerler (#401 KK6) aynı bileşeni kullanır.
// #829 KK3: satır `SekmeSatiri`; taşınca kenar solması (#818) ve tek seferlik kaydırma ipucu (#829 KK1) burada da var.
// Üç yerin zemini de `renk.zemin` (Gezilecek yerler ekranı, sihirbaz `AdimKabugu`, Keşfet `AltSayfa`); solma o renkte.
import { Sekme, SekmeSatiri } from '@/components/ortak/Sekme';
import { kategoriAdi, type IlSekmesi } from '@/features/icerik/ilOnerileri';
import type { IlKategori } from '@/features/yonetim/ilOneri';
import { t } from '@/i18n';

type Props = {
  kategoriler: readonly IlKategori[];
  secili: IlSekmesi;
  onSec: (k: IlSekmesi) => void;
  /** #758 KK6 (Yer ekle v18, kanvas `YerEkle_v18_Acilis`): yazı boyutu, aralık ve alt çizgi; verilmezse 15 px / 22 / 2. */
  olcu?: { boyut: number; aralik: number; cizgi: number };
  /** #829 KK1: kaydırma ipucunun oturumda bir kez gösterildiği ekranın adı. */
  ipucuAnahtari: string;
};

export function KategoriSekmeleri({ kategoriler, secili, onSec, olcu, ipucuAnahtari }: Props) {
  const boyut = olcu?.boyut ?? 15;
  return (
    <SekmeSatiri aralik={olcu?.aralik ?? 22} etiket={t('ilOneri.kategoriEtiketi')} ipucuAnahtari={ipucuAnahtari} keyboardShouldPersistTaps="handled">
      <Sekme key="hepsi" baslik={t('ilOneri.hepsi')} boyut={boyut} cizgi={olcu?.cizgi} secili={secili === null} onPress={() => onSec(null)} />
      {kategoriler.map((k) => (
        <Sekme key={k} baslik={kategoriAdi(k)} boyut={boyut} cizgi={olcu?.cizgi} secili={secili === k} onPress={() => onSec(k)} />
      ))}
    </SekmeSatiri>
  );
}
