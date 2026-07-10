# FLOW 개인용 API 명세

> 원문: [구성원](https://api.flow.team/docs/api/user/employees) · [게시글](https://api.flow.team/docs/api/user/posts) · [댓글](https://api.flow.team/docs/api/user/comments)
> 기준일: 2026-07-10 / Base URL: `https://api.flow.team`

## 공통 규칙

모든 요청에는 아래 헤더가 필요하다. API 키로 인증된 사용자가 권한 판단과 작성자 처리의 기준이므로, 별도로 `userId`나 `registerId`를 보내지 않는다.

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `Content-Type` | string | Yes | `application/json` |
| `x-flow-api-key` | string | Yes | 키관리 페이지에서 발급받은 API Key |

성공·실패 응답은 모두 최상위 `response` 객체로 감싼다. Flow 원문은 데이터 필드의 nullable 여부를 명시하지 않으므로, 아래 `Nullable` 열은 모두 `Not specified`로 표시한다.

### 필드 표기 규칙

- 원문 스키마에 없는 Path·Query·Body 파라미터와 `response.data`는 표와 JSON 구조에 추가하지 않는다.
- Path·Query·Body에 파라미터가 없으면 해당 소제목과 표를 문서에서 생략한다.
- 응답에 `response.data`가 없으면 성공 응답의 공통 필드(`success`, `code`, `message`)만 표시하고 JSON에서도 `data` 키를 생략한다.

```json
{
  "response": {
    "success": true,
    "code": 200,
    "message": "success",
    "data": {}
  }
}
```

실패 시 `data` 대신 `error`를 사용한다.

```json
{
  "response": {
    "success": false,
    "code": 401,
    "message": "error",
    "error": {
      "code": "UNAUTHORIZED_ERROR",
      "message": "API Key 정보가 올바르지 않습니다."
    }
  }
}
```

---

# 구성원 API

## 1. 구성원 목록 조회

### HTTP Method

```http
GET
```

### Endpoint

```http
/user/employees
```

### Request Parameters

#### Query Parameters

| Name | Type | Required | Default | Description |
| --- | --- | ---: | --- | --- |
| `cursor` | string | No | `0` | 숫자 페이징 커서, page size 100 |

### Response Parameters

| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.success` | boolean | Not specified | 요청 성공 여부 |
| `response.code` | number | Not specified | HTTP 상태 코드 |
| `response.message` | string | Not specified | 응답 메시지 |
| `response.data.hasNext` | boolean | Not specified | 다음 페이지 존재 여부 |
| `response.data.lastCursor` | number | Not specified | 마지막 커서 |
| `response.data.employees` | array | Not specified | 구성원 목록 |
| `response.data.employees[].inttId` | string | Not specified | 이용기관 ID |
| `response.data.employees[].userId` | string | Not specified | 구성원 ID |
| `response.data.employees[].fullname` | string | Not specified | 구성원 이름 |
| `response.data.employees[].divisionId` | string | Not specified | 부서 코드(삭제 예정) |
| `response.data.employees[].divisionCode` | string | Not specified | 부서 코드 |
| `response.data.employees[].divisionName` | string | Not specified | 부서명 |
| `response.data.employees[].responsibility` | string | Not specified | 직책 |
| `response.data.employees[].cellPhoneNumber` | string | Not specified | 휴대폰 번호 |
| `response.data.employees[].companyPhoneNumber` | string | Not specified | 회사 전화번호 |
| `response.data.employees[].email` | string | Not specified | 이메일 |

### Response Body Structure

```json
{
  "response": {
    "success": true,
    "code": 200,
    "message": "success",
    "data": {
      "hasNext": true,
      "lastCursor": 100,
      "employees": [
        {
          "inttId": "string",
          "userId": "string",
          "fullname": "string",
          "divisionId": "string",
          "divisionCode": "string",
          "divisionName": "string",
          "responsibility": "string",
          "cellPhoneNumber": "string",
          "companyPhoneNumber": "string",
          "email": "string"
        }
      ]
    }
  }
}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

## 2. 내 구성원 정보 조회

### HTTP Method

```http
GET
```

### Endpoint

```http
/user/employees/me
```

### Request Parameters

### Response Parameters

`response.data`는 [구성원 목록의 `employees[]` 항목](#1-구성원-목록-조회)과 같은 필드를 가진 구성원 객체 1개다.

### Response Body Structure

```json
{
  "response": {
    "success": true,
    "code": 200,
    "message": "success",
    "data": {
      "inttId": "string",
      "userId": "string",
      "fullname": "string",
      "divisionId": "string",
      "divisionCode": "string",
      "divisionName": "string",
      "responsibility": "string",
      "cellPhoneNumber": "string",
      "companyPhoneNumber": "string",
      "email": "string"
    }
  }
}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

## 3. 구성원 단건 조회

### HTTP Method

```http
GET
```

### Endpoint

```http
/user/employees/{userId}
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `userId` | string | Yes | 영문·숫자·`-`·`_`·`@`·`.` 허용, 길이 1~100 |

### Response Parameters

`response.data`는 [구성원 목록의 `employees[]` 항목](#1-구성원-목록-조회)과 같은 필드를 가진 구성원 객체 1개다.

### Response Body Structure

```json
{"response":{"success":true,"code":200,"message":"success","data":{"inttId":"string","userId":"string","fullname":"string","divisionId":"string","divisionCode":"string","divisionName":"string","responsibility":"string","cellPhoneNumber":"string","companyPhoneNumber":"string","email":"string"}}}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

# 게시글·업무 API

## 4. 프로젝트 내 게시글 조회

### HTTP Method

```http
GET
```

### Endpoint

```http
/user/posts/projects/{projectId}
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `projectId` | string | Yes | 숫자 문자열, 길이 1~15 |

#### Query Parameters

| Name | Type | Required | Default | Description |
| --- | --- | ---: | --- | --- |
| `cursor` | string | No | - | 0-based 페이지 커서, 0 이상 숫자 |
| `pageSize` | string | No | `20` | 페이지 크기, 1~100 |
| `postId` | string | No | - | 특정 게시글 기준 조회용 ID, 숫자 문자열·길이 1~15 |
| `templateTypes` | string | No | - | 템플릿 타입 콤마 구분 문자열, 최대 1000자 |

### Response Parameters

| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.data.projectId` | string | Not specified | 프로젝트 ID |
| `response.data.hasNext` | boolean | Not specified | 다음 페이지 존재 여부 |
| `response.data.lastCursor` | number | Not specified | 다음 요청 커서, 없으면 `-1` |
| `response.data.posts` | array | Not specified | 게시글 목록 |
| `response.data.posts[].projectId` | string | Not specified | 프로젝트 ID |
| `response.data.posts[].postId` | string | Not specified | 게시글 ID |
| `response.data.posts[].remarkSrno` | string | Not specified | 비고 일련번호 |
| `response.data.posts[].templateType` | string | Not specified | 템플릿 타입 |
| `response.data.posts[].registerName` | string | Not specified | 작성자 이름 |
| `response.data.posts[].registeredDateTime` | string | Not specified | 작성 일시 |
| `response.data.posts[].projectTitle` | string | Not specified | 프로젝트 제목 |
| `response.data.posts[].title` | string | Not specified | 게시글 제목 |
| `response.data.posts[].content` | string | Not specified | 본문 |
| `response.data.posts[].htmlContent` | string | Not specified | HTML 본문 |
| `response.data.posts[].remarkCount` | string | Not specified | 댓글 수 |
| `response.data.posts[].readYn` | string | Not specified | 읽음 여부 |
| `response.data.posts[].sysCode` | string | Not specified | 시스템 코드 |
| `response.data.posts[].rangeType` | string | Not specified | 공개 범위 타입 |
| `response.data.posts[].colaboGb` | string | Not specified | 협업 구분값 |
| `response.data.posts[].checkedYn` | string | Not specified | 체크 여부 |
| `response.data.posts[].publicLinkPermission` | string | Not specified | 공개 링크 권한 |
| `response.data.posts[].subTaskCount` | string | Not specified | 하위 업무 수 |
| `response.data.posts[].taskStatus` | string | Not specified | 업무 상태 |
| `response.data.posts[].scheduleStartDateTime` | string | Not specified | 일정 시작 일시 |
| `response.data.posts[].scheduleFinishDateTime` | string | Not specified | 일정 종료 일시 |
| `response.data.posts[].allDayYn` | string | Not specified | 종일 일정 여부 |

### Response Body Structure

```json
{
  "response": {
    "success": true,
    "code": 200,
    "message": "success",
    "data": {
      "projectId": "string",
      "hasNext": true,
      "lastCursor": 1,
      "posts": [{"projectId":"string","postId":"string","title":"string","content":"string","htmlContent":"string","taskStatus":"string"}]
    }
  }
}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

## 5. 게시글 단건 상세 조회

### HTTP Method

```http
GET
```

### Endpoint

```http
/user/posts/{postId}
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `postId` | string | Yes | 숫자 문자열, 길이 1~15 |

### Response Parameters

| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.data.projectId` | string | Not specified | 프로젝트 ID |
| `response.data.postId` | string | Not specified | 게시글 ID |
| `response.data.remarkSrno` | string | Not specified | 댓글 일련번호 |
| `response.data.templateType` | string | Not specified | 게시글 템플릿 타입 |
| `response.data.title`, `content`, `htmlContent` | string | Not specified | 제목·본문·HTML 본문 |
| `response.data.commentContent`, `outContent`, `connectUrl` | string | Not specified | 선택 본문·외부 표시 본문·연결 URL |
| `response.data.contentJsonYn` | string | Not specified | 본문 JSON 여부 |
| `response.data.registerId`, `registerName` | string | Not specified | 작성자 ID·이름 |
| `response.data.registeredDateTime`, `editedDateTime` | string | Not specified | 작성·수정 일시 |
| `response.data.remarkCount`, `existYn`, `nextYn`, `totalCount`, `sectionCount` | string | Not specified | 댓글 수·존재·다음 데이터·전체·섹션 정보 |
| `response.data.remarks` | array | Not specified | 댓글 원본 목록 |
| `response.data.attachments`, `imageAttachments` | array | Not specified | 첨부파일·이미지 첨부 원본 목록 |
| `response.data.todos`, `schedules`, `tasks`, `subTasks`, `upLinkTasks` | array | Not specified | 할일·일정·업무·하위 업무·상위 연결 업무 원본 목록 |
| `response.data.votes`, `projectColumns` | array | Not specified | 투표·프로젝트 컬럼 원본 목록 |

### Response Body Structure

```json
{"response":{"success":true,"code":200,"message":"success","data":{"projectId":"string","postId":"string","templateType":"string","title":"string","content":"string","htmlContent":"string","remarks":[],"attachments":[],"imageAttachments":[],"todos":[],"schedules":[],"tasks":[],"subTasks":[],"upLinkTasks":[],"votes":[],"projectColumns":[]}}}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

## 6. 프로젝트 내 업무 필터 조회

### HTTP Method

```http
GET
```

### Endpoint

```http
/user/posts/projects/{projectId}/tasks/filter
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `projectId` | string | Yes | 숫자 문자열, 길이 1~15 |

#### Query Parameters

| Name | Type | Required | Default | Description |
| --- | --- | ---: | --- | --- |
| `cursor` | string | No | - | 0-based 커서, 0 이상 숫자 |
| `pageSize` | string | No | `50` | 페이지 크기, 1~100 |
| `searchWord` | string | No | - | 업무 검색어, 최대 1000자 |
| `upTaskId` | string | No | - | 상위 업무 ID, 숫자 |
| `mode` | string | No | - | 조회 모드, 최대 100자; 예: `TREE` |
| `treeModeYn` | string | No | - | `Y` 또는 `N` |
| `filterRecords` | string | No | - | URL 인코딩한 업무 컬럼 필터 JSON 배열 |
| `filterRecords[].COLUMN_SRNO` | string | Yes | - | 필터링할 업무 컬럼 ID |
| `filterRecords[].OPERATOR_TYPE` | string | Yes | - | 필터 연산자; 예: `IN` |
| `filterRecords[].FILTER_DATA` | string | Yes | - | 필터 값, 여러 값은 콤마로 구분 |

### Query Parameter Structure

`filterRecords`는 다음 JSON을 문자열화하고 URL 인코딩하여 Query로 보낸다.

```json
[{"COLUMN_SRNO":"string","OPERATOR_TYPE":"IN","FILTER_DATA":"string"}]
```

### Response Parameters

| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.data.hasNext` | boolean | Not specified | 다음 페이지 존재 여부 |
| `response.data.lastCursor` | number | Not specified | 다음 요청 커서, 없으면 `-1` |
| `response.data.mode` | string | Not specified | 응답 모드 |
| `response.data.tasks` | array | Not specified | 업무 목록 |
| `response.data.tasks[].taskId`, `orderNumber`, `upTaskId`, `subTaskCount` | string | Not specified | 업무·정렬·상위 업무 ID 및 하위 업무 수 |
| `response.data.tasks[].postId`, `projectId`, `projectTitle`, `sectionId` | string | Not specified | 게시글·프로젝트·섹션 정보 |
| `response.data.tasks[].editAuthType`, `managerYn`, `content` | string | Not specified | 수정 권한·관리자 여부·업무 내용 |
| `response.data.tasks[].upTaskName`, `backgroundColor`, `connectUrl` | string | Not specified | 상위 업무명·배경색·연결 URL |
| `response.data.tasks[].directlyFilteredYn`, `hasFilteredSubtaskYn`, `postViewAuthYn` | string | Not specified | 필터·게시글 조회 권한 여부 |
| `response.data.tasks[].columns`, `groupAggregates` | array | Not specified | 업무 컬럼·그룹 집계 원본 목록 |

### Response Body Structure

```json
{"response":{"success":true,"code":200,"message":"success","data":{"hasNext":false,"lastCursor":-1,"mode":"TREE","tasks":[{"taskId":"string","postId":"string","projectId":"string","content":"string","columns":[],"groupAggregates":[]}]}}}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

## 7. 게시글 작성

### HTTP Method

```http
POST
```

### Endpoint

```http
/user/posts/projects/{projectId}
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `projectId` | string | Yes | 숫자 문자열, 길이 1~15 |

#### Body Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `title` | string | Yes | 게시글 제목, 1~200자 |
| `contents` | string | Yes | 게시글 본문, 1~10000자 |
| `files` | array | No | 첨부파일 목록 |
| `files[].fileName` | string | Yes | 파일명, 금지 특수문자 제외·1~100자 |
| `files[].fileContents` | string | Yes | base64 파일 내용 |
| `imageFiles` | array | No | 이미지 목록 |
| `imageFiles[].fileName` | string | Yes | 이미지 파일명 |
| `imageFiles[].fileContents` | string | Yes | base64 이미지 내용 |
| `viewPermission` | string | No | 기본 `all`; `all` 또는 `admin` |

### Request Body Structure

```json
{"title":"string","contents":"string","files":[{"fileName":"string","fileContents":"base64"}],"imageFiles":[{"fileName":"string","fileContents":"base64"}],"viewPermission":"all"}
```

### Response Parameters

| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.data.projectId` | string | Not specified | 프로젝트 ID |
| `response.data.postId` | string | Not specified | 생성된 게시글 ID |
| `response.data.tinyUrl` | string | Not specified | 링크 주소 |

### Response Body Structure

```json
{"response":{"success":true,"code":200,"message":"success","data":{"projectId":"string","postId":"string","tinyUrl":"string"}}}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

## 8. 업무 작성

### HTTP Method

```http
POST
```

### Endpoint

```http
/user/posts/projects/{projectId}/tasks
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `projectId` | string | Yes | 숫자 문자열, 길이 1~15 |

#### Body Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `title` | string | Yes | 업무 제목, 1~200자 |
| `contents` | string | Yes | 업무 본문, 1~10000자 |
| `status` | string | Yes | `request` · `progress` · `feedback` · `complete` · `hold` |
| `priority` | string | No | `low` · `normal` · `high` · `urgent` |
| `startDate`, `endDate` | string | No | `YYYYMMDD`, 8자리 |
| `workers` | array | No | 담당자 목록 |
| `workers[].workerId` | string | Yes | 담당자 ID, 길이 1~100 |
| `files`, `imageFiles` | array | No | 각 항목 `{fileName*, fileContents*}`; 내용은 base64 |
| `viewPermission` | string | No | 기본 `all`; `all` 또는 `admin` |

### Request Body Structure

```json
{"title":"string","contents":"string","status":"request","priority":"normal","startDate":"YYYYMMDD","endDate":"YYYYMMDD","workers":[{"workerId":"string"}],"files":[{"fileName":"string","fileContents":"base64"}],"imageFiles":[{"fileName":"string","fileContents":"base64"}],"viewPermission":"all"}
```

### Response Parameters

| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.data.projectId` | string | Not specified | 프로젝트 ID |
| `response.data.postId` | string | Not specified | 생성된 게시글 ID |
| `response.data.taskId` | string | Not specified | 생성된 업무 ID |
| `response.data.tinyUrl` | string | Not specified | 링크 주소 |

### Response Body Structure

```json
{"response":{"success":true,"code":200,"message":"success","data":{"projectId":"string","postId":"string","taskId":"string","tinyUrl":"string"}}}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

## 9. 업무 상태 수정

### HTTP Method

```http
PATCH
```

### Endpoint

```http
/user/posts/projects/{projectId}/tasks/{taskId}/status
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `projectId` | string | Yes | 숫자 문자열, 길이 1~15 |
| `taskId` | string | Yes | 숫자 문자열, 길이 1~15 |

#### Body Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `status` | string | Conditional | legacy 상태. `request` · `progress` · `feedback` · `complete` · `hold` |
| `optionSrno` | string | Conditional | 업무 2.0 상태 옵션 ID. `status`와 동시에 전송 불가 |

`status` 또는 `optionSrno` 중 하나를 반드시 보낸다.

### Request Body Structure

```json
{"status":"progress"}
```

### Response Parameters


| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.success` | boolean | Not specified | 요청 성공 여부 |
| `response.code` | number | Not specified | HTTP 상태 코드 |
| `response.message` | string | Not specified | 응답 메시지 |

### Response Body Structure

```json
{"response":{"success":true,"code":200,"message":"success"}}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

## 10. 업무 시작일 수정

### HTTP Method

```http
PATCH
```

### Endpoint

```http
/user/posts/projects/{projectId}/tasks/{taskId}/start-date
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `projectId` | string | Yes | 숫자 문자열, 길이 1~15 |
| `taskId` | string | Yes | 숫자 문자열, 길이 1~15 |

#### Body Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `startDate` | string | No | 시작일, `YYYYMMDD` 8자리 |

### Request Body Structure

```json
{"startDate":"YYYYMMDD"}
```

### Response Parameters

| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.success` | boolean | Not specified | 요청 성공 여부 |
| `response.code` | number | Not specified | HTTP 상태 코드 |
| `response.message` | string | Not specified | 응답 메시지 |

### Response Body Structure

```json
{"response":{"success":true,"code":200,"message":"success"}}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

## 11. 업무 마감일 수정

### HTTP Method

```http
PATCH
```

### Endpoint

```http
/user/posts/projects/{projectId}/tasks/{taskId}/end-date
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `projectId` | string | Yes | 숫자 문자열, 길이 1~15 |
| `taskId` | string | Yes | 숫자 문자열, 길이 1~15 |

#### Body Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `endDate` | string | No | 마감일, `YYYYMMDD` 8자리 |

### Request Body Structure

```json
{"endDate":"YYYYMMDD"}
```

### Response Parameters

| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.success` | boolean | Not specified | 요청 성공 여부 |
| `response.code` | number | Not specified | HTTP 상태 코드 |
| `response.message` | string | Not specified | 응답 메시지 |

### Response Body Structure

```json
{"response":{"success":true,"code":200,"message":"success"}}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

## 12. 업무 우선순위 수정

### HTTP Method

```http
PATCH
```

### Endpoint

```http
/user/posts/projects/{projectId}/tasks/{taskId}/priority
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `projectId` | string | Yes | 숫자 문자열, 길이 1~15 |
| `taskId` | string | Yes | 숫자 문자열, 길이 1~15 |

#### Body Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `priority` | string | No | `low` · `normal` · `high` · `urgent` |

### Request Body Structure

```json
{"priority":"normal"}
```

### Response Parameters

| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.success` | boolean | Not specified | 요청 성공 여부 |
| `response.code` | number | Not specified | HTTP 상태 코드 |
| `response.message` | string | Not specified | 응답 메시지 |

### Response Body Structure

```json
{"response":{"success":true,"code":200,"message":"success"}}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

## 13. 업무 담당자 수정

### HTTP Method

```http
PATCH
```

### Endpoint

```http
/user/posts/projects/{projectId}/tasks/{taskId}/worker
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `projectId` | string | Yes | 숫자 문자열, 길이 1~15 |
| `taskId` | string | Yes | 숫자 문자열, 길이 1~15 |

#### Body Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `workers` | array | No | 담당자 목록 |
| `workers[].workerId` | string | Yes | 담당자 ID, 길이 1~100 |

### Request Body Structure

```json
{"workers":[{"workerId":"string"}]}
```

### Response Parameters

| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.success` | boolean | Not specified | 요청 성공 여부 |
| `response.code` | number | Not specified | HTTP 상태 코드 |
| `response.message` | string | Not specified | 응답 메시지 |

### Response Body Structure

```json
{"response":{"success":true,"code":200,"message":"success"}}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

## 14. 하위업무 생성

### HTTP Method

```http
POST
```

### Endpoint

```http
/user/posts/projects/{projectId}/tasks/{taskId}/subtasks
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `projectId` | string | Yes | 숫자 문자열, 길이 1~15 |
| `taskId` | string | Yes | 상위 업무 ID, 숫자 문자열·길이 1~15 |

#### Body Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `title` | string | Yes | 하위업무 제목 |
| `contents` | string | No | 하위업무 내용 |
| `status` | string | No | `request` · `progress` · `complete` · `hold` · `feedback` |
| `priority` | string | No | `low` · `normal` · `high` · `urgent` |
| `progress` | string | No | 진척률, 0~100 |

### Request Body Structure

```json
{"title":"string","contents":"string","status":"request","priority":"normal","progress":"0"}
```

### Response Parameters

| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.data.subtask` | object | Not specified | 생성된 하위업무 |
| `response.data.subtask.taskId` | string | Not specified | 생성된 하위업무 ID |
| `response.data.subtask.postId` | string | Not specified | 생성된 하위업무 게시글 ID |
| `response.data.subtask.taskNumber`, `orderNumber` | string | Not specified | 하위업무·정렬 번호 |
| `response.data.subtask.parentTaskId`, `parentPostId` | string | Not specified | 상위 업무·게시글 ID |
| `response.data.subtask.projectId` | string | Not specified | 프로젝트 ID |
| `response.data.subtask.title` | string | Not specified | 하위업무 제목 |

### Response Body Structure

```json
{"response":{"success":true,"code":200,"message":"success","data":{"subtask":{"taskId":"string","postId":"string","taskNumber":"string","orderNumber":"string","parentTaskId":"string","parentPostId":"string","projectId":"string","title":"string"}}}}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

## 15. 일정 작성

### HTTP Method

```http
POST
```

### Endpoint

```http
/user/posts/projects/{projectId}/schedules
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `projectId` | string | Yes | 숫자 문자열, 길이 1~15 |

#### Body Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `title` | string | Yes | 일정 제목, 1~200자 |
| `memo` | string | No | 메모, 1~4000자 |
| `isAllDay` | boolean | Yes | 종일 일정 여부 |
| `startDateTime`, `endDateTime` | string | Yes | `YYYYMMDDHHmmss`, 14자리 |
| `attendance` | array | No | 참석자 목록 |
| `attendance[].attendanceId` | string | Yes | 참석자 ID, 길이 1~100 |
| `viewPermission` | string | No | 기본 `all`; `all` 또는 `admin` |

### Request Body Structure

```json
{"title":"string","memo":"string","isAllDay":true,"startDateTime":"YYYYMMDDHHmmss","endDateTime":"YYYYMMDDHHmmss","attendance":[{"attendanceId":"string"}],"viewPermission":"all"}
```

### Response Parameters

| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.data.projectId` | string | Not specified | 프로젝트 ID |
| `response.data.postId` | string | Not specified | 생성된 게시글 ID |
| `response.data.tinyUrl` | string | Not specified | 링크 주소 |

### Response Body Structure

```json
{"response":{"success":true,"code":200,"message":"success","data":{"projectId":"string","postId":"string","tinyUrl":"string"}}}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

## 16. 할일 작성

### HTTP Method

```http
POST
```

### Endpoint

```http
/user/posts/projects/{projectId}/todos
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `projectId` | string | Yes | 숫자 문자열, 길이 1~15 |

#### Body Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `title` | string | Yes | 할일 제목, 1~200자 |
| `todoList` | array | Yes | 할일 목록, 1~50개 |
| `todoList[].contents` | string | Yes | 내용, 1~60자 |
| `todoList[].endDate` | string | No | 종료일, `YYYYMMDD` 8자리 |
| `viewPermission` | string | No | 기본 `all`; `all` 또는 `admin` |

### Request Body Structure

```json
{"title":"string","todoList":[{"contents":"string","endDate":"YYYYMMDD"}],"viewPermission":"all"}
```

### Response Parameters

| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.data.projectId` | string | Not specified | 프로젝트 ID |
| `response.data.postId` | string | Not specified | 생성된 게시글 ID |
| `response.data.tinyUrl` | string | Not specified | 링크 주소 |

### Response Body Structure

```json
{"response":{"success":true,"code":200,"message":"success","data":{"projectId":"string","postId":"string","tinyUrl":"string"}}}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

# 댓글 API

## 17. 게시글 댓글 조회

### HTTP Method

```http
GET
```

### Endpoint

```http
/user/comments/{postId}
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `postId` | string | Yes | 숫자 문자열, 길이 1~15 |

#### Query Parameters

| Name | Type | Required | Default | Description |
| --- | --- | ---: | --- | --- |
| `cursor` | string | No | - | 페이징 커서, 0 이상 숫자 |
| `size` | string | No | `100` | 조회 개수, 1~100 |

### Response Parameters

| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.data.hasNext` | boolean | Not specified | 다음 페이지 존재 여부 |
| `response.data.lastCursor` | number | Not specified | 다음 조회에 사용할 마지막 커서 |
| `response.data.comments` | array | Not specified | 댓글 목록 |
| `response.data.comments[].projectId`, `postId`, `commentId` | string | Not specified | 프로젝트·게시글·댓글 ID |
| `response.data.comments[].contents` | string | Not specified | 댓글 내용 |
| `response.data.comments[].registerId`, `registerName` | string | Not specified | 작성자 ID·이름 |
| `response.data.comments[].registeredDateTime`, `editedDateTime` | string | Not specified | 등록·수정 일시 |
| `response.data.comments[].systemCode` | string | Not specified | 시스템 댓글 코드 |
| `response.data.comments[].registerInttId`, `registerCorpName`, `registerDivisionName` | string | Not specified | 작성자 이용기관·회사·부서 정보(응답 예시) |
| `response.data.comments[].objectContentsName`, `encrypted`, `editorId`, `editorName` | string | Not specified | 객체·암호화·편집자 정보(응답 예시) |
| `response.data.comments[].repeatDateTime`, `repeatId`, `registerProfilePhoto`, `language` | string | Not specified | 반복·프로필·언어 정보(응답 예시) |

### Response Body Structure

```json
{"response":{"success":true,"code":200,"message":"success","data":{"hasNext":false,"lastCursor":0,"comments":[{"projectId":"string","postId":"string","commentId":"string","contents":"string","registerId":"string","registerName":"string","registeredDateTime":"string","editedDateTime":"string","systemCode":"string"}]}}}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

## 18. 게시글 댓글 작성

### HTTP Method

```http
POST
```

### Endpoint

```http
/user/comments/{postId}
```

### Request Parameters

#### Path Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `postId` | string | Yes | 숫자 문자열, 길이 1~15 |

#### Body Parameters

| Name | Type | Required | Description |
| --- | --- | ---: | --- |
| `contents` | string | Yes | 댓글 내용, 1~10000자 |

### Request Body Structure

```json
{"contents":"string"}
```

### Response Parameters

| Name | Type | Nullable | Description |
| --- | --- | --- | --- |
| `response.data.projectId` | string | Not specified | 프로젝트 ID |
| `response.data.postId` | string | Not specified | 게시글 ID |
| `response.data.commentId` | string | Not specified | 생성된 댓글 ID |

### Response Body Structure

```json
{"response":{"success":true,"code":200,"message":"success","data":{"projectId":"string","postId":"string","commentId":"string"}}}
```

### Errors

[공통 오류 코드](#공통-오류-코드)를 따른다.

---

# 공통 오류 코드

| HTTP Status | Code | Description |
| ---: | --- | --- |
| 400 | `VALIDATION_ERROR` | 요청 형식 또는 필드 검증 실패 |
| 401 | `UNAUTHORIZED_ERROR` | 인증 정보 누락 또는 API Key 인증 실패 |
| 403 | `FORBIDDEN_ERROR` | 리소스 접근 권한 없음 또는 플랜 미지원 |
| 404 | `NOT_FOUND_ERROR` | 요청한 리소스를 찾을 수 없음 |
| 409 | `ALREADY_EXIST_ERROR` | 이미 존재하는 리소스 생성 시도 |
| 412 | `PRECONDITION_FAILED_ERROR` | 선행 조건 미충족 |
| 412 | `NOT_EXIST_ERROR` | 수정·삭제 대상 리소스가 없음 |
| 412 | `REACHED_MAX_ERROR` | 생성 한도 도달 |
| 429 | `RATE_LIMIT_EXCEEDED_ERROR` | 요청 횟수 또는 사용량 초과 |
| 500 | `INTERNAL_SERVER_ERROR` | 서버 내부 오류 |
| 500 | `SQL_EXECUTION_ERROR` | 데이터베이스 쿼리 실행 실패 |

원문 오류 탭에는 `OPEN_GATE_API_ERROR`, `BETA_API_ACCESS_DENIED_ERROR`, `NOT_EXISTS_ERROR`도 안내되어 있다. `VALIDATION_ERROR`는 필수값, 문자열·이메일·숫자·boolean 형식, 허용값, 길이·범위, 허용 문자 제약을 위반할 때 반환될 수 있다.
