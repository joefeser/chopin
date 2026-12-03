# Local setup acceptance — December 3, 2026

This qualifies the single-host, model-free PoC on macOS with pinned Bun 1.4.5. It does not qualify hosted connectors, migration execution, arbitrary browser extensions, power-loss durability, or a production deployment. The lab and prior human walkthrough databases were not used.

## Identity and workspace boundaries

`auth/config.ts` selects `OfflineIdentity`, requires literal loopback, SQLite, agent/jobs off, and rejects live-build, spikes, conversation-plan and transcription settings. `auth/routes.ts` skips OAuth/installation registration, uses local signed human sessions and independently hashed machine principals. No request body establishes identity.

Workspace registration accepts absolute canonical directories only: relative paths, `..`, final symlinks and symlinked ancestors refuse. Use the filesystem's canonical path (including `/private/tmp` instead of `/tmp` on macOS). Workspace IDs match a fixed `local/name` grammar; credentials grant that exact identifier. Request IDs are never joined onto filesystem paths. Local repository content extraction is not implemented by this identity adapter: a registered root does not grant a generic file-read or shell API. Future file operations need their own beneath-root checks; this acceptance does not authorize them.

The real decision intake rejects extra identity/scope/path fields before document access; absent credentials still yield 401. Tests cover traversing/encoded/backslash identifiers, foreign workspace, symlink roots and ancestors, reader/writer roles, distinct human/machine credentials, and actual route refusals.

## GitHub/provider path inventory

| Surface                                 | Local behavior and evidence                                                                                                                                                                                                                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Startup and background jobs             | `auth/config.ts`, `main.ts`: local provider, agent/jobs/research/build/spikes off, no GitHub App configuration or hosted credentials in the supervisor. Startup observed at native socket/DNS boundary.                                                                                     |
| Browser session and picker              | `auth/routes.ts`, `auth/offline.ts`: persisted local login/session, installation ID `local`, exact granted workspace list; GitHub install/device OAuth routes are not registered. Browser proof signs in, selects the project and opens its document.                                       |
| Avatars                                 | `face-policy.ts`, `app.tsx`: offline initials, no cached or guessed remote images. Earlier real GitHub leak fixed; repeated page audit has zero external application destinations.                                                                                                          |
| WebSocket documents/sidebar             | Existing authenticated session and repository-grant checks use the injected local provider. Browser reopen and re-answer exercise real sockets; previous answer retained.                                                                                                                   |
| MCP                                     | `mcp/hosted.ts`: bearer identity/repository resolution goes through the local provider. Normal create/snapshot/answer retain revision, idempotency and attribution. Foreign workspace/wrong credential/stale answer refuse in paired proof.                                                 |
| Repository access                       | `OfflineIdentity.repository` returns configured metadata and local grants; it never calls GitHub. Optional `hasCommit` and GitHub reference adapters are absent; metadata is not a claim that source/commit contents were verified. No Git clone, file traversal or GitHub search is added. |
| Machines and implementation publication | Startup machine store, remote Planner and live build are off; no paired/connected machine or GitHub App publisher exists in this proof. Existing unavailable/not-attached states apply. These are not supported local execution paths, and cannot be inferred from a delivered decision.    |
| Hosted AI accounts/proxy                | `ai/routes.ts` now returns explicit 503 `offline-unavailable` for `/api/ai/` and `/api/v1/ai/` before touching credentials or transport. A throwing-provider regression test covers list, connection, sign-in and model proxy entry points.                                                 |
| User-authored remote media              | Not a required PoC asset or dependency. Disposable browser interception and native egress denial block remote destinations. This is not a product-wide content sanitization guarantee for arbitrary documents in an unrestricted browser.                                                   |

Hosted GitHub/AI tests remain present and run with the local regressions. The local change does not replace hosted authentication with anonymous access. The owner's local-profile direction supersedes the earlier bridge-only identity exclusion for this PoC, as recorded in the plan.

## Crash inside COMMIT

Run from this checkout with pinned Bun and Apple clang:

```sh
bun scripts/local-proof/commit-crash.ts
```

The test compiles a disposable dyld interposer linked against the same system SQLite as Bun. Only the child receives it. On the production adapter's actual `COMMIT`, it installs SQLite's native commit callback. The callback emits a marker and stops inside SQLite; the parent requires that marker, sends SIGKILL, checks the termination signal, and reopens the real WAL database using the unmodified adapter. The old checkpoint must remain intact, integrity must pass, and a retry must survive a second reopen. Test files are removed in `finally`, with a ten-second marker timeout.

This is a process crash inside SQLite's commit operation before its durable completion, not an exception immediately before calling COMMIT and not a post-commit shutdown. It complements the paired proof's kill-after-commit/lost-acknowledgement test. It does not simulate power removal, every possible WAL byte boundary, or another OS/runtime. No test callback or fault flag is added to production storage.

## Validation and scope

Auth, hosted AI, and SQLite/shared-contract lane: 462 tests passed; final strengthened root lane: six passed. Workspace types passed. Native COMMIT proof passed repeatedly. The paired end-to-end proof covers pending restart, exact replay after lost response, duplicate no-redispatch, stale refusal, invalid credential, unauthorized workspace, approve/reject, reopened-cycle restart, worker restart and stopped backup/restore. Four answer wire attempts produce three logical settlements. Previous six dev-reproduced connector fixture failures are still documented baseline failures; this is not an all-green full-repository claim.

The December 3 native network audit in Who-Decides adds process-tree `connect`, `connectx`, `sendto`, `sendmsg` and `getaddrinfo` observation/denial below JavaScript. Each native entry point has a denied canary; Node, Bun and the disposable unsigned Chromium network-service process loaded the observer. Chromium NetLog independently identifies its IPv6 reachability probes. The probes are reported as blocked browser infrastructure attempts, never silently counted as zero. Required application HTTP/WebSocket paths have no external dependencies. A changed runtime or added native/connector/worker path requires fresh qualification; this is not proof against malicious direct syscalls.

See Who-Decides `docs/local-setup-acceptance.md` for exact source identities, counts, receipt hashes and the independent November 30 human acceptance record. Synthetic December 3 choices do not add human approval or authorize migration.
