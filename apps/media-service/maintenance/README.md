# Managed media

Owned assets are registered in `media_files` before writing bytes to R2. Business
documents store `storage_key` and/or `media_id`; clients resolve playback URLs at
runtime. External embeds remain external.

- Backend-generated assets use the internal `/media/internal/assets/store` RPC.
- Browser uploads reserve a presigned PUT, then call `/media/complete`. Content
  services confirm ownership, availability and references before saving content.
- Submitted recordings use the recording API. Exam, course and practice persist
  references and hydrate the original bytes only when grading needs them.
- Content release events enter `media.lifecycle`. Deletion waits for every owning
  service to confirm the asset is unused; an unavailable service retains the file.
  Recent attachments have a hold; expiring worker leases allow crash recovery.
  Ambiguous R2 deletion responses retain an inactive deletion intent unless HEAD
  proves the object is present or absent.

Restart the affected backend services and gateway together when adopting these
RPCs. Every owning service must expose `/internal/media/references` for cleanup
to proceed.

Run from the backend directory with the existing environment configuration:

```powershell
node apps/media-service/maintenance/verify-managed-media.cjs
node apps/media-service/maintenance/verify-managed-media.cjs --live
```

The default verification uses isolated fixtures. `--live` additionally creates
uniquely named test assets and a temporary quota owner in the configured MongoDB
and R2, simulates failures, then removes those fixtures in `finally`. It does not
start application listeners, scheduled jobs or AI grading. Results are written to
`.tmp/media-flow-verification/result.json`.

`reconcile-media.cjs` and `migrate-exam-recording-refs.cjs` are migration tools;
inspect their dry-run output and backups before applying data changes. They are
not part of startup or verification. `managed-media-client.cjs` provides the
internal client used by content seeds.

For orphan objects already present in R2, use
`reconcile-media.cjs --apply <plan-directory> --register-only` to add registry
records without changing content or removing existing records.
