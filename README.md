# AQX Jobs

Global employment and recruitment service in the AQX ecosystem.

- Public service domain: https://jobs.alqurmanix.com
- Database: AQX-Engine, schema `jobs`
- Runtime: Supabase Edge Function `aqx-jobs-api`
- Function base URL: `https://vuszqzgldbsscuxdfhdz.supabase.co/functions/v1/aqx-jobs-api`
- AQX identity: existing AQX bearer session; no separate Jobs password or identity store.

## Global discovery

The database includes a 249-entry country/territory catalogue using ISO alpha-2 codes. Candidates can search locally, select a destination country, or search globally. Employers define the job's work country, eligible applicant countries, remote-eligible countries, visa sponsorship, work-permit assistance and relocation support.

A job's location does not automatically mean every country can apply. Visa metadata is informational and is not an immigration approval or guarantee.

## Backend capabilities

- Public health, country catalogue, category catalogue, local and global job search, and job detail endpoints.
- Candidate profile, skills, country-by-country work authorization, private resumes, applications, application tracking, saved jobs and alerts.
- Employer registration, verification submissions, job drafts and controlled publishing.
- Employer application pipeline, interview scheduling and job offers.
- Job listing reports and fraud/misleading-content reporting.
- Public job search masks salary amount/currency/period whenever the employer sets `salary_visible=false`.
- RLS-protected database access and private document storage.

## Security and trust

- Protected handlers validate the existing AQX bearer token with Supabase Auth.
- Database row-level security remains the authorization boundary.
- The public API uses the anon key only; it does not use the service-role key.
- Only verified employers can publish jobs.
- Candidate work authorization defaults to private.
- Resume files are stored in the private `aqx-jobs-resumes` bucket and scoped to the candidate.
- Employer verification documents are stored in the private `aqx-jobs-verification` bucket.
- Duplicate applications are prevented by a database unique constraint.
- Candidate applications must target published, unexpired jobs and any attached resume must belong to that candidate.
- Visa sponsorship is never represented as a guaranteed visa outcome.
- Applicants are not charged by the AQX Jobs API.

## Repository structure

- `supabase/functions/aqx-jobs-api/index.ts` — deployed Edge Function source (currently v8).
- `supabase/config.toml` — function gateway configuration.
- `docs/API.md` — route reference and examples.
- `.github/workflows/backend-check.yml` — Deno type-check on pull requests and work branches.

## Database baseline

Live AQX-Engine verification at the time this branch was prepared reported 23 Jobs tables, 42 Jobs RLS policies, 70 Jobs indexes, 249 country entries, 17 active job categories and two private Storage buckets. These figures describe the connected live database, not a portable schema migration set.

## Deployment and remaining validation

The deployed Edge Function is active in AQX-Engine (v8). The Deno type-check passes on the work branch. The v8 deployment includes the corrected country-code field mappings for job creation and candidate work-authorization writes. Public health, country, category and local/global search endpoints were smoke-tested before this v8 deployment; post-deployment endpoint smoke tests and protected workflows still require validation using real AQX user sessions.

The production frontend, automated company-registry verification by jurisdiction, and a complete versioned database migration baseline are separate deliverables. They are not claimed as complete by this backend repository branch.


## Versioned hardening patch

`supabase/migrations/20261201140000_jobs_application_security_hardening.sql` records the live database hardening that:
- verifies an attached resume belongs to the candidate submitting the application;
- prevents candidates from changing application content or identity fields when withdrawing;
- limits recruiter updates to the hiring pipeline and employer notes;
- rejects application updates by unrelated users at the database trigger boundary.


## Additional database performance hardening

- Added indexes for all remaining foreign-key columns in the `jobs` schema; a catalog verification query reports zero foreign keys without a leading index.
- Removed two redundant standalone unique indexes while retaining their equivalent UNIQUE constraints. Verification confirms both uniqueness constraints remain active.
- These additive and index-cleanup migrations are recorded in this branch under `supabase/migrations/`.


## Security regression checks

- `docs/SECURITY-REVIEW.md` records the latest live Jobs security review and its boundaries.
- `supabase/tests/jobs_security_regression.sql` contains read-only catalog checks for RLS coverage, unconditional policies, foreign-key indexes, invoker-secure public views, salary masking, private Storage buckets and the application update guard.
- The regression SQL was executed successfully against the connected AQX-Engine database on 2026-12-01.
