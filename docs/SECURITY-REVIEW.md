# AQX Jobs security review

This review is based on live catalog inspection of AQX-Engine project `vuszqzgldbsscuxdfhdz` on 2026-12-01. It is a point-in-time review, not a certification or a substitute for authenticated end-to-end tests.

## Verified controls

- All 23 tables in schema `jobs` have row-level security enabled; none was found with RLS disabled.
- The 42 existing Jobs RLS policies were inspected. The review found no unconditional `USING (true)` or `WITH CHECK (true)` policy.
- `jobs.recruitment_audit_logs` has RLS enabled and no client policies, so anon/authenticated clients have no row access through the table policies.
- Both public Jobs views use `security_invoker=true`, so underlying table grants and RLS policies remain in effect.
- The public job-search view now returns NULL for `salary_min`, `salary_max`, `salary_currency`, and `salary_period` whenever `salary_visible=false`.
- Resume and employer-verification Storage buckets are private, each with a 10 MiB file-size limit and explicit MIME allowlists.
- Resume upload/read/delete policies scope candidate-owned paths to the candidate profile and AQX user; employer reads require an application relationship and an eligible employer role.
- Employer verification evidence is scoped to the owning employer and uploader; employer-member access is not implicitly granted.
- The application update trigger is SECURITY INVOKER and has an empty search_path setting; it is attached BEFORE UPDATE to `jobs.job_applications`.
- Catalog verification found zero Jobs foreign keys without a leading index.
- Two duplicate standalone unique indexes were removed while their equivalent UNIQUE constraints were retained.

## Important implementation notes

- The public job-search endpoint reads `jobs.public_job_search`; the salary masking change therefore applies to both search and job-detail responses.
- The public visa-details view is invoker-secure and reads from the base visa-details table, whose public policy is limited to published, unexpired jobs.
- Candidate resumes and employer verification evidence must remain private. Do not make either Storage bucket public.
- Do not broaden `recruitment_audit_logs` client access to make logging convenient. If audit ingestion is required, add a narrowly scoped server-side write path with a reviewed authorization boundary.
- The project-wide Supabase security advisor also reports SECURITY DEFINER and mutable-search-path findings in other AQX `public` functions. Those functions are outside the Jobs schema and were deliberately not changed as part of this isolated Jobs task.

## Remaining validation

- Run real authenticated candidate/employer workflows using dedicated test accounts and disposable test records.
- Test upload, download, replacement, and deletion behavior with real AQX sessions and the current path conventions.
- Add a reproducible full schema baseline and seed-data export before claiming a fresh project can be provisioned from this repository alone.
- Add automated database-level regression checks to CI when a safe isolated test database is available.

## Change record

- `20261201133154_jobs_mask_hidden_salary_public_view.sql` masks hidden salary fields in the public view while preserving the existing column contract and `security_invoker`.
- Earlier hardening migrations cover application ownership/update guards and foreign-key index coverage.
