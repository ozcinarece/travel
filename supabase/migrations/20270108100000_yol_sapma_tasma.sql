-- #844 KK4: `yol_cifti_istatistikleri()` ortanca sapmayı `::integer`'a çevirirken aşırı tahmin / gerçek oranında taşıp bütün
--   RPC'yi düşürüyordu (ör. gerçek 1 kuruş, tahmin 100 milyon ₺ → −10^12 %). Yüzde integer sınırlarına kıstırılır; dönüş tipi
--   ve yetki aynı, yalnız gövde değişir (`create or replace`, veri silmez). Kıstırılan değer zaten anlamsız bir uç; BO onu
--   olduğu gibi gösterir.
create or replace function public.yol_cifti_istatistikleri()
returns table (yol_cifti_id uuid, kesinlesen integer, ortanca_gercek_kurus bigint, ortanca_sapma_yuzde integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'yetki yok' using errcode = '42501';
  end if;
  return query
  select s.cift, s.n,
         case when s.n >= 3 then s.gercek end,
         case when s.n >= 3 then least(greatest(s.sapma, -2147483647), 2147483647)::integer end
  from (
    select h.yol_cifti_id as cift,
           count(*)::integer as n,
           round(percentile_cont(0.5) within group (order by h.tl_kurus))::bigint as gercek,
           round((percentile_cont(0.5) within group (order by (h.tl_kurus - h.tahmin_kurus)::double precision / h.tl_kurus) * 100)::numeric) as sapma
    from public.harcamalar h
    where not h.taslak and h.kategori = 'ulasim' and h.yol_cifti_id is not null and h.tahmin_kurus is not null and h.tl_kurus > 0
    group by h.yol_cifti_id
  ) s;
end;
$$;
revoke execute on function public.yol_cifti_istatistikleri() from public, anon;
grant execute on function public.yol_cifti_istatistikleri() to authenticated;
