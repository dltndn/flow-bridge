# flow-bridge 기술 명세 (TECH-SPEC)

> **문서 상태: 확정** — Flow API 스펙과 Gitea 웹훅 실측(2026-07-10, §13)이 반영된 SSOT다.
>
> 구현 작업자는 이 문서만으로 작업을 진행한다.
> 문서와 코드가 어긋나는 변경이 필요하면 이 문서를 먼저 갱신한 뒤 코드를 수정한다.
> Flow API 상세는 [FLOW_API_SPECS.md](./FLOW_API_SPECS.md)를 참조한다.

## 1. 개요

### 1.1 배경과 목표

사내 Gitea는 PR 생성·리뷰·코멘트 등의 알림을 이메일로 발송해 수신함이 난잡해진다.
flow-bridge는 Gitea webhook을 수신해 사내 협업도구 **Flow**의 프로젝트 게시글·댓글로
전달하는 브리지 서버다.

핵심 목표:

1. Gitea PR 관련 알림을 이메일 대신 Flow에서 받는다.
2. **PR(또는 이슈) 1건 = Flow 게시글 1건.** 후속 이벤트(리뷰, 코멘트, 머지 등)는 해당
   게시글의 댓글로 단다. 이벤트마다 게시글을 만들면 Flow 피드가 이메일처럼 다시
   난잡해지므로 스레드 구조를 유지하는 것이 이 프로젝트의 요체다.
3. Gitea 외 다른 알림 소스(CI, 모니터링 등)를 **모듈 추가만으로** 붙일 수 있는 구조.

### 1.2 비목표 (Non-goals)

사내에서 간단히 쓰는 도구이므로 아래는 만들지 않는다.

- 프로덕션급 기능: 메시지 큐, 수평 확장, 관리 UI, 메트릭 대시보드
- Flow → Gitea 역방향 동기화
- Gitea 사용자 ↔ Flow 사용자 매핑 및 멘션 (v2 후보)
- Flow 업무(task)·일정·할일 생성 — 일반 게시글과 댓글만 사용한다
- 앵커 게시글 제목 동기화 — PR 제목이 나중에 수정(edited)돼도 반영하지 않는다 (v2 후보)
- Gitea 이메일 알림 끄기 — 각자 Gitea 계정 설정에서 처리할 일이다

### 1.3 처리 대상 이벤트 (v1 확정)

| 대상 | 포함 여부 |
| --- | --- |
| PR 라이프사이클 (opened / closed / merged / reopened) | ✅ |
| PR 리뷰 (승인 / 변경 요청 / 리뷰 코멘트 / 리뷰어 지정) | ✅ |
| 이슈·PR 일반 댓글 | ✅ |
| 이슈 라이프사이클 (opened / closed) | ❌ 무시 |
| PR 동기화 — 새 커밋 push (`pull_request_sync`) | ❌ 무시 |
| push, 릴리스, 위키 등 그 외 전부 | ❌ 무시 |

이슈 라이프사이클은 다루지 않지만 이슈 **댓글**은 다룬다. 앵커 게시글이 없는 이슈에
댓글 이벤트가 오면 §5의 지연 생성 규칙으로 앵커 게시글을 먼저 만든다. 그 결과
Flow에 "이슈 앵커 게시글은 있는데 열림/닫힘 소식은 없는" 스레드가 생길 수 있는데,
이는 의도된 선택이다 — 이슈 알림 소음을 줄이는 쪽을 댓글 맥락 완결성보다 우선한다.

## 2. 기술 스택

| 항목 | 선택 | 이유 |
| --- | --- | --- |
| 런타임 | Node.js 22 LTS | |
| 프레임워크 | NestJS 11 + TypeScript 5 | 요구사항 |
| 저장소 | SQLite (`better-sqlite3`) | 단일 프로세스 로컬 저장에 충분. 동기 API라 코드가 단순. 테이블 2개뿐이므로 ORM 없이 SQL 직접 사용 |
| HTTP 클라이언트 | Node 내장 `fetch` | 의존성 최소화. Flow API 호출은 단순 POST 2종뿐 |
| 설정 | `@nestjs/config` + `.env` | |
| 테스트 | Jest + supertest (Nest 기본) | |
| 배포 | Docker (node:22-bookworm-slim) | alpine(musl)은 `better-sqlite3` 네이티브 빌드가 자주 깨진다 (§15) |

## 3. 전체 아키텍처

```
                 ┌─ Sources (인그레스) ─┐   ┌── Core (브리지) ──┐   ┌─ Egress ─┐
Gitea ─webhook─▶ │ GiteaController      │──▶│ BridgeService     │──▶│ FlowClient│──▶ Flow API
                 │  서명검증 → 이벤트매핑 │   │  중복제거          │   └──────────┘
(향후)           ├──────────────────────┤   │  스레드 매핑·지연생성 │
Jenkins ─────▶   │ JenkinsController …  │   │  ThreadStore(SQLite)│
                 └──────────────────────┘   └────────────────────┘
```

계층별 책임:

- **Sources**: 소스별 웹훅 수신, 소스별 인증(서명 검증), 소스 payload →
  `BridgeEvent` 변환. **소스 하나 = NestJS 모듈 하나** (`src/sources/<name>/`).
- **Core**: `BridgeEvent`를 받아 중복 제거 → 스레드 조회/생성 → Flow 호출을
  오케스트레이션한다. 소스가 무엇인지 전혀 모른다.
- **Egress**: Flow API 호출을 캡슐화한다. Flow의 필드명·인증·재시도는 여기 안에만 존재한다.

의존 방향은 `sources → bridge → flow` 단방향이다. 역방향 의존은 금지.

처리 모델은 **동기 처리**다. 웹훅 요청 안에서 Flow API까지 호출하고 결과로 응답한다.
Flow 호출은 요청당 최대 2회(게시글 + 댓글)라 지연이 짧고, 실패 시 5xx를 돌려주면
Gitea 웹훅 delivery 로그에 실패가 남아 수동 재전송으로 복구할 수 있다. 큐·재시도
데몬을 두는 것보다 단순하고 운영 가시성이 좋다.

## 4. 핵심 도메인 모델

```ts
// src/bridge/bridge-event.ts
export interface BridgeEvent {
  /** 어댑터 식별자. 예: 'gitea' */
  source: string;
  /** 소스가 부여한 전송 고유 ID. (source, deliveryId)가 중복 수신 방지 키 */
  deliveryId: string;
  /** Flow 프로젝트 매핑 키. gitea는 'owner/repo' (§9 FLOW_PROJECT_MAP) */
  routingKey: string;
  /** 스레드 식별자. 예: 'gitea:owner/repo:42' */
  threadKey: string;
  kind: 'thread' | 'comment';
  /** 앵커 게시글 정보. kind와 무관하게 항상 채운다 — 지연 생성(§5)에 필요 */
  thread: {
    title: string;
    body: string;
  };
  /** kind === 'comment'일 때 필수 */
  comment?: {
    body: string;
  };
}
```

설계 포인트:

- **comment 이벤트에도 `thread` 정보를 항상 담는다.** 앵커 게시글이 없으면 즉시 만들고
  댓글을 달 수 있으므로(지연 생성), 서버 다운타임 중 `PR opened`를 놓쳐도 이후
  이벤트부터는 정상 동작한다.
- `threadKey`와 `deliveryId`는 소스 어댑터가 생성하며, `threadKey`는 `source` 접두어를
  포함해 전역 유일해야 한다.

## 5. 처리 흐름 — `BridgeService.dispatch(event)`

```
1. deliveries에 (source, deliveryId)가 있으면 → 아무것도 안 하고 성공 반환 (중복 수신)
2. threads에서 threadKey로 Flow postId 조회
3. kind === 'thread':
     매핑 없음 → projectId 결정* → FlowClient.createPost(thread.title, thread.body)
                → threads에 (threadKey, postId, projectId) 저장
     매핑 있음 → 아무것도 안 함 (재전송 멱등성)
   kind === 'comment':
     매핑 없음 → 위와 같이 앵커 게시글을 먼저 생성 (지연 생성)
     이어서   → FlowClient.createComment(postId, comment.body)
4. deliveries에 (source, deliveryId) 기록
5. 도중 실패 시 deliveries에 기록하지 않고 예외 전파 → 컨트롤러가 500 응답
   (Gitea에서 수동 재전송하면 처음부터 다시 수행되고, 1·3의 멱등성 덕분에 안전)

* projectId 결정: FLOW_PROJECT_MAP[routingKey] → 없으면 FLOW_DEFAULT_PROJECT_ID
```

**동시성 — 같은 threadKey 레이스 차단**: Nest는 요청을 병렬로 처리하므로, 앵커가
없는 상태에서 같은 PR의 웹훅 두 개가 거의 동시에 도착하면 둘 다 매핑 없음으로
판단해 앵커 게시글이 2개 생기고 스레드가 갈라질 수 있다. 이를 막기 위해
`dispatch`는 **전역 직렬 큐**(promise 체인 한 줄)로 실행한다. 트래픽이 웹훅
수준이라 직렬화로 인한 처리량 손실은 무시할 수 있고, threadKey 단위 락보다
구현이 단순하다.

## 6. Gitea 어댑터 (`src/sources/gitea/`)

### 6.1 엔드포인트와 Gitea 설정

- 엔드포인트: `POST /webhooks/gitea`
- Gitea 쪽 설정(운영 절차): **조직 단위 웹훅**으로 걸면 저장소마다 반복 설정이 필요
  없다. 타입 Gitea, 메서드 POST, Content-Type `application/json`, Secret에
  `GITEA_WEBHOOK_SECRET`과 같은 값. 트리거 이벤트는 전체 선택해도 무방하다 —
  서버가 미지원 이벤트를 200으로 무시한다.

### 6.2 서명 검증 — `GiteaSignatureGuard`

- Gitea는 `X-Gitea-Signature` 헤더에 **원시 요청 본문의 HMAC-SHA256 hex**
  (키: webhook secret)를 담아 보낸다.
- 검증 실패·헤더 누락 → 401.
- 구현 주의: 원시 본문이 필요하므로 `NestFactory.create(AppModule, { rawBody: true })`
  로 부팅하고 `req.rawBody`를 사용한다. 비교는 `crypto.timingSafeEqual`로 하되,
  이 함수는 두 버퍼의 길이가 다르면 throw하므로 길이를 먼저 비교해 다르면 즉시
  실패 처리한다.

### 6.3 이벤트 매핑 — `GiteaEventMapper`

매퍼는 **payload 판별 기반**이다. 실측(§13-2) 결과 payload의 `action`과 소수 필드만으로
대상 이벤트를 전부 구분할 수 있음이 확인됐다. `X-Gitea-Event`/`X-Gitea-Event-Type`
헤더에 의존하지 않으므로 Gitea 버전별 헤더 차이 문제가 발생하지 않는다. 헤더는
deliveryId와 로깅에만 사용한다.

판별 규칙 — 위에서 아래로 첫 매치 (실측 fixture: `test/fixtures/gitea/`):

| 판별 조건 (payload) | kind | 내용 |
| --- | --- | --- |
| `action=opened` ∧ `pull_request` 존재 | thread | PR 앵커 게시글 생성 |
| `action=reopened` ∧ `pull_request` 존재 | comment | 다시 열림 |
| `action=closed` ∧ `pull_request.merged=true` | comment | 머지됨 |
| `action=closed` ∧ `pull_request` 존재 (merged=false) | comment | 닫힘 |
| `action=review_requested` | comment | 리뷰어 지정 |
| `action=review_request_removed` | — | 무시 |
| `action=reviewed` ∧ `review.type=pull_request_review_approved` | comment | 승인 |
| `action=reviewed` ∧ `review.type=pull_request_review_rejected` | comment | 변경 요청 |
| `action=reviewed` ∧ `review.type=pull_request_review_comment` | comment | 리뷰 코멘트 |
| `action=created` ∧ `comment`·`issue` 존재 | comment | 일반 댓글 (PR·이슈 공통) |
| 그 외 전부 | — | 무시 — `null` 반환, 컨트롤러는 200 응답 |

실측으로 확인된 판별 근거:

- 리뷰 제출 3종(승인·변경 요청·리뷰 코멘트)은 **모두 `action: "reviewed"`로 오고
  `review.type`이 유일한 판별자**다. `review.content`는 승인처럼 빈 문자열일 수 있다.
- 일반 댓글은 PR에 단 것이어도 **issue 형태 payload**(`issue` 객체 + `comment` +
  `is_pull: true`)로 온다. 판별 규칙과 threadKey가 이슈/PR 타입과 무관하므로 순수
  이슈 댓글도 같은 규칙으로 처리된다.
- 이슈 열림/닫힘, PR 담당자 지정, 댓글 edited·deleted 등은 위 규칙에 매치되지 않아
  자동으로 무시된다.

**threadKey 규칙**: `gitea:{repository.full_name}:{number}` — PR 이벤트는
`pull_request.number`, 댓글 이벤트는 `issue.number`를 쓴다.

- 이슈/PR 타입을 threadKey에 넣지 않는다. Gitea는 저장소 안에서 이슈와 PR이 번호
  시퀀스를 공유하므로 번호만으로 유일하다. 댓글 payload는 PR 댓글이어도 issue
  형태로 오기 때문에(실측 확인), 타입을 넣으면 같은 PR의 스레드가 갈라지는 버그가
  생긴다. 번호만 쓰는 것이 이를 원천 차단한다.

**deliveryId**: `X-Gitea-Delivery` 헤더 값. 헤더가 없으면 원시 요청 본문의 SHA-256
해시를 대신 사용한다 — 중복 방지 동작은 동일하다.

payload에서 사용하는 필드 (실측 fixture 기준, `gitea.types.ts`에 이 필드만 선언):

- 공통: `action`, `repository.full_name`, `sender.{login,full_name}`
- PR 이벤트: `pull_request.{number,title,body,html_url,user,merged,head.ref,base.ref}`
- 리뷰 제출: `review.{type,content}`
- 리뷰어 지정: `requested_reviewer.{login,full_name}`
- 댓글: `issue.{number,title,html_url,user}`, `comment.{body,html_url,user}`, `is_pull`

### 6.4 메시지 템플릿 — `gitea-templates.ts`

문구는 전부 이 파일 한 곳에 함수로 모은다. 문구 수정 = 이 파일만 수정.

앵커 게시글 (PR):

```
title: [owner/repo] PR #42 · {pr.title}
body:
  작성자: {user}
  브랜치: {head.ref} → {base.ref}
  링크: {pr.html_url}

  {pr.body 앞 500자}
```

앵커 게시글 (이슈 — 댓글 지연 생성 시):

```
title: [owner/repo] #7 · {issue.title}
body:
  작성자: {user}
  링크: {issue.html_url}
```

댓글:

| 이벤트 | 템플릿 |
| --- | --- |
| 승인 | `✅ {sender}님이 승인했습니다.` |
| 변경 요청 | `🔄 {sender}님이 변경을 요청했습니다.` + 리뷰 내용 |
| 리뷰 코멘트 | `💬 {sender}님의 리뷰 코멘트:` + 내용 |
| 일반 댓글 | `💬 {sender}:` + comment.body 앞 1000자 + 링크 |
| 머지 | `🔀 {sender}님이 머지했습니다.` |
| 닫힘 | `⛔ {sender}님이 닫았습니다.` |
| 다시 열림 | `♻️ {sender}님이 다시 열었습니다.` |
| 리뷰어 지정 | `👀 {sender}님이 {reviewer}님에게 리뷰를 요청했습니다.` |

공통 규칙:

- Flow 길이 제약(§7)에 맞춰 템플릿 함수 안에서 자른다: 제목 200자, 본문·댓글 10000자.
- Flow 본문의 마크다운 렌더링 여부가 미확인(§13-3)이므로, 템플릿은 플레인 텍스트로
  렌더링돼도 읽히는 형태(줄바꿈 구분, URL 원문 노출)로 유지한다.
- Flow의 `contents`는 1자 이상 필수이므로 비어 있을 수 있는 값(PR 본문 등)은 생략
  가능한 자리에만 쓴다. 위 템플릿은 작성자·링크 줄이 항상 있어 본문 전체가 비는
  경우가 없다.
- 사람 이름({sender}·{user}·{reviewer})은 `full_name`이 비어 있지 않으면 `full_name`,
  아니면 `login`을 쓴다 — 실측에서 `full_name`이 빈 문자열인 계정이 확인됐다.
- 변경 요청·리뷰 코멘트의 내용(`review.content`)이 빈 문자열이면 내용 줄을 생략한다.

## 7. Flow 클라이언트 (`src/flow/flow.client.ts`)

```ts
export interface FlowPostRef {
  postId: string;
}

export class FlowClient {
  createPost(projectId: string, title: string, body: string): Promise<FlowPostRef>;
  createComment(postId: string, body: string): Promise<void>;
}
```

- 사용 API ([FLOW_API_SPECS.md](./FLOW_API_SPECS.md)):
  - `POST /user/posts/projects/{projectId}` — 게시글 작성
  - `POST /user/comments/{postId}` — 댓글 작성
- 공통 헤더: `Content-Type: application/json`, `x-flow-api-key: {FLOW_API_KEY}`
- 요청·응답 필드 (FLOW_API_SPECS.md 「7. 게시글 작성」·「18. 게시글 댓글 작성」에서 확정):
  - 게시글 작성 요청 본문: `{"title": string, "contents": string}` — title 1~200자,
    contents 1~10000자. `files`·`imageFiles`·`viewPermission`은 사용하지 않는다.
  - 게시글 작성 응답: `response.data.postId` (숫자 문자열) → `FlowPostRef.postId`
  - 댓글 작성 요청 본문: `{"contents": string}` — 1~10000자
  - 응답 envelope: 모든 응답이 최상위 `response` 객체로 감싸진다
    (`response.{success, code, message, data|error}`). 성공 판정은 HTTP 2xx **와**
    `response.success === true`를 함께 확인한다.
  - 이 매핑은 `flow.client.ts` 내부에만 두고 밖으로는 위 인터페이스만 노출한다.
- 타임아웃: 10초 (`AbortSignal.timeout`).
- 재시도: 429·5xx 응답이면 1초 대기 후 **1회만** 재시도, 그래도 실패면 예외.
  4xx는 재시도 없이 즉시 예외. 예외에는 `response.error`의 `code`·`message`를 담아
  로그로 남기고, 403이면 "API 키 소유 계정이 대상 Flow 프로젝트에 참여해 있는지
  확인" 힌트를 덧붙인다.

## 8. 저장소 (`src/bridge/thread-store.ts`)

SQLite 파일 하나(`DB_PATH`, 기본 `./data/flow-bridge.db`). 앱 시작 시
`CREATE TABLE IF NOT EXISTS`로 스키마를 만든다. 마이그레이션 도구는 두지 않는다.

```sql
CREATE TABLE IF NOT EXISTS threads (
  thread_key TEXT PRIMARY KEY,
  post_id    TEXT NOT NULL,
  project_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS deliveries (
  source      TEXT NOT NULL,
  delivery_id TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (source, delivery_id)
);
```

`deliveries`의 무한 증가를 막기 위해 앱 시작 시 30일 이전 행을 DELETE 한다(한 줄).

## 9. 설정

`.env` + `@nestjs/config`. 필수값이 없으면 **부팅 시점에 실패**시킨다.
`.env.example`을 리포에 포함한다.

| 환경변수 | 필수 | 기본값 | 설명 |
| --- | --- | --- | --- |
| `PORT` | | `3000` | |
| `GITEA_WEBHOOK_SECRET` | ✔ | | Gitea 웹훅 설정의 Secret과 동일 값 |
| `FLOW_API_KEY` | ✔ | | Flow API 키. 운영자 개인 계정 키를 사용한다 — 별도 봇 계정 없음(아래) |
| `FLOW_BASE_URL` | | `https://api.flow.team` | |
| `FLOW_DEFAULT_PROJECT_ID` | ✔ | | 매핑이 없는 저장소의 게시글이 등록될 Flow 프로젝트 |
| `FLOW_PROJECT_MAP` | | (없음) | JSON 문자열. routingKey→projectId. 예: `{"team/backend":"1234"}` |
| `DATA_DIR` | | `./data` | Docker Compose가 사용하는 **호스트 서버**의 SQLite 데이터 보관 경로 |
| `DB_PATH` | | `./data/flow-bridge.db` | **컨테이너 내부** 기준 SQLite 파일 경로. 도커에서는 `/app/data/flow-bridge.db` (§15) |

운영 전제(구현 대상 아님, 배포 전 준비 사항):

- **별도 봇 계정은 사용하지 않는다(확정).** Flow API는 개인용 키라서 게시글·댓글의
  작성자는 키 소유자(운영자 본인)로 표시된다 — 이를 감안하고 운영한다.
- API 키 소유 계정이 게시글 대상 Flow 프로젝트(기본 + `FLOW_PROJECT_MAP`의 모든
  프로젝트)에 참여해 있어야 한다 (403 방지).

## 10. 에러 처리 정책

| 상황 | HTTP 응답 | 로그 |
| --- | --- | --- |
| 서명 불일치·누락 | 401 | warn |
| 미지원 이벤트/action | 200 | debug |
| 중복 delivery | 200 | debug |
| payload 필수 필드 누락 | 400 | warn (이벤트명 포함) |
| Flow API 실패 (재시도 소진) | 500 | error (응답 본문 포함) |
| 그 외 예외 | 500 | error |

500 응답은 의도된 동작이다 — Gitea 웹훅 delivery 로그에 실패로 남아 관리자가 원인
확인 후 **수동 재전송**으로 복구한다. 중복 delivery 차단과 스레드 생성 멱등성 덕분에
재전송이 이중 게시로 이어지지 않는다.

단, 프로세스가 "Flow 쓰기 성공 직후 ~ 로컬 기록 전" 사이에 죽는 극단 케이스 두 가지는
사내 도구 수준에서 허용한다(추가 방어 없음):

- 댓글 등록 성공 후 deliveries 기록 전에 죽음 → 재전송 시 **댓글 중복**
- 앵커 게시글 생성 성공 후 threads 저장 전에 죽음 → 재전송 시 **앵커 게시글 중복**

정상 동작 중의 부분 실패는 안전하다. 예: 지연 생성 경로에서 앵커 생성 성공 →
threads 저장 → 댓글 실패 → 500. 재전송하면 threads 매핑이 이미 있으므로 댓글만
다시 시도한다.

## 11. 새 알림 소스 추가 가이드

예: Jenkins 빌드 알림을 붙이는 경우.

1. `src/sources/jenkins/` 모듈 생성 — 컨트롤러(`POST /webhooks/jenkins`)와 해당
   소스에 맞는 인증(토큰 헤더 등)을 구현한다.
2. payload → `BridgeEvent` 매퍼를 작성한다. threadKey는 스레드 묶음 단위로 정한다
   (예: 잡당 스레드면 `jenkins:{jobName}`).
3. `AppModule`에 모듈을 등록한다.

**Core와 Egress는 수정하지 않는다.** `BridgeEvent`에 필드를 추가해야만 하는 변경이
생기면 이 문서를 먼저 갱신한다.

## 12. 프로젝트 구조

```
src/
  main.ts                      # NestFactory.create(..., { rawBody: true }) 필수
  app.module.ts
  health.controller.ts         # GET /health → 200 (§15 도커 healthcheck용)
  config/
    configuration.ts           # env 로딩 + 필수값 검증
  bridge/                      # Core — 소스를 모른다
    bridge.module.ts
    bridge.service.ts          # §5 dispatch
    bridge-event.ts            # §4 도메인 모델
    thread-store.ts            # §8 SQLite
  flow/                        # Egress
    flow.module.ts
    flow.client.ts             # §7
  sources/
    gitea/
      gitea.module.ts
      gitea.controller.ts      # POST /webhooks/gitea
      gitea-signature.guard.ts # §6.2
      gitea-event.mapper.ts    # §6.3
      gitea-templates.ts       # §6.4
      gitea.types.ts           # payload 타입 (사용 필드만)
test/
  fixtures/gitea/*.json        # 실제 delivery 로그에서 복사한 payload
  gitea-webhook.e2e-spec.ts
```

## 13. 확인 항목 처리 결과

구현 전 확인이 필요했던 항목들의 처리 기록이다. **Blocking 항목은 모두 닫혔다.**

1. ✅ Flow 게시글·댓글 API의 요청/응답 필드명 — FLOW_API_SPECS.md에 확정 반영됐고
   §7이 이를 따른다.
2. ✅ 사내 Gitea 웹훅 payload 실측 (2026-07-10) — 운영자가 테스트 저장소에서 이벤트를
   발생시켜 delivery 로그의 payload를 `test/fixtures/gitea/`에 저장했고, §6.3 판별
   규칙을 이것으로 확정했다. 실측으로 확인된 사실:
   - 리뷰 승인/변경 요청/리뷰 코멘트는 모두 `action: "reviewed"`이며 `review.type`으로 구분
   - 리뷰어 지정은 `action: "review_requested"` + `requested_reviewer` 객체(필드명 확정)
   - PR 일반 댓글은 issue 형태 payload (`issue` + `comment` + `is_pull: true`)
   - 헤더는 채집되지 않음 → 매퍼를 payload 판별 기반으로 설계해 헤더 의존 자체를 제거

   미채집 케이스 2건은 위험이 낮아 **비차단**으로 수용한다:
   - 머지된 PR의 closed payload — `merged`·`merged_at` 필드 존재는 확인됨(값은
     false/null). merged=true 실측이 다르면 §6.3 표의 해당 행만 수정
   - 순수 이슈 댓글 — PR 댓글과 동일 구조(`is_pull: false`)로 추정. 판별 규칙과
     threadKey가 이슈/PR 타입 무관이라 추가 작업 없이 동작
3. ⏳ Flow 게시글 본문의 마크다운/HTML 렌더링 여부 — 미확인, **비차단**. 템플릿이
   플레인 텍스트 전제(§6.4)라 결과와 무관하게 동작한다. 운영 중 확인되면 §6.4만 조정.
4. ✅ `FLOW_DEFAULT_PROJECT_ID`는 환경 변수로 관리(§9). 별도 봇 계정은 사용하지
   않는 것으로 확정 — API 키 소유 계정의 대상 프로젝트 참여만 배포 전에 확인한다.

## 14. 테스트

프로덕션급 커버리지는 요구하지 않는다. 아래만 충족하면 된다.

- **단위 — GiteaEventMapper**: 실측 fixture(`test/fixtures/gitea/`) payload마다 기대
  `BridgeEvent`를 검증. 미지원 이벤트는 `null` 반환 검증.
- **단위 — BridgeService**: FlowClient 목 + 인메모리 SQLite(`:memory:`)로 시나리오 검증:
  신규 스레드 생성 / 댓글 / 지연 생성 / 중복 delivery 무시 / Flow 실패 시 deliveries 미기록.
- **e2e**: 올바른 서명 → 2xx, 잘못된 서명 → 401. 그리고 지연 생성 경로 1건 —
  앵커 없는 PR에 댓글 웹훅 → createPost 후 createComment 호출 순서 검증 (FlowClient 목).

## 15. 실행·배포

- 로컬: `npm run start:dev`
- 배포: 멀티스테이지 `Dockerfile`(node:22-bookworm-slim) + `docker-compose.yml`
  (`.env` 주입). alpine을 쓰지 않는 이유: `better-sqlite3` 네이티브 모듈이
  musl에서 빌드가 자주 깨진다 — bookworm-slim에서는 prebuilt 바이너리를 그대로 쓴다.
  SQLite 데이터는 컨테이너 내부가 아닌 호스트 서버에 볼륨 마운트해
  보존한다. Compose 볼륨은 아래처럼 `DATA_DIR`로 지정한다.

  ```yaml
  services:
    flow-bridge:
      volumes:
        - ${DATA_DIR:-./data}:/app/data
  ```

  `DATA_DIR`은 호스트 경로이고, `DB_PATH`는 컨테이너 내부 경로다. 따라서 운영 서버의
  `.env`에서 저장 위치만 변경할 수 있으며, `DB_PATH`는 `/app/data/flow-bridge.db`로
  설정한다.

  ```env
  # .env.example
  DATA_DIR=./data
  DB_PATH=/app/data/flow-bridge.db

  # 운영 서버 .env 예시
  DATA_DIR=/srv/flow-bridge/data
  DB_PATH=/app/data/flow-bridge.db
  ```

- Compose healthcheck는 `GET /health`(항상 200, §12의 `health.controller.ts`)를 사용한다.
- Gitea 서버에서 이 서버로 HTTP 접근이 가능해야 한다. TLS는 사내 리버스 프록시가
  있다면 거기에 위임한다.

## 16. 작업 순서 제안

1. ~~Gitea 웹훅 실측~~ — ✅ 완료 (2026-07-10, `test/fixtures/gitea/` + §13 반영)
2. NestJS 스캐폴딩 + config + `.env.example`
3. `FlowClient` 구현 (+ 실제 Flow 프로젝트에 수동 테스트 게시글 1건으로 검증)
4. `ThreadStore` + `BridgeService` (단위 테스트 포함)
5. Gitea 어댑터: guard → mapper → templates (fixture는 1번에서 채집된 것을 사용)
6. e2e 테스트 + `Dockerfile` + README
