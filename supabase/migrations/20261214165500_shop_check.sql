-- "Check this shop or offer": a new kind of check.
alter table checks drop constraint if exists checks_kind_check;
alter table checks add constraint checks_kind_check check (kind in ('letter','scam_check','shop_check','question','other'));
