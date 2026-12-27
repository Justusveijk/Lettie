-- "Klopt dit antwoord niet?": what people report is kept here too, so a mail that gets lost loses nothing.
-- Gone with the person (WIS ALLES), and after 90 days (REPORT_DAYS in src/lib/store/types.ts).
create table if not exists answer_reports (
  id uuid primary key,
  user_id uuid not null references users(id) on delete cascade,
  check_id uuid not null,
  kind text not null,
  what text not null check (char_length(what) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists answer_reports_user_idx on answer_reports (user_id);
create index if not exists answer_reports_created_idx on answer_reports (created_at);
alter table answer_reports enable row level security;
revoke all on answer_reports from anon, authenticated;
grant select, insert, delete on answer_reports to service_role;
