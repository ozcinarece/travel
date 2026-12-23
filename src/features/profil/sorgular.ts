import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { profilOzetiAnahtari } from './anahtarlar';
import { evSehriniUnut } from '@/features/yol/evSehri';
import { gecerliKullaniciAdi } from '@/lib/kullaniciAdi';
import { useOturum } from '@/lib/oturum';
import { supabase } from '@/lib/supabase';
import type { HaritaGizliligi, Profil, SilmeOnizleme } from '@/lib/tipler';
import { useGecikmeli } from '@/lib/useGecikmeli';

export const profilAnahtari = (uid: string | undefined) => ['profil', uid] as const;

/** #138: giriş sonrası profil sunucuda kendiliğinden oluşur (ad/foto sağlayıcıdan, kullanıcı adı addan). Varsa aynısını döndürür. */
export async function profilHazirla(): Promise<Profil> {
  const { data, error } = await supabase.rpc('profil_hazirla');
  if (error) throw error;
  return data as Profil;
}

export function useProfilHazirla() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: profilHazirla,
    onSuccess: (profil) => qc.setQueryData(profilAnahtari(profil.id), profil),
  });
}

export function useProfil() {
  const { session, hesapli } = useOturum();
  const uid = session?.user.id;
  return useQuery({
    queryKey: profilAnahtari(uid),
    enabled: hesapli,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', uid!).maybeSingle();
      if (error) throw error;
      return data as Profil | null;
    },
  });
}

/** PRD 0.2 KK1: yazarken müsaitlik, 300 ms debounce. Yalnızca biçimi geçerli adaylar sorulur. */
export function useKullaniciAdiMusait(aday: string) {
  const gecikmis = useGecikmeli(aday, 300);
  const gecerli = gecerliKullaniciAdi(gecikmis);
  const sorgu = useQuery({
    queryKey: ['kullanici-adi', gecikmis],
    enabled: gecerli,
    staleTime: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('username_available', { u: gecikmis });
      if (error) throw error;
      return data as boolean;
    },
  });
  // Kullanıcı hâlâ yazıyorsa (gecikmiş ≠ aday) sonuç eskidir.
  return {
    guncel: gecikmis === aday,
    gecerli,
    musait: sorgu.data,
    kontrolEdiliyor: sorgu.isFetching,
    hata: sorgu.isError,
    yenidenDene: () => sorgu.refetch(),
  };
}

export type YeniProfil = {
  name: string;
  username: string;
  map_visibility: HaritaGizliligi;
  photo_url: string | null;
};

export function useProfilOlustur() {
  const qc = useQueryClient();
  const { session } = useOturum();
  return useMutation({
    mutationFn: async (girdi: YeniProfil) => {
      const { data, error } = await supabase
        .from('profiles')
        .insert({ id: session!.user.id, ...girdi })
        .select()
        .single();
      if (error) throw error;
      return data as Profil;
    },
    onSuccess: (profil) => qc.setQueryData(profilAnahtari(profil.id), profil),
  });
}

type ProfilDegisikligi = Partial<
  Pick<Profil, 'name' | 'username' | 'map_visibility' | 'photo_url' | 'onboarding_done_at'>
>;

export function useProfilGuncelle() {
  const qc = useQueryClient();
  const { session } = useOturum();
  return useMutation({
    mutationFn: async (degisiklik: ProfilDegisikligi) => {
      const { data, error } = await supabase
        .from('profiles')
        .update(degisiklik)
        .eq('id', session!.user.id)
        .select()
        .single();
      if (error) throw error;
      return data as Profil;
    },
    onSuccess: (profil) => {
      qc.setQueryData(profilAnahtari(profil.id), profil);
      // #600: Ayarlar'da değişen gizlilik (ad, foto) Profil v12'ye de yansısın.
      // Beklenmez: Kaydet ve geri dönüş ağır özet çekimini beklemesin.
      void qc.invalidateQueries({ queryKey: profilOzetiAnahtari(profil.id) });
    },
  });
}

/** Hesap silme ekranı: sahibi olunan seyahatlerin akıbeti, silmeden önce gösterilir. */
export function useHesapSilmeOnizleme() {
  return useQuery({
    queryKey: ['hesap-silme-onizleme'],
    staleTime: 0,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('account_deletion_preview');
      if (error) throw error;
      return data as SilmeOnizleme[];
    },
  });
}

/** Avatar dosyası, sonra hesap (delete_account: devir + auth kaydı). Ardından yerel oturum kapanır. */
export async function hesabiSil(uid: string): Promise<void> {
  await supabase.storage.from('avatars').remove([`${uid}/avatar.jpg`]);
  const { error } = await supabase.rpc('delete_account');
  if (error) throw error;
  // Sunucuda kullanıcı artık yok; yalnızca yerel oturum temizlenir.
  await supabase.auth.signOut({ scope: 'local' });
  // #768 KK1: bu hesaba bağlı ev şehri kaydı da cihazdan silinir.
  await evSehriniUnut(uid);
}
