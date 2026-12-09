// #1267 KK3: Gezi sekmesinin program verisi Plan'ınkiyle aynı bacak kaynağından — elle seçilen bacak modları (yürüme / araba)
// dahil. Modlar verilmezse Gezi o bacağı otomatik sayar ve gün kartı Plan'dan farklı bitiş yazar.
import { useBacakModlari } from '@/features/program/sorgular';
import { useProgramVerisi, type ProgramVerisi } from '@/features/program/useProgramVerisi';

export function useGeziProgramVerisi(secenek: Omit<Parameters<typeof useProgramVerisi>[0], 'modlar'>): ProgramVerisi {
  const modlar = useBacakModlari(secenek.seyahat.id).data;
  return useProgramVerisi({ ...secenek, modlar });
}
