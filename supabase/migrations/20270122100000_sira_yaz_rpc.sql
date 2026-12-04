-- #1194 KK1 · KK2: günün durak sırası tek çağrıda, tek işlemde yazılır (T7 otomatik sıra; önceden durak durak ayrı istekler).
--   p_gun:  günün kimliği; bütün duraklar bu günün olmalı.
--   p_sira: [{id, order_key}] — yeni sıra anahtarları.
-- security invoker: yetki `stops_all` politikasının aynısı (üye yazar). RLS'in göstermediği ya da başka güne ait satır
-- güncellenmez; güncellenen satır sayısı istenenden azsa hata fırlatılır, işlem geri alınır: ya hepsi yazılır ya hiçbiri.
-- KK3: satır tetikleyicisi (log_change) her durak için `order_key` değişikliğini önceden olduğu gibi yazar (aynı `at` ile);
-- Realtime olayları işlem bitince gelir, diğer üyeler yenilediğinde sıra tam ve tek seferde görünür.
create function public.durak_sirasi_yaz(p_gun uuid, p_sira jsonb)
returns void
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  n integer;
  beklenen integer;
begin
  if auth.uid() is null then
    raise exception 'yetki yok' using errcode = '42501';
  end if;
  if p_gun is null or jsonb_typeof(p_sira) is distinct from 'array' then
    raise exception 'geçersiz istek' using errcode = '22023';
  end if;
  -- Gün RLS ile görünmüyorsa (üye değil) yetki hatası.
  if not exists (select 1 from public.days d where d.id = p_gun) then
    raise exception 'yetki yok' using errcode = '42501';
  end if;
  beklenen := jsonb_array_length(p_sira);
  if beklenen = 0 then
    return;
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_sira) x (id uuid, order_key text)
    where x.id is null or x.order_key is null or x.order_key = ''
  ) then
    raise exception 'geçersiz istek' using errcode = '22023';
  end if;

  update public.stops s set order_key = x.order_key
    from jsonb_to_recordset(p_sira) x (id uuid, order_key text)
    where s.id = x.id and s.day_id = p_gun;
  get diagnostics n = row_count;
  -- Eksik, yinelenen, başka güne ait ya da RLS'in gizlediği durak: hiçbiri yazılmaz.
  if n <> beklenen then
    raise exception 'durak sırası yazılamadı (% / %)', n, beklenen using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.durak_sirasi_yaz(uuid, jsonb) from public, anon;
grant execute on function public.durak_sirasi_yaz(uuid, jsonb) to authenticated;
comment on function public.durak_sirasi_yaz(uuid, jsonb) is
  '#1194: günün durak sırası tek işlemde; security invoker (stops RLS). Sayı tutmazsa hiçbir satır değişmez.';
