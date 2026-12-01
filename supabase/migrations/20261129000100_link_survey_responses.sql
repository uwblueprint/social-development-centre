-- An intake response is linked to its person by email when the form is submitted. Someone added to
-- People afterwards kept an unlinked response, so it was missing from their panel and from tag filters.

create function public.link_survey_responses()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.survey_responses
  set person_id = new.id
  where person_id is null and source = 'intake_form' and btrim(email) = new.email;
  return new;
end;
$$;

create trigger link_survey_responses after insert or update of email on public.people
for each row execute function public.link_survey_responses();

revoke execute on function public.link_survey_responses() from public, anon, authenticated;

update public.survey_responses r
set person_id = p.id
from public.people p
where r.person_id is null and r.source = 'intake_form' and btrim(r.email) = p.email;
