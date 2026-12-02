-- Trashing an email that is already in trash is done, not an error (a retried or doubled request).
-- An id that doesn't exist still raises 55000. Same signature, so create or replace keeps the grants.
create or replace function public.trash_automatic_email(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can trash automatic emails' using errcode = '42501';
  end if;
  update public.automatic_emails set state = 'trash', updated_at = now()
  where id = p_id and state <> 'trash';
  if not found then
    if exists (select 1 from public.automatic_emails where id = p_id and state = 'trash') then
      return;
    end if;
    raise exception 'No automatic email % outside trash', p_id using errcode = '55000';
  end if;

  insert into public.email_sends (occurrence_id, automatic_email_id, person_id, due_on, status, not_sent_reason)
  select s.occurrence_id, s.automatic_email_id, s.person_id, s.due_on, 'not_sent', 'trashed'
  from public.email_candidate_state s
  where s.automatic_email_id = p_id and s.occurrence_status = 'pending' and s.matched and s.emailable
  on conflict (occurrence_id, person_id) do update
    set status = 'not_sent', not_sent_reason = 'trashed', updated_at = now()
    where public.email_sends.status in ('pending', 'sending');

  update public.email_sends set status = 'not_sent', not_sent_reason = 'trashed', updated_at = now()
  where automatic_email_id = p_id and status in ('pending', 'sending');

  update public.email_occurrences set status = 'cancelled'
  where automatic_email_id = p_id and status in ('pending', 'paused');
end;
$$;
