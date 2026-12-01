-- Public job search must honor each employer's salary visibility choice.
-- Keep the view invoker-secure and preserve its existing column order/types.

create or replace view jobs.public_job_search
with (security_invoker = true)
as
select
  p.id as job_id,
  p.title,
  p.slug,
  p.description,
  p.responsibilities,
  p.requirements,
  p.benefits,
  p.employment_type,
  p.work_mode,
  p.experience_level,
  p.country_code as job_country_code,
  p.city as job_city,
  case when p.salary_visible then p.salary_min else null::bigint end as salary_min,
  case when p.salary_visible then p.salary_max else null::bigint end as salary_max,
  case when p.salary_visible then p.salary_currency else null::character(3) end as salary_currency,
  case when p.salary_visible then p.salary_period else null::text end as salary_period,
  p.salary_visible,
  p.openings,
  p.published_at,
  p.expires_at,
  p.is_international,
  p.eligible_country_codes,
  p.remote_country_codes,
  p.visa_sponsorship,
  p.visa_type,
  p.relocation_support,
  p.work_authorization_required,
  p.languages_required,
  p.education_level,
  p.application_deadline,
  p.category_id,
  p.employer_id,
  e.display_name as employer_name,
  e.logo_path as employer_logo,
  e.industry as employer_industry,
  e.country_code as employer_country_code,
  e.city as employer_city,
  e.verification_status = 'verified'::text as employer_verified
from jobs.job_posts p
left join jobs.employers e on e.id = p.employer_id
where p.status = 'published'::text
  and (p.expires_at is null or p.expires_at > now())
  and (p.application_deadline is null or p.application_deadline >= current_date);
