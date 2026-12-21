# 백엔드 연동 계약

서버 `develop`에 머지된 인증·보고서·분석·이슈 API를 실제 서버에 연결합니다. 테스트에서는 가상 데이터를 사용합니다. 화면에서는 HTTP 요청을 직접 처리하지 않습니다.

## 환경 변수

| 이름                     | 설명                                                    | 개발 기본값 |
| ------------------------ | ------------------------------------------------------- | ----------- |
| `VITE_API_BASE_URL`      | 기존 공개 API 프록시 경로                               | `/api`      |
| `VITE_AUTH_API_BASE_URL` | 인증 쿠키 Path와 일치하는 동일 출처 경로                | `/api/v1`   |
| `VITE_USE_MOCK_API`      | 기존 목업 설정. 실제 연결된 API는 이 값과 무관하게 호출 | `true`      |
| `VITE_GOOGLE_CLIENT_ID`  | Google Identity Services 웹 Client ID                   | 빈 값       |

실제 환경별 값은 Git에 포함되지 않는 `.env.local` 또는 Vercel Environment Variables로 관리합니다. `.env.example`은 필요한 키와 안전한 개발 기본값만 문서화합니다. Google 웹 Client ID는 브라우저에 공개되는 식별자이지만, 환경별 교체와 운영 관리를 위해 코드에 직접 저장하지 않습니다. Client Secret은 어떤 프론트 설정에도 저장하지 않습니다.

브라우저는 동일 출처 경로를 호출합니다. 기존 공개 API는 `/api`에서 서버 `/api/v1`로 전달합니다. 인증 요청은 `/api/v1/auth`를 그대로 전달합니다. 서버 Refresh·CSRF 쿠키의 Path가 `/api/v1/auth`이므로 인증 프록시 경로도 이를 유지해야 합니다. Vite와 Vercel에 두 경로를 모두 설정합니다.

실제 연결된 API는 배포 환경에서 목업으로 전환되지 않습니다.

- `email-availability`
- `email-verification`
- `email-signup`
- `auth-session`
- `google-auth`

### 머지 완료 API

#### 이메일 사용 가능 여부

`GET /auth/email/availability?email={email}`

응답: `{ "available": true }`

#### 이메일 인증

- `POST /auth/email-verification`: 발송 접수
- `GET /auth/email-verification/deliveries/:requestId`: 발송 상태 조회
- `POST /auth/email-verification/resend`: 재발송
- `POST /auth/email-verification/code`: 인증번호 확인

발송·재발송 요청의 `purpose`는 `SIGNUP | PASSWORD_RESET`을 사용합니다. 발송 응답이 `PENDING`이면 `requestId`로 상태를 조회하고 `SENT`가 된 시점의 `expiresIn`으로 화면 타이머를 시작합니다. `FAILED | CANCELLED`는 사용자에게 실패로 안내합니다.

#### 약관 동의

화면의 약관 제목·본문·필수 여부는 프론트에서 정의합니다. 화면은 `GET /terms`를 호출하지 않으며, `age`, `service`, `privacy`에 모두 동의하면 가입 버튼을 활성화합니다. 선택 항목인 `marketing`은 동의하지 않아도 가입할 수 있습니다. 가입 요청에는 네 항목의 동의 여부를 `agreements`의 boolean 값으로 모두 전달합니다.

서버는 가입 시 활성 약관 레코드와 동의 상태를 대조합니다. 2026-11-19 배포 서버에서 필수 3개·선택 1개의 약관 코드가 조회되는 것을 확인했습니다. 서버 DB 버전 `dev-test-v1`은 내부 기록용이며 프론트에서 전달하지 않습니다. 화면의 임시 약관 문구는 확정된 원문으로 별도 교체해야 합니다.

#### 이메일 가입과 로그인

- `POST /auth/signup`: 인증 완료 증명과 `agreements`를 전달하고 `{ memberId }`를 검증합니다. 가입 후 자동 로그인하지 않습니다.
- `POST /auth/login/email`: 이메일·비밀번호와 `keepSignedIn: false`를 전달합니다. 서버는 현재 로그인 상태 유지 옵션을 지원하지 않으므로 실제 로그인 화면에서 체크박스를 숨깁니다.
- `GET /auth/me`: Bearer Access Token으로 사용자 이름과 이메일을 조회합니다. 화면에 표시할 사용자는 이 응답에서 가져옵니다.

Access Token은 메모리에만 보관합니다. Refresh Token은 서버가 설정한 HttpOnly 쿠키로 관리하며 브라우저 저장소에 복사하지 않습니다. 새로고침 시 아래 갱신 흐름으로 사용자 세션을 복구합니다.

#### 토큰 갱신과 로그아웃

- `GET /auth/csrf`: `credentials: include`로 호출해 응답의 마스킹된 CSRF 토큰을 받습니다.
- `POST /auth/token/renew`: 같은 쿠키와 `X-CSRF-TOKEN` 헤더를 전달합니다. 동시 갱신은 한 요청으로 합치고, 401이 난 보호 요청은 새 Access Token으로 한 번만 다시 시도합니다.
- `POST /auth/logout`: 새 CSRF 값을 조회한 뒤 쿠키와 헤더를 전달합니다. 응답은 204이며 프론트의 토큰·사용자·분석 임시 상태와 조회 캐시를 비웁니다.

#### Google 로그인과 가입

Google Identity Services 버튼은 웹 Client ID가 설정되고 `google-auth` 및 `auth-session` capability가 활성화된 경우에만 렌더링합니다.

- `POST /auth/login/google`: Google ID Token과 CSRF 쿠키·헤더를 전달합니다. `LOGIN`이면 토큰을 저장한 뒤 `/auth/me`를 조회합니다. `SIGNUP_REQUIRED`이면 `signupToken`을 메모리에 보관하고 약관 동의 화면으로 이동합니다.
- `POST /auth/signup/google`: 가입 증명과 동의 상태를 전달합니다. 성공하면 자동 로그인 토큰을 받은 뒤 `/auth/me`를 조회합니다.

Google 신규 가입의 이메일·이름은 서버가 ID Token에서 확인한 정보를 사용하며, 이메일 가입 양식을 다시 요청하지 않습니다.

2026-11-19 배포 서버는 무효 ID Token에 `401 AUTH-0024`를 반환해 이전 `503 AUTH-0025` 설정 오류가 해소된 것을 확인했습니다. Vercel의 `VITE_GOOGLE_CLIENT_ID`는 Production과 Preview/develop 모두 서버에 등록한 웹 Client ID로 수정했습니다. 이 변경은 새 배포에서 적용됩니다. 실제 Google 계정 로그인·가입은 새 배포 후 브라우저에서 확인해야 합니다.

#### 아직 실제 연동하지 않는 기능

이름 변경과 비밀번호 재설정·변경은 인증 API에 연결합니다. Google 계정 연결은 MVP에서 지원하지 않아 화면에서 비활성화합니다. 보고서 업로드는 PDF·DOCX·HWPX를 지원하고, 직접 입력은 MVP에서 제외합니다.

## 보고서·분석·이슈 연동 (2026-12-15)

공개 계약 기준: `bareum-server` develop `5488396fb19d72ad1af12f7766e52a88ea133270`의 컨트롤러·응답 DTO 및 공개 OpenAPI. 서버 DB·AI 내부 모델은 웹에서 사용하지 않습니다. 응답은 `contracts.ts`에서 검증하고 `serverAnalysisApi.ts`에서 화면 모델로 변환합니다.

- `POST /reports`: 파일을 선택하는 즉시 multipart `file`, `reportType` (`PLAN` / `RESULT`)으로 업로드·PDF 변환을 요청합니다. 완료 전에는 분석 시작을 막고 진행 상태를 표시합니다. 응답의 `reportId`, 확정 `filename`을 사용합니다. 파일 제한은 20,000,000바이트, 최대 60페이지입니다. 문서 유형은 업로드 전에 선택합니다.
- `POST /analyses`: JSON `{reportId}`. 파일 업로드와 별도 요청입니다. 업로드·분석 시작·재시도는 각기 다른 UUID `Idempotency-Key`를 발급하고, 같은 요청의 재전송에서는 유지합니다. 업로드 성공 후 분석 시작만 실패하면 업로드를 반복하지 않습니다.
- `GET /analyses/{analysisId}/status`: 첫 조회 후 응답 `version`을 `afterVersion`으로 전달하는 롱 폴링. `204`는 직전 상태·버전을 유지하고 다시 대기합니다. 화면 이탈은 AbortSignal로 요청을 종료하며 서버 분석을 취소하지 않습니다. 취소 확인창 중에도 분석은 계속됩니다.
- `POST /analyses/{analysisId}/cancel`: 취소를 확정한 경우에만 요청합니다. `/pause`, `/resume`은 호출하지 않습니다.
- `POST /analyses/{analysisId}/retry`: 검사 재실행은 새 ID, 리포트만 재생성하면 기존 ID를 반환할 수 있습니다. 반환된 ID의 이전 진행 캐시를 제거한 뒤 상태 조회를 다시 시작합니다.
- `GET /analyses/{analysisId}/result`: 점수와 `severityCounts`를 사용합니다. 이슈 카드 수와 개별 이슈 건수는 다릅니다. 리포트 생성 실패도 분석 결과를 유지합니다. 집계되지 않은 값은 0점이나 0건으로 추정하지 않습니다.
- `GET /analyses/{analysisId}/issue-groups`, `GET /issue-groups/{groupId}`: 카드 목록과 상세를 각각 조회합니다. 한 카드의 모든 이슈 판정 사유와 근거·사용자 확인 사항을 표시합니다. 근거나 수정안이 null/빈 배열이어도 사유는 표시합니다.
- `GET /reports/{reportId}/preview`: 분석 완료 후 결과 대시보드에서 만료 시각이 포함된 `pdfUrl`로 PDF.js 뷰어를 구성하고 URL 만료 전에 다시 조회합니다. PDF는 지연 로드하며 CMap·표준 폰트·WASM·Worker는 동일 PDF.js 버전의 로컬 리소스를 배포합니다. 하이라이트는 1부터 시작하는 `page`, `UNROTATED_PDF_POINTS`의 좌상단 `[x0,y0,x1,y1]`를 회전·확대 비율에 맞춰 표시합니다. 문장 이슈도 블록/셀 단위입니다. 이슈 카드의 문서 위치 보기는 PDF 영역 안에서 해당 하이라이트로 이동하며, 상세를 닫아도 선택 강조는 유지합니다. 같은 위치를 다시 선택할 때도 다시 이동합니다.
- `GET /analyses/{analysisId}/result-report`: 구조화된 결과 리포트를 읽기 전용으로 표시합니다. 생성 실패 시 같은 `/retry`로 다시 생성할 수 있습니다.
- `GET /result-reports?keyword=&page=1`: 서버 검색과 페이지당 8건 조회. 서버 `filename`을 그대로 사용하며 프론트에서 중복 이름 번호를 다시 붙이지 않습니다. 목록 상태는 서버가 기준이며 sessionStorage에 분석 기록 목록을 저장하지 않습니다. 현재 작업으로 돌아가기 위한 ID·파일명 포인터만 세션에 보관합니다.
- `DELETE /reports/{reportId}`: 같은 업로드에 연결된 실패·재분석 기록까지 삭제합니다. 리포트 열기는 `analysisId`, 삭제는 `reportId`를 사용합니다. 삭제 성공 후 목록을 갱신하며 마지막 페이지가 비면 이전 유효 페이지를 조회합니다.

카드의 확인 토글과 상세 `확인` 버튼은 프론트 화면 상태입니다. 서버 기록이나 문서 원문을 수정하지 않습니다.

검증: 요청 순서, 인증, 멱등 키 재사용, 204/버전 처리, 기존 ID 재생성, 이슈 집계·상세, 검색·페이징·삭제 실패를 테스트합니다. 실제 이메일 로그인 계정으로 업로드 → 분석 → PDF/이슈 → 리포트 → 보관함 삭제의 배포 서버 확인은 별도로 구분합니다.

## 공유 기능 결정

공유 링크는 문서 저장 위치, 사용자별 접근 권한, 링크 만료와 폐기 정책이 필요하므로 현재 범위에서 제외합니다. 정책과 백엔드 API가 합의되기 전에는 UI에도 공유 버튼을 노출하지 않습니다.

## 오류 형식

모든 오류는 가능하면 아래 구조를 반환합니다.

```json
{ "code": "ANALYSIS_TIMEOUT", "message": "규정 조회 시간이 초과되었습니다." }
```

## 협업 규칙

1. API 응답 필드를 바꾸면 `contracts.ts`와 이 문서를 같은 PR에서 수정합니다.
2. 화면 컴포넌트에서 `fetch`를 직접 호출하지 않습니다.
3. 서버 데이터는 React Query, 입력 중인 로컬 데이터는 컴포넌트 훅으로 관리합니다.
4. API 요청에는 취소 가능한 `AbortSignal`을 전달합니다.
5. 백엔드 연결 전에는 Mock API로 전체 사용자 흐름을 검증합니다.

## 세 저장소의 연동 범위

실제 연동이 준비되면 계약 검사 외에 요청부터 결과 표시까지의 핵심 성공 흐름과 AI 시간 초과·오류가 화면에 전달되는 흐름을 검증한다. 검사한 웹·서버·AI의 Git SHA와 계약 버전을 기록하고, Mock 결과와 실제 연동 결과를 구분한다. 연동 변경 시 영향받는 조합을, 릴리스 후보에서는 핵심 전체 흐름을 검사한다. 현재 레포 간 자동 통합 검사는 연결되지 않았다.

웹은 `bareum-server`의 공개 API를 소비하고, AI 처리는 `bareum-server-ai`에서 관리한다. 웹↔서버 계약과 서버↔AI 계약은 변경 영향에 따라 따로 검토한다. AI 내부 변경이 공개 API에 영향을 주지 않으면 웹 코드 변경은 필요하지 않다. 계약 버전과 관련 PR을 연결해 적용 시점을 조율하며, 다른 저장소 내부 파일을 상대 경로로 직접 참조하지 않는다.
