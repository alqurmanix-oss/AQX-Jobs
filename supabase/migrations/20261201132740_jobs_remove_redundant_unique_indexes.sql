-- AQX Jobs: remove redundant standalone unique indexes.
-- Equivalent UNIQUE constraints remain and continue enforcing uniqueness.

drop index if exists jobs.candidate_profiles_one_per_user_uidx;
drop index if exists jobs.job_applications_one_per_candidate_job_uidx;
