\set ON_ERROR_STOP 1
-- Automatic emails by tier: supabase/migrations/20261208000100_automatic_email_tiers.sql.
-- Every check raises on failure.
create schema t; create or replace function t.eq(label text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, want %', label, got, want; end if;
  raise notice 'ok  %', label;
end $$;
-- The error code a statement raises, or 'ok'.
create or replace function t.code(sql text) returns text language plpgsql as $$
begin
  execute sql;
  return 'ok';
exception when others then
  return sqlstate;
end $$;

-- Admin sign-in isn't under test here.
create or replace function public.is_admin() returns boolean language sql stable as $$ select true $$;

-- ---------- fixture ----------
insert into public.tiers (id, name, price_cad, position, archived_at) values
  ('10000000-0000-0000-0000-000000000001', 'Friend', 25, 1, null),
  ('10000000-0000-0000-0000-000000000002', 'Champion', 100, 2, null),
  ('10000000-0000-0000-0000-000000000003', 'Founder', 10, 3, now());

insert into public.people (id, email, first_name, unsubscribe_token) values
  ('00000000-0000-0000-0000-00000000000a', 'amara@example.org', 'Amara', gen_random_uuid()),
  ('00000000-0000-0000-0000-00000000000b', 'bea@example.org', 'Bea', gen_random_uuid()),
  ('00000000-0000-0000-0000-00000000000c', 'carl@example.org', 'Carl', gen_random_uuid()),
  ('00000000-0000-0000-0000-00000000000d', 'dev@example.org', 'Dev', gen_random_uuid()),
  ('00000000-0000-0000-0000-00000000000e', 'eve@example.org', 'Eve', gen_random_uuid()),
  ('00000000-0000-0000-0000-00000000000f', 'fay@example.org', 'Fay', gen_random_uuid());

-- Amara: Friend. Bea: Champion. Carl: no tier. Dev: Founder (archived). Eve: Friend, and pays for a gifted
-- membership. Fay: was on Friend, cancelled.
insert into public.memberships (person_id, tier_id) values
  ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-00000000000c', null),
  ('00000000-0000-0000-0000-00000000000d', '10000000-0000-0000-0000-000000000003'),
  ('00000000-0000-0000-0000-00000000000e', '10000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-00000000000f', '10000000-0000-0000-0000-000000000001');
insert into public.payments (person_id, kind, amount_cents, currency, paid_at, paypal_transaction_id) values
  ('00000000-0000-0000-0000-00000000000e', 'gift', 2500, 'CAD', now(), 'TXN-EVE');
select t.eq('Fay cancels', public.end_membership('00000000-0000-0000-0000-00000000000f', 'member'), true);

insert into public.tags (id, name) values ('20000000-0000-0000-0000-000000000001', 'Volunteer');
insert into public.member_tags (person_id, tag_id) values
  ('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-000000000001');

-- An email with these conditions merged over the default ones.
create or replace function t.email(p_conditions jsonb, p_trigger text default 'join_any') returns uuid language plpgsql as $$
declare
  id uuid := public.create_automatic_email();
begin
  perform public.save_automatic_email(id, jsonb_build_object('trigger', p_trigger, 'conditions',
    '{"version": 2, "rows": [], "only": [], "require": [], "never": [], "joined": {"op": "any"}}'::jsonb || p_conditions));
  return id;
end $$;
-- Who it matches, by first name.
create or replace function t.who(p_email uuid) returns text language sql as $$
  select coalesce(string_agg(p.first_name, ' ' order by p.first_name), '')
  from public.people p where public.automatic_email_matches(p_email, p.id)
$$;

-- ---------- no tier keys: as before ----------
select t.eq('no keys: every member', t.who(t.email('{}')), 'Amara Bea Carl Dev Eve');
select t.eq('empty lists: every member', t.who(t.email('{"tiers": [], "not_tiers": []}')), 'Amara Bea Carl Dev Eve');
insert into public.automatic_emails (id, name, conditions) values
  ('30000000-0000-0000-0000-000000000001', 'Old', '{"version": 2, "only": [], "never": [], "joined": {"op": "any"}}');
select t.eq('a stored email with the old shape still matches', t.who('30000000-0000-0000-0000-000000000001'), 'Amara Bea Carl Dev Eve');

-- ---------- tier ----------
select t.eq('on Friend', t.who(t.email('{"rows": ["tier"], "tiers": ["10000000-0000-0000-0000-000000000001"]}')), 'Amara Eve');
select t.eq('on Friend or Champion', t.who(t.email(
  '{"tiers": ["10000000-0000-0000-0000-000000000001", "10000000-0000-0000-0000-000000000002"]}')), 'Amara Bea Eve');
select t.eq('an archived tier still matches', t.who(t.email('{"tiers": ["10000000-0000-0000-0000-000000000003"]}')), 'Dev');
select t.eq('a tier nobody is on', t.who(t.email('{"tiers": ["10000000-0000-0000-0000-0000000000ff"]}')), '');

-- ---------- exclude tier ----------
select t.eq('not on Friend: no tier stays in', t.who(t.email(
  '{"rows": ["not_tier"], "not_tiers": ["10000000-0000-0000-0000-000000000001"]}')), 'Bea Carl Dev');
select t.eq('an archived tier is still left out', t.who(t.email('{"not_tiers": ["10000000-0000-0000-0000-000000000003"]}')),
  'Amara Bea Carl Eve');
select t.eq('in both lists: leaving out wins', t.who(t.email(
  '{"tiers": ["10000000-0000-0000-0000-000000000001"], "not_tiers": ["10000000-0000-0000-0000-000000000001"]}')), '');

-- ---------- gifted membership ----------
select t.eq('gifted only', t.who(t.email('{"tiers": ["gifted"]}')), 'Eve');
select t.eq('Champion or gifted', t.who(t.email('{"tiers": ["10000000-0000-0000-0000-000000000002", "gifted"]}')), 'Bea Eve');
select t.eq('not gifted: no tier stays in', t.who(t.email('{"not_tiers": ["gifted"]}')), 'Amara Bea Carl Dev');
select t.eq('Friend, not gifted', t.who(t.email(
  '{"tiers": ["10000000-0000-0000-0000-000000000001"], "not_tiers": ["gifted"]}')), 'Amara');
insert into public.payments (person_id, kind, amount_cents, currency, paid_at, paypal_transaction_id) values
  ('00000000-0000-0000-0000-00000000000a', 'payment', 2500, 'CAD', now(), 'TXN-AMARA');
select t.eq('a plain payment is not a gift', t.who(t.email('{"tiers": ["gifted"]}')), 'Eve');

-- ---------- with the other conditions ----------
select t.eq('tag and tier narrow each other', t.who(t.email(
  '{"only": ["20000000-0000-0000-0000-000000000001"], "tiers": ["10000000-0000-0000-0000-000000000001"]}')), 'Amara');
create temp table friend_email as select t.email('{"tiers": ["10000000-0000-0000-0000-000000000001"]}') as id;
select t.eq('the editor count uses it', (select count(*) from public.automatic_email_eligible((select id from friend_email))), 2::bigint);

-- ---------- a cancellation email uses the tier they cancelled ----------
select t.eq('cancelled from Friend', t.who(t.email('{"tiers": ["10000000-0000-0000-0000-000000000001"]}', 'cancelled')), 'Fay');
select t.eq('cancelled, not from Champion', t.who(t.email('{"tiers": ["10000000-0000-0000-0000-000000000002"]}', 'cancelled')), '');
select t.eq('cancelled, Friend left out', t.who(t.email('{"not_tiers": ["10000000-0000-0000-0000-000000000001"]}', 'cancelled')), '');

-- ---------- what a save accepts ----------
select t.eq('a bad tier id is refused', t.code($$select t.email('{"tiers": ["nope"]}')$$), '22023');
select t.eq('a bad excluded tier id is refused', t.code($$select t.email('{"not_tiers": ["nope"]}')$$), '22023');
select t.eq('tiers must be a list', t.code($$select t.email('{"tiers": "gifted"}')$$), '22023');
select t.eq('not_tiers must be a list', t.code($$select t.email('{"not_tiers": {}}')$$), '22023');
select t.eq('gifted is not a tag id', t.code($$select t.email('{"only": ["gifted"]}')$$), '22023');
select t.eq('ids and gifted are accepted', t.code(
  $$select t.email('{"tiers": ["10000000-0000-0000-0000-000000000001", "gifted"], "not_tiers": ["gifted"]}')$$), 'ok');

-- ---------- a split keeps the tiers ----------
create temp table split_copy as
  select public.split_automatic_email((select id from friend_email), '20000000-0000-0000-0000-000000000001') as id;
select t.eq('split copy keeps tiers', (select conditions -> 'tiers' from public.automatic_emails where id = (select id from split_copy)),
  '["10000000-0000-0000-0000-000000000001"]'::jsonb);

select 'ALL AUTOMATIC EMAIL TIER TESTS PASSED' as result;
