-- Settings for all of SDC, edited in Settings. One row. For now only the reply-to address: where replies to every
-- email the platform sends go. No row, or no address, means the default (REPLY_TO in
-- src/features/automatic-emails/footer.ts). Senders read it with the secret key; admins through the functions.
-- Adds a table and two functions and changes nothing else, so it is safe to apply before the code that reads it.

create table public.app_settings (
  id boolean primary key default true check (id),
  reply_to text check (reply_to ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  updated_by uuid references public.people (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;
revoke all on table public.app_settings from public, anon, authenticated, service_role;
grant select on table public.app_settings to service_role;

create function public.get_reply_to()
returns text
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return (select s.reply_to from public.app_settings s where s.id);
end;
$$;

-- Saved trimmed and lowercased. The same rule as every other address the platform stores (usable_email).
create function public.set_reply_to(p_email text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if v_email is null or not public.usable_email(v_email) then
    raise exception 'Not an email address' using errcode = '22023';
  end if;
  insert into public.app_settings (id, reply_to, updated_by)
  values (true, v_email, public.current_person_id())
  on conflict (id) do update
    set reply_to = excluded.reply_to, updated_by = excluded.updated_by, updated_at = now();
end;
$$;

revoke execute on function public.get_reply_to() from public, anon;
revoke execute on function public.set_reply_to(text) from public, anon;
grant execute on function public.get_reply_to() to authenticated;
grant execute on function public.set_reply_to(text) to authenticated;
