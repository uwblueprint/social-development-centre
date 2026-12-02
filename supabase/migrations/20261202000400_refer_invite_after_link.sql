-- Copy link, then Send invite for the same friend: the invite is now requested (docs/backend/referrals.md).
-- refer_friend treated the referral Copy link made as a repeat and never asked for the email.

-- When the member asked SDC to email this friend, whether or not the email could go. Kept apart from
-- invite_requested_at (empty when the friend can't be emailed, and cleared when a request is withdrawn)
-- so a second ask always gets the same answer. Referrals made before this don't record whether the member
-- copied or sent, so all of them count as asked: otherwise one more Send would show which friends couldn't
-- be emailed.
alter table public.referrals add column invite_asked_at timestamptz;
update public.referrals set invite_asked_at = coalesce(invite_requested_at, created_at);

-- Same as before (20261201000050_referral_invites) except: an existing referral never asked to email
-- its friend is asked now, and a new one records that it was asked.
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

  -- Referring the same address again: the same referral and link. An email only the first time this
  -- member asks for one (they copied the link first), under the rules a new referral gets below. Asked
  -- before, whether or not it could go: 'message', so asking twice never shows who can't be emailed.
  if existing.id is not null then
    if p_send_email and existing.invite_asked_at is null
       and existing.invite_requested_at is null and existing.invite_sent_at is null then
      perform pg_advisory_xact_lock(hashtextextended('referral invite ' || v_email, 0));
      perform public.withdraw_referral_invites(v_email);
      reachable := not exists (
          select 1 from public.referrals r
          where r.referred_email = v_email and r.invite_requested_at is not null)
        and not exists (
          select 1 from public.people p
          where p.email = v_email
            and (p.unsubscribed_at is not null or p.bounced_at is not null
                 or exists (select 1 from public.memberships m where m.person_id = p.id)))
        and not exists (select 1 from public.suppressed_emails s where s.email_hash = public.email_hash(v_email));
      -- Two tabs asking at once: the second finds it asked and answers as a repeat.
      update public.referrals r
      set invite_asked_at = now(), invite_requested_at = case when reachable then now() end
      where r.id = existing.id and r.invite_asked_at is null
        and r.invite_requested_at is null and r.invite_sent_at is null;
      if found then
        status := 'emailed';
        referral_id := existing.id;
        return next;
        return;
      end if;
    end if;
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

  insert into public.referrals (referrer_id, referred_email, referred_first_name, referred_last_name, invite_requested_at, invite_asked_at)
  values (referrer.person_id, v_email, n.first_name, n.last_name, case when reachable then now() end, case when p_send_email then now() end)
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
