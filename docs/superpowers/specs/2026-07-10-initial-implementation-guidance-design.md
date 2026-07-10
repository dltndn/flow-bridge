# Initial Implementation Guidance Design

## Goal

Restructure the finalized `flow-bridge` design into an implementation-oriented document hierarchy so an agent can build the MVP in dependency order without reading implementation code first.

The structure follows the useful parts of `cross-review`'s initial-build workflow while staying proportional to the smaller `flow-bridge` scope.

## Inputs And Constraints

- Treat `docs/etc/TECH-SPEC.md` as the approved design input for this documentation task.
- Use only the post and comment endpoints from `docs/etc/FLOW_API_SPECS.md` that the approved technical design references.
- Do not inspect existing implementation code while preparing the guidance.
- Preserve `docs/etc/` unchanged as archival source material.
- Do not create or require `docs/develop-logs/`; this repository is still in its initial build.
- Do not invent behavior outside the finalized technical design.

## Source Hierarchy

The resulting repository guidance will use this precedence:

1. Current user instruction.
2. Files under `docs/tech-specs/`.
3. `docs/plans/initial-implementation-plan.md` for task order and dependencies.
4. Initial-build handoff logs under `docs/implementaion-logs/`.
5. Existing code and tests.
6. Archived documents under `docs/etc/`.

When a lower-precedence source conflicts with a clear higher-precedence source, agents follow the higher-precedence source and record the mismatch when it affects implementation.

## Technical Specification Layout

Create a focused `docs/tech-specs/` set:

| File | Responsibility |
| --- | --- |
| `00-overview.md` | Source hierarchy, reading map, and core MVP decisions |
| `01-product-scope.md` | Goals, supported events, non-goals, and operating assumptions |
| `02-architecture.md` | Runtime shape, dependencies, synchronous processing model, and module boundaries |
| `03-bridge-core-and-storage.md` | `BridgeEvent`, dispatch flow, serialization, idempotency, SQLite schema, and partial-failure behavior |
| `04-gitea-webhook.md` | Endpoint, signature verification, event mapping, identifiers, payload fields, and templates |
| `05-flow-api-client.md` | Flow API boundary, request and response contracts, timeouts, retries, and errors |
| `06-configuration-and-operations.md` | Environment variables, startup validation, health check, Docker, and operating prerequisites |
| `07-project-structure-and-extensibility.md` | Intended NestJS layout, ownership, dependency direction, and new-source extension rules |
| `08-testing-and-mvp-acceptance.md` | Required tests, implementation priority, checkpoints, and end-to-end acceptance criteria |
| `09-risks-and-confirmed-assumptions.md` | Accepted failure windows, security and delivery risks, measured assumptions, and open non-blocking items |

These files become the implementation source of truth. They may reorganize and clarify the approved monolithic spec but must not change its decisions.

## Initial Implementation Plan

Create `docs/plans/initial-implementation-plan.md` with small, dependency-aware tasks grouped into three phases:

1. **Runtime, Flow, And Storage Foundation**
   - Scaffold the NestJS runtime, validated configuration, and health endpoint.
   - Implement the narrow Flow API client boundary.
   - Implement SQLite schema initialization and the thread/delivery store.
2. **Bridge Core And Gitea Integration**
   - Implement serialized bridge dispatch and idempotency behavior.
   - Implement Gitea signature verification, event mapping, identifiers, and templates.
   - Integrate the Gitea controller and module with the bridge core.
3. **Verification, Packaging, And Acceptance**
   - Add focused unit and end-to-end tests.
   - Add Docker packaging, Compose configuration, environment examples, and the root README.
   - Run the complete MVP acceptance checklist and record any manual-only validation.

Each task will state acceptance criteria, verification, dependencies, likely files, and estimated scope. A task is complete only after focused verification, review of the task diff, an implementation-log update, and a git commit. Independent tasks may be delegated only when their contracts and file ownership do not overlap.

## Initial-Build Handoff Logs

Create `docs/implementaion-logs/README.md`, preserving the repository spelling used by the reference workflow. It will define:

- the plan-first reading order;
- the minimum relevant spec and dependency-log retrieval rule;
- one preferred log file per plan phase;
- a task-entry template;
- required dependency, verification, risk, and next-worker fields;
- precedence rules for stale logs;
- commit and review expectations.

No phase log is created before implementation begins. The agent that starts work in a phase creates or updates its phase log.

## Root Agent Guidance

Populate `AGENTS.md` with:

- outcome-first and smallest-safe-change principles;
- task classification and risk-aware verification;
- a topic-to-spec routing map;
- explicit archive rules for `docs/etc/`;
- immutable MVP decisions that implementations must preserve;
- plan-task selection and dependency rules for initial implementation;
- initial-build implementation-log requirements;
- focused verification and honest reporting rules;
- task-diff review and commit requirements;
- final-response expectations.

The guidance must not require `develop-logs` during the initial build.

## Validation

The documentation change is complete when:

- all planned files exist and all relative links resolve;
- every finalized section of `docs/etc/TECH-SPEC.md` is represented in the new source-of-truth set;
- the Flow client contract matches the referenced create-post and create-comment API sections;
- the initial plan covers every implementation step and test named in the finalized design;
- `AGENTS.md`, the plan, and the implementation-log guide agree on source precedence and completion rules;
- no instruction points agents to `docs/develop-logs/`;
- Markdown structure and whitespace checks pass;
- the archived documents remain unchanged.

## Non-Goals

- Implementing application code or tests.
- Inspecting or reconciling existing application code.
- Changing the approved product behavior or architecture.
- Writing post-launch development-log guidance.
- Creating the root README before its implementation-plan task.
