-- Potluck's starter data for launch: six tags, six automatic emails (as drafts) and the email footer.
-- Why each one exists: docs/launch/starter-data.md. Gaps it works around: docs/backend/launch-seed.md.
--
-- Not a migration, so nothing runs it on its own. Run it once, by hand, in the Supabase SQL editor of the
-- project you mean (it runs as the database owner, so RLS and the admin-only functions don't apply), after
-- production's test data is cleared. The run order is in docs/launch/starter-data.md.
--
-- Safe to run again:
--   * a tag is only added when no tag has that name (any case), and an existing tag keeps its colour;
--   * an email is only added when no draft or published email has that name;
--   * the footer is set to the launch wording every time (re-running undoes any later edit in Settings).
--
-- The emails go in as drafts, so nothing sends until someone reads each one and presses Publish. Publishing runs
-- the app's own checks (name, subject, message, personalized text the trigger can fill).

begin;

-- ---------- helpers (this session only) ----------

-- One line of text as editor nodes, with [First name] as a personalized-text chip.
create or replace function pg_temp.line(p text)
returns jsonb
language sql immutable
as $$
  select coalesce(jsonb_agg(
           case when part = '[First name]'
                then jsonb_build_object('type', 'personalizedText', 'attrs', jsonb_build_object('id', 'first_name'))
                else jsonb_build_object('type', 'text', 'text', part) end
           order by n), '[]'::jsonb)
  from regexp_split_to_table(regexp_replace(p, '(\[First name\])', E'\x01\\1\x01', 'g'), E'\x01')
       with ordinality as t(part, n)
  where part <> ''
$$;

-- Text as an editor document: a blank line starts a new paragraph (the sender spaces paragraphs apart), and a
-- single line break inside a paragraph is a hard break, as Shift+Enter makes in the editor ("Warm regards," and
-- the name under it).
create or replace function pg_temp.doc(p text)
returns jsonb
language sql immutable
as $$
  select jsonb_build_object('type', 'doc', 'content', jsonb_agg(
           jsonb_build_object('type', 'paragraph', 'content', (
             select jsonb_agg(node order by n, k)
             from regexp_split_to_table(para, E'\n') with ordinality as l(line, n),
                  lateral (
                    select 0 as k, jsonb_build_object('type', 'hardBreak') as node where n > 1
                    union all
                    select k, node from jsonb_array_elements(pg_temp.line(line)) with ordinality as x(node, k)
                  ) nodes
           ))
           order by m))
  from regexp_split_to_table(btrim(p, E'\n'), E'\n\n') with ordinality as t(para, m)
$$;

create or replace function pg_temp.tag(p_name text)
returns uuid
language sql stable
as $$
  select id from public.tags where lower(btrim(name)) = lower(btrim(p_name))
$$;

-- Adds one automatic email as a draft, unless a draft or published email already has this name.
create or replace function pg_temp.add_email(
  p_name text, p_description text, p_trigger text, p_trigger_tag text,
  p_delay_amount int, p_delay_unit text, p_never text[], p_mode text,
  p_subject text, p_body text
)
returns void
language plpgsql
as $$
declare
  v_never jsonb;
begin
  if exists (select 1 from public.automatic_emails where name = p_name and state <> 'trash') then
    return;
  end if;
  select coalesce(jsonb_agg(pg_temp.tag(t)), '[]'::jsonb) into v_never from unnest(p_never) t;
  if jsonb_path_exists(v_never, '$[*] ? (@ == null)') then
    raise exception 'A tag for "%" is missing', p_name;
  end if;
  insert into public.automatic_emails (
    name, description, state, trigger, trigger_tag_id, delay_amount, delay_unit,
    conditions, mode, subject, subject_doc, body
  ) values (
    p_name, p_description, 'draft', p_trigger, pg_temp.tag(p_trigger_tag), p_delay_amount, p_delay_unit,
    jsonb_build_object(
      'version', 2,
      'rows', case when jsonb_array_length(v_never) > 0 then '["never"]'::jsonb else '[]'::jsonb end,
      'only', '[]'::jsonb, 'require', '[]'::jsonb, 'never', v_never,
      'joined', jsonb_build_object('op', 'any')
    ),
    p_mode,
    p_subject,
    pg_temp.doc(p_subject),
    pg_temp.doc(p_body)
  );
end;
$$;

-- ---------- tags ----------

insert into public.tags (name, color)
select v.name, v.color
from (values
  ('Do not contact', 'stone'),
  ('Leadership donor', 'amber'),
  ('Paid cash', 'teal'),
  ('Ride for Refuge', 'orange'),
  ('Board', 'sky'),
  ('Volunteer', 'emerald')
) as v(name, color)
where pg_temp.tag(v.name) is null;

-- ---------- automatic emails ----------

select pg_temp.add_email(
  'Thank you for joining',
  'Thanks each new person the day after they join.',
  'join_any', null, 1, 'days',
  array['Do not contact', 'Leadership donor'], 'auto',
  'Thank you for joining SDC, [First name]',
  $body$Hi [First name],

Thank you for joining the Social Development Centre. It means a lot to have you with us.

SDC brings people across Waterloo Region together to make it a fairer place to live, from tenant workshops to speaking up at council. Your membership helps us keep doing that work, funded by the community it serves.

Over the next few months I'll write now and then to share what's happening and how you can take part. If you have a question in the meantime, you can reach me at suhanya@waterlooregion.org.

Warm regards,
Suhanya Ketheeswaran$body$
);

select pg_temp.add_email(
  'Thank you, leadership donor',
  'A personal thank-you when someone is tagged Leadership donor. Waits for you.',
  'tag_added', 'Leadership donor', 0, 'days',
  array['Do not contact'], 'review',
  'Thank you for your generous gift, [First name]',
  $body$Hi [First name],

Thank you for your generous gift to the Social Development Centre. A gift like yours makes a real difference to a small organization like ours, and I wanted to thank you myself.

Your support helps SDC rely less on any one grant and more on the people who believe in this work. It goes straight into helping neighbours across Waterloo Region come together and be heard.

I'd love to hear what drew you to SDC. If you're open to a coffee or a call, please write to me at suhanya@waterlooregion.org.

Warm regards,
Suhanya Ketheeswaran$body$
);

select pg_temp.add_email(
  'One-month check-in',
  'Checks in a month after someone joins.',
  'join_any', null, 1, 'months',
  array['Do not contact'], 'auto',
  'How is your first month going, [First name]?',
  $body$Hi [First name],

It's been a month since you joined SDC, and I wanted to check in.

I'd love to know what brought you to SDC and what you care about most in our community. Your answer helps us plan events and conversations that matter to the people we serve.

You can write to me any time at suhanya@waterlooregion.org.

Warm regards,
Suhanya Ketheeswaran$body$
);

select pg_temp.add_email(
  'Three-month check-in',
  'Asks how things are going three months after someone joins.',
  'join_any', null, 3, 'months',
  array['Do not contact'], 'auto',
  'Three months with SDC',
  $body$Hi [First name],

You've been part of SDC for three months now. Thank you for sticking with us.

By now you've heard from us a few times, and I'd like to know how it's going. Are our emails useful to you? Would you like to hear from us more, less, or about different things?

Just write to me at suhanya@waterlooregion.org. I read every message.

Warm regards,
Suhanya Ketheeswaran$body$
);

select pg_temp.add_email(
  'Six-month check-in',
  'Thanks people halfway through their first year.',
  'join_any', null, 6, 'months',
  array['Do not contact'], 'auto',
  'Six months together, [First name]',
  $body$Hi [First name],

It's been six months since you joined SDC, and I wanted to say thank you.

A community organization is only as strong as the people in it. Your membership helps SDC stay independent and keep showing up for neighbours across Waterloo Region.

If you know someone who'd like to be part of this too, you can invite them with the Invite a friend link at the bottom of this email.

Warm regards,
Suhanya Ketheeswaran$body$
);

select pg_temp.add_email(
  'Renewal reminder',
  'Tells people who pay online, a month ahead, that their membership renews.',
  'join_any', null, 11, 'months',
  array['Do not contact', 'Paid cash', 'Ride for Refuge'], 'auto',
  'Your SDC membership renews next month',
  $body$Hi [First name],

Your first year as an SDC member ends next month. Your membership renews automatically through PayPal at the price you signed up at, so you don't need to do anything to stay a member.

Thank you for a year of support. It has helped SDC keep bringing people together across Waterloo Region, and we're glad to have you for another year.

If you'd rather not renew, you can cancel at any time with the Cancel membership link at the bottom of this email.

Warm regards,
Suhanya Ketheeswaran$body$
);

-- ---------- email footer ----------

-- The three fixed links say "Unsubscribe from emails", "Cancel membership" and the refer link's own words. Only
-- the refer link's words can be chosen (src/features/email-footer/doc.ts), so it says "Invite a friend".
insert into public.email_footer (id, doc)
values (true, jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
  jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
    jsonb_build_object('type', 'text', 'text', 'You are receiving this email because you are an SDC member.')
  )),
  jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
    jsonb_build_object('type', 'footerLink', 'attrs', jsonb_build_object('kind', 'unsubscribe')),
    jsonb_build_object('type', 'text', 'text', ' · '),
    jsonb_build_object('type', 'footerLink', 'attrs', jsonb_build_object('kind', 'cancel')),
    jsonb_build_object('type', 'text', 'text', ' · '),
    jsonb_build_object('type', 'footerLink', 'attrs', jsonb_build_object('kind', 'refer', 'label', 'Invite a friend'))
  ))
)))
on conflict (id) do update set doc = excluded.doc, updated_by = null, updated_at = now();

-- ---------- check ----------

do $$
begin
  if (select count(*) from public.tags where lower(name) in
        ('do not contact', 'leadership donor', 'paid cash', 'ride for refuge', 'board', 'volunteer')) <> 6 then
    raise exception 'Expected the six starter tags';
  end if;
  if (select count(*) from public.automatic_emails where state <> 'trash' and name in (
        'Thank you for joining', 'Thank you, leadership donor', 'One-month check-in',
        'Three-month check-in', 'Six-month check-in', 'Renewal reminder')) <> 6 then
    raise exception 'Expected the six starter emails';
  end if;
end;
$$;

drop function pg_temp.add_email(text, text, text, text, int, text, text[], text, text, text);
drop function pg_temp.doc(text);
drop function pg_temp.line(text);
drop function pg_temp.tag(text);

commit;
