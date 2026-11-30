// #550 (KK1): web davet girişinin kök düzeni. Yalnız /r/{token}, /r/g/{token} ve /r/h/{slug} (#803) bu girişle derlenir
// (`WEB_GIRIS=davet npx expo export -p web`, bkz. app.config.ts ve scripts/web-derle.sh). Uygulamanın kök düzeniyle
// aynı sağlayıcılar ve açılış kapısı (`KokKabugu`); gesture-handler, Reanimated, gezinme yığını, harita ve çekmeceler yok.
// Bu girişte olmayan bir yola gidilince (seyahat, giriş, ana sayfa) `+not-found` sayfayı tam uygulamayla yeniden açar.
import { Slot, useGlobalSearchParams, usePathname } from 'expo-router';
import { useEffect } from 'react';

import { AcilisKapisi, KokHataEkrani, KokSaglayicilari, kokuBaslat } from '@/components/kok/KokKabugu';
import { useDavetOzeti } from '@/features/davet/sorgular';
import { usePaylasimOzeti } from '@/features/paylasim/alici';
import { useHazirOzeti } from '@/features/paylasim/hazir';
import { uygulamayiOnYukle } from '@/lib/davetWebGirisi';
import { useOturum } from '@/lib/oturum';

kokuBaslat();

export default function DavetWebKoku() {
  return (
    <KokSaglayicilari>
      <OzetOnYukleme />
      <AcilisKapisi>
        {() => (
          <>
            <Slot />
            <UygulamaOnYukleme />
          </>
        )}
      </AcilisKapisi>
    </KokSaglayicilari>
  );
}

/**
 * KK2: özet isteği açılış kapısı (fontlar) beklenmeden, oturum okunur okunmaz başlar. Ekranın kendi sorgu kancası ve
 * anahtarıyla: ekran açılınca sonuç hazırdır, ikinci istek gitmez. Hiçbir şey çizmez.
 */
function useDavetToken(): { token: string | undefined; paylasim: boolean; hazirSlug: string | undefined } {
  const yol = usePathname();
  const { token: ham, slug: hamSlug } = useGlobalSearchParams<{ token?: string | string[]; slug?: string | string[] }>();
  const hazirSlug = yol.startsWith('/r/h/') ? (Array.isArray(hamSlug) ? hamSlug[0] : hamSlug) : undefined;
  return { token: Array.isArray(ham) ? ham[0] : ham, paylasim: yol.startsWith('/r/g/'), hazirSlug };
}

function OzetOnYukleme() {
  const { hazir, hesapli } = useOturum();
  const { token, paylasim, hazirSlug } = useDavetToken();
  // #803: hazır gezi özeti yalnız girişsizde (girişli kişi tam uygulamaya geçer).
  if (hazir && hazirSlug !== undefined) return hesapli ? null : <HazirOnYukleme slug={hazirSlug} />;
  if (!hazir || !token) return null;
  return paylasim ? <PaylasimOnYukleme token={token} /> : <DavetOnYukleme token={token} />;
}

function HazirOnYukleme({ slug }: { slug: string }) {
  useHazirOzeti(slug, true);
  return null;
}

function DavetOnYukleme({ token }: { token: string }) {
  useDavetOzeti(token);
  return null;
}

function PaylasimOnYukleme({ token }: { token: string }) {
  const { hesapli, hazir } = useOturum();
  usePaylasimOzeti(token, hesapli, hazir);
  return null;
}

/**
 * Öz-inceleme 1: özet (ya da geçersiz/ağ ekranı) çizildikten sonra tam uygulamanın giriş JS'i boşta önden iner; giriş,
 * seyahat ya da ana sayfaya geçişteki tam yeniden yükleme onu beklemez. Açılış kapısının içinde: fontlar hazır, özet
 * sorgusu sonuçlanmış olmalı; ilk açılışın JS bütçesine ve özetin görünme süresine girmez.
 */
function UygulamaOnYukleme() {
  const { token, paylasim, hazirSlug } = useDavetToken();
  const { hesapli } = useOturum();
  if (hazirSlug !== undefined) return hesapli ? <OnYukle hazir /> : <HazirSonrasi slug={hazirSlug} />;
  return token ? paylasim ? <PaylasimSonrasi token={token} /> : <DavetSonrasi token={token} /> : <OnYukle hazir />;
}

function HazirSonrasi({ slug }: { slug: string }) {
  return <OnYukle hazir={!useHazirOzeti(slug, true).isPending} />;
}

function DavetSonrasi({ token }: { token: string }) {
  return <OnYukle hazir={!useDavetOzeti(token).isPending} />;
}

function PaylasimSonrasi({ token }: { token: string }) {
  const { hesapli, hazir } = useOturum();
  return <OnYukle hazir={!usePaylasimOzeti(token, hesapli, hazir).isPending} />;
}

function OnYukle({ hazir }: { hazir: boolean }) {
  useEffect(() => {
    if (!hazir || typeof window === 'undefined') return;
    // Özetin çizildiği kareden sonra, tarayıcı boştayken.
    let bosta: number | undefined;
    const kare = window.requestAnimationFrame(() => {
      const ric = (window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      bosta = ric ? ric(() => uygulamayiOnYukle(), { timeout: 2000 }) : window.setTimeout(() => uygulamayiOnYukle(), 200);
    });
    return () => {
      window.cancelAnimationFrame(kare);
      if (bosta !== undefined) {
        const cic = (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
        if (cic) cic(bosta);
        window.clearTimeout(bosta);
      }
    };
  }, [hazir]);
  return null;
}

export const ErrorBoundary = KokHataEkrani;
