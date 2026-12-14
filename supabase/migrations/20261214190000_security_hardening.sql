-- Security hardening before launch (14 Dec 2026).
-- 1. Belt and braces: the browser-facing roles (anon, authenticated) get no table rights at all.
--    RLS with no policies already blocks them; this also blocks them if RLS is ever switched off.
-- 2. rate_limits: atomic counters for abuse limits (AI spend, sign-in codes, free checks).
--    Keys are HMAC hashes, never raw phone numbers, emails or IP addresses.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;

create table if not exists rate_limits (
  key text primary key,
  hits int not null default 0,
  window_start timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists rate_limits_expires_idx on rate_limits (expires_at);
alter table rate_limits enable row level security;
revoke all on rate_limits from anon, authenticated;
grant select, insert, update, delete on rate_limits to service_role;

-- Counts one hit for p_key in a window that starts at the first hit. Over the limit nothing is
-- counted. Row lock makes parallel requests queue up, so a burst can't slip past the limit.
create or replace function lettie_hit_limit(p_key text, p_window_seconds int, p_limit int)
returns table (allowed boolean, hits int)
language plpgsql
security invoker
set search_path = public
as $$
declare
  r rate_limits%rowtype;
begin
  insert into rate_limits (key, hits, window_start, expires_at)
  values (p_key, 0, now(), now() + make_interval(secs => p_window_seconds))
  on conflict (key) do nothing;

  select * into r from rate_limits where key = p_key for update;
  if r.expires_at <= now() then
    r.hits := 0;
    r.window_start := now();
    r.expires_at := now() + make_interval(secs => p_window_seconds);
  end if;

  if r.hits >= p_limit then
    update rate_limits set hits = r.hits, window_start = r.window_start, expires_at = r.expires_at where key = p_key;
    return query select false, r.hits;
    return;
  end if;

  update rate_limits set hits = r.hits + 1, window_start = r.window_start, expires_at = r.expires_at where key = p_key;
  return query select true, r.hits + 1;
end;
$$;

create or replace function lettie_refund_limit(p_key text)
returns void
language sql
security invoker
set search_path = public
as $$
  update rate_limits set hits = greatest(hits - 1, 0) where key = p_key and expires_at > now();
$$;

revoke all on function lettie_hit_limit(text, int, int) from public, anon, authenticated;
revoke all on function lettie_refund_limit(text) from public, anon, authenticated;
grant execute on function lettie_hit_limit(text, int, int) to service_role;
grant execute on function lettie_refund_limit(text) to service_role;

-- Handled WhatsApp messages: drop words, captions and profile names that are already there.
update inbound_messages
set payload = payload - 'text' - 'caption' - 'profileName'
where status <> 'queued';
