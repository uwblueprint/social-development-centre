-- Tests for 20261202000450_payment_update_links.sql. Each check raises if it fails.

insert into public.people (id, email, first_name, last_name) values
  ('10000000-0000-0000-0000-0000000000c1', 'one@example.org', 'One', 'Member'),
  ('10000000-0000-0000-0000-0000000000c2', 'two@example.org', 'Two', 'Member');
insert into public.subscriptions (person_id, paypal_subscription_id, paypal_plan_id, status) values
  ('10000000-0000-0000-0000-0000000000c1', 'I-ONE', 'P-1', 'payment_problem'),
  ('10000000-0000-0000-0000-0000000000c2', 'I-TWO', 'P-1', 'suspended');

create schema t;
grant usage on schema t to public;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
grant execute on all functions in schema t to public;

select t.ok('every subscription gets a token', (select count(*) = 2 from public.subscriptions where update_token is not null));
select t.ok('tokens differ', (select count(distinct update_token) = 2 from public.subscriptions));
select t.ok('a token finds its subscription', (select paypal_subscription_id = 'I-ONE' from public.subscriptions
  where update_token = (select update_token from public.subscriptions where paypal_subscription_id = 'I-ONE')));
do $$
begin
  update public.subscriptions set update_token = (select update_token from public.subscriptions where paypal_subscription_id = 'I-ONE')
  where paypal_subscription_id = 'I-TWO';
  raise exception 'FAIL duplicate token allowed';
exception when unique_violation then
  raise notice 'ok  a token can''t be shared';
end;
$$;

set role anon;
select t.ok('anon reads no tokens', (select count(*) = 0 from public.subscriptions));
reset role;

select 'ALL PAYMENT UPDATE LINK TESTS PASSED';
