-- Paying in the iPhone app: "apple" joins the ways a family can pay. Old code ignores it.
alter table families drop constraint if exists families_provider_check;
alter table families add constraint families_provider_check check (provider in ('mollie','stripe','apple','mock'));
