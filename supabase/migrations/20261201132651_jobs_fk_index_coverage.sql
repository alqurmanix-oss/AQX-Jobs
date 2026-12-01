-- AQX Jobs: add indexes for all remaining foreign-key columns.
-- Generated from the live jobs schema FK/index coverage audit.
-- Safe additive migration: no table data or access policies are changed.

create index if not exists employer_members_invited_by_idx
  on jobs.employer_members (invited_by);
create index if not exists employer_members_user_id_idx
  on jobs.employer_members (user_id);
create index if not exists employer_verification_submissions_employer_id_idx
  on jobs.employer_verification_submissions (employer_id);
create index if not exists employers_owner_user_id_idx
  on jobs.employers (owner_user_id);
create index if not exists employment_records_candidate_user_id_idx
  on jobs.employment_records (candidate_user_id);
create index if not exists employment_records_employer_id_idx
  on jobs.employment_records (employer_id);
create index if not exists interview_feedback_reviewer_user_id_idx
  on jobs.interview_feedback (reviewer_user_id);
create index if not exists interviews_application_id_idx
  on jobs.interviews (application_id);
create index if not exists interviews_created_by_idx
  on jobs.interviews (created_by);
create index if not exists job_alerts_category_id_idx
  on jobs.job_alerts (category_id);
create index if not exists job_applications_resume_id_idx
  on jobs.job_applications (resume_id);
create index if not exists job_categories_parent_id_idx
  on jobs.job_categories (parent_id);
create index if not exists job_offers_offered_by_idx
  on jobs.job_offers (offered_by);
create index if not exists job_posts_category_id_idx
  on jobs.job_posts (category_id);
create index if not exists job_posts_created_by_idx
  on jobs.job_posts (created_by);
create index if not exists job_reports_job_id_idx
  on jobs.job_reports (job_id);
create index if not exists recruitment_audit_logs_actor_user_id_idx
  on jobs.recruitment_audit_logs (actor_user_id);
create index if not exists resumes_candidate_id_idx
  on jobs.resumes (candidate_id);
create index if not exists saved_jobs_job_id_idx
  on jobs.saved_jobs (job_id);
