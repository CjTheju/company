-- List of journal users for the owner's private page. Shows no trades, rules or notes, only how many trades are saved.
create function public.site_users() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.site_owners where user_id = auth.uid()) then
    raise exception 'Only the owner can see this' using errcode = '42501';
  end if;
  return (select jsonb_build_object('total', (select count(*) from auth.users), 'users', coalesce(jsonb_agg(to_jsonb(x) order by x.active desc nulls last), '[]')) from (
    select coalesce(nullif(trim(u.raw_user_meta_data->>'journal_name'), ''), u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', '') as name,
      u.email, u.created_at as joined, u.last_sign_in_at as login, greatest(u.last_sign_in_at, s.used) as active,
      host(s.ip) as ip, s.user_agent as agent, (select count(*) from public.trades t where t.user_id = u.id) as trades
    from auth.users u left join lateral (
      -- A login ends its row here when the person logs out, so then there is no IP address to show.
      select ip, user_agent, coalesce(refreshed_at at time zone 'utc', created_at) as used from auth.sessions where user_id = u.id order by 3 desc limit 1) s on true
    order by active desc nulls last limit 2000) x);
end $$;
revoke all on function public.site_users() from public, anon, authenticated;
grant execute on function public.site_users() to authenticated;
