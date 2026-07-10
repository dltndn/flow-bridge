# Initial Implementation Logs Guide

## Purpose

This directory stores handoff-oriented logs for work performed against `docs/plans/initial-implementation-plan.md` during the first `flow-bridge` build.

Each entry should let the next worker answer:

1. Which phase and task was completed or attempted?
2. Which specs and dependency logs shaped the work?
3. What changed, and which downstream task is now unblocked?
4. What was verified, skipped, or left risky?
5. What must the next worker preserve or investigate?

The goal is not a full changelog or a pasted diff. It is a compact dependency-sensitive handoff.

## Required Workflow

Before non-trivial work on an initial-plan task:

1. Read this guide.
2. Read `docs/plans/initial-implementation-plan.md`.
3. Identify the exact phase and task.
4. Confirm that every dependency and preceding checkpoint is complete.
5. Read the smallest routed spec set named by the task.
6. Read the latest entry in the current phase log, if one exists.
7. Read entries for direct dependency tasks and earlier shared contracts that affect the task.
8. Apply still-current findings before editing.

After finishing the task:

1. Complete its acceptance criteria and verification.
2. Request focused subagent review of the task diff.
3. Resolve blocking review feedback and rerun affected checks.
4. Create or update the relevant phase log.
5. Record dependency impact, verification, skipped checks, risks, and next-worker instructions.
6. Update plan and checkpoint checkboxes only when completion evidence exists.
7. Commit the task changes and log entry together.

The documentation setup that creates the plan and this guide occurs before Task 1 and does not require a phase log.

## Source Precedence

When sources conflict, follow:

1. Current user instruction.
2. `docs/tech-specs/`.
3. `docs/plans/initial-implementation-plan.md`.
4. Existing implementation logs.
5. Existing code and tests.
6. Archived material.

Do not silently follow a stale log. State the mismatch in the new entry, follow the higher-precedence source, and note downstream impact.

## How To Select Dependency Logs

Start from the current plan task and read only logs that can change implementation decisions:

- same phase: the latest entry and any entry touching the same module or contract;
- direct dependencies: the entries for every task listed in the plan dependency field;
- shared foundation: earlier entries that changed configuration, module assembly, `BridgeEvent`, Flow client behavior, SQLite schema, dispatch ordering, signature verification, fixtures, or deployment paths used by the task.

Do not read every log by default. Expand only when a referenced dependency or changed shared contract requires it.

## Phase Log Map

Prefer one file per phase:

| Phase log | Plan tasks |
| --- | --- |
| `phase-1-runtime-flow-and-storage-foundation.md` | Task 1: Runtime, configuration, and health; Task 2: Flow client; Task 3: SQLite storage |
| `phase-2-bridge-core-and-gitea-integration.md` | Task 4: Bridge dispatch; Task 5: Gitea signature and mapper; Task 6: Templates and webhook integration |
| `phase-3-verification-packaging-and-acceptance.md` | Task 7: Cross-module tests; Task 8: Docker and README; Task 9: MVP acceptance |

If a phase file becomes difficult to scan, split by task while preserving exact task numbers, for example:

```text
phase-2-task-5-gitea-signature-and-mapping.md
```

## Relationship To The Plan

The plan defines:

- task boundaries;
- dependency order;
- acceptance criteria;
- required verification;
- checkpoints;
- resolved implementation decisions.

The logs add:

- what actually happened;
- what was learned from implementation and tests;
- which dependency contract was satisfied or changed;
- which verification was skipped and why;
- what remains risky for later tasks.

Logs cannot silently redefine product behavior. When implementation reveals a missing or incorrect spec decision, update the source-of-truth spec through an explicitly reviewed documentation change before continuing behavior-changing code.

## Entry Template

```md
# Phase 1: Runtime, Flow, And Storage Foundation

## Entry: YYYY-MM-DD Task 1

**Worker context:**
- Phase: Phase 1: Runtime, Flow, And Storage Foundation
- Task: Task 1: Scaffold Runtime, Configuration, And Health
- Plan: `docs/plans/initial-implementation-plan.md`
- Source specs reviewed:
  - `docs/tech-specs/00-overview.md`
  - `docs/tech-specs/06-configuration-and-operations.md`
- Dependency logs reviewed:
  - None

**What was done:**
- [Short factual summary]
- [Short factual summary]

**Why it matters for the next worker:**
- [Contract, invariant, or behavior that a dependent task must preserve]

**Dependency impact:**
- [Dependency satisfied, changed, or introduced]
- [Downstream task unblocked or still blocked]

**Files touched:**
- `path/to/file`
- `path/to/test`

**Review:**
- Reviewer: [subagent task or identifier]
- Blocking feedback: [resolved item or None]
- Non-blocking feedback: [item, deferred reason, or None]

**Verification completed:**
- [x] `[Command or check that actually passed]`
- [x] [Manual or structural verification]

**Not verified:**
- [ ] [Skipped check and concrete reason]

**Open risks or follow-ups:**
- [Risk or follow-up, or None]

**Instructions for the next worker:**
- [What to read first]
- [What contract to preserve]
- [What assumption is safe or unsafe]

**Commit:**
- `This task commit (see git history)`
```

## Commit Reference Convention

The log entry normally ships in the same commit as the task changes, so it cannot contain its own final hash without rewriting history. Use:

```text
This task commit (see git history)
```

This means the commit containing the log entry is the task commit. Git history provides the exact hash.

Use an explicit short hash only when documenting an already-existing dependency commit or when a separate follow-up log entry refers to a prior commit.

Use `Not created` only when:

- the user explicitly prohibited a commit;
- commit creation failed, with the concrete error recorded;
- the change is pre-Task-1 documentation setup or a trivial documentation correction that does not require a phase log.

Do not amend or create a hash-only correction commit merely to replace `This task commit (see git history)`.

## Review Rules

- Request review after implementation and focused verification, before the task commit.
- Give the reviewer the exact task, acceptance criteria, relevant specs, and diff scope.
- Resolve all correctness, security, data-safety, public-contract, and dependency-blocking feedback.
- Document non-blocking feedback that is intentionally deferred and why it does not block the task.
- Rerun affected checks after changing code in response to review.
- Do not treat review as proof that unrun tests passed.

## Writing Rules

- Write entries in English.
- Preserve file names, identifiers, environment variables, commands, and error names exactly.
- State facts and dependency impact, not a narrative of terminal activity.
- Record actual verification commands and results without long transcripts.
- Distinguish skipped verification from passed verification.
- Mention when an earlier log affected the solution.
- Mention when a stale log was not followed because a higher-precedence source changed.
- Never record webhook secrets, Flow API keys, raw authorization headers, or sensitive unredacted payloads.

## What Must Be Captured

For every non-trivial plan task, capture:

- exact phase and task number;
- source specs and dependency logs read before work;
- work completed and why it matters;
- dependency and downstream-task impact;
- files changed;
- review identity and feedback disposition;
- verification completed;
- verification skipped and why;
- open risks and follow-ups;
- instructions for the next worker;
- task commit reference.

## What Not To Write

- Long command transcripts.
- Generic claims such as "implemented feature".
- A restatement of the whole plan or diff.
- Secrets, API keys, signatures, or full sensitive payloads.
- Unverified claims that tests or external calls succeeded.
- Notes unrelated to the current task or its dependents.

## Before Final Response

- [ ] Task acceptance criteria are satisfied.
- [ ] Focused verification ran or skipped checks have concrete reasons.
- [ ] Subagent review completed and blocking feedback is resolved.
- [ ] Relevant checks were rerun after review-driven changes.
- [ ] Phase log and plan checkboxes are accurate.
- [ ] Unrelated working-tree changes are excluded.
- [ ] Task commit exists unless explicitly prohibited or failed.
- [ ] Final response includes the commit hash and remaining risks.

## Minimum Handoff Standard

Leave enough information that the next worker can start from the plan and logs without re-reading the entire previous diff. A useful entry answers:

1. What contract is now implemented?
2. Which dependency is satisfied?
3. What evidence supports completion?
4. What must the next task preserve or still verify?
