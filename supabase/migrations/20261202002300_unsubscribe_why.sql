-- "Mind telling us why you are unsubscribing?" on the unsubscribe page: the member's own answer, optional.
-- Values from src/features/unsubscribe/reasons.ts. Not unsubscribe_reason, which says how they unsubscribed.
alter table public.people
  add column unsubscribe_why text check (unsubscribe_why in ('too-many', 'not-relevant', 'done'));

-- Every path that clears unsubscribed_at (resubscribe_by_token, delete_people's tombstone) clears the answer.
create function public.clear_unsubscribe_why()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.unsubscribe_why := null;
  return new;
end;
$$;

create trigger unsubscribe_why_cleared before update on public.people
for each row when (new.unsubscribed_at is null and new.unsubscribe_why is not null)
execute function public.clear_unsubscribe_why();

-- Called by the page right after unsubscribe_by_token. Takes the same tokens (a person's, or a referral
-- invite's for a friend who has joined since). Saves only the member's own unsubscribe, and only the first
-- answer. False when nothing was saved, including for a token that is nobody's. The drop removes a leftover
-- of the unmerged email-links branch (on subscription_events) where a database still has it.
drop function if exists public.give_unsubscribe_reason(uuid, text);
create function public.give_unsubscribe_reason(p_token uuid, p_reason text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_person uuid;
begin
  if p_reason is null or p_reason not in ('too-many', 'not-relevant', 'done') then
    return false;
  end if;
  select id into v_person from public.people where unsubscribe_token = p_token;
  if v_person is null then
    select p.id into v_person
    from public.referrals r join public.people p on p.email = r.referred_email
    where r.invite_token = p_token;
  end if;
  if v_person is null then
    return false;
  end if;
  update public.people set unsubscribe_why = p_reason
  where id = v_person
    and unsubscribed_at is not null
    and unsubscribe_reason = 'self'
    and unsubscribe_why is null
    and deleted_at is null;
  return found;
end;
$$;

revoke execute on function public.clear_unsubscribe_why() from public, anon, authenticated;
revoke execute on function public.give_unsubscribe_reason(uuid, text) from public;
grant execute on function public.give_unsubscribe_reason(uuid, text) to anon, authenticated;
