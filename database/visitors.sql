-- Visitor counter. One row per browser, page and day (India time).
create table public.visits (
  day date not null default (now() at time zone 'Asia/Kolkata')::date,
  visitor uuid not null,
  page text not null check (page in ('home','journal','whatsapp')),
  source text not null check (source in ('instagram','whatsapp','youtube','google','facebook','telegram','other','direct')),
  device text not null check (device in ('phone','tablet','computer')),
  place text not null check (place ~ '^[A-Z]{2}$'),
  at timestamptz not null default now(),
  ip inet, -- removed after 30 days, see count_visit
  primary key (day, visitor, page)
);
create table public.site_owners (user_id uuid primary key references auth.users(id) on delete cascade);
-- No policies: nobody can read or write these tables directly, only through the two functions.
alter table public.visits enable row level security;
alter table public.site_owners enable row level security;
revoke all on public.visits, public.site_owners from anon, authenticated;

create function public.count_visit(p_visitor uuid, p_page text, p_source text, p_device text, p_place text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  addr inet;
begin
  -- cf-connecting-ip is written by the network in front of the database, so a visitor cannot fake it.
  begin addr := trim(coalesce(h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1)))::inet;
  exception when others then addr := null; end;
  -- A flood of fake visits must not fill the database that holds people's trades.
  if (select count(*) from public.visits where day = today) >= 20000 then return; end if;
  if not exists (select 1 from public.visits where day = today) then
    delete from public.visits where day < today - 400;
    update public.visits set ip = null where day < today - 30 and ip is not null;
    if (select count(*) from public.visits) > 1000000 then return; end if;
  end if;
  insert into public.visits as v (day, visitor, page, source, device, place, ip)
  values (today, p_visitor, p_page, p_source, p_device, p_place, addr)
  on conflict (day, visitor, page) do update set source = excluded.source
  where v.source = 'direct' and excluded.source <> 'direct';
end $$;

create function public.visitor_stats(p_days int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  n int := least(greatest(p_days, 1), 180);
  since date := today - n + 1;
  started date := (select min(day) from public.visits);
begin
  if not exists (select 1 from public.site_owners where user_id = auth.uid()) then
    raise exception 'Only the owner can see this' using errcode = '42501';
  end if;
  return (
    with now_v as (select * from public.visits where day >= since),
    -- Each visitor counts once: by the first known place they came from.
    one as (select distinct on (visitor) visitor, source, device, place from now_v order by visitor, (source = 'direct'), day),
    totals as (
      select k, (select count(distinct visitor) from public.visits where day between a and b) visitors,
        (select count(distinct visitor) from public.visits where day between a and b and page = 'journal') journal,
        (select count(distinct visitor) from public.visits where day between a and b and page = 'whatsapp') whatsapp,
        (select count(*) from auth.users where (created_at at time zone 'Asia/Kolkata')::date between a and b and created_at >= (select min(at) from public.visits)) accounts
      from (values ('now', since, today), ('before', since - n, since - 1)) p(k, a, b))
    select jsonb_build_object(
      'started', started,
      'accounts_total', (select count(*) from auth.users),
      'today', (select count(distinct visitor) from public.visits where day = today),
      'now', (select to_jsonb(t) - 'k' from totals t where k = 'now'),
      'before', case when started <= since - n then (select to_jsonb(t) - 'k' from totals t where k = 'before') end,
      'days', (select jsonb_agg(jsonb_build_object('day', d::date, 'visitors', coalesce(c.v, 0), 'journal', coalesce(c.j, 0)) order by d) from generate_series(since, today, interval '1 day') d
        left join (select day, count(distinct visitor) v, count(*) filter (where page = 'journal') j from now_v group by day) c on c.day = d::date),
      -- One line per visitor per day, newest first.
      'latest', (select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]') from (
        select min(at) at, coalesce(min(source) filter (where source <> 'direct'), 'direct') source, min(device) device, min(place) place, host(min(ip)) ip, bool_or(page = 'journal') journal, bool_or(page = 'whatsapp') whatsapp
        from now_v group by day, visitor order by min(at) desc limit 100) x),
      'sources', (select coalesce(jsonb_object_agg(source, c), '{}') from (select source, count(*) c from one group by 1) x),
      'devices', (select coalesce(jsonb_object_agg(device, c), '{}') from (select device, count(*) c from one group by 1) x),
      'places', (select coalesce(jsonb_object_agg(place, c), '{}') from (select place, count(*) c from one group by 1) x)
    ));
end $$;
revoke all on function public.count_visit(uuid,text,text,text,text), public.visitor_stats(int) from public, anon, authenticated;
grant execute on function public.count_visit(uuid,text,text,text,text) to anon, authenticated;
grant execute on function public.visitor_stats(int) to authenticated;

-- Tells the journal whether to show the "Website visitors" button. Says only yes or no about the person asking.
create function public.is_site_owner() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.site_owners where user_id = auth.uid());
$$;
revoke all on function public.is_site_owner() from public, anon, authenticated;
grant execute on function public.is_site_owner() to authenticated;
