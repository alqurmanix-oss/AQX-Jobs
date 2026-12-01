-- AQX Jobs: enforce application ownership at the database boundary.
-- Apply after the initial jobs schema and RLS policies exist.

drop policy if exists "candidate applies to published jobs" on jobs.job_applications;
create policy "candidate applies to published jobs"
on jobs.job_applications for insert to authenticated
with check (
  exists (
    select 1 from jobs.candidate_profiles c
    where c.id=candidate_id and c.user_id=(select auth.uid()) and c.profile_status='active'
  )
  and exists (
    select 1 from jobs.job_posts p
    where p.id=job_id and p.status='published'
      and (p.expires_at is null or p.expires_at>now())
      and (p.application_deadline is null or p.application_deadline>=current_date)
  )
  and (
    resume_id is null
    or exists (
      select 1 from jobs.resumes r
      where r.id=resume_id and r.candidate_id=jobs.job_applications.candidate_id
    )
  )
);

create or replace function jobs.guard_job_application_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  is_candidate boolean;
  is_recruiter boolean;
begin
  select exists (
    select 1 from jobs.candidate_profiles c
    where c.id=old.candidate_id and c.user_id=actor
  ) into is_candidate;

  if is_candidate then
    if old.status in ('hired','rejected')
       or new.status <> 'withdrawn'
       or (to_jsonb(new) - 'status' - 'updated_at')
          is distinct from (to_jsonb(old) - 'status' - 'updated_at') then
      raise exception 'Candidates may only withdraw an eligible application.';
    end if;
    return new;
  end if;

  select exists (
    select 1
    from jobs.job_posts p
    join jobs.employers e on e.id=p.employer_id
    where p.id=old.job_id
      and (
        e.owner_user_id=actor
        or exists (
          select 1 from jobs.employer_members m
          where m.employer_id=e.id and m.user_id=actor
            and m.member_role in ('owner','admin','recruiter')
        )
      )
  ) into is_recruiter;

  if is_recruiter then
    if new.job_id is distinct from old.job_id
       or new.candidate_id is distinct from old.candidate_id
       or new.resume_id is distinct from old.resume_id
       or new.cover_letter is distinct from old.cover_letter
       or new.applied_at is distinct from old.applied_at
       or new.status not in ('viewed','shortlisted','interview','offer','hired','rejected') then
      raise exception 'Recruiters may only update the hiring pipeline and employer notes.';
    end if;
    return new;
  end if;

  raise exception 'Not authorized to update this application.';
end;
$$;

drop trigger if exists guard_job_application_update on jobs.job_applications;
create trigger guard_job_application_update
before update on jobs.job_applications
for each row execute function jobs.guard_job_application_update();
