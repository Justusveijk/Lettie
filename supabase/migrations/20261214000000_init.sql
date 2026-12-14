-- Lettie v1 schema. Create the Supabase project in an EU region (Frankfurt, eu-central-1).
-- Only the server (service role key) touches these tables. RLS is on with no policies,
-- so the public anon key can read or write nothing.

create extension if not exists pgcrypto;

create table families (
  id uuid primary key default gen_random_uuid(),
  start_code text not null unique,
  status text not null default 'pending' check (status in ('pending','active','past_due','cancelled')),
  provider text check (provider in ('mollie','stripe','mock')),
  provider_customer_id text,
  provider_subscription_id text,
  payer_email text,
  currency text not null default 'EUR' check (currency in ('EUR','USD')),
  created_at timestamptz not null default now()
);
create index families_customer_idx on families (provider_customer_id);
create index families_subscription_idx on families (provider_subscription_id);

create table users (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  lang text not null default 'nl' check (lang in ('nl','en')),
  consent_at timestamptz,
  free_used int not null default 0,
  family_id uuid references families(id) on delete set null,
  reminders_off boolean not null default false,
  last_inbound_at timestamptz,
  pending_message jsonb,
  created_at timestamptz not null default now()
);
create index users_family_idx on users (family_id);

-- Durable queue + idempotency for WhatsApp webhooks. Holds message metadata only
-- (ids, type, text for text messages). Purged after LETTIE_RETENTION_DAYS.
create table inbound_messages (
  id text primary key,
  phone text not null,
  payload jsonb not null,
  status text not null default 'queued' check (status in ('queued','done','failed')),
  error text,
  received_at timestamptz not null default now()
);
create index inbound_status_idx on inbound_messages (status, received_at);
create index inbound_phone_idx on inbound_messages (phone);

-- One row per answered question. Summary is short and BSN-masked; no images, no full letters.
create table checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  kind text not null check (kind in ('letter','scam_check','question','other')),
  verdict text check (verdict in ('scam_signs','be_careful','no_warning_signs')),
  summary text not null,
  deadline date,
  deadline_what text,
  created_at timestamptz not null default now()
);
create index checks_user_idx on checks (user_id);

create table reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  check_id uuid references checks(id) on delete set null,
  due_at timestamptz not null,
  what text not null,
  deadline date not null,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index reminders_due_idx on reminders (due_at) where sent_at is null;

alter table families enable row level security;
alter table users enable row level security;
alter table inbound_messages enable row level security;
alter table checks enable row level security;
alter table reminders enable row level security;

-- Daily numbers for the kill check (150 paying families, churn under 10%). Read from the SQL editor.
create view stats_daily with (security_invoker = true) as
select
  (select count(*) from users) as users_total,
  (select count(*) from users where consent_at is not null) as users_consented,
  (select count(*) from families where status = 'active') as families_active,
  (select count(*) from families where status = 'cancelled') as families_cancelled,
  (select count(*) from checks where created_at > now() - interval '1 day') as checks_24h,
  (select count(*) from checks where verdict = 'scam_signs' and created_at > now() - interval '7 days') as scams_flagged_7d;


-- Keep the view server-only too.
revoke all on stats_daily from anon, authenticated;
