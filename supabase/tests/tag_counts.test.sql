-- Tests for 20261202000300_tag_counts.sql: tag_people_counts and delete_tag. Each check raises if it fails.

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000b1', 'amara@example.org', 'Amara', 'A', null),
  ('10000000-0000-0000-0000-0000000000b2', 'bea@example.org', 'Bea', 'B', null),
  ('10000000-0000-0000-0000-0000000000b3', 'carl@example.org', 'Carl', 'C', null),
  ('10000000-0000-0000-0000-0000000000b4', 'dee@example.org', 'Dee', 'D', null),
  ('10000000-0000-0000-0000-0000000000b5', 'not-a-member@example.org', 'Nia', 'N', null);
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');
insert into public.memberships (person_id, join_emails) values
  ('10000000-0000-0000-0000-0000000000b1', false),
  ('10000000-0000-0000-0000-0000000000b2', false),
  ('10000000-0000-0000-0000-0000000000b3', false),
  ('10000000-0000-0000-0000-0000000000b4', false);

create schema t;
grant usage on schema t to public;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.raises(p_sql text, p_state text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlstate = p_state;
end;
$$;
create function t.refused(p_sql text) returns boolean language sql as $$ select t.raises(p_sql, '42501') $$;

-- Tags by name, kept after the tag is deleted so a leftover id can still be looked for.
create table t.tags (name text primary key, id uuid not null);
create function t.tag(p_name text) returns uuid language sql as $$
  with made as (insert into public.tags (name) values (p_name) returning id)
  insert into t.tags (name, id) select p_name, id from made returning id
$$;
create function t.id(p_name text) returns uuid language sql security definer as $$ select id from t.tags where name = p_name $$;
create function t.ids(p_names text[]) returns jsonb language sql as
  $$ select coalesce(jsonb_agg(t.id(n)), '[]'::jsonb) from unnest(p_names) n $$;
create function t.give(p_tag text, variadic p_people text[]) returns void language sql as $$
  insert into public.member_tags (person_id, tag_id)
  select ('10000000-0000-0000-0000-0000000000' || p)::uuid, t.id(p_tag) from unnest(p_people) p
$$;
create function t.email(p_name text, p_state text, p_rows text[], p_only text[], p_require text[], p_never text[],
                        p_starts_from text default null) returns void language sql as $$
  insert into public.automatic_emails (name, state, trigger, trigger_tag_id, conditions)
  values (p_name, p_state, case when p_starts_from is null then 'join_any' else 'tag_added' end, t.id(p_starts_from),
    jsonb_build_object('version', 2, 'rows', to_jsonb(p_rows), 'only', t.ids(p_only), 'require', t.ids(p_require),
      'never', t.ids(p_never), 'joined', jsonb_build_object('op', 'after', 'from', '2020-01-01')))
$$;
create function t.conditions(p_email text) returns jsonb language sql as
  $$ select conditions from public.automatic_emails where name = p_email $$;
-- A list as tag names, in order.
create function t.list(p_email text, p_kind text) returns text language sql as $$
  select coalesce(string_agg((select name from t.tags where id = x::uuid), ',' order by n), '')
  from jsonb_array_elements_text(t.conditions(p_email) -> p_kind) with ordinality as l(x, n)
$$;
create function t.exists(p_tag text) returns boolean language sql as
  $$ select exists (select 1 from public.tags where id = t.id(p_tag)) $$;
create function t.delete(p_tag text) returns text language sql as $$ select public.delete_tag(t.id(p_tag)) $$;
-- Who the email matches, as first names.
create function t.matches(p_email text) returns text language sql as $$
  select coalesce(string_agg(p.first_name, ',' order by p.first_name), '')
  from public.people p, public.automatic_emails e
  where e.name = p_email and public.automatic_email_matches(e.id, p.id)
$$;
grant execute on all functions in schema t to public;

-- Signed in as the admin from here on.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select set_config('request.jwt.claims',
  jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);

-- ---------- tag_people_counts ----------
select t.ok('no tags: no rows', (select count(*) = 0 from public.tag_people_counts()));
select t.tag('Volunteer'), t.tag('Board'), t.tag('Nobody'), t.tag('Only outsiders');
select t.give('Volunteer', 'b1', 'b2', 'b5'), t.give('Board', 'b1'), t.give('Only outsiders', 'b5');

select t.ok('counts members with the tag', (select people = 2 from public.tag_people_counts() where tag_id = t.id('Volunteer')));
select t.ok('one member', (select people = 1 from public.tag_people_counts() where tag_id = t.id('Board')));
select t.ok('a tag nobody has is left out', (select count(*) = 0 from public.tag_people_counts() where tag_id = t.id('Nobody')));
select t.ok('a tag only non-members have is left out',
  (select count(*) = 0 from public.tag_people_counts() where tag_id = t.id('Only outsiders')));
select t.ok('one row per tag', (select count(*) = 2 and count(distinct tag_id) = 2 from public.tag_people_counts()));

delete from public.memberships where person_id = '10000000-0000-0000-0000-0000000000b2';
select t.ok('someone who left is not counted', (select people = 1 from public.tag_people_counts() where tag_id = t.id('Volunteer')));
insert into public.memberships (person_id, join_emails) values ('10000000-0000-0000-0000-0000000000b2', false);
select t.ok('and is counted again once back', (select people = 2 from public.tag_people_counts() where tag_id = t.id('Volunteer')));

-- ---------- delete_tag: a condition the email still has blocks, draft or published ----------
select t.tag('Keep'), t.tag('Other');
select t.tag(k || ' ' || s) from unnest(array['only', 'require', 'never']) k, unnest(array['draft', 'published', 'trash']) s;

select t.email('active only ' || s, s, '{only}', array['only ' || s, 'Keep'], '{}', '{}'),
       t.email('active require ' || s, s, '{joined,require}', '{}', array['Keep', 'require ' || s], '{}'),
       t.email('active never ' || s, s, '{never}', '{}', '{}', array['never ' || s])
from unnest(array['draft', 'published', 'trash']) s;

select t.ok(k || ' in a ' || s || ' email''s condition: in_use', t.delete(k || ' ' || s) = 'in_use')
from unnest(array['only', 'require', 'never']) k, unnest(array['draft', 'published']) s;
select t.ok(k || ' ' || s || ': the tag is still there', t.exists(k || ' ' || s))
from unnest(array['only', 'require', 'never']) k, unnest(array['draft', 'published']) s;
select t.ok('and the lists are untouched', t.list('active only draft', 'only') = 'only draft,Keep'
  and t.list('active require published', 'require') = 'Keep,require published' and t.list('active never draft', 'never') = 'never draft');

-- ---------- an email in trash never blocks, and loses the tag ----------
select t.ok(k || ' in a trashed email: deleted', t.delete(k || ' trash') = 'deleted' and not t.exists(k || ' trash'))
from unnest(array['only', 'require', 'never']) k;
select t.ok('trashed email lost the tag and kept the rest', t.list('active only trash', 'only') = 'Keep'
  and t.list('active require trash', 'require') = 'Keep' and t.list('active never trash', 'never') = ''
  and t.conditions('active require trash') -> 'rows' = '["joined", "require"]'
  and t.conditions('active require trash') -> 'joined' = '{"op": "after", "from": "2020-01-01"}');

-- ---------- a draft's removed condition (its kind isn't in rows) doesn't block, and loses the tag ----------
select t.tag('left only'), t.tag('left require'), t.tag('left never');
select t.email('leftover only', 'draft', '{never}', '{Keep,left only,Other}', '{}', '{Other}'),
       t.email('leftover require', 'draft', '{only}', '{Keep}', '{left require}', '{}'),
       t.email('leftover never', 'draft', '{}', '{}', '{}', '{left never,Keep}');
select t.ok(k || ' left behind in a draft: deleted', t.delete('left ' || k) = 'deleted' and not t.exists('left ' || k))
from unnest(array['only', 'require', 'never']) k;
select t.ok('the leftover lists lost only that tag', t.list('leftover only', 'only') = 'Keep,Other'
  and t.list('leftover require', 'require') = '' and t.list('leftover never', 'never') = 'Keep');
select t.ok('and nothing else changed', t.list('leftover only', 'never') = 'Other' and t.list('leftover require', 'only') = 'Keep'
  and t.conditions('leftover only') -> 'rows' = '["never"]' and t.conditions('leftover never') -> 'rows' = '[]'
  and t.conditions('leftover only') -> 'joined' = '{"op": "after", "from": "2020-01-01"}'
  and t.conditions('leftover only') ->> 'version' = '2');
select t.ok('deleting it again is harmless', t.delete('left only') = 'deleted');

-- ---------- conditions saved before rows and require existed ----------
select t.tag('Old');
insert into public.automatic_emails (name, state, conditions) values ('old shape', 'draft',
  jsonb_build_object('version', 2, 'only', t.ids('{Old,Keep}'), 'never', t.ids('{Old}'), 'joined', '{"op": "any"}'::jsonb));
select t.ok('old shape: deleted', t.delete('Old') = 'deleted');
select t.ok('old shape: stripped', t.list('old shape', 'only') = 'Keep' and t.list('old shape', 'never') = ''
  and t.list('old shape', 'require') = '');

-- ---------- a published email's lists always count: the sender reads them whatever rows says ----------
select t.tag('Live');
select t.give('Live', 'b1'), t.give('Keep', 'b1', 'b2');
select t.email('published leftover', 'published', '{only}', '{Keep}', '{Live}', '{}');
select t.ok('the list decides who gets a published email', t.matches('published leftover') = 'Amara');
select t.ok('published, kind not in rows: in_use', t.delete('Live') = 'in_use' and t.exists('Live'));
select t.ok('nothing changed', t.list('published leftover', 'require') = 'Live' and t.matches('published leftover') = 'Amara'
  and (select count(*) = 1 from public.member_tags where tag_id = t.id('Live')));
update public.automatic_emails set state = 'draft' where name = 'published leftover';
select t.ok('unpublished, it no longer blocks', t.delete('Live') = 'deleted' and t.list('published leftover', 'require') = '');

-- ---------- the tag an email starts from ----------
select t.tag('Start draft'), t.tag('Start published'), t.tag('Start trash');
select t.email('starts draft', 'draft', '{}', '{}', '{}', '{}', 'Start draft'),
       t.email('starts published', 'published', '{}', '{}', '{}', '{}', 'Start published'),
       t.email('starts trash', 'trash', '{}', '{}', '{}', '{}', 'Start trash');
select t.ok('starts a draft: in_use', t.delete('Start draft') = 'in_use' and t.exists('Start draft'));
select t.ok('starts a published email: in_use', t.delete('Start published') = 'in_use' and t.exists('Start published'));
select t.ok('starts a trashed email: deleted', t.delete('Start trash') = 'deleted');
select t.ok('the trashed email has no tag to start from now',
  (select trigger_tag_id is null and trigger = 'tag_added' from public.automatic_emails where name = 'starts trash'));

-- ---------- one tag in two kinds at once ----------
select t.tag('Twice'), t.tag('Twice left');
select t.email('one removed, one not', 'draft', '{never}', '{Twice}', '{}', '{Twice}'),
       t.email('both removed', 'draft', '{joined}', '{Twice left,Keep}', '{Twice left}', '{Twice left}');
select t.ok('in a removed and a kept condition: in_use', t.delete('Twice') = 'in_use');
select t.ok('and neither list changed', t.list('one removed, one not', 'only') = 'Twice' and t.list('one removed, one not', 'never') = 'Twice');
select t.ok('in removed conditions only: deleted', t.delete('Twice left') = 'deleted');
select t.ok('and gone from every list', t.list('both removed', 'only') = 'Keep' and t.list('both removed', 'require') = ''
  and t.list('both removed', 'never') = '');

-- ---------- what's left still decides who gets the email ----------
select t.tag('Gone'), t.tag('Out');
select t.give('Gone', 'b4'), t.give('Keep', 'b4'), t.give('Out', 'b2');
select t.email('stripped', 'draft', '{only,never}', '{Keep}', '{Gone}', '{Out}'),
       t.email('never had it', 'draft', '{only,never}', '{Keep}', '{}', '{Out}');
select t.ok('before: the removed condition still narrowed it', t.matches('stripped') = 'Dee');
select t.ok('deleted', t.delete('Gone') = 'deleted');
select t.ok('same conditions as an email that never had the tag', t.conditions('stripped') = t.conditions('never had it'));
select t.ok('and the same people', t.matches('stripped') = 'Amara,Dee' and t.matches('stripped') = t.matches('never had it'));

-- ---------- the rest of delete_tag is as it was ----------
select t.ok('a tag no email uses: deleted', t.delete('Volunteer') = 'deleted' and not t.exists('Volunteer'));
select t.ok('nobody has it any more', (select count(*) = 0 from public.member_tags where tag_id = t.id('Volunteer')));
select t.ok('each removal is on the timeline', (select count(*) = 3 and bool_and(tag_id is null
    and by_person_id = '10000000-0000-0000-0000-0000000000a1')
  from public.tag_events where tag_name = 'Volunteer' and kind = 'removed'));
select t.ok('other tags keep their people', (select people = 1 from public.tag_people_counts() where tag_id = t.id('Board')));
select t.ok('a tag that doesn''t exist: deleted', public.delete_tag(gen_random_uuid()) = 'deleted');

-- ---------- every email is still valid, and no deleted tag is left in one ----------
select public.validate_conditions(conditions) from public.automatic_emails;
select t.ok('every email''s conditions still validate', true);
select t.ok('no deleted tag left in any email', (select count(*) = 0
  from public.automatic_emails e, t.tags g
  where not exists (select 1 from public.tags where id = g.id)
    and (e.trigger_tag_id = g.id or e.conditions -> 'only' ? g.id::text or e.conditions -> 'never' ? g.id::text
         or e.conditions -> 'require' ? g.id::text)));

-- ---------- who may call what ----------
set role authenticated;
select t.ok('admin: tag_people_counts', (select count(*) > 0 from public.tag_people_counts()));
select t.ok('admin: delete_tag', public.delete_tag(t.id('Nobody')) = 'deleted');
select set_config('request.jwt.claim.sub', '', false);
select t.ok('signed-in non-admin: tag_people_counts', t.refused($$select * from public.tag_people_counts()$$));
select t.ok('signed-in non-admin: delete_tag', t.refused($$select public.delete_tag(t.id('Board'))$$));
reset role;
set role anon;
select t.ok('anon: tag_people_counts', t.refused($$select * from public.tag_people_counts()$$));
select t.ok('anon: delete_tag', t.refused($$select public.delete_tag(t.id('Board'))$$));
reset role;
select t.ok('refused calls deleted nothing', t.exists('Board'));

select 'ALL TAG COUNTS TESTS PASSED';
