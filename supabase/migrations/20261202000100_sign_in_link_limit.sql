-- A limit on sign-in emails (docs/auth.md). The sign-in form is public, and every link it sends comes out
-- of the Gmail quota member emails share.

-- One row per sign-in link sent from the sign-in form. Only the last hour is kept.
create table public.sign_in_link_requests (
  id bigint generated always as identity primary key,
  email text not null check (email = lower(btrim(email)) and length(email) <= 254),
  created_at timestamptz not null default now()
);
create index sign_in_link_requests_email on public.sign_in_link_requests (email, created_at desc);
alter table public.sign_in_link_requests enable row level security;

-- Counts a link about to be sent to this address. False once five have gone out in the last hour: the
-- caller then sends nothing. A link lasts an hour, so an address at its limit always has a working link
-- in its inbox.
create function public.sign_in_link_allowed(p_email text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
begin
  if v_email is null or v_email = '' or length(v_email) > 254 then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('sign-in link ' || v_email, 0));
  delete from public.sign_in_link_requests r where r.email = v_email and r.created_at <= now() - interval '1 hour';
  if (select count(*) from public.sign_in_link_requests r where r.email = v_email) >= 5 then
    return false;
  end if;
  insert into public.sign_in_link_requests (email) values (v_email);
  return true;
end;
$$;

revoke execute on function public.sign_in_link_allowed(text) from public, anon, authenticated;
grant execute on function public.sign_in_link_allowed(text) to service_role;
