-- Lettie in English, for people anywhere: the country decides which police and helplines Lettie names,
-- the time zone when a reminder goes out. Additive; old code ignores both. Empty = not asked (the Netherlands).
alter table users add column if not exists country text check (country ~ '^[A-Z]{2}$');
alter table users add column if not exists timezone text check (length(timezone) <= 60);
