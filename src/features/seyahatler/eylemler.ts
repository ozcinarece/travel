// #405 inceleme 1 → #687 KK8: seyahat kartının gizli eylem menüsü (uzun basma) ve ekran okuyucu eylemleri. Geçmişte önce
// "Tekrar kur" (aynı plan, yeni tarih), sonra sahipte "Seyahati sil", üyede "Seyahatten ayrıl"; onay ve kısa bildirim.
// Gezilerim v14 ekranı ve eski liste düzeni ("Tümü") aynı kancayı kullanır.
import { router } from 'expo-router';

import { useSeyahattenAyril } from '@/features/davet/sorgular';
import { eylemlerMenusu, sahipMi, silmeMetni } from '@/features/seyahatler/silme';
import { useSeyahatSil } from '@/features/seyahatler/sorgular';
import { yeniGirisNo } from '@/features/sihirbaz/girisler';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';
import { onayIste } from '@/lib/onay';
import { useOturum } from '@/lib/oturum';
import type { SeyahatOzet } from '@/lib/tipler';

export type Eylem = { ad: string; metin: string; yikici?: boolean; calistir: () => void | Promise<void> };

export const erisimEylemleri = (eylemler: Eylem[]) => eylemler.map((e) => ({ name: e.ad, label: e.metin }));
export const erisimEylemi = (eylemler: Eylem[]) => (o: { nativeEvent: { actionName: string } }) => {
  void eylemler.find((e) => e.ad === o.nativeEvent.actionName)?.calistir();
};

export function useSeyahatEylemleri(onBildirim: (metin: string) => void) {
  const { session } = useOturum();
  const sil = useSeyahatSil();
  const ayril = useSeyahattenAyril();

  const tekrarKur = (id: string) => router.navigate({ pathname: '/(tabs)/yeni', params: { tekrar: id, n: yeniGirisNo() } });

  const silYaDaAyril = async (sy: SeyahatOzet, sahip: boolean) => {
    if (sahip) {
      if (!(await onayIste(t('seyahatler.silOnay'), silmeMetni(sy.members.length), t('seyahatler.silEvet'), t('genel.vazgec')))) return;
      try {
        await sil.mutateAsync(sy.id);
        onBildirim(t('seyahatler.silindi'));
      } catch {
        onBildirim(t('seyahatler.silHata'));
      }
      return;
    }
    if (!(await onayIste(t('davet.grup.ayrilOnay'), t('davet.grup.ayrilMetin'), t('davet.grup.ayrilEvet'), t('genel.vazgec')))) return;
    try {
      await ayril.mutateAsync(sy.id);
    } catch {
      onBildirim(t('davet.grup.ayrilHata'));
    }
  };

  /** Satırın eylemleri: geçmişte önce "Tekrar kur", sonra sahipte sil / üyede ayrıl. Uzun basma menüsü ve ekran okuyucu aynı listeyi kullanır. */
  const eylemler = (sy: SeyahatOzet, tekrar: boolean): Eylem[] => {
    const sahip = sahipMi(sy.members, session?.user.id);
    const ayrilSil: Eylem = { ad: 'sil', metin: t(sahip ? 'seyahatler.sil' : 'davet.grup.ayril'), yikici: sahip, calistir: () => silYaDaAyril(sy, sahip) };
    return tekrar ? [{ ad: 'tekrar', metin: t('seyahatler.tekrarKur'), calistir: () => tekrarKur(sy.id) }, ayrilSil] : [ayrilSil];
  };

  const uzunBas = async (sy: SeyahatOzet, tekrar = false) => {
    const liste = eylemler(sy, tekrar);
    const i = await eylemlerMenusu(seyahatAdi(sy), liste, t('genel.vazgec'));
    if (i !== null) await liste[i].calistir();
  };

  return { eylemler, uzunBas };
}
