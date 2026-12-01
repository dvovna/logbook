-- How a policy gives its annual leave: all of it at the start of the vacation
-- year (as before) or a twelfth at the start of each month of it.
alter table public.vacation_policies
  add column if not exists accrual text not null default 'yearly';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'vacation_policies_accrual_check'
  ) then
    alter table public.vacation_policies
      add constraint vacation_policies_accrual_check
      check (accrual in ('yearly', 'monthly'));
  end if;
end $$;
