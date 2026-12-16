-- Packs of separate questions (16 Dec): people can buy a few questions instead of the family plan.
-- One row per paid payment, so a replayed or repeated payment webhook adds nothing. The questions
-- are shared by the family; how many were used is counted on rate_limits ("credits:used:<family>").

create table if not exists credit_purchases (
  payment_id text primary key,
  family_id uuid not null references families(id) on delete cascade,
  questions int not null check (questions > 0 and questions <= 100),
  amount_cents int not null check (amount_cents >= 0),
  created_at timestamptz not null default now()
);
create index if not exists credit_purchases_family_idx on credit_purchases (family_id);
alter table credit_purchases enable row level security;
revoke all on credit_purchases from anon, authenticated;
grant select, insert on credit_purchases to service_role;
