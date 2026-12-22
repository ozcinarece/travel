-- #1574 B6b (#1599 Ece kararı B, 22 Aralık): 3B ada sayfası BO'dan Supabase Storage'a yüklenir.
-- Yeni tablo, yeni kova ve yeni fonksiyonlar; var olan hiçbir satıra dokunulmaz.
--
-- Kova `ada`: herkese açık okuma (public URL), yazma, değiştirme ve silme yalnız admin. En çok 10 MB.
-- Varsayılan *.supabase.co alan adı HTML'i sayfa olarak sunmuyor (Supabase, 2 Ekim 2024). Bu yüzden BO dosyayı `text/plain`
-- olarak yükler (kova yalnız `text/plain` kabul eder: ileride özel alan adı eklense de dosyalar canlı sayfa olarak sunulmaz); sayfayı gösteren taraf metni indirip yalıtılmış çerçevede (srcdoc / WebView html) açar. Nasıl açılacağı #1599'da.
--
-- İl başına tek satır. Yükleme yeni bir dosyadır (`<il>/<damga>.html`) ve `taslak_yol` olur; "Yayınla" taslağı `yayin_yol`a
-- taşır. Böylece il başına tek etkin sayfa var, yeni taslak yüklemek yayındaki sayfayı bozmaz. Bir önceki yayın dosyası
-- (`onceki_yol`) bir yayın daha durur: eski yolu tutan uygulama hemen 404 almaz. Ondan eskisini BO siler.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ada', 'ada', true, 10485760, array['text/plain'])
on conflict (id) do nothing;

create policy ada_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'ada' and (select public.is_admin()));
create policy ada_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'ada' and (select public.is_admin()));
create policy ada_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'ada' and (select public.is_admin()))
  with check (bucket_id = 'ada' and (select public.is_admin()));
create policy ada_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'ada' and (select public.is_admin()));

create table public.il_adalari (
  il_slug text primary key references public.il_listeleri (il_slug) on delete cascade,
  taslak_yol text,
  taslak_boyut integer check (taslak_boyut between 1 and 10485760),
  taslak_at timestamptz,
  yayin_yol text,
  yayinlandi_at timestamptz,
  onceki_yol text,
  -- Dosya yalnız kendi ilinin klasöründe: `<il>/<6–40 küçük harf ya da rakam>.html`.
  constraint il_adalari_taslak_yol check (taslak_yol is null or taslak_yol ~ ('^' || il_slug || '/[a-z0-9]{6,40}\.html$')),
  constraint il_adalari_yayin_yol check (yayin_yol is null or yayin_yol ~ ('^' || il_slug || '/[a-z0-9]{6,40}\.html$')),
  constraint il_adalari_onceki_yol check (onceki_yol is null or onceki_yol ~ ('^' || il_slug || '/[a-z0-9]{6,40}\.html$')),
  constraint il_adalari_taslak_tam check ((taslak_yol is null) = (taslak_boyut is null) and (taslak_yol is null) = (taslak_at is null)),
  constraint il_adalari_yayin_tam check ((yayin_yol is null) = (yayinlandi_at is null))
);
alter table public.il_adalari enable row level security;
-- Tabloyu yalnız admin okur ve yazar. Uygulama yayındakileri `yayindaki_adalar()` ile okur (taslak yolu görünmez).
create policy il_adalari_admin on public.il_adalari for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.il_adalari from anon;

-- Yükleme kaydı: dosya kovaya konduktan sonra çağrılır (dosya kovada yoksa reddedilir). Önceki taslağın yolunu döndürür
-- (BO onu kovadan siler). Satır önce açılır ki aynı anda iki ilk yükleme de satırı kilitlesin.
create function public.il_adasi_taslak_yaz(p_il_slug text, p_yol text, p_boyut integer) returns text
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  v_eski text;
begin
  if not (select public.is_admin()) then
    raise exception 'yalnız admin' using errcode = '42501';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'ada' and o.name = p_yol) then
    raise exception 'dosya kovada yok' using errcode = 'P0002';
  end if;
  insert into public.il_adalari (il_slug) values (p_il_slug) on conflict (il_slug) do nothing;
  select a.taslak_yol into v_eski from public.il_adalari a where a.il_slug = p_il_slug for update;
  update public.il_adalari a set taslak_yol = p_yol, taslak_boyut = p_boyut, taslak_at = now() where a.il_slug = p_il_slug;
  return case when v_eski is distinct from p_yol then v_eski end;
end;
$$;
revoke execute on function public.il_adasi_taslak_yaz(text, text, integer) from public, anon;
grant execute on function public.il_adasi_taslak_yaz(text, text, integer) to authenticated;

-- Taslak → Yayında. Yayındaki dosya `onceki_yol` olur; ondan da eskisinin yolunu döndürür (BO onu kovadan siler).
create function public.il_adasi_yayinla(p_il_slug text) returns text
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  a public.il_adalari;
begin
  if not (select public.is_admin()) then
    raise exception 'yalnız admin' using errcode = '42501';
  end if;
  select * into a from public.il_adalari x where x.il_slug = p_il_slug for update;
  if a.taslak_yol is null then
    raise exception 'yayınlanacak taslak yok' using errcode = 'P0002';
  end if;
  update public.il_adalari x
     set yayin_yol = a.taslak_yol, yayinlandi_at = now(), onceki_yol = a.yayin_yol,
         taslak_yol = null, taslak_boyut = null, taslak_at = null
   where x.il_slug = p_il_slug;
  return a.onceki_yol;
end;
$$;
revoke execute on function public.il_adasi_yayinla(text) from public, anon;
grant execute on function public.il_adasi_yayinla(text) to authenticated;

-- Uygulamanın okuması (Geliştirici 1, `src/features/ada/adres.ts`): yalnız yayındaki adalar ve yalnız yayındaki illerin
-- (`il_listeleri.yayinda`); il ve kovadaki yol.
create function public.yayindaki_adalar() returns table (il_slug text, yol text, yayinlandi_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select a.il_slug, a.yayin_yol, a.yayinlandi_at
    from public.il_adalari a join public.il_listeleri l on l.il_slug = a.il_slug and l.yayinda
   where a.yayin_yol is not null
   order by a.il_slug;
$$;
revoke execute on function public.yayindaki_adalar() from public;
grant execute on function public.yayindaki_adalar() to anon, authenticated;
