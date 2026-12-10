import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { kaliciOnbellegiSil } from './kaliciOnbellek';
import { oturumGecisiniBildir } from './oturumGecisi';
import { supabase } from './supabase';

type Oturum = {
  session: Session | null;
  /** İlk oturum okuması bitti mi (açılış ekranı bunu bekler). */
  hazir: boolean;
  /** Hesaplı kullanıcı: oturum var ve anonim (misafir) değil. */
  hesapli: boolean;
};

const Baglam = createContext<Oturum>({ session: null, hazir: false, hesapli: false });

// #1260 KK1: oturumdaki kullanıcının anlık kimliği (React yeniden çizimini beklemeden). Çıkışla aynı karede kapanan ekranın
// temizliği hâlâ eski `useOturum()` değerini görür; bu değer çıkış olayıyla hemen güncellenir. `undefined`: ilk okuma bitmedi.
let anlikKullanici: string | null | undefined;
/** Oturumdaki kullanıcının kimliği; çıkışta `null`, ilk okuma bitmeden `undefined`. */
export function oturumdakiKullanici(): string | null | undefined {
  return anlikKullanici;
}

export function OturumSaglayici({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [hazir, setHazir] = useState(false);
  const oncekiKullanici = useRef<string | null>(null);
  const qc = useQueryClient();

  useEffect(() => {
    // #858 KK1: okuma hata verirse (ör. bozuk kayıtlı oturum) kişi oturumsuz sayılır ama `hazir` yine true olur; buna bağlı
    // ekranlar (paylaşım ve davet linki, açılış) sonsuz yüklemede kalmaz. `error` dönen yanıtta oturum zaten null gelir.
    supabase.auth
      .getSession()
      .then(({ data }) => {
        oncekiKullanici.current = data.session?.user.id ?? null;
        anlikKullanici = oncekiKullanici.current;
        setSession(data.session);
      })
      .catch(() => undefined)
      .finally(() => setHazir(true));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((olay, yeni) => {
      const kullanici = yeni?.user.id ?? null;
      // Başka bir kullanıcıya geçildiyse ya da çıkış yapıldıysa önbellek (cihazdaki kopyası dahil, #243 KK1) sıfırlanır.
      // İlk okuma (INITIAL_SESSION) bir geçiş değildir: cihazdan geri yüklenen son hal silinmez.
      if (olay !== 'INITIAL_SESSION' && kullanici !== oncekiKullanici.current) {
        qc.clear();
        void kaliciOnbellegiSil();
        // #1324 KK5: bellekteki kullanıcıya ait modül kayıtları da (ör. sohbetin duyurulan "Gönderilemedi" mesajları).
        oturumGecisiniBildir();
      }
      oncekiKullanici.current = kullanici;
      anlikKullanici = kullanici;
      setSession(yeni);
    });
    return () => subscription.unsubscribe();
  }, [qc]);

  const hesapli = !!session && !session.user.is_anonymous;
  return <Baglam.Provider value={{ session, hazir, hesapli }}>{children}</Baglam.Provider>;
}

export function useOturum(): Oturum {
  return useContext(Baglam);
}
