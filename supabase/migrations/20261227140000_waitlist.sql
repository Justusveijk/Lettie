-- The waiting list for the launch (/wachtlijst and /en/waitlist): one mail when Lettie is there.
-- Delete the rows once that mail is sent; whatever is left goes after 180 days (WAITLIST_DAYS in src/lib/store/types.ts).
create table if not exists waitlist (
  email text primary key check (char_length(email) <= 200),
  name text check (char_length(name) <= 60),
  lang text not null check (lang in ('nl', 'en')),
  created_at timestamptz not null default now()
);
create index if not exists waitlist_created_idx on waitlist (created_at);
alter table waitlist enable row level security;
revoke all on waitlist from anon, authenticated;
grant select, insert, update, delete on waitlist to service_role;
