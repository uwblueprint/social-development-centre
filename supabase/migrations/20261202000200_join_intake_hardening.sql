-- Two fixes from edge-case testing. Both functions keep their signatures and grants; no table or row changes.

-- complete_join: same as 20261130000000_join.sql, except the "handled before" answer now also links a
-- payment that was saved without a person. PayPal's sale webhook reads the subscription, then writes the
-- payment; when the thank-you page completes the join in between, the payment is written with no person
-- and the webhook's own complete_join call lands here. A subscription that never got a person (cancelled
-- before it started, or the duplicate of two paid joins) links nothing, as before.
create or replace function public.complete_join(p_paypal_subscription_id text, p_next_billing_at timestamptz default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  sub public.subscriptions;
  j public.join_requests;
  v_person uuid;
  v_tier_name text;
begin
  select * into sub from public.subscriptions where paypal_subscription_id = p_paypal_subscription_id for update;
  if sub.id is null then
    return 'unknown';
  end if;
  if sub.status <> 'pending' then
    if sub.person_id is not null then
      update public.payments set person_id = sub.person_id where subscription_id = sub.id and person_id is null;
    end if;
    return 'done';
  end if;

  select * into j from public.join_requests where subscription_id = sub.id;
  if j.subscription_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('join ' || j.email, 0));
    insert into public.people (email, first_name, last_name) values (j.email, j.first_name, j.last_name)
    on conflict (email) do nothing;
    select id into v_person from public.people where email = j.email;

    if exists (
      select 1 from public.subscriptions s
      where s.person_id = v_person and s.id <> sub.id and s.status in ('pending', 'active', 'payment_problem', 'suspended', 'cancelling')
    ) then
      update public.subscriptions set status = 'cancelled', cancelled_at = now(), updated_at = now() where id = sub.id;
      return 'duplicate';
    end if;
  end if;

  update public.subscriptions
  set person_id = coalesce(v_person, person_id), status = 'active', next_billing_at = p_next_billing_at, updated_at = now()
  where id = sub.id;
  if v_person is null then
    return 'joined';
  end if;

  -- A payment can arrive before the subscription goes active; it was saved without a person.
  update public.payments set person_id = v_person where subscription_id = sub.id and person_id is null;

  select name into v_tier_name from public.tiers where id = sub.tier_id;
  insert into public.memberships (person_id, tier_id, tier_chosen_at) values (v_person, sub.tier_id, now())
  on conflict (person_id) do update set tier_id = excluded.tier_id, tier_chosen_at = excluded.tier_chosen_at;
  insert into public.member_events (person_id, kind, at, tier_id, tier_name)
  values (v_person, 'tier_chosen', now(), sub.tier_id, v_tier_name);
  perform public.apply_suppression(v_person);

  if j.signup_link_id is not null then
    insert into public.signup_link_events (link_id, kind, visit_id, person_id)
    values (j.signup_link_id, 'join', coalesce(j.visit_id, gen_random_uuid()), v_person)
    on conflict do nothing;
  end if;
  return 'joined';
end;
$$;

-- submit_intake: same as 20261120000000_referrals.sql, plus limits, because anyone can call it with anything.
--   Names: 100 characters each (the form stops at 60).
--   Email: 254 characters, and no separators, quotes or brackets (one address, as refer_friend asks),
--     with any domain the form accepted before.
--   Answers: 16,000 bytes as JSON text. The form's largest submission is under 7,500: nine ranked topics,
--     five ways, a location and a time (labels, under 2,500 even at 120 characters each), and three typed
--     answers capped at 120, 80 and 600 characters, counted at 6 bytes each (the most one can take escaped).
--   Ten new submissions an hour per address. A save of a submission already stored under that address (a
--     retry) isn't counted.
-- A call over a size limit raises 22023 like the other checks and stores nothing; the form can't send one.
-- A new submission over the hourly limit is not stored and doesn't raise: the form's only error message
-- tells people to check their connection and try again, which would never work.
create or replace function public.submit_intake(
  p_submission_id uuid,
  p_first_name text,
  p_last_name text,
  p_email text,
  p_form_source text,
  p_answers jsonb,
  p_referral_id uuid default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_first_name text := nullif(btrim(p_first_name), '');
  v_last_name text := nullif(btrim(p_last_name), '');
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_answers jsonb := coalesce(p_answers, '{}'::jsonb);
  v_referral_id uuid := (select r.id from public.referrals r where r.id = p_referral_id);
  v_topics jsonb;
  v_topic jsonb;
  v_rank numeric;
  v_ranks integer[] := array[]::integer[];
begin
  if p_submission_id is null then
    raise exception 'A submission id is required' using errcode = '22023';
  end if;
  if v_first_name is null or v_last_name is null then
    raise exception 'A first and last name are required' using errcode = '22023';
  end if;
  if char_length(v_first_name) > 100 or char_length(v_last_name) > 100 then
    raise exception 'A name can be at most 100 characters' using errcode = '22023';
  end if;
  if char_length(v_email) > 254 or v_email !~ '^[^\s@,;"<>()\[\]\\]+@[^\s@,;"<>()\[\]\\]+\.[^\s@,;"<>()\[\]\\]+$' then
    raise exception 'A valid email address is required' using errcode = '22023';
  end if;
  if p_form_source is null or p_form_source not in ('ride-for-refuage', 'sdc-members') then
    raise exception 'A valid form source is required' using errcode = '22023';
  end if;

  if jsonb_typeof(v_answers) is distinct from 'object' or octet_length(v_answers::text) > 16000 then
    raise exception 'Invalid answers' using errcode = '22023';
  end if;
  v_topics := v_answers -> 'topics';
  if jsonb_typeof(v_topics) is distinct from 'array' then
    raise exception 'Rank all nine topics, or skip the question' using errcode = '22023';
  end if;
  if jsonb_array_length(v_topics) not in (0, 9) then
    raise exception 'Rank all nine topics, or skip the question' using errcode = '22023';
  end if;
  for v_topic in select value from jsonb_array_elements(v_topics) loop
    if jsonb_typeof(v_topic) is distinct from 'object' then
      raise exception 'Invalid topic ranking' using errcode = '22023';
    end if;
    if (select count(*) from jsonb_object_keys(v_topic)) <> 2
      or jsonb_typeof(v_topic -> 'rank') is distinct from 'number'
      or jsonb_typeof(v_topic -> 'topic') is distinct from 'string' then
      raise exception 'Invalid topic ranking' using errcode = '22023';
    end if;
    v_rank := (v_topic ->> 'rank')::numeric;
    if v_rank < 1 or v_rank > 9 or v_rank <> trunc(v_rank) or v_rank::integer = any(v_ranks) then
      raise exception 'Ranks must be unique values from 1 to 9' using errcode = '22023';
    end if;
    if length(v_topic ->> 'topic') > 120 then
      raise exception 'Invalid topic label' using errcode = '22023';
    end if;
    v_ranks := array_append(v_ranks, v_rank::integer);
  end loop;

  perform pg_advisory_xact_lock(hashtextextended('intake ' || v_email, 0));
  if not exists (select 1 from public.intake_submissions s where s.submission_id = p_submission_id and s.email = v_email)
    and (select count(*) from public.intake_submissions s where s.email = v_email and s.created_at > now() - interval '1 hour') >= 10 then
    raise warning 'submit_intake: over ten new submissions in an hour for one address, % not saved', p_submission_id;
    return;
  end if;

  insert into public.intake_submissions (
    submission_id, first_name, last_name, email, answers, form_source, referral_id
  ) values (
    p_submission_id, v_first_name, v_last_name, v_email, v_answers, p_form_source, v_referral_id
  )
  on conflict (submission_id) do update
    set first_name = excluded.first_name,
        last_name = excluded.last_name,
        email = excluded.email,
        answers = excluded.answers,
        form_source = excluded.form_source,
        -- A retry without the link keeps the referral the first save recorded.
        referral_id = coalesce(excluded.referral_id, public.intake_submissions.referral_id),
        updated_at = now();
end;
$$;

revoke execute on function public.complete_join(text, timestamptz) from public, anon, authenticated;
grant execute on function public.complete_join(text, timestamptz) to service_role;
revoke all on function public.submit_intake(uuid, text, text, text, text, jsonb, uuid) from public;
grant execute on function public.submit_intake(uuid, text, text, text, text, jsonb, uuid) to anon, authenticated;
