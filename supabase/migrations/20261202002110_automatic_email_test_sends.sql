-- A limit on "Send test to my inbox" in Automatic emails: ten an hour for each admin. Every test comes out of the
-- Gmail quota member emails share. Adds a table and a function and changes nothing else.

-- One row per test about to be sent. Only the last hour is kept.
create table public.automatic_email_test_sends (
  id bigint generated always as identity primary key,
  person_id uuid not null references public.people (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index automatic_email_test_sends_person on public.automatic_email_test_sends (person_id, created_at desc);
alter table public.automatic_email_test_sends enable row level security;
revoke all on table public.automatic_email_test_sends from public, anon, authenticated;

-- Counts a test the signed-in admin is about to send. False once ten have been sent in the last hour: the caller
-- then sends nothing. A test is counted even if its email then fails to send.
create function public.automatic_email_test_allowed()
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_person uuid := public.current_person_id();
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('automatic email test ' || v_person::text, 0));
  delete from public.automatic_email_test_sends t where t.person_id = v_person and t.created_at <= now() - interval '1 hour';
  if (select count(*) from public.automatic_email_test_sends t where t.person_id = v_person) >= 10 then
    return false;
  end if;
  insert into public.automatic_email_test_sends (person_id) values (v_person);
  return true;
end;
$$;

revoke execute on function public.automatic_email_test_allowed() from public, anon;
grant execute on function public.automatic_email_test_allowed() to authenticated;
