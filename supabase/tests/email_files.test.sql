\set ON_ERROR_STOP 1
-- Email images and attachments: supabase/migrations/20261201000000_email_files.sql.
-- Every check raises on failure.
create schema t; create or replace function t.eq(label text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, want %', label, got, want; end if;
  raise notice 'ok  %', label;
end $$;

-- Admin sign-in isn't under test here.
create or replace function public.is_admin() returns boolean language sql stable as $$ select true $$;

-- Files as Storage records them after an upload.
insert into storage.objects (bucket_id, name, metadata) values
  ('email-attachments', 'aaaa/intro.pdf', '{"size": 1048576, "mimetype": "application/pdf"}'),
  ('email-attachments', 'bbbb/big.pdf', '{"size": 10485760, "mimetype": "application/pdf"}'),
  ('email-attachments', 'cccc/big.pdf', '{"size": 10485760, "mimetype": "application/pdf"}');

select t.eq('buckets', (select string_agg(id || ':' || public, ',' order by id) from storage.buckets), 'email-attachments:false,email-images:true');

create temp table ids as select public.create_automatic_email() as id;
\set email '(select id from ids)'

-- ---------- attaching ----------
create temp table a1 as select public.add_automatic_email_attachment(:email, 'aaaa/intro.pdf', ' Intro to SDC.pdf ') as id;
select t.eq('name trimmed', (select name from public.automatic_email_attachments where id = (select id from a1)), 'Intro to SDC.pdf');
select t.eq('size from Storage', (select size from public.automatic_email_attachments where id = (select id from a1)), 1048576::bigint);
select t.eq('type from Storage', (select content_type from public.automatic_email_attachments where id = (select id from a1)), 'application/pdf');

do $$ begin
  perform public.add_automatic_email_attachment((select id from ids), 'nope/x.pdf', 'x.pdf');
  raise exception 'FAIL missing file: not refused';
exception when no_data_found then raise notice 'ok  missing file refused';
end $$;

select public.add_automatic_email_attachment(:email, 'bbbb/big.pdf', 'big1.pdf');
do $$ begin
  perform public.add_automatic_email_attachment((select id from ids), 'cccc/big.pdf', 'big2.pdf');
  raise exception 'FAIL over 20 MB: not refused';
exception when invalid_parameter_value then raise notice 'ok  over 20 MB refused';
end $$;

-- ---------- duplicates share files ----------
create temp table dup as select public.duplicate_automatic_email(:email) as id;
select t.eq('duplicate keeps attachments', (select count(*) from public.automatic_email_attachments where automatic_email_id = (select id from dup)), 2::bigint);
select t.eq('shared file stays', public.remove_automatic_email_attachment((select id from a1)), null::text);
select t.eq('last use frees the file', public.remove_automatic_email_attachment(
  (select id from public.automatic_email_attachments where automatic_email_id = (select id from dup) and path = 'aaaa/intro.pdf')), 'aaaa/intro.pdf');

-- ---------- published emails are read-only ----------
select public.save_automatic_email(:email, jsonb_build_object('name', 'Intro', 'subject', 'Welcome',
  'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Hi"}]}]}'::jsonb));
select t.eq('publishes', public.publish_automatic_email(:email), '{}'::text[]);
do $$ begin
  perform public.add_automatic_email_attachment((select id from ids), 'aaaa/intro.pdf', 'late.pdf');
  raise exception 'FAIL published add: not refused';
exception when object_not_in_prerequisite_state then raise notice 'ok  published add refused';
end $$;
do $$ begin
  perform public.remove_automatic_email_attachment((select id from public.automatic_email_attachments where automatic_email_id = (select id from ids) limit 1));
  raise exception 'FAIL published remove: not refused';
exception when object_not_in_prerequisite_state then raise notice 'ok  published remove refused';
end $$;

select 'ALL EMAIL FILES TESTS PASSED';
