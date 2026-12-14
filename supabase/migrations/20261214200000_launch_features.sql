-- Launch features (14 Dec): reply writing, bills check, receipts, tech help as kinds of check,
-- and a receipts/warranty list. Only the details Lettie read are kept, never the photo.
alter table checks drop constraint if exists checks_kind_check;
alter table checks add constraint checks_kind_check check (
  kind in ('letter','scam_check','shop_check','reply_writing','bill_check','receipt','tech_help','question','other')
);

create table vault_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  shop text not null,
  item text not null,
  purchase_date date,
  amount text,
  warranty_until date,
  created_at timestamptz not null default now()
);
create index vault_items_user_idx on vault_items (user_id, created_at desc);
alter table vault_items enable row level security;
revoke all on vault_items from anon, authenticated;
