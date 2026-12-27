-- Persistent anti-abuse controls for anonymous station submissions.
create table if not exists public.atr_station_submission_events (
  id bigint generated always as identity primary key,
  fingerprint text not null,
  station_key text not null,
  created_at timestamptz not null default now()
);
create index if not exists atr_submission_fingerprint_created_idx
  on public.atr_station_submission_events (fingerprint, created_at desc);
create index if not exists atr_submission_station_created_idx
  on public.atr_station_submission_events (station_key, created_at desc);
alter table public.atr_station_submission_events enable row level security;
revoke all on public.atr_station_submission_events from anon, authenticated;
grant all on public.atr_station_submission_events to service_role;

create or replace function public.atr_check_station_submission(
  p_fingerprint text,
  p_station_key text
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  recent_count integer;
begin
  if length(p_fingerprint) <> 64 or length(p_station_key) <> 64 then
    return 'invalid';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_fingerprint));
  if exists (
    select 1 from public.atr_station_submission_events
    where station_key = p_station_key
      and created_at > now() - interval '24 hours'
  ) then return 'duplicate'; end if;
  select count(*) into recent_count
  from public.atr_station_submission_events
  where fingerprint = p_fingerprint
    and created_at > now() - interval '1 hour';
  if recent_count >= 3 then return 'rate_limited'; end if;
  insert into public.atr_station_submission_events (fingerprint, station_key)
  values (p_fingerprint, p_station_key);
  return 'allowed';
end;
$$;
revoke all on function public.atr_check_station_submission(text, text) from public, anon, authenticated;
grant execute on function public.atr_check_station_submission(text, text) to service_role;


-- One-time consumption of ALTCHA challenge signatures to prevent replay.
create table if not exists public.atr_used_altcha_challenges (
  signature text primary key,
  expires_at timestamptz not null
);
alter table public.atr_used_altcha_challenges enable row level security;
revoke all on public.atr_used_altcha_challenges from anon, authenticated;
grant all on public.atr_used_altcha_challenges to service_role;

create or replace function public.atr_consume_altcha_challenge(p_signature text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_count integer;
begin
  if p_signature is null or p_signature !~ '^[0-9a-f]{64}$' then
    return false;
  end if;
  delete from public.atr_used_altcha_challenges where expires_at < now();
  insert into public.atr_used_altcha_challenges (signature, expires_at)
    values (p_signature, now() + interval '10 minutes')
    on conflict (signature) do nothing;
  get diagnostics inserted_count = row_count;
  return inserted_count = 1;
end;
$$;
revoke all on function public.atr_consume_altcha_challenge(text) from public, anon, authenticated;
grant execute on function public.atr_consume_altcha_challenge(text) to service_role;
