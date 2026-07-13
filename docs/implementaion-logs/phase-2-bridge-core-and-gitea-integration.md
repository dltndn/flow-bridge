# Phase 2: Bridge Core And Gitea Integration

## Entry: 2026-07-13 Task 4

**Worker context:**
- Phase: Phase 2: Bridge Core And Gitea Integration
- Task: Task 4: Implement Bridge Events And Serialized Dispatch
- Plan: `docs/plans/initial-implementation-plan.md`
- Source specs reviewed:
  - `docs/tech-specs/02-architecture.md`
  - `docs/tech-specs/03-bridge-core-and-storage.md`
  - `docs/tech-specs/05-flow-api-client.md`
  - `docs/tech-specs/09-risks-and-confirmed-assumptions.md`
- Dependency logs reviewed:
  - Task 2 and Task 3 entries in `docs/implementaion-logs/phase-1-runtime-flow-and-storage-foundation.md`

**What was done:**
- Added the source-neutral discriminated `BridgeEvent` contract with required lazy-anchor material for comment events.
- Added singleton `BridgeService` dispatch with delivery deduplication, mapped/default project selection, thread anchor creation, lazy comment anchoring, and delivery completion after required Flow work.
- Serialized complete dispatch operations through a recoverable promise chain so one rejection does not block later queued work.
- Wired `BridgeService`, `ThreadStore`, and `FlowClient` through `BridgeModule` without reversing the documented dependency direction.
- Added focused isolated-SQLite and mocked-Flow tests for success, failure, idempotency, ordering, serialization, and queue recovery.

**Why it matters for the next worker:**
- Task 5 can map Gitea payloads into one stable source-neutral event contract without importing Flow or storage details.
- Task 6 can dispatch mapped events through one public bridge entry point and rely on failures propagating to HTTP 500 handling.

**Dependency impact:**
- Task 4 is complete and unblocks Task 5.
- The Integrated Webhook checkpoint remains blocked until Tasks 5 and 6 complete.

**Files touched:**
- `src/bridge/bridge-event.ts`
- `src/bridge/bridge.service.ts`
- `src/bridge/bridge.service.spec.ts`
- `src/bridge/bridge.module.ts`
- `src/bridge/thread-store.spec.ts`
- `docs/plans/initial-implementation-plan.md`
- `docs/implementaion-logs/phase-2-bridge-core-and-gitea-integration.md`

**Review:**
- Implementer: `/root/task4_terra` (requested `gpt-5.6-terra`; runtime model `runtime-unverified`)
- Reviewer: `/root/task4_sol` (requested `gpt-5.6-sol`; runtime model `runtime-unverified`; read-only sandbox unavailable, pre/post repository hashes matched)
- Overall disposition: `no blocking findings`
- Blocking feedback: None
- Non-blocking feedback: Test event builders use `Partial<BridgeEvent>` and assertions, which can weaken future compile-time fixture regression detection. Deferred because the production discriminated contract is correct, direct negative type cases cover the current contract, and the finding does not affect Task 4 behavior or acceptance.

**Verification completed:**
- [x] `npm test -- --runInBand src/bridge/bridge.service.spec.ts` passed 11 tests.
- [x] `npm test -- --runInBand` passed 5 suites and 47 tests.
- [x] `npm run build` passed.
- [x] Focused tests verified project routing, new and existing threads, lazy anchor order, duplicate delivery, failure delivery timing, anchor reuse, complete-operation serialization, and queue recovery.
- [x] `git diff --check` passed before staging.

**Not verified:**
- [ ] Node.js 22 runtime execution was unavailable; local verification used Node.js 25.6.0.
- [ ] Not performed: prohibited by user policy. No actual Gitea connection, Flow request, credential use, deployment, or runtime database was attempted; external side effects and multi-process behavior are not locally proven.

**Open risks or follow-ups:**
- The accepted Flow/SQLite crash windows and single-process-only serialization remain unchanged.
- Future test maintenance can replace asserted union builders with per-kind typed builders if fixture contract regressions become difficult to detect.

**Instructions for the next worker:**
- Read this Task 4 entry and the Task 5 Gitea specs before implementing signature verification and mapping.
- Preserve the exact `BridgeEvent` thread-key neutrality, required comment thread material, and payload-to-event boundary.
- Do not call Flow or SQLite directly from the Gitea source.

**Commit:**
- `This task commit (see git history)`

## Entry: 2026-07-13 Task 5

**Worker context:**
- Phase: Phase 2: Bridge Core And Gitea Integration
- Task: Task 5: Implement Gitea Signature Verification And Mapping
- Plan: `docs/plans/initial-implementation-plan.md`
- Source specs reviewed:
  - `docs/tech-specs/04-gitea-webhook.md`
  - `docs/tech-specs/09-risks-and-confirmed-assumptions.md`
- Dependency logs reviewed:
  - Task 4 entry in `docs/implementaion-logs/phase-2-bridge-core-and-gitea-integration.md`
  - Task 1 entry in `docs/implementaion-logs/phase-1-runtime-flow-and-storage-foundation.md`

**What was done:**
- Added raw-body HMAC-SHA256 verification with strict hex parsing, buffer-length checks before timing-safe comparison, and safe 401 failures.
- Added minimal Gitea payload and validated event types plus top-down payload recognition for supported PR, review, reviewer, and general-comment events.
- Added stable repository routing, number-only thread identity, delivery-header identity, and deterministic raw-body SHA-256 fallback.
- Added a narrow renderer seam so Task 5 returns final source-neutral `BridgeEvent` values while Task 6 retains centralized production template ownership.
- Added measured-fixture tests without modifying fixtures and clearly labeled synthetic merged and pure-issue variants.

**Why it matters for the next worker:**
- Task 6 can implement exact user-facing templates behind `GiteaEventRenderer` and assemble the authenticated controller without changing recognition or identifier rules.
- Malformed supported-looking payloads now produce bounded 400-compatible errors while unsupported source events remain successful no-ops.

**Dependency impact:**
- Task 5 is complete and unblocks Task 6.
- The Integrated Webhook checkpoint remains blocked until Task 6 integration and checkpoint verification complete.

**Files touched:**
- `src/sources/gitea/gitea-signature.guard.ts`
- `src/sources/gitea/gitea-signature.guard.spec.ts`
- `src/sources/gitea/gitea-event.mapper.ts`
- `src/sources/gitea/gitea-event.mapper.spec.ts`
- `src/sources/gitea/gitea.types.ts`
- `docs/plans/initial-implementation-plan.md`
- `docs/implementaion-logs/phase-2-bridge-core-and-gitea-integration.md`

**Review:**
- Implementer: `/root/task5_terra` (requested `gpt-5.6-terra`; runtime model `runtime-unverified`)
- Reviewer: `/root/task5_sol` (requested `gpt-5.6-sol`; runtime model `runtime-unverified`; read-only sandbox unavailable, pre/post repository hashes matched)
- Initial overall disposition: `blocking findings present`
- Blocking feedback: Non-null malformed PR, issue, or comment containers could fall through as unsupported. Resolved by distinguishing absent/null unsupported collisions from malformed present supported shapes and adding focused tests.
- Reassessed feedback: The reviewer initially required `pull_request` for `is_pull: true` general comments. Root cited the higher-precedence recognition rule, general-comment field list, lazy issue-anchor template, and risk assumptions; the same reviewer withdrew the finding because requiring the object would narrow the documented contract.
- Final overall disposition after Terra fix, Root verification, and same-Sol rereview: `no blocking findings`
- Non-blocking feedback: None

**Verification completed:**
- [x] `npm test -- --runInBand src/sources/gitea/gitea-signature.guard.spec.ts src/sources/gitea/gitea-event.mapper.spec.ts` passed 2 suites and 35 tests after remediation.
- [x] `npm test -- --runInBand` passed 7 suites and 82 tests after remediation.
- [x] `npm run build` passed after remediation.
- [x] Existing measured fixture diff was empty; merged and pure issue-comment cases remained synthetic test variants.
- [x] Whitespace, production logging, secret-exposure, and Gitea event-header dependency scans found no issues.

**Not verified:**
- [ ] Node.js 22 runtime execution was unavailable; local verification used Node.js 25.6.0.
- [ ] Not performed: prohibited by user policy. No actual Gitea delivery, signature, server access, webhook configuration, Flow request, credential use, or deployment was attempted; real payload variation remains a rollout risk.

**Open risks or follow-ups:**
- The merged-close and pure-issue-comment shapes remain accepted non-blocking assumptions until real deliveries are measured and fixtures are updated through the spec process.
- The signature guard and mapper are not yet assembled into an HTTP endpoint; Task 6 owns that integration.

**Instructions for the next worker:**
- Implement exact centralized templates through `GiteaEventRenderer`, preserving optional content omission and final length limits.
- Assemble the guard, mapper, bridge dispatch, and controller without reading event-name headers or bypassing `BridgeService`.
- Keep unsupported events at 200/no dispatch, malformed supported events at 400, signature failures at 401, and final bridge failures at 500.

**Commit:**
- `This task commit (see git history)`
