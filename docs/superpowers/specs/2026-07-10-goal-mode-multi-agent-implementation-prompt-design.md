# Goal-Mode Multi-Agent Implementation Prompt Design

## Goal

Create one reusable prompt that runs the complete `flow-bridge` initial implementation plan as a Codex Goal. The root Goal agent coordinates Task 1 through Task 9, delegates implementation to GPT-5.6 Terra subagents, delegates review to GPT-5.6 Sol subagents, and repeats a per-task feedback loop until the locally verifiable MVP is complete.

The prompt must preserve the repository's existing source hierarchy, task dependencies, implementation-log requirements, review requirements, and commit boundaries.

## Codex Behavior Used By The Prompt

The prompt relies on current documented Codex behavior:

- Goals are thread-scoped, persistent objectives with evidence-based completion and safe continuation boundaries.
- Direct prompt instructions can require subagent delegation.
- Subagent model choice can be steered in the prompt or pinned in a custom agent configuration.
- `gpt-5.6-terra` is an available balanced model and `gpt-5.6-sol` is the frontier GPT-5.6 model.
- Subagents inherit the parent sandbox unless a custom agent configuration overrides it.
- Write-heavy parallel agents require caution because overlapping edits create conflicts.

Sources:

- `https://developers.openai.com/cookbook/examples/codex/using_goals_in_codex`
- `https://learn.chatgpt.com/docs/agent-configuration/subagents`
- `https://developers.openai.com/api/docs/models/gpt-5.6-sol`
- `https://developers.openai.com/api/docs/models/gpt-5.6-terra`

## Goal Completion Contract

The Goal is complete only when:

1. Tasks 1 through 9 in `docs/plans/initial-implementation-plan.md` are complete in dependency order.
2. Each task meets its acceptance criteria using allowed local evidence.
3. Each task has completed a Terra implementation and Sol review feedback loop.
4. Blocking review findings are resolved and re-reviewed.
5. Required local verification is complete or a forbidden external check is explicitly recorded as prohibited by user policy.
6. The correct phase implementation log and plan/checkpoint checkboxes are accurate.
7. Each task has its own git commit containing the task artifacts and handoff entry.
8. The final local test, build, Docker, Compose, browser, persistence, and tracked-secret checks that apply to the project pass.
9. The working tree is clean and the final report lists task commits, verification evidence, prohibited checks, and remaining rollout risks.

The current user instruction counts as approval of the written implementation plan for technical implementation. It does not authorize internal rollout, production deployment, or external Gitea/Flow verification.

## Agent Roles

### Root Goal Coordinator

The root agent owns orchestration and evidence, not application implementation.

It must:

- read `AGENTS.md`, the initial plan, the implementation-log guide, routed specs, and relevant dependency logs;
- select one unblocked task at a time;
- spawn a fresh Terra implementer and a fresh Sol reviewer for each task;
- wait for each delegated result before advancing the task state;
- run independent local verification after Terra changes and after review-driven fixes;
- route every blocking Sol finding back to the same Terra agent;
- request another Sol review after fixes;
- update plan checkboxes and the phase log only when evidence supports completion;
- create the task commit;
- continue to the next task until Task 9 is technically complete;
- mark the Goal complete only after auditing the full completion contract.

The root agent must not directly edit application code, tests, Docker artifacts, runtime configuration, fixtures, or task-owned README content. It may edit the initial plan checkboxes and implementation logs, stage reviewed task changes, and commit them.

### Terra Implementer

For each task, spawn a new implementation subagent using exactly:

```text
model: gpt-5.6-terra
model_reasoning_effort: high
sandbox: workspace-write inherited from the parent unless a safer project policy applies
```

The Terra agent owns task-scoped implementation artifacts, including production code, tests, Docker/Compose files, examples, fixtures when the plan requires them, and Task 8 README content.

Its instructions must include:

- exact phase and task number;
- task description, acceptance criteria, verification, dependencies, and likely files;
- routed source-of-truth specs and relevant dependency-log conclusions;
- smallest-safe-change and no-unrelated-refactor rules;
- the external-service prohibition;
- requirement to run focused allowed verification;
- requirement to return changed files, commands run, results, skipped checks, assumptions, and residual risks;
- requirement not to commit or alter plan/log completion state unless the root explicitly asks.

When Sol reports blocking findings, send them to the same Terra agent as a follow-up. Terra fixes only validated findings, reruns affected checks, and returns updated evidence.

If the environment cannot select `gpt-5.6-terra`, the root stops and reports the model-selection blocker. It must not silently substitute another model or implement the code itself.

### Sol Reviewer

For each task, spawn a new reviewer subagent using exactly:

```text
model: gpt-5.6-sol
model_reasoning_effort: high
sandbox: read-only
```

The Sol agent reviews the focused task diff against:

- current user constraints;
- `AGENTS.md`;
- routed tech specs;
- the exact plan task and acceptance criteria;
- relevant dependency-log contracts;
- test evidence and prohibited external-test policy.

Sol must not edit files, stage changes, commit, or broaden the task. It returns findings ordered by severity, with file/line references, impact, and a concrete expected correction. It must distinguish:

- blocking findings: correctness, security, secret handling, public contract, persistence, concurrency, task acceptance, missing required tests, or dependency violations;
- non-blocking findings: worthwhile follow-ups that do not prevent the task contract from being satisfied;
- no findings: explicit approval based on the inspected diff and evidence.

If the environment cannot select `gpt-5.6-sol` or cannot enforce read-only review, the root stops and reports the blocker. It must not silently substitute another model or treat its own inspection as the required Sol review.

## Per-Task Feedback Loop

For Task `N`:

1. Confirm every dependency and preceding checkpoint.
2. Read only the task's routed specs and relevant logs.
3. Record the task's pre-change commit and working-tree state.
4. Spawn the fresh Terra implementer with the bounded task packet.
5. Wait for Terra to finish; inspect its summary and diff.
6. Run the task's allowed local verification independently.
7. If implementation or verification is incomplete, send concrete failures to the same Terra agent and repeat steps 5-6.
8. Spawn the fresh read-only Sol reviewer with the exact diff, specs, acceptance criteria, and verification evidence.
9. Wait for Sol's findings.
10. If blocking findings exist, evaluate them against the repository, send valid findings to the same Terra agent, rerun affected verification, and ask the same Sol reviewer to re-review.
11. Repeat step 10 until Sol reports no blocking findings.
12. Record deferred non-blocking findings and their rationale in the phase log.
13. Update the implementation log and only the evidence-backed plan/checkpoint checkboxes.
14. Review the staged diff for unrelated files and secrets.
15. Commit the task and record its hash in the root progress ledger.
16. Close the task's Terra and Sol agents, then continue to the next unblocked task.

If the same blocking condition survives three complete Terra-fix/Sol-review cycles, stop the Goal as blocked with the attempts, evidence, exact blocker, and user input or environmental change needed. Do not weaken tests, acceptance criteria, model requirements, or safety rules to escape the loop.

## Sequencing And Parallelism

Use sequential task execution even where the plan permits optional parallelism. Fresh Task-specific pairs reduce context pollution, overlapping writes, and commit coordination risk.

Do not spawn implementers for future dependent tasks. Do not run two write-capable Terra agents at the same time. Read-only supporting exploration is unnecessary unless a specific task becomes blocked and the user authorizes expanding the agent set.

## Testing And External-Service Policy

### Allowed

- unit tests;
- integration and HTTP end-to-end tests;
- stored Gitea fixtures already present in the repository;
- locally generated synthetic fixtures that contain no real secrets;
- mocked or stubbed Gitea webhook requests;
- mocked/stubbed Flow HTTP responses;
- in-memory or temporary SQLite;
- local Docker image builds and Docker Compose checks;
- local persistence and health-check smoke tests;
- localhost-only browser tests against the local application and mocks;
- local static secret scans;
- package registry or Docker registry access when needed for dependencies and separately permitted by the environment.

### Forbidden

- connecting to any real Gitea server;
- registering, modifying, delivering, or resending a real Gitea webhook;
- authenticating to Gitea or requesting a Gitea credential;
- connecting to the real Flow API or Flow web application for testing;
- creating, editing, or deleting real Flow posts or comments;
- using, requesting, reading, or exposing a real `GITEA_WEBHOOK_SECRET` or `FLOW_API_KEY`;
- sending real project IDs, repository data, payloads, or credentials to an external service;
- deploying the application to an internal, staging, or production environment;
- weakening the prohibition because a plan item mentions a manual smoke test.

The prohibition applies to root and every subagent. It overrides plan language that otherwise allows explicitly authorized real Flow smoke tests.

For a plan or acceptance item that would require a forbidden check:

1. Do not perform it.
2. Validate the contract with local mocks, fixtures, or a local fake server where defensible.
3. Record `Not performed: prohibited by user policy` and explain the remaining rollout risk.
4. Do not request real credentials or ask for an exception during this Goal.

Browser tooling may target only localhost or loopback addresses owned by this test run. It must not navigate to a Gitea or Flow host.

## Commit And Handoff Policy

- Preserve unrelated user changes.
- One implementation-plan task produces one task commit after Sol review passes.
- The root owns staging and commit creation.
- Include task artifacts, tests, implementation-log entry, and evidence-backed plan/checkpoint updates in that commit.
- Follow `docs/implementaion-logs/README.md` for the self-referential commit convention.
- Do not amend merely to add the task commit hash to its own log entry.
- Never commit secrets, runtime data, generated SQLite databases, dependency caches, or browser artifacts unless explicitly required and safe.

## Root Progress Ledger

The prompt will require the root agent to maintain an in-thread ledger containing:

- active Goal objective;
- current phase/task;
- dependency status;
- Terra agent identity and model;
- Sol agent identity and model;
- latest verification evidence;
- feedback-loop iteration count;
- task commit hash;
- prohibited checks and residual risk;
- next unblocked task.

The ledger is coordination state, not a replacement for repository implementation logs.

## Final Report

When the technical Goal completion contract is satisfied, report:

- Tasks 1-9 and their commit hashes;
- automated verification commands and results;
- Docker, Compose, persistence, health, and localhost browser evidence;
- every prohibited Gitea/Flow/external deployment check;
- confirmation that no real credentials were requested or used;
- remaining rollout-only risks and required future human actions;
- final working-tree status.

Do not claim that real Gitea delivery, Flow post/comment creation, or internal rollout works. State only what local evidence proves.

## Prompt Form

The final artifact will be a Korean copy-paste prompt with:

1. a `/goal` objective line;
2. authoritative repository inputs;
3. role and exact model assignments;
4. the per-task feedback-loop algorithm;
5. external-service prohibitions;
6. completion, blocker, commit, and reporting rules.

It will be self-contained enough to paste into the current `flow-bridge` Codex task without additional orchestration instructions.

## Validation

The final prompt is valid when it:

- names `AGENTS.md`, the exact plan path, implementation-log guide, and tech-spec directory;
- assigns implementation only to `gpt-5.6-terra` and review only to `gpt-5.6-sol`;
- keeps Sol read-only and routes fixes back to Terra;
- requires fresh Task-specific agents and sequential Task 1-9 progression;
- defines evidence-based Goal completion and a three-cycle repeated-blocker stop;
- requires local re-verification after every fix;
- requires per-task logging, checklist updates, and commits;
- allows localhost browser tests but forbids all real Gitea/Flow access and deployment;
- forbids credentials and silent model substitution;
- does not authorize the root to implement code;
- records forbidden checks honestly without presenting them as passed.

## Non-Goals

- Running the Goal now.
- Creating custom agent TOML files.
- Modifying `AGENTS.md`, the initial implementation plan, or tech specs.
- Implementing any application task.
- Accessing Gitea, Flow, or an internal deployment environment.
