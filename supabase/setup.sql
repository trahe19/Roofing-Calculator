-- Quick Quote storage. Run once in the Supabase SQL Editor. Safe to run again.
create table if not exists public.quick_quote_quotes (
  person text not null,
  id text not null,
  at bigint not null,
  gone boolean not null default false,
  data jsonb,
  primary key (person, id)
);
create table if not exists public.quick_quote_tries (
  ip text primary key,
  n int not null,
  until timestamptz not null
);

-- When two devices change the same quote, the latest edit wins.
create or replace function public.quick_quote_latest() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.at < old.at then return old; end if;
  return new;
end $$;
drop trigger if exists quick_quote_latest on public.quick_quote_quotes;
create trigger quick_quote_latest before update on public.quick_quote_quotes
  for each row execute function public.quick_quote_latest();

-- Counts password tries from one address over 15 minutes.
create or replace function public.quick_quote_try(who text) returns int
language sql set search_path = '' as $$
  insert into public.quick_quote_tries as t (ip, n, until)
  values (who, 1, now() + interval '15 minutes')
  on conflict (ip) do update set
    n = case when t.until < now() then 1 else t.n + 1 end,
    until = case when t.until < now() then excluded.until else t.until end
  returning n;
$$;

-- Closed to the public. Only the app's server key can read or write.
alter table public.quick_quote_quotes enable row level security;
alter table public.quick_quote_tries enable row level security;
revoke all on public.quick_quote_quotes, public.quick_quote_tries from public, anon, authenticated;
revoke all on function public.quick_quote_try(text) from public, anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update, delete on public.quick_quote_quotes, public.quick_quote_tries to service_role;
grant execute on function public.quick_quote_try(text) to service_role;
notify pgrst, 'reload schema';
