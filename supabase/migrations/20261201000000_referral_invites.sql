-- Sending referral invites (docs/backend/referrals.md). refer_friend already records who asked for one
-- (invite_requested_at); this hands them to the sender once each, and gives the friend, who isn't in
-- people, an unsubscribe link of their own.

alter table public.referrals add column invite_token uuid not null default gen_random_uuid();
create unique index referrals_invite_token on public.referrals (invite_token);

-- Invites ready to send, each handed out once: it's marked sent here, and release_referral_invite puts
-- it back if the send fails. A friend who can no longer be emailed (they joined, unsubscribed, bounced
-- or were suppressed since) has the request withdrawn instead. Three days of retries, then it's dropped.
create function public.claim_referral_invites(p_limit integer default 20)
returns table (referral_id uuid, invite_token uuid, friend_email text, referrer_first_name text, referrer_name text)
language plpgsql security definer set search_path = ''
as $$
begin
  update public.referrals r
  set invite_requested_at = null
  where r.invite_requested_at is not null and r.invite_sent_at is null
    and (exists (
           select 1 from public.people p
           where p.email = r.referred_email
             and (p.unsubscribed_at is not null or p.bounced_at is not null
                  or exists (select 1 from public.memberships m where m.person_id = p.id)))
         or exists (select 1 from public.suppressed_emails s where s.email_hash = public.email_hash(r.referred_email)));

  return query
  with due as (
    select r.id from public.referrals r
    where r.invite_requested_at > now() - interval '3 days' and r.invite_sent_at is null
    order by r.invite_requested_at
    limit p_limit
    for update skip locked
  )
  update public.referrals r
  set invite_sent_at = now()
  from due, public.people p
  where r.id = due.id and p.id = r.referrer_id
  returning r.id, r.invite_token, r.referred_email, coalesce(p.first_name, ''),
    btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, ''));
end;
$$;

create function public.release_referral_invite(p_referral_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  update public.referrals set invite_sent_at = null where id = p_referral_id
$$;

revoke execute on function public.claim_referral_invites(integer), public.release_referral_invite(uuid)
from public, anon, authenticated;
grant execute on function public.claim_referral_invites(integer), public.release_referral_invite(uuid) to service_role;

-- The unsubscribe link also takes an invite's token. The friend's address goes on the suppression list
-- (so no member's referral emails it again, and they start unsubscribed if they ever join), and comes
-- off it if they change their mind. Someone who has joined since is unsubscribed as a person too.
create or replace function public.unsubscribe_by_token(p_token uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text;
  v_email text;
begin
  update public.people
  set unsubscribed_at = coalesce(unsubscribed_at, now()),
      unsubscribe_reason = coalesce(unsubscribe_reason, 'self')
  where unsubscribe_token = p_token
  returning coalesce(first_name, '') into v_name;
  if found then
    return v_name;
  end if;

  select referred_email into v_email from public.referrals where invite_token = p_token;
  if v_email is null then
    return null;
  end if;
  insert into public.suppressed_emails (email_hash, reason)
  values (public.email_hash(v_email), 'unsubscribed')
  on conflict (email_hash) do nothing;
  update public.people
  set unsubscribed_at = coalesce(unsubscribed_at, now()),
      unsubscribe_reason = coalesce(unsubscribe_reason, 'self')
  where email = v_email;
  return '';
end;
$$;

create or replace function public.resubscribe_by_token(p_token uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text;
  v_email text;
begin
  update public.people
  set unsubscribed_at = null, unsubscribe_reason = null
  where unsubscribe_token = p_token
  returning coalesce(first_name, '') into v_name;
  if found then
    return v_name;
  end if;

  select referred_email into v_email from public.referrals where invite_token = p_token;
  if v_email is null then
    return null;
  end if;
  delete from public.suppressed_emails
  where email_hash = public.email_hash(v_email) and reason = 'unsubscribed';
  update public.people
  set unsubscribed_at = null, unsubscribe_reason = null
  where email = v_email and unsubscribe_reason = 'self';
  return '';
end;
$$;
