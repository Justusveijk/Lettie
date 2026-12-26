-- Payments: a failed payment now ends access after a grace period, a cancelled plan runs until the
-- end of what was paid for, and the plan can be paid per year. All additive; old code ignores it.
alter table families add column if not exists billing_interval text not null default 'month' check (billing_interval in ('month','year'));
alter table families add column if not exists past_due_since timestamptz;
alter table families add column if not exists paid_until timestamptz;
update families set past_due_since = now() where status = 'past_due' and past_due_since is null;

-- A refunded pack of questions is taken back.
grant delete on credit_purchases to service_role;

-- "u" or "je": what this person picked at the start. Empty = not asked yet, Lettie says "u".
alter table users add column if not exists address_form text check (address_form in ('u','je'));

-- People on top of the four in the plan (each paid for separately).
alter table families add column if not exists extra_seats int not null default 0 check (extra_seats between 0 and 20);
