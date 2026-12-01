# AQX Jobs API reference

Base URL:

```
https://vuszqzgldbsscuxdfhdz.supabase.co/functions/v1/aqx-jobs-api
```

All route paths below use the `action` query parameter, for example `?action=jobs%2Fsearch`. Protected routes require the existing AQX access token:

```
Authorization: Bearer <AQX_ACCESS_TOKEN>
Content-Type: application/json
```

## Public

| Method | Route | Purpose |
|---|---|---|
| GET | `/health` | Runtime and database health |
| GET | `/countries` | Supported country codes |
| GET | `/categories` | Active job categories |
| GET | `/jobs/search?country=SA&scope=local` | Local plus eligible international/remote opportunities |
| GET | `/jobs/search?scope=global` | Worldwide published opportunities |
| GET | `/jobs/{job_id}` | Public job details and safe visa metadata |

Search filters: `q`, `employment_type`, `work_mode`, `visa_sponsorship=true`, `limit` (max 50), `offset`. Country is an ISO alpha-2 code. Local search requires a country; global search omits it.

## Candidate

| Method | Route | Purpose |
|---|---|---|
| POST | `/candidate/profile` | Create/update the signed-in candidate profile |
| GET | `/candidate/skills` | Read own skills |
| POST | `/candidate/skills` | Upsert a skill |
| GET | `/candidate/work-authorizations` | Read own work authorization by country |
| POST | `/candidate/work-authorizations` | Upsert country authorization status |
| POST | `/resumes` | Register a previously uploaded private resume |
| POST | `/applications` | Apply to a published job |
| GET | `/candidate/applications` | Track own applications |
| POST | `/applications/{id}/withdraw` | Withdraw own application |
| GET | `/saved-jobs` | List saved jobs |
| POST | `/saved-jobs` | Save a job |
| DELETE | `/saved-jobs/{job_id}` | Remove a saved job |
| GET | `/job-alerts` | List own job alerts |
| POST | `/job-alerts` | Create a job alert |
| PATCH | `/job-offers/{id}/respond` | Accept or decline an offer |

Candidate work authorization visibility defaults to private. Resumes are private Storage objects; register them only after upload into `aqx-jobs-resumes/{candidate_id}/{auth_user_id}/{filename}`.

## Employer / recruiter

| Method | Route | Purpose |
|---|---|---|
| POST | `/employers` | Create employer profile |
| POST | `/employers/{employer_id}/verification` | Submit company verification |
| POST | `/jobs` | Create job draft |
| POST | `/jobs/{job_id}/publish` | Publish after employer verification |
| GET | `/employer/applications?employer_id={id}` | List applications for employer jobs |
| PATCH | `/applications/{application_id}/status` | Move application through hiring pipeline |
| POST | `/interviews` | Schedule an interview |
| GET | `/interviews` | List interviews visible to current participant |
| POST | `/job-offers` | Issue offer for an application |
| POST | `/jobs/{job_id}/report` | Submit a listing report |

Application pipeline statuses accepted by the employer endpoint: `viewed`, `shortlisted`, `interview`, `offer`, `hired`, `rejected`.

## Example requests

Saudi-local search:

```bash
curl -sG "$BASE_URL" \
  --data-urlencode "action=jobs/search" \
  --data-urlencode "country=SA" \
  --data-urlencode "scope=local"
```

Global search:

```bash
curl -sG "$BASE_URL" \
  --data-urlencode "action=jobs/search" \
  --data-urlencode "scope=global"
```

Apply:

```bash
curl -s "$BASE_URL?action=applications" \
  -H "Authorization: Bearer $AQX_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"job_id":"<JOB_UUID>","resume_id":"<OPTIONAL_RESUME_UUID>","cover_letter":"..."}'
```

## Operational guarantees and limits

- Public API routes never use the Supabase service-role key.
- Protected handlers validate the bearer token with Supabase Auth.
- Database row-level security remains the final authorization boundary.
- A company cannot publish until its employer record is verified.
- Candidate applications must reference a published, unexpired job and a resume owned by that candidate.
- Duplicate applications are prevented by a database unique constraint.
- Visa and sponsorship data is informational, not a guarantee of immigration approval.
- Live endpoint checks verify public routes. Protected routes still require end-to-end tests with actual AQX user sessions.
