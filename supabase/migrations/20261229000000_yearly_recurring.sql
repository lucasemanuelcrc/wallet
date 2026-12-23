-- Charged once a year, in this month; null keeps it monthly.
alter table public.recurring add column yearly_month int check (yearly_month between 1 and 12);
