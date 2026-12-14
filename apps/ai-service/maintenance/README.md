# AI fallback verification

All Gemini generation calls go through `AiEngineService`, including vocabulary
generation. Text and chat can fall back to Groq. Requests containing binary
audio/images retain the Gemini multimodal route and never discard that media to
fall back to a text-only provider. Verification prefers the verification key,
then the primary key.

Provider admission shares concurrency and RPM/TPM counters by configured project
and model. Cooldown is scoped to a hashed credential so a failing primary key does
not block a distinct backup key. Keys are not written to admission documents.
Each attempt shares the remaining request deadline with subsequent targets.

`credential_fallback_used` records a changed Gemini key. `fallback_used` records
changed provider/model; switching keys on the same model does not reduce grading
confidence. If every provider fails, the engine returns failure, without a grade.

Run from the backend directory:

```powershell
node apps/ai-service/maintenance/verify-ai-fallback.cjs
node apps/ai-service/maintenance/verify-ai-fallback.cjs --live
```

Default checks simulate overload, invalid credentials, network failure, timeouts,
cancellation, verification, vocabulary and multimodal payload preservation. They
make no external calls. `--live` additionally checks an isolated MongoDB admission
record (removed afterwards) and sends small synthetic text/image/silent-audio
fixtures to the configured Gemini keys and Groq. It does not submit learner work,
change scores, start application services or update provider settings.

Results are under `.tmp/ai-fallback-verification/`. Restart `ai-service` after
changing environment keys or adopting these code changes.
