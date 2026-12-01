import { EsyaListem } from '@/components/canta/EsyaListem';

/**
 * #800 KK3 (kanvas `Canta_v20_Listem`): eşya listesi, tek başına sayfa. #869 KK6: Ayarlar'daki "Eşya listem" satırı kalktı
 * (liste Profil › Çantam sekmesinde, aynı tablo); bu yol çantanın "Listemden doldur" ekranındaki listeye gitme bağlantısı ve eski
 * bağlantılar için kalır, geri oku geldiği yere döner.
 */
export default function EsyaListemEkrani() {
  return <EsyaListem />;
}
