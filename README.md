# AQX Jobs

Global employment and recruitment service in the AQX ecosystem.

- Public service domain: https://jobs.alqurmanix.com
- Database: AQX-Engine, schema `jobs`
- Runtime: Supabase Edge Function `aqx-jobs-api`
- Function base URL: `https://vuszqzgldbsscuxdfhdz.supabase.co/functions/v1/aqx-jobs-api`
- AQX identity: existing AQX bearer session; no separate Jobs password or identity store.

## Global discovery

The database includes a country/territory catalogue (249 ISO alpha-2 entries). A candidate can search:
- Locally in their current country, e.g. Saudi Arabia (`SA`).
- In a selected destination country.
- Globally across all published jobs.

Employers set the job's work country, eligible applicant countries, remote-eligible countries, visa sponsorship, work-permit assistance and relocation support. These are separate facts: a job's location does not automatically mean every country can apply, and a visa listing is not an immigration approval or guarantee.

## API routing

The Edge Function supports both path routing and query routing. Query routing is the verified public invocation form:

```
GET  /?action=health
GET  /?action=countries
GET  /?action=categories
GET  /?action=jobs%2Fsearch&country=SA&scope=local
GET  /?action=jobs%2Fsearch&scope=global
GET  /?action=jobs%2F<job_uuid>
POST /?action=employers
POST /?action=employers%2F<employer_uuid>%2Fverification
POST /?action=candidate%2Fprofile
POST /?action=resumes
POST /?action=jobs
POST /?action=jobs%2F<job_uuid>%2Fpublish
POST /?action=applications
POST /?action=jobs%2F<job_uuid>%2Freport
```

Authenticated requests pass the existing AQX access token as `Authorization: Bearer <token>`. Write endpoints validate the token with Supabase Auth and rely on database RLS. The Edge Function uses only the anon key; it does not use the service-role key.

## Security and trust

- Public search is backed by a view intended to expose published, eligible job fields only.
- Employer verification submissions and candidate resumes are stored in separate private Storage buckets.
- Candidate resumes are restricted to the candidate and employers with an application relationship.
- Duplicate applications are prevented by a database unique index.
- A company must be verified before it can publish a job.
- Job reports cover fraud, misleading listings, discrimination, duplicates, expired listings and unsafe contact.
- Never represent visa sponsorship metadata as a guaranteed visa outcome.
- Job applicants are not charged by the AQX Jobs API.

## Database baseline

At the time this repository branch was prepared, AQX-Engine reported 23 Jobs tables, 42 Jobs RLS policies, 53 Jobs indexes, 249 country entries, 17 active job categories and two private file buckets. These are live database facts, not a substitute for versioned schema migrations.

## Deployment

The deployed function source is mirrored at `supabase/functions/aqx-jobs-api/index.ts`. Function JWT verification is disabled at the gateway because the handler validates bearer tokens for protected routes itself; public GET routes remain public. Do not remove the in-handler authentication checks.

## Scope still outstanding

This repository currently contains the backend API source and Supabase function configuration. A production frontend, end-to-end tests with real AQX user sessions, automated employer registry verification by jurisdiction, and complete versioned database migrations are separate deliverables and must not be considered complete until implemented and tested.
