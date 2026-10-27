# Practice Speaking/Writing review

Implemented separately from course assessments. Practice results remain in `speaking_attempts` / `writing_submissions`; course submissions and course progress are never written by the review service.

## Learner flow

- Web and mobile Speaking/Writing results show **Yêu cầu phúc khảo điểm** for a completed, owned result.
- A reason of 10–2000 trimmed characters is required. One appeal per result; duplicate requests return the existing appeal without changing its original queue position.
- Scores stay unchanged while the appeal is pending. The result shows the persisted requested state after reload.
- Resolution shows the reviewer, feedback, original AI score and current score. An in-app notification links to the exact result on web; mobile translates the notification to its own result route.
- Practice results can be reviewed proactively without a learner appeal. A proactive review does not consume the learner's right to request one appeal afterward.

## Admin / instructor flow

The Chấm điểm & Phúc khảo menu has separate Speaking practice, Writing practice and course assessment pages:

- `/submissions/practice/speaking`
- `/submissions/practice/writing`
- `/submissions/courses`

Open appeals sort before ordinary results; among appeals, oldest requests sort first. Resolved results leave the priority group. Search, filtering, counts and pagination are server-side and skill-specific.

Admin can inspect/review any practice result and retry stored ungraded requests. Instructors may access open appeals, their own reviewed results and submissions to exercises they authored. Internal practice endpoints validate the JWT themselves; identity headers/body fields cannot impersonate a reviewer.

The detail page shows the frozen task when available, the student's audio/text, dialogue audio, original AI criteria/evidence and decision history. Legacy results explicitly indicate that the original task snapshot is missing. Reviewer feedback is required for both KEEP and ADJUST. ADJUST accepts 0–100 for Practical or the native integer band for TOEIC tasks; the latter's normalized percentage is an internal display value, never an official full TOEIC score.

Each save uses `expected_revision`. A concurrent update produces HTTP 409 rather than silently overwriting another reviewer. Decision, history, score projections and notification outbox entry commit in one MongoDB transaction. **A MongoDB replica set is required**, as already required by Writing learning-evidence transactions.

## Scores and learning evidence

- `original_ai_score`, `original_ai_raw_score` and `ai_evaluation` retain the original assessment.
- `overall_score`, `raw_score`, `final_score` reflect the current score after review. The original AI criterion scores and evidence remain unchanged and are labelled as such.
- Summary score projections, recent scores, the affected daily average and Speaking best-attempt/sample selection are updated without adding attempts, XP, streak or study duration.
- Unknown legacy grading versions do not replace v2 score projections.
- This review action intentionally reviews the **overall score**. It does not claim to correct AI grammar/phoneme observations or SRS evidence. No SRS review is replayed. Independent correction of learning evidence would need its own evidence-level decision and historical replay policy.
- Audio retention metadata is pinned while an appeal is open. After resolution, a non-baseline/non-best recording gets a 30-day retention target; baseline/best samples remain pinned. Object-storage lifecycle configuration must respect the application's retention policy.

## Failed grading

Speaking keeps its existing grading-request collection. Writing now saves an immutable input/task context in `writing_grading_requests` before calling AI. Both use a lease and processing token. AI failure/malformed output creates no scored result or learning reward. Retrying uses the original frozen input; admin can retry from the ungraded-request filter. A successful persisted result reconciles its request status without creating another result.

Writing web drafts now persist for ordinary practice as well as review sessions; the pending request ID is retained across reloads. Mobile uses the existing account-scoped draft store. New Writing rewrites on web pass the original submission as their parent; retrying a failed grading request is not a rewrite.

## API

All routes go through the gateway and retain bearer authentication:

| Route | Purpose |
| --- | --- |
| `GET /practice/review-results/:skill/:id` | Own review status/current score |
| `GET /practice/review-results/:skill/:id/submission` | Own completed result and original task snapshot |
| `POST /practice/review-results/:skill/:id/request` | Request an appeal, `{reason}` |
| `GET /practice/admin/submissions/:skill` | Reviewer list, `page`, `limit`, `status`, `search`, `exercise_type`, `standard` |
| `GET /practice/admin/submissions/:skill/:id` | Authorized result detail/history |
| `POST /practice/admin/submissions/:skill/:id/review` | `{expected_revision, decision: KEEP|ADJUST, score?, feedback}` |
| `POST /practice/admin/submission-requests/:skill/:id/retry` | Admin retries stored ungraded input |

`:skill` is SPEAKING or WRITING. `status=FAILED` on the admin list includes failed/pending/processing requests, with null scores; input audio/text is not returned in this list. A currently running request retains its lease protection.

## Verification

Backend: `npm run test:practice-reviews` runs the Practice review, Writing grading, Writing SRS and shared course/Practice lifecycle integration suites against isolated MongoDB with mocked AI. Review HTTP tests use signed test JWTs and the actual validation pipe/authentication guard.

Browser: `npm run test:practice-appeals` in frontend-admin runs both learner → request → reload → admin resolution → learner result flows against web/admin dev servers with mocked APIs. Set `PRACTICE_REVIEW_WEB_URL`, `PRACTICE_REVIEW_ADMIN_URL`, `PRACTICE_REVIEW_PLAYWRIGHT_MODULE` and optionally `PRACTICE_REVIEW_BROWSER_EXECUTABLE`. Without server URLs, these tests skip. They do not make real AI calls or write real learner data.

Production AI accuracy, live RabbitMQ delivery and physical mobile-device behavior are not established by the isolated tests. No production deployment or live database migration is performed by this change. New schema fields are additive; historical task content is never fabricated from the current exercise.
