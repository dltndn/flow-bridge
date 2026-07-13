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
