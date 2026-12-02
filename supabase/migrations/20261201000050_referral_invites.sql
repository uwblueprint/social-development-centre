-- Sending referral invites (docs/backend/referrals.md). refer_friend already records who asked for one
-- (invite_requested_at); this hands them to the sender, and gives the friend, who isn't in people, an
-- unsubscribe link of their own.

alter table public.referrals
  add column invite_token uuid not null default gen_random_uuid(),
  add column invite_claimed_at timestamptz;
create unique index referrals_invite_token on public.referrals (invite_token);

-- Withdraws requests that will never be sent, so a later referral of the same address can ask again:
-- the friend can no longer be emailed (they joined, unsubscribed, bounced or were suppressed since), or
-- the invite has waited three days. One being sent right now (claimed in the last 15 minutes) is left.
create function public.withdraw_referral_invites(p_email text default null)
returns void
language sql security definer set search_path = ''
as $$
  update public.referrals r
  set invite_requested_at = null, invite_claimed_at = null
  where r.invite_requested_at is not null and r.invite_sent_at is null
    and (p_email is null or r.referred_email = p_email)
    and (r.invite_claimed_at is null or r.invite_claimed_at < now() - interval '15 minutes')
    and (r.invite_requested_at <= now() - interval '3 days'
         or exists (
           select 1 from public.people p
           where p.email = r.referred_email
             and (p.unsubscribed_at is not null or p.bounced_at is not null
                  or exists (select 1 from public.memberships m where m.person_id = p.id)))
         or exists (select 1 from public.suppressed_emails s where s.email_hash = public.email_hash(r.referred_email)))
$$;

-- Invites to send now. Claiming one keeps other runs off it for 15 minutes; the sender then calls
-- mark_referral_invite_sent. One that failed, or whose run died, is handed out again after that, behind
-- any that haven't been tried. A referrer whose name could read as a link, or hides characters, is left
-- unnamed: the join form doesn't check names, and this email goes out under SDC's name.
create function public.claim_referral_invites(p_limit integer default 5)
returns table (referral_id uuid, invite_token uuid, friend_email text, referrer_first_name text, referrer_name text)
language plpgsql security definer set search_path = ''
as $$
begin
  -- One claim at a time: two withdrawing the same rows in different orders could deadlock.
  perform pg_advisory_xact_lock(hashtextextended('referral invites claim', 0));
  perform public.withdraw_referral_invites();

  return query
  with due as (
    select r.id from public.referrals r
    where r.invite_requested_at is not null and r.invite_sent_at is null
      and (r.invite_claimed_at is null or r.invite_claimed_at < now() - interval '15 minutes')
    order by r.invite_claimed_at nulls first, r.invite_requested_at
    limit p_limit
    for update skip locked
  )
  update public.referrals r
  set invite_claimed_at = now()
  from due, public.people p,
    lateral (select btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) as full_name) n,
    lateral (select char_length(n.full_name) <= 80
               and n.full_name !~ '[<>/\\:@[:cntrl:]\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]|\.\S' as safe) c
  where r.id = due.id and p.id = r.referrer_id
  returning r.id, r.invite_token, r.referred_email,
    case when c.safe then coalesce(p.first_name, '') else '' end,
    case when c.safe then n.full_name else '' end;
end;
$$;

-- The email has gone.
create function public.mark_referral_invite_sent(p_referral_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  update public.referrals set invite_sent_at = now()
  where id = p_referral_id and invite_requested_at is not null
$$;

revoke execute on function
  public.withdraw_referral_invites(text), public.claim_referral_invites(integer), public.mark_referral_invite_sent(uuid)
from public, anon, authenticated;
grant execute on function public.claim_referral_invites(integer), public.mark_referral_invite_sent(uuid) to service_role;

-- Same as before (20261123000100_referral_names) with one line added: a request that will never be
-- sent is withdrawn before checking whether this friend has been invited, so it can't swallow this one.
create or replace function public.refer_friend(p_token uuid, p_full_name text, p_email text, p_send_email boolean)
returns table (status text, friend_name text, referral_id uuid, referred_on timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  referrer record;
  v_name text := regexp_replace(btrim(coalesce(p_full_name, '')), '\s+', ' ', 'g');
  v_email text := lower(btrim(coalesce(p_email, '')));
  n record;
  existing public.referrals;
  created public.referrals;
  reachable boolean;
begin
  select * into referrer from public.referrer_by_token(p_token);
  if referrer.person_id is null then
    status := 'unknown_link';
    return next;
    return;
  end if;

  -- A name: no markup, addresses or URLs, and no control or invisible formatting characters (which can
  -- disguise text, e.g. right-to-left overrides). SDC's email to the friend doesn't use it anyway.
  if v_name = '' or char_length(v_name) > 80
     or v_name ~ '[<>/\\:@[:cntrl:]\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]' then
    status := 'invalid_name';
    return next;
    return;
  end if;
  -- One plain address: no separators or quotes, a domain of letters, digits, dots and hyphens.
  if char_length(v_email) > 254 or v_email !~ '^[^\s@,;"<>()\[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$' then
    status := 'invalid_email';
    return next;
    return;
  end if;
  if v_email = referrer.email then
    status := 'own_email';
    return next;
    return;
  end if;

  n := public.split_referred_name(v_name);
  friend_name := n.greeting;

  select * into existing from public.referrals r
  where r.referrer_id = referrer.person_id and r.referred_email = v_email;

  -- Referring the same address again: the same referral and link, and never an email.
  if existing.id is not null then
    status := 'message';
    referral_id := existing.id;
    referred_on := existing.created_at;
    return next;
    return;
  end if;

  -- Serialize one referrer's requests so two at once can't both pass the daily limit.
  perform pg_advisory_xact_lock(hashtextextended(referrer.person_id::text, 0));
  if (select count(*) from public.referrals r
      where r.referrer_id = referrer.person_id and r.created_at > now() - interval '1 day') >= 10 then
    status := 'limit';
    return next;
    return;
  end if;

  -- Emailable: never emailed by SDC as a referral before (by anyone), not already a member, not
  -- unsubscribed or bounced, not on the suppression list. Locked per address, so two members inviting
  -- the same friend at once can't both pass (the unique index is the backstop).
  if p_send_email then
    perform pg_advisory_xact_lock(hashtextextended('referral invite ' || v_email, 0));
    perform public.withdraw_referral_invites(v_email);
  end if;
  reachable := p_send_email
    and not exists (
      select 1 from public.referrals r
      where r.referred_email = v_email and r.invite_requested_at is not null)
    and not exists (
      select 1 from public.people p
      where p.email = v_email
        and (p.unsubscribed_at is not null or p.bounced_at is not null
             or exists (select 1 from public.memberships m where m.person_id = p.id)))
    and not exists (select 1 from public.suppressed_emails s where s.email_hash = public.email_hash(v_email));

  insert into public.referrals (referrer_id, referred_email, referred_first_name, referred_last_name, invite_requested_at)
  values (referrer.person_id, v_email, n.first_name, n.last_name, case when reachable then now() end)
  on conflict (referrer_id, referred_email) do nothing
  returning * into created;

  -- Lost a race with the same referral from another tab: answer as a repeat.
  if created.id is null then
    select * into existing from public.referrals r
    where r.referrer_id = referrer.person_id and r.referred_email = v_email;
    status := 'message';
    referral_id := existing.id;
    referred_on := existing.created_at;
    return next;
    return;
  end if;

  status := case when p_send_email then 'emailed' else 'message' end;
  referral_id := created.id;
  return next;
end;
$$;

-- The unsubscribe link also takes an invite's token. A friend who has joined since is unsubscribed or
-- resubscribed as the person they now are. Otherwise their address goes on the suppression list (so no
-- member's referral emails it again, and they start unsubscribed if they ever join) and comes off it if
-- they change their mind. An address deleted at its owner's request stays on it: resubscribing answers as
-- unknown.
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
  update public.people
  set unsubscribed_at = coalesce(unsubscribed_at, now()),
      unsubscribe_reason = coalesce(unsubscribe_reason, 'self')
  where email = v_email;
  if not found then
    insert into public.suppressed_emails (email_hash, reason)
    values (public.email_hash(v_email), 'unsubscribed')
    on conflict (email_hash) do nothing;
  end if;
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
  v_person boolean;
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
  update public.people set unsubscribed_at = null, unsubscribe_reason = null where email = v_email;
  v_person := found;
  if not v_person and exists (
    select 1 from public.suppressed_emails where email_hash = public.email_hash(v_email) and reason = 'deleted'
  ) then
    return null;
  end if;
  delete from public.suppressed_emails
  where email_hash = public.email_hash(v_email) and reason = 'unsubscribed';
  return '';
end;
$$;
