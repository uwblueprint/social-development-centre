-- Images and attachments for automatic emails, in Supabase Storage.
--
--   email-images       public: images placed in a message. Mail apps load them by URL without signing
--                      in, so the URL is the only thing that has to stay secret-ish (a random path).
--   email-attachments  private: files attached to an email. The daily run downloads them with the
--                      secret key and attaches them to each send.
--
-- Admins upload straight to Storage (a signed upload URL, so the editor shows progress), then record
-- the attachment with add_automatic_email_attachment, which checks the file is really there and
-- applies the editor's limits again (src/features/email-editor/copy.ts: 10 MB a file, 20 MB and 10
-- files an email; 5 MB an image). Attachments belong to the email, like its subject and message, so
-- only drafts change them and every send of a published email gets the same files.
--
-- A duplicate shares its original's files (same paths). Removing an attachment returns its path only
-- when no other email uses it, and the app then deletes the file: Storage files must be deleted through
-- the Storage API, not with SQL.

-- ---------- buckets ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('email-images', 'email-images', true, 5242880,
   array['image/png', 'image/jpeg', 'image/gif', 'image/webp']),
  ('email-attachments', 'email-attachments', false, 10485760,
   array['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'text/plain', 'text/csv',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

-- Admins upload, read and delete; nobody else touches these buckets. Anyone can load a public image by
-- its URL, which doesn't go through these policies.
create policy "Admins upload email files" on storage.objects for insert to authenticated
  with check (bucket_id in ('email-images', 'email-attachments') and (select public.is_admin()));
create policy "Admins read email files" on storage.objects for select to authenticated
  using (bucket_id in ('email-images', 'email-attachments') and (select public.is_admin()));
create policy "Admins delete email files" on storage.objects for delete to authenticated
  using (bucket_id in ('email-images', 'email-attachments') and (select public.is_admin()));

-- ---------- attachments ----------

create table public.automatic_email_attachments (
  id uuid primary key default gen_random_uuid(),
  automatic_email_id uuid not null references public.automatic_emails (id) on delete cascade,
  -- The file's name in the email-attachments bucket: '<random uuid>/<file name>'.
  path text not null,
  -- The name members see, as uploaded.
  name text not null check (length(name) between 1 and 255),
  size bigint not null check (size > 0 and size <= 10485760),
  content_type text not null,
  created_by uuid references public.people (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (automatic_email_id, path)
);

create index automatic_email_attachments_path on public.automatic_email_attachments (path);

alter table public.automatic_email_attachments enable row level security;
create policy "Admins see attachments" on public.automatic_email_attachments for select to authenticated
  using ((select public.is_admin()));

-- Records a file already uploaded to email-attachments on this draft. Size and type come from Storage,
-- not the caller. Raises 22023 with the editor's words when a limit is reached.
create function public.add_automatic_email_attachment(p_email_id uuid, p_path text, p_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  file_size bigint;
  file_type text;
  new_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins can attach files' using errcode = '42501';
  end if;
  perform 1 from public.automatic_emails where id = p_email_id and state = 'draft' for update;
  if not found then
    raise exception 'Only drafts can be edited' using errcode = '55000';
  end if;

  select (o.metadata ->> 'size')::bigint, o.metadata ->> 'mimetype' into file_size, file_type
  from storage.objects o
  where o.bucket_id = 'email-attachments' and o.name = p_path;
  if not found then
    raise exception 'No uploaded file %', p_path using errcode = 'P0002';
  end if;

  if (select count(*) from public.automatic_email_attachments where automatic_email_id = p_email_id) >= 10 then
    raise exception 'You can attach up to 10 files.' using errcode = '22023';
  end if;
  if coalesce((select sum(size) from public.automatic_email_attachments where automatic_email_id = p_email_id), 0)
     + file_size > 20971520 then
    raise exception 'Attachments can add up to 20 MB.' using errcode = '22023';
  end if;

  insert into public.automatic_email_attachments (automatic_email_id, path, name, size, content_type, created_by)
  values (p_email_id, p_path, btrim(p_name), file_size, file_type, public.current_person_id())
  returning id into new_id;
  return new_id;
end;
$$;

-- Takes an attachment off a draft. Returns its path when no email uses the file any more, so the app
-- can delete it from Storage; null otherwise.
create function public.remove_automatic_email_attachment(p_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  removed text;
begin
  if not public.is_admin() then
    raise exception 'Only admins can remove attachments' using errcode = '42501';
  end if;
  delete from public.automatic_email_attachments a
  using public.automatic_emails e
  where a.id = p_id and e.id = a.automatic_email_id and e.state = 'draft'
  returning a.path into removed;
  if removed is null then
    raise exception 'Only drafts can be edited' using errcode = '55000';
  end if;
  if exists (select 1 from public.automatic_email_attachments where path = removed) then
    return null;
  end if;
  return removed;
end;
$$;

-- duplicate_automatic_email: as in 20261128000300_automatic_email_date_trigger.sql, and the copy
-- shares the original's attachments.
create or replace function public.duplicate_automatic_email(p_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins can duplicate automatic emails' using errcode = '42501';
  end if;
  insert into public.automatic_emails (
    name, description, trigger, trigger_tag_id, delay_amount, delay_unit, send_on, conditions, mode, send_to_unsubscribed,
    alert_enabled, alert_to, alert_when, subject, subject_doc, body, created_by
  )
  select left('Copy of ' || name, 200), description, trigger, trigger_tag_id, delay_amount, delay_unit, send_on, conditions,
         mode, send_to_unsubscribed, alert_enabled, alert_to, alert_when, subject, subject_doc, body, public.current_person_id()
  from public.automatic_emails where id = p_id
  returning id into new_id;
  if new_id is null then
    raise exception 'No automatic email %', p_id using errcode = 'P0002';
  end if;
  insert into public.automatic_email_attachments (automatic_email_id, path, name, size, content_type, created_by, created_at)
  select new_id, path, name, size, content_type, public.current_person_id(), created_at
  from public.automatic_email_attachments where automatic_email_id = p_id;
  return new_id;
end;
$$;

revoke execute on function
  public.add_automatic_email_attachment(uuid, text, text),
  public.remove_automatic_email_attachment(uuid)
from public, anon;
