# AQX Jobs — Live Schema Inventory

> Snapshot collected from the live Supabase project `vuszqzgldbsscuxdfhdz` on 2026-12-01.
> This is an inventory and reconstruction checklist, **not** a baseline migration. No live schema changes were made while collecting it.

## Scope and verified counts

| Object | Live count |
|---|---:|
| Tables in `jobs` | 23 |
| Tables with RLS enabled | 23 / 23 |
| RLS policies | 42 |
| Indexes | 70 |
| Views | 2 |
| Non-system functions in `jobs` | 1 |
| User triggers in `jobs` | 1 |
| Countries/territories seed rows | 249 |
| Active job categories | 17 |

The 249 country rows are country/territory records, not 249 sovereign countries.

## Tables and columns

| Table | Columns |
|---|---:|
| candidate_profiles | 16 |
| candidate_skills | 6 |
| candidate_work_authorizations | 10 |
| countries | 3 |
| employer_members | 5 |
| employer_verification_submissions | 14 |
| employers | 14 |
| employment_records | 9 |
| interview_feedback | 8 |
| interviews | 10 |
| job_alerts | 9 |
| job_applications | 9 |
| job_categories | 8 |
| job_offers | 12 |
| job_post_countries | 5 |
| job_post_translations | 10 |
| job_posts | 39 |
| job_reports | 8 |
| job_visa_details | 14 |
| recruitment_audit_logs | 7 |
| resumes | 9 |
| saved_jobs | 3 |
| talent_matches | 8 |

## Database objects requiring reconstruction

### Views
- `jobs.public_job_search` — `security_invoker=true`; masks salary_min, salary_max, salary_currency and salary_period to NULL when `salary_visible=false`.
- `jobs.public_job_visa_details` — `security_invoker=true`.

### Function and trigger
- `jobs.guard_job_application_update()` — PL/pgSQL trigger function, empty search_path; candidates may only withdraw eligible applications, recruiters may only update the permitted hiring pipeline fields.
- Trigger `guard_job_application_update` — BEFORE UPDATE, row-level, on `jobs.job_applications`.

### Storage
- `aqx-jobs-resumes`: private; 10 MiB maximum; PDF, DOC, DOCX, RTF, TXT.
- `aqx-jobs-verification`: private; 10 MiB maximum; PDF, JPEG, PNG.

### Seed data
- `jobs.countries`: 249 rows.
- `jobs.job_categories`: 17 rows.

## RLS policy inventory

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
| **Total** | **42** |

## Known security and integrity properties observed

- RLS is enabled on all 23 Jobs tables.
- Public job search and visa views are invoker-secured.
- Public job search masks all four salary fields when salary visibility is disabled.
- Resume and employer-verification buckets are private with constrained MIME types and file sizes.
- The application-update trigger enforces role-specific update boundaries.
- The FK-index audit previously returned zero missing leading FK indexes.
- The audit-log table intentionally has no client-facing RLS policy; preserve server-side-only access.

## Baseline reconstruction status

**Not yet complete.** The live catalog has been inventoried, but a safe rebuildable baseline still requires exact extraction and review of:
1. Every column definition, default, identity/sequence, nullability and generated expression.
2. All PK, FK, UNIQUE, CHECK and exclusion constraints, including delete/update actions and deferrability.
3. All 70 index definitions and validity/partial predicates.
4. All 42 RLS policies, grants, schema/table/sequence privileges and ownership assumptions.
5. Both view definitions and options.
6. Trigger function source, trigger definition and execution privileges.
7. Storage bucket definitions and all `storage.objects` policies relevant to the two buckets.
8. Exact country/category seed contents and deterministic upsert behavior.
9. Required Supabase platform dependencies such as `auth.users`, `auth.uid()`, `storage`, extensions and roles.

Do not run this inventory as SQL. Do not apply a guessed baseline over the live project. Rebuild validation must happen in an isolated scratch Supabase database/project before any production migration is considered.

## Next reconstruction sequence

1. Export complete catalog definitions from the live database in small, reviewable sections.
2. Compare the definitions against all existing Jobs-related migration files and determine the canonical creation sequence.
3. Build a clean baseline in a separate scratch database and verify object counts, definitions, policies, grants, seeds and storage behavior.
4. Run the existing SQL regression checks and API smoke tests against the scratch environment.
5. Only after parity is proven, commit the baseline to this development branch. Production remains unchanged.

## Change boundaries

- Development branch: `work/aqx-jobs-backend`.
- Default branch remains `main`; do not modify or merge it.
- Do not modify shared AQX Identity, Wallet, or other public-schema services as part of Jobs reconstruction.
