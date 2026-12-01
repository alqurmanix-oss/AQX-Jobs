# AQX Jobs — Catalog Reconstruction Evidence

Collected: 2026-12-01
Project: `vuszqzgldbsscuxdfhdz` (AQX-Engine, PostgreSQL 17.11)
Schema: `jobs`
Branch: `work/aqx-jobs-backend`

> This document records verified live-catalog facts. It is not a baseline migration and must not be executed as SQL. No production DDL or data was changed during this inspection.

## Confirmed live object inventory

- 23 tables; all 23 have RLS enabled.
- 42 policies across the 23 tables.
- 70 indexes.
- 2 views.
- 1 non-system function in schema `jobs`.
- 1 user trigger.
- 249 country/territory records.
- 17 active job categories.
- Two private Storage buckets, each limited to 10 MiB.

## Constraint inventory by table

| Table | Constraints |
|---|---:|
| candidate_profiles | 6 |
| candidate_skills | 5 |
| candidate_work_authorizations | 6 |
| countries | 2 |
| employer_members | 5 |
| employer_verification_submissions | 4 |
| employers | 3 |
| employment_records | 6 |
| interview_feedback | 6 |
| interviews | 6 |
| job_alerts | 3 |
| job_applications | 6 |
| job_categories | 3 |
| job_offers | 6 |
| job_post_countries | 5 |
| job_post_translations | 4 |
| job_posts | 13 |
| job_reports | 4 |
| job_visa_details | 5 |
| recruitment_audit_logs | 2 |
| resumes | 3 |
| saved_jobs | 3 |
| talent_matches | 5 |
| **Total** | **113** |

Constraint types were read from `pg_constraint`; foreign-key delete actions, CHECK expressions, uniqueness and primary keys are catalog-backed. Full definitions still need to be preserved in the baseline source.

## Index inventory by table

| Table | Indexes |
|---|---:|
| candidate_profiles | 2 |
| candidate_skills | 3 |
| candidate_work_authorizations | 3 |
| countries | 1 |
| employer_members | 3 |
| employer_verification_submissions | 2 |
| employers | 2 |
| employment_records | 4 |
| interview_feedback | 3 |
| interviews | 3 |
| job_alerts | 3 |
| job_applications | 5 |
| job_categories | 3 |
| job_offers | 3 |
| job_post_countries | 3 |
| job_post_translations | 2 |
| job_posts | 10 |
| job_reports | 3 |
| job_visa_details | 2 |
| recruitment_audit_logs | 2 |
| resumes | 3 |
| saved_jobs | 2 |
| talent_matches | 3 |
| **Total** | **70** |

The live catalog also confirms the named unique/primary-key indexes and dedicated discovery/search indexes. Exact `pg_get_indexdef` output must be captured table-by-table before baseline authoring.

## RLS policy counts

| Table | Policies |
|---|---:|
| candidate_profiles | 2 |
| candidate_skills | 1 |
| candidate_work_authorizations | 1 |
| countries | 1 |
| employer_members | 3 |
| employer_verification_submissions | 2 |
| employers | 4 |
| employment_records | 1 |
| interview_feedback | 1 |
| interviews | 2 |
| job_alerts | 1 |
| job_applications | 5 |
| job_categories | 1 |
| job_offers | 3 |
| job_post_countries | 2 |
| job_post_translations | 2 |
| job_posts | 2 |
| job_reports | 2 |
| job_visa_details | 2 |
| resumes | 2 |
| saved_jobs | 1 |
| talent_matches | 1 |
| recruitment_audit_logs | 0 |
| **Total** | **42** |

The audit-log table intentionally has RLS enabled and no client-facing policy. Preserve its server-side-only access posture.

## Views

### `jobs.public_job_search`

- Reads from `jobs.job_posts` and left-joins `jobs.employers`.
- Returns published, unexpired jobs whose application deadline is absent or not earlier than the current date.
- When `salary_visible=false`, all four salary fields (`salary_min`, `salary_max`, `salary_currency`, `salary_period`) are returned as NULL.
- Previously verified `security_invoker=true`.

### `jobs.public_job_visa_details`

- Projects public visa-related fields from `jobs.job_visa_details`.
- Previously verified `security_invoker=true`.

## Trigger function

Live definition extracted for `jobs.guard_job_application_update()`:

- PL/pgSQL trigger function; no arguments; returns trigger.
- `SECURITY INVOKER` (not SECURITY DEFINER).
- Configured with an empty `search_path`.
- Candidate owner may only withdraw an eligible application; all other field changes are rejected.
- Employer owner or authorized employer member may update the hiring pipeline and employer notes, but cannot change job, candidate, resume, cover letter, or applied timestamp.
- Unauthorized updates raise an exception.
- One BEFORE UPDATE row trigger named `guard_job_application_update` is attached to `jobs.job_applications`.

## Storage buckets and policies

| Bucket | Public | Max size | Allowed MIME types |
|---|---|---:|---|
| aqx-jobs-resumes | false | 10 MiB | PDF, DOC, DOCX, RTF, TXT |
| aqx-jobs-verification | false | 10 MiB | PDF, JPEG, PNG |

Six bucket-scoped object policies were found:
- Resume: candidate upload, candidate delete, candidate/employer read.
- Verification: employer owner upload, read and delete.
No public bucket access was found.

## Migration lineage

The live migration history contains the Jobs foundation and successive hardening migrations, including:
- `20261119201935_create_aqx_jobs_platform`
- `20261119201955_harden_aqx_jobs_access_policies`
- `20261119202011_seed_aqx_jobs_categories`
- `20261201125957_jobs_global_recruitment_and_visa_support`
- `20261201130028_expose_jobs_schema_through_data_api`
- `20261201130045_jobs_api_permissions_and_application_integrity`
- `20261201130257_jobs_global_country_catalog`
- `20261201130341_jobs_private_employer_verification_storage`
- `20261201130423_jobs_public_visa_data_minimization`
- `20261201130639_jobs_private_candidate_resume_storage`
- `20261201130649_jobs_candidate_and_application_integrity`
- `20261201131531_fix_candidate_resume_application_ownership_policy`
- `20261201131900_guard_job_application_update_actor_fields`
- `20261201132651_jobs_fk_index_coverage`
- `20261201132740_jobs_remove_redundant_unique_indexes`
- `20261201133154_jobs_mask_hidden_salary_public_view`

These migrations are part of a shared AQX-Engine migration history. Do not reset or replay the entire production history to rebuild Jobs in isolation.

## Remaining evidence required before baseline

1. Exact column catalog including nullability, identity/generated attributes, defaults, collations and sequence ownership.
2. Full SQL definitions for all 70 indexes, including predicates and operator classes.
3. Full policy expressions and table/schema/sequence grants, captured in bounded chunks.
4. Exact view options and definitions, function ACLs, trigger definition and sequence state.
5. Exact 249 country/territory rows and 17 category seed rows, including stable keys and upsert semantics.
6. Storage bucket metadata plus all six object policy definitions.
7. Dependency/extension/role requirements and ownership assumptions.
8. Rebuild validation in an isolated scratch database with no production user data.

## Safety boundary

No live production DDL, data, auth records, storage objects, or API deployments were modified during this catalog extraction. Do not create real candidate/employer accounts or submit real applications for testing. Do not change `main` or modify shared AQX services.
