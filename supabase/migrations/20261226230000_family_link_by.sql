-- Who may make a sign-in link for a parent without email: only the person who set the account up,
-- as the invitation and the privacy page say. Empty: nobody. Additive; older code ignores it.
-- Apply BEFORE deploying the code that uses it.
alter table users add column if not exists family_link_by uuid references users(id) on delete set null;
create index if not exists users_family_link_by_idx on users (family_link_by) where family_link_by is not null;
