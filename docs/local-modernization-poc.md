# Local modernization PoC — Chopin work

Status: local runtime implemented; human answer/reopen/re-answer accepted November 30, 2026. Local M1/M2 qualification completed December 3, 2026; see [acceptance and limits](local-setup-acceptance.md). Branch `codex/local-modernization-poc` starts from `origin/dev` at `49aebb3f0807532a6df741d6207d2b1da091f9c1`.

[Canonical plan and cross-repository tracker](https://github.com/joefeser/who-decides/issues/41).

The owner now requests a local-only profile with local identities, local checkout access, SQLite persistence, and a decision bridge that works with outbound networking blocked. This supersedes the earlier bridge-only exclusion of Chopin identity changes for this experiment. The local runtime and synthetic restart proof are implemented on this branch.

## Tasks

- [x] [Local identity, workspace permissions, and machine authentication](https://github.com/joefeser/chopin/issues/1)
- [x] [SQLite adapter and recovery contract](https://github.com/joefeser/chopin/issues/2)
- [x] Participate in [end-to-end offline proof](https://github.com/joefeser/who-decides/issues/43).

## Current behavior and changes to verify

The [authentication documentation](authentication.md) distinguishes `AUTH_MODE=local` (GitHub device login) from the implemented `AUTH_MODE=offline` profile. Offline startup, local workspace authorization, browser sign-in and MCP are covered by the local proof; hosted machine pairing and implementation publication remain outside this profile.

The [storage contract](storage.md) retains PostgreSQL and the PoC adds SQLite through the same interface. Tests and the local HTTP proof cover operation replay, writer exclusion, restart and stopped backup/restore with actual database files. See the checkpoint limits below.

Use separate human and machine principals and local workspace permissions. Retain existing GitHub and PostgreSQL coverage. Small isolated changes and explicit adapter contracts should keep upstream integration manageable.

First prove local sign-in, document/card creation, exact decision settlement, restart continuation, stale-answer rejection, lost-response recovery, private reads, and backup/restore. Use a model-free worker and pre-staged dependencies. Human acceptance and fixture tests have separate receipts.

The original C3 record's location remains unresolved. Add a scoped supersession link once located, preserving its historical context. This plan supplies the new direction without rewriting old receipts.

## Local runtime

Use the companion Who-Decides [setup/runbook](https://github.com/joefeser/who-decides/blob/codex/local-modernization-poc/docs/private-local-setup.md) for the foreground supervisor and reproducible HTTP proof. The files are currently on the implementation branches; no merge or migration is implied.

`AUTH_MODE=offline` requires literal loopback binding, `STORAGE_DRIVER=sqlite`, a durable `SQLITE_PATH`, `SESSION_ENCRYPTION_KEY`, a 0600 `CHOPIN_OFFLINE_DIRECTORY` JSON file, `AGENT=off`, and `BACKGROUND_JOBS=off`. Hosted models, transcription, and automatic builds/spikes are disabled. Human credentials issue signed 12-hour access tokens stored encrypted in the existing durable session store. Machine secrets are independently hashed and cannot use the human sign-in route. Grants identify configured `local/name` workspaces; there is no GitHub identity or App installation.

The existing GitHub-shaped internal provider port is adapted locally to keep upstream integrations small. The offline adapter performs no network requests and refuses GitHub token exchange/refresh. It does not emulate GitHub authorization. Hosted-only UI links may be unavailable; connector provisioning and remote Planner execution are not part of this proof.

The CLI 0.0.88 integration uses checkpoint format 2 for the new storage contracts. Start with a fresh SQLite path. Keep format 1 databases with their original checkout and Bun version. This branch refuses older checkpoints and does not migrate them.

SQLite uses `BEGIN IMMEDIATE`, WAL, FULL synchronous commits, a 64 MiB checkpoint ceiling, and format/runtime validation. It serializes the explicit contract engine state (including Maps, Dates, bytes and shared references) with Bun's V8 codec; callbacks, queues, and live rooms are not persisted. All asynchronous port operations reload committed state and commit before acknowledging; lease peeks are read-only. Synchronous AI revocation counters expose the last committed engine. Memory remains unavailable as a runtime fallback. This is a small-workspace PoC, with no large-site performance or cross-Bun-version migration claim. Changing persisted engine fields requires a checkpoint-format migration, even when a future upstream memory test still passes.

`POST /api/offline/decisions` is available only in offline mode. An authenticated writer can request one card via the normal domain service using a ULID request ID and identified choices. Replays return the same card; conflicting payloads refuse. It cannot submit an answer. Settlement still uses `answer_decision` and the existing revision/idempotency checks. Machine attribution remains the machine's name.

The November 29 dev integration removes the retired visual-admission subsystem, following upstream. Offline authentication, SQLite persistence, the writer lease, and the upstream MCP invocation ledger remain enabled.

The real HTTP proof passed local sign-in, private evidence reads, workspace denial, idempotent requests, stale refusal, pending-decision restart, SIGKILL after settlement with a lost response, exact retry with one settlement, worker restart, and stopped backup/restore. Both apps ran with OS-denied external networking. The synthetic operator is not human sign-off; migration remains deferred. Keep keys and credential files with private backups, and stop both apps before copying SQLite files.

## November 29 upstream contract integration

Merged dev `fb0367bda4f5d8d4291584bdb68ff1ffcc5dbb8a` into the isolated PoC branch. MCP registration retains upstream decision callbacks, writer fencing and the final external-coordination approver configuration. Offline decision creation remains separate from answering.

`answer_decision` uses `decisionId`; successful receipts contain `decision.settled.optionIds` and integer-second timestamps. The human browser reopen protocol advances the decision revision and preserves attributed prior answers. Who-Decides observes this state to create a fresh unanswered cycle; delivery retry still reuses the exact original payload and key.

The paired synthetic proof covers authenticated reopen, restart while that new cycle is pending, re-answer, lost-response replay, and stopped backup/restore with external networking denied. It uses disposable PoC databases and ports 18798/13100/18799. The lab and existing human walkthrough databases are untouched. See Who-Decides `docs/private-local-validation.md` for validation scope and limits.

## November 30 owner walkthrough

Joe completed a fresh local answer/reopen/re-answer walkthrough. Both Approve settlements were retained separately, the prior answer remained visible as `previous`, and Who-Decides kept independent confirmed delivery receipts. A subsequent graceful restart of both PoC services preserved the receipts and Chopin snapshot. The agent did not choose either answer. The lab was untouched.

The human flow is accepted. #43 remains open for complete browser/backend network-attempt observation; OS egress enforcement alone does not prove zero attempted external dependencies. Migration work remains gated on that remaining qualification. See Who-Decides `docs/private-local-validation.md` for the separate owner observation record.

## December 3 local setup qualification

The remaining network observation, workspace denial and native COMMIT crash proofs are recorded in [local setup acceptance](local-setup-acceptance.md). This supersedes the outstanding-check status above for the bounded M1/M2 profile. Migration and hosted deployment remain separate work.
