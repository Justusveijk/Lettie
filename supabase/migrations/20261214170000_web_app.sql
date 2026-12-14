-- Lettie web app: email sign-in, history with answers, own reminders, family sharing.
-- Same rules as the init schema: server-only access, RLS on with no policies.

-- People who only use the web app have no WhatsApp number.
alter table users alter column phone drop not null;
alter table users add column email text unique;
alter table users add column name text;
alter table users add column share_with_family boolean not null default false;
alter table users add column managed_by_family boolean not null default false;
-- "Antwoorden bewaren" setting: off = web answers are wiped after a day (maintenance job).
alter table users add column keep_answers boolean not null default true;
-- Family may make a new sign-in link for a member they invited (that member can turn it off).
alter table users add column allow_family_link boolean not null default true;
alter table users add constraint users_phone_or_email check (phone is not null or email is not null or managed_by_family);

-- Web checks keep Lettie's answer (BSN/IBAN masked) so it can be re-read and asked about.
-- Photos and PDFs are still never stored.
alter table checks add column channel text not null default 'whatsapp' check (channel in ('whatsapp','web'));
alter table checks add column reply text;
alter table checks add column thread jsonb not null default '[]'::jsonb;
create index checks_user_created_idx on checks (user_id, created_at desc);

alter table reminders add column channel text not null default 'whatsapp' check (channel in ('whatsapp','web'));
alter table reminders add column done_at timestamptz;
drop index if exists reminders_due_idx;
create index reminders_due_idx on reminders (channel, due_at) where sent_at is null;
create index reminders_user_idx on reminders (user_id, deadline);

-- Signed-in browsers. id is sha256 of the cookie token; the token itself is never stored.
create table web_sessions (
  id text primary key,
  user_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index web_sessions_user_idx on web_sessions (user_id);

-- One-time sign-in secrets: emailed 6-digit codes, sign-in links and family invites. Hashes only.
create table login_tokens (
  id uuid primary key default gen_random_uuid(),
  secret_hash text not null unique,
  kind text not null check (kind in ('email_code','link','invite')),
  email text,
  user_id uuid references users(id) on delete cascade,
  family_id uuid references families(id) on delete cascade,
  name text,
  created_by uuid references users(id) on delete cascade,
  attempts int not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index login_tokens_email_idx on login_tokens (email, created_at desc) where kind = 'email_code';

alter table web_sessions enable row level security;
alter table login_tokens enable row level security;

-- Counts only, to see what Lettie is used for most (no names, numbers or content). Read from the SQL editor.
create view usage_weekly with (security_invoker = true) as
select
  date_trunc('week', created_at)::date as week,
  channel,
  kind,
  count(*) as checks,
  count(*) filter (where jsonb_array_length(thread) > 0) as with_follow_ups,
  count(*) filter (where deadline is not null) as with_deadline
from checks
group by 1, 2, 3;
revoke all on usage_weekly from anon, authenticated;
