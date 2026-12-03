# Submitted Speaking recordings

Implemented policy (2026-12-03):

- Only recordings submitted by the learner are archived. Recorder previews and discarded takes are excluded.
- One original object per submission and learner turn. Retrying grading reuses the same object and quota receipt.
- For each learner/exercise, preserve the first submitted recording (even if AI grading fails) and the current best effective score. Ties preserve the earliest best recording. These can be the same submission.
- Other submitted recordings expire after 60 days. A former best returns to the ordinary deadline; becoming best does not reset its age.
- Pending teacher support, appeals and active grading temporarily protect their evidence. Once resolved, ordinary expiry applies.
- Course Speaking groups submissions by course, module, test type and frozen task prompt; practice Speaking groups by exercise ID.

## Storage and recovery

Audio is uploaded before AI grading. R2 holds the original bytes; request/attempt records contain references. AI evaluation input holds an audio hash and references rather than another Base64 copy. Raw input is retained only until durable archival succeeds. R2 failure prevents an AI call and preserves input for retry.

Media owns deterministic object names, ownership checks, deletion leases and transactional quota receipts. Origin services decide baseline/best/review eligibility. The worker runs every minute in batches of 20; it requires explicit origin approval before deleting and rechecks after acquiring its lease. Held/protected or unavailable policies are retried later (protected records are checked daily). Therefore deletion happens after the deadline, subject to worker backlog and protected review periods.

Deletion removes the R2 object first, then clears playback fields and releases quota exactly once. Grades, transcripts and feedback remain. A small media tombstone and reference identity remain for idempotency. Failed R2 deletion never reports successful expiry. Internal routes require the shared service guard and have no public purge equivalent.

## Existing records

Background migration handles five terminal submissions per minute without AI-provider calls: adopt an existing owned R2 object or upload the original Base64 once, then compact stored audio copies. Newly registered legacy objects receive a 60-day grace period. Partial migration/compaction retries preserve the original until durable archival succeeds.

Read-only inventory during implementation found zero practice requests/attempts and zero course Speaking submissions, plus six legacy media recordings with no remaining submission records. These six are not automatically deleted: their original baseline/best status cannot be established after the data reset. This change does not claim to recover already missing audio or classify these orphaned files.

## Verification

Mock-based tests cover idempotent upload/retry, archive and AI failures, ownership, baseline/best/review protection, deletion deadlines, leases, R2 failures, reference cleanup and quota receipts. TypeScript checks cover media, practice, progress and AI services. No paid AI evaluations or destructive live R2 tests are part of verification. Restart/redeploy these four services to activate the implementation in the target environment.
