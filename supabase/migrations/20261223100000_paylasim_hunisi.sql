-- #518 BO Genel bakış: gezi paylaşım hunisi (#432 KK8 ölçüsü: paylaşılan link → Seyahatime al). Yeni veri toplanmaz;
-- var olanın toplamı. `yonetim_genel` sarmalına dokunulmaz (dönüş tipi aynı kalsın, drop gerekmesin): ayrı fonksiyon,
-- panel ayrıca çağırır. Dönem `yonetim_genel_temel` ile aynı: Bugün = Türkiye günü başından şimdiye, 7 / 30 gün = son
-- N gün; önceki dönem aynı uzunlukta bir dönem önce (Bugün için dünün aynı saatine kadar).
--
-- - link: dönemde oluşan `gezi_paylasim` satırı. Aynı link yeniden gönderilince satır çoğalmaz; tekrarlar sayılmaz (KK3).
-- - tekrar: dönemde `paylasim_olustu` olayı `meta.tekrar = true` (istemci aynı linki yeniden gönderince yazar, KK3).
-- - acilis: dönemde oluşan linklerin `acilma_sayisi` toplamı. Sayaçta zaman damgası yok (#432 Ürün kararı 3); açılış
--   linkin oluştuğu döneme yazılır (kohort). Önceki dönem kıyası bu yüzden açılışta yapılmaz.
-- - alinan: dönemde `paylasimdan_alindi` olayı (Seyahatime al); önceki dönemle kıyaslanır.
create function public.yonetim_paylasim_hunisi(p_gun integer default 7) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_tz constant text := 'Europe/Istanbul';
  v_bugun date := (now() at time zone v_tz)::date;
  v_kayma interval := make_interval(days => p_gun);
  v_bas timestamptz := case when p_gun = 1 then v_bugun::timestamp at time zone v_tz else now() - make_interval(days => p_gun) end;
  v_onceki_bas timestamptz := v_bas - v_kayma;
  v_onceki_son timestamptz := now() - v_kayma;
  sonuc jsonb;
begin
  if not public.is_admin() then
    raise exception 'yalnız admin' using errcode = '42501';
  end if;
  if p_gun not in (1, 7, 30) then
    raise exception 'dönem 1, 7 ya da 30 gün' using errcode = '22023';
  end if;

  select jsonb_build_object(
    'donem', p_gun,
    'olay_var', exists (select 1 from public.gezi_paylasim),
    'link', (select count(*) from public.gezi_paylasim g where g.created_at > v_bas),
    'link_onceki', (select count(*) from public.gezi_paylasim g where g.created_at > v_onceki_bas and g.created_at <= v_onceki_son),
    'tekrar', (select count(*) from public.olaylar o
      where o.tur = 'paylasim_olustu' and o.created_at > v_bas and o.meta -> 'tekrar' = 'true'::jsonb),
    'acilis', (select coalesce(sum(g.acilma_sayisi), 0) from public.gezi_paylasim g where g.created_at > v_bas),
    'alinan', (select count(*) from public.olaylar o where o.tur = 'paylasimdan_alindi' and o.created_at > v_bas),
    'alinan_onceki', (select count(*) from public.olaylar o
      where o.tur = 'paylasimdan_alindi' and o.created_at > v_onceki_bas and o.created_at <= v_onceki_son)
  ) into sonuc;
  return sonuc;
end;
$$;
revoke execute on function public.yonetim_paylasim_hunisi(integer) from public, anon;
grant execute on function public.yonetim_paylasim_hunisi(integer) to authenticated;
comment on function public.yonetim_paylasim_hunisi(integer) is
  'BO Genel bakış paylaşım hunisi (#518): link (tekrarsız) · açılış (dönemde oluşan linklerin sayacı) · Seyahatime al; yalnız yönetici.';
