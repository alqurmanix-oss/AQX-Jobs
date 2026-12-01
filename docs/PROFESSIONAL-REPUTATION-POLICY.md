# AQX Jobs — Professional Reputation & Trust System

Status: Product policy and implementation specification (not yet deployed to the live database).

## 1. Purpose

AQX Jobs operates a two-sided professional trust system for candidates, employers, factories, and other organizations. Payment or subscription status never purchases a rating, suppresses a substantiated complaint, or guarantees continued platform access.

The system is intended to protect fair work, honest recruitment, and professional conduct. It must not become a public shaming, blacklisting, or retaliation mechanism.

## 2. Separate trust dimensions

Do not collapse all trust signals into one score.

### Organization profile
- Identity and business verification status (separate from reputation).
- Public aggregate workplace/recruitment experience rating.
- Verified review count and review recency.
- Confirmed policy violations and current enforcement status, shown only where disclosure is lawful and proportionate.
- Organization response and appeal status.

### Candidate profile
- Candidate-controlled professional history, qualifications, and skills.
- Private employment references and verified work-history records.
- Candidate-owned feedback on hiring experiences.
- No public employer-generated star score or public blacklist. Candidate references are shared only with the candidate's informed permission and with the relevant employer for a legitimate hiring purpose.

### Other entities
Factories, agencies, contractors, and other organization types use the organization trust model with category-specific review criteria.

## 3. Verified review eligibility

A review must be tied to a verifiable platform interaction, such as:
- a verified application/interview interaction for recruitment-process feedback; or
- a confirmed employment relationship / employment record for workplace feedback.

A public review must not be accepted solely because a reviewer has an account or knows the organization. Reviews must not reveal confidential, personal, medical, financial, or other sensitive information.

One review per eligible interaction and review subject, with controlled edits and a complete audit trail. Reviews may be submitted independently by both parties after an eligible interaction; neither party sees the other's pending review before submitting, to reduce retaliation and score manipulation.

## 4. Review content and visibility

- Public organization reviews may show the reviewer's display name only where the reviewer explicitly chooses; default to privacy-preserving display.
- Public organization aggregate ratings require a minimum threshold of verified reviews; below that threshold show "not enough verified reviews" rather than a misleading score.
- Publish category-level aggregates and review dates; do not expose private employment documents or application details.
- Candidate feedback and references remain private by default and are controlled by the candidate.
- A review is an opinion about an experience, not a finding of misconduct.
- Clearly label allegations as allegations while under review. Only confirmed findings may be described as substantiated violations.

## 5. Fair process and moderation

Every review subject can:
- respond publicly to an eligible public review;
- report a review for fraud, conflict of interest, harassment, privacy breach, or factual fabrication;
- submit evidence and appeal a moderation decision.

Moderation outcomes:
- pending;
- published;
- hidden pending review;
- upheld;
- removed;
- appealed;
- appeal upheld / appeal denied.

AQX must preserve an immutable internal audit trail for submissions, edits, reports, evidence handling, moderation actions, and appeals. Public-facing status must not expose confidential evidence.

## 6. Enforcement ladder

Actions are based on evidence, severity, recurrence, and risk—not on a raw star score alone:
1. advisory / request for correction;
2. warning and required remediation;
3. temporary restrictions on specific features or publishing;
4. temporary suspension during a credible serious-risk investigation, with notice and appeal where safe and lawful;
5. permanent removal for substantiated severe or repeated misconduct.

Examples requiring investigation include fake vacancies, recruitment-fee scams, impersonation, discriminatory conduct, harassment, wage deception, retaliation, fabricated credentials, and repeated abuse of the review system.

A low rating alone must never trigger suspension or removal. A serious, well-supported safety or fraud risk may justify temporary protective action before a final finding, with prompt review and an appeal route.

## 7. Anti-abuse and fairness safeguards

- Detect coordinated reviews, duplicate accounts, review swaps, coercion, retaliation, and unusual rating patterns.
- Do not let an employer condition hiring, pay, or continued employment on a positive review.
- Do not let a candidate threaten a negative review to obtain money or preferential treatment.
- Do not allow paid subscriptions, advertising spend, or staff privileges to alter ratings or moderation outcomes.
- Provide accessible notice, reasons, correction requests, and an appeal process.
- Apply consistent criteria across countries while respecting local employment, privacy, defamation, and data-protection law.
- Define retention and deletion rules for evidence and records before launch.

## 8. Implementation plan

1. Product and legal review of the policy for target jurisdictions.
2. Data model for review eligibility, reviews, responses, reports, evidence metadata, moderation cases, appeals, and audit events.
3. RLS and API authorization tests: parties may act only on their own eligible interactions; public access is limited to approved organization review projections.
4. Moderation workflow and internal admin tools with least-privilege access.
5. Abuse, retaliation, privacy, and appeal regression tests.
6. Frontend surfaces for organization trust profiles, candidate-controlled references, review submission, response, reporting, and appeals.
7. Controlled rollout and monitoring before enabling public ratings.

## 9. Explicit non-goals

- No public candidate blacklist.
- No automatic expulsion based only on star ratings or unverified allegations.
- No paid reputation boosts or review removal.
- No guarantee that a verified company is a good employer; verification confirms identity/evidence scope only.
- No claim that a review platform can establish legal guilt. Legal findings and platform policy findings must be distinguished.

## 10. Existing backend integration notes

The live Jobs schema already includes employer verification, employment records, interview feedback, job reports, and recruitment audit logs. The reputation feature must extend these structures carefully rather than replacing them. Before any database migration, inspect the exact live constraints, policies, grants, API handlers, and employment-confirmation workflow. Do not weaken existing RLS or modify the shared AQX Identity/authentication flow.
