// #1378 KK1: Plan v13 üye yüzü rengi ayrı küçük modülde. Davetiye kartı (davet girişi) yalnız bunu ister; `genelBakis.ts`'ten
// okununca harita çizgileri, program hesabı ve tempo da davet paketine giriyordu. `genelBakis.ts` buradan yeniden dışa verir.
import { planV13 } from '@/theme';

/** KK3 · KK4: kanvas sırası (E · M · A) — üyenin listedeki sırasına göre yüz zemini ve baş harf rengi; 4. üyeden sonra döner. */
export function yuzRengiV13(sira: number): { zemin: string; harf: string } {
  const n = planV13.yuzler.length;
  return planV13.yuzler[((sira % n) + n) % n];
}
