-- #518 BO Genel bakış: gezi paylaşım hunisi (#432 KK8 ölçüsü: paylaşılan link → Seyahatime al). Yeni veri toplanmaz;
-- var olanın toplamı. `yonetim_genel` sarmalına dokunulmaz (dönüş tipi aynı kalsın, drop gerekmesin): ayrı fonksiyon,
-- panel ayrıca çağırır. Dönem `yonetim_genel_temel` ile aynı: Bugün = Türkiye günü başından şimdiye, 7 / 30 gün = son
-- N gün; önceki dönem aynı uzunlukta bir dönem önce (Bugün için dünün aynı saatine kadar).
--
-- Huni kohorttur: dönemde oluşan linkler ve onlardan (bugüne dek) gelen açılış ve alım; eski linkten gelen alım sayılmaz.
-- - link: dönemde oluşan `gezi_paylasim` satırı. Aynı link yeniden gönderilince satır çoğalmaz; tekrarlar sayılmaz (KK3).
-- - tekrar: dönemde `paylasim_olustu` olayı `meta.tekrar = true` (istemci aynı linki yeniden gönderince yazar, KK3).
-- - acilis: bu linklerin `acilma_sayisi` toplamı (sayaçta zaman damgası yok, #432 Ürün kararı 3).
-- - alinan: bu linklerden `paylasimdan_alindi` olayı (hedef_id = link, `paylasimdan_al`); önceki dönemin kohortuyla kıyaslanır.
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

  with
  donem_link as (select g.id, g.acilma_sayisi from public.gezi_paylasim g where g.created_at > v_bas),
  onceki_link as (select g.id from public.gezi_paylasim g where g.created_at > v_onceki_bas and g.created_at <= v_onceki_son)
  select jsonb_build_object(
    'donem', p_gun,
    'olay_var', exists (select 1 from public.gezi_paylasim),
    'link', (select count(*) from donem_link),
    'tekrar', (select count(*) from public.olaylar o
      where o.tur = 'paylasim_olustu' and o.created_at > v_bas and o.meta -> 'tekrar' = 'true'::jsonb),
    'acilis', (select coalesce(sum(acilma_sayisi), 0) from donem_link),
    'alinan', (select count(*) from public.olaylar o
      where o.tur = 'paylasimdan_alindi' and o.hedef_id in (select id from donem_link)),
    'alinan_onceki', (select count(*) from public.olaylar o
      where o.tur = 'paylasimdan_alindi' and o.hedef_id in (select id from onceki_link))
  ) into sonuc;
  return sonuc;
end;
$$;
revoke execute on function public.yonetim_paylasim_hunisi(integer) from public, anon;
grant execute on function public.yonetim_paylasim_hunisi(integer) to authenticated;
comment on function public.yonetim_paylasim_hunisi(integer) is
  'BO Genel bakış paylaşım hunisi (#518), kohort: dönemde oluşan linkler (tekrarsız) · onların açılışı · onlardan Seyahatime al; yalnız yönetici.';
