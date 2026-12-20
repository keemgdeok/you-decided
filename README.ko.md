<h1 align="center">you-decided</h1>

<p align="center"><strong>코드는 AI가 썼습니다. 결정은 <em>당신</em>이 했습니다.</strong></p>

<p align="center">
  <a href="https://github.com/keemgdeok/you-decided/actions/workflows/test.yml"><img src="https://github.com/keemgdeok/you-decided/actions/workflows/test.yml/badge.svg" alt="테스트"></a>
  <img src="https://img.shields.io/badge/reads-Claude%20Code%2C%20Codex%2C%20Antigravity-111111?style=flat-square" alt="Claude Code, Codex, Antigravity 기록 지원">
  <img src="https://img.shields.io/badge/dependencies-0-111111?style=flat-square" alt="의존성 없음">
  <img src="https://img.shields.io/badge/license-MIT-111111?style=flat-square" alt="MIT 라이선스">
</p>

<p align="center"><a href="README.md">English</a> | 한국어</p>

<p align="center">
  <img src="docs/demo.png" width="760" alt="you-decided 카드: 코드는 AI가 썼고 판단은 내가 했다, 뒤집고 바로잡은 횟수와 가장 분명했던 결정의 AI 원문과 내 원문">
</p>

git 기록에는 무엇이 바뀌었는지만 남고, 누가 그렇게 정했는지는 남지 않습니다.
에이전트가 코드 대부분을 쓰는 지금, 여전히 당신 몫인 것은 판단입니다. 고른 방향, 거절한 조언, 잘라낸 범위, 멈춘 명령이 그렇습니다.

게다가 그 기록은 사라집니다. Claude Code는 기본적으로 [30일이 지난 대화 기록을 지웁니다](https://code.claude.com/docs/en/data-usage).

`you-decided`는 PC에 있는 Claude Code, Codex, Antigravity 기록을 읽어, 그 판단들을 당신이 실제로 한 말 그대로 AI가 한 말 옆에 남깁니다.

```bash
npx github:keemgdeok/you-decided
```

에이전트와 함께 만든 프로젝트 안에서 실행하세요. 몇 초면 끝나고, API 키도 토큰도 들지 않으며, 아무것도 PC 밖으로 나가지 않습니다. 당신의 숫자가 담긴, 공유해도 안전한 카드가 나옵니다. 위 카드처럼 인용까지 담으려면 [스킬을 설치](#전체-결정-로그-ai-원문-vs-내-원문-검증)하세요.

| `git log`에 남는 것 | `you-decided`에 남는 것 |
|---|---|
| `feat: add rate limiting` | **뒤집음.** 에이전트: *"The simplest option is a per-IP limit with an in-memory counter."* 당신: *"Limit per API key, not per IP."* |
| `Move rate limit counters to Redis` | **근거 요구.** *"Are you sure an in-memory counter works? We run 4 replicas behind the load balancer."* |
| *(없음)* | **중단.** 기존 링크 210만 개를 다시 쓰려던 에이전트를 멈춤 |

## 그냥 에이전트에게 물어보면 안 되나요?

기록을 Claude에 붙여 넣고 "내가 뭘 결정했어?"라고 물을 수 있습니다. 세션 하나에 대해 그럴듯한 답을 얻지만, 어느 인용이 진짜인지 알 방법이 없습니다.

| | 에이전트에게 묻기 | you-decided |
|---|---|---|
| 인용 | 바꿔 말하거나 지어내기도 함 | 코드가 내 기록과 글자 단위로 대조하고, 틀리면 리포트를 만들지 않음 |
| AI가 한 말 | 대충 기억함 | 당신이 답하기 직전 AI가 실제로 쓴 문장 |
| 어떤 기록 | 붙여 넣은 것만 | 이 프로젝트 파일을 건드린 Claude Code, Codex, Antigravity 세션 전부 |
| 얼마나 | 한 번에 들어가는 만큼 | 몇 달치를 쪽 단위로 읽고, 지난번 멈춘 곳부터 이어서 |
| 비밀 값 | 그대로 전달 | 에이전트가 읽기 전에 가림 |
| 숫자 | 어림짐작 | AI에게 말한 횟수, 멈춘 횟수, 거부한 횟수를 코드가 기록 이벤트에서 직접 셈 |
| 결과 | 매번 다른 채팅 답변 | 매번 같은 리포트와 카드, 직접 고칠 수 있는 JSON |

## 몇 초 만에 먼저 해 보기 (API 키·토큰 0원)

```bash
npx github:keemgdeok/you-decided          # 지금 있는 프로젝트
npx github:keemgdeok/you-decided --all    # 모든 프로젝트
npx github:keemgdeok/you-decided demo     # 지어낸 데이터로 만든 예시, 내 기록은 건드리지 않음
```

LLM 호출 없이 공유용으로 안전한 요약 카드(`quick-card.png`, 원문 발췌 제외)와 로컬 리포트(`quick-report.html`)를 만들어 줍니다. AI가 쓴 대략적인 코드 줄 수, 대화·중단·거부 횟수, 세션 파형, 실제로 막거나 멈춘 순간이 바로 나옵니다.

## 전체 결정 로그 (AI 원문 vs 내 원문 검증)

AI를 뒤집고 바로잡고 범위를 잘라낸 결정 원문까지 모두 뽑아 대조하려면 에이전트 스킬로 설치하세요.

Claude Code:

```bash
git clone https://github.com/keemgdeok/you-decided ~/.claude/skills/you-decided
```

Codex:

```bash
git clone https://github.com/keemgdeok/you-decided ~/.codex/skills/you-decided
```

그다음 프로젝트 안에서:

```text
/you-decided
```

Codex에서는 `$you-decided`를 입력합니다. Node 20 이상이 필요합니다.

## 결과물

모두 프로젝트 안 `.you-decided/`에 생깁니다.

- `quick-report.html` / `quick-card.png`: 스크립트를 바로 실행했을 때의 0토큰 즉시 요약 결과물(전체 리포트를 덮어쓰지 않으며, `quick-card.png`는 기본적으로 로그 원문을 뺌)
- `report.html`: AI가 쓴 코드 줄 수를 넣은 헤드라인, 프로젝트 전체를 그린 파형(회색은 AI가 쓴 양, 아래 선은 내 메시지, 긴 선은 내 결정), 코드가 기록에서 바로 센 숫자(AI에게 말한 횟수, 멈춘 횟수, 거부한 실행 수), AI를 뒤집고 바로잡고 멈추고 이끈 횟수, 가장 분명했던 결정의 AI 원문과 내 원문, 유형별로 거를 수 있는 전체 결정 목록
- `card.png`: 가장 분명했던 검증 결정을 담은 1200×630 카드(외부 공개 시 인용을 빼려면 `--share`로 `card-share.png` 생성). Chrome, Chromium, Edge 중 하나가 필요하고, 없으면 `card.html`이 생깁니다
- `decisions.json`: 결정을 담은 JSON. 동의하지 않으면 고치고 다시 렌더하면 됩니다
- `decisions.md` (`--md` 옵션): PR 본문, 회고, 포트폴리오에 바로 붙여 넣을 수 있는 Markdown 요약

나중에 다시 실행하면 새로 생긴 것만 읽습니다. 결정이 인용한 순간은 따로 보관하므로, 에이전트가 원본 기록을 지운 뒤에도 리포트를 만들 수 있습니다.
`--share`를 붙이면(에이전트에게 공유용을 달라고 해도 됩니다) 인용, AI 제안, 파일 경로를 뺍니다. `--md`를 붙이면 `decisions.md`(공유용은 `decisions-share.md`)도 함께 생성합니다.

## 실제로 돌려 본 결과

만든 사람의 기록, macOS 기준입니다.

| 에이전트 | 프로젝트 | 기록 | 시간 | 비용 | 결정 |
|---|---|---|---|---|---|
| Claude Code | 데이터 파이프라인 | Codex 세션 6개, 순간 131개 | 2.5분 | $1.71 | 31건 |
| Claude Code | Kubernetes PR | Antigravity 세션 1개 | 41초 | $0.39 | 9건 |
| Codex | Kubernetes PR | 같음 | 2.6분 | ChatGPT 요금제 | 8건 |

줄 수는 기록에 남은 수정 내용에서 센 근삿값입니다(같은 세션의 전체 덮어쓰기는 바뀐 줄만 세고, 셸 heredoc 쓰기는 포함되지 않으며, Antigravity는 긴 도구 인자를 잘라 저장하므로 실제보다 적게 나옵니다).
추출 단계만 따로 재면 에이전트 3종의 세션 약 65개를 2~3초에 읽고, 즉시 요약 모드는 헤드리스 Chrome으로 PNG 카드를 찍는 시간이 몇 초 추가됩니다.
Antigravity 안에서 스킬로 실행하는 것과 Windows, Linux는 아직 검증하지 않았습니다.

## 믿을 수 있는 이유

요약은 에이전트가 쓰지만, 일반 코드가 원본 기록을 다시 읽어 모든 인용을 대조하고, 전부 통과해야 리포트를 만듭니다. 대조 전에 비밀 값은 가리고 아주 긴 메시지는 자릅니다. 에이전트가 원본 기록을 이미 지웠다면 추출할 때 저장한 사본과 대조하고, 그런 순간이 몇 개인지 알려 줍니다. 막는 경우는 다음과 같습니다.

- 하지 않은 말을 인용
- 인용 없는 결정
- 의미가 없을 정도로 짧은 인용(원문 전체가 아닌데 8자 미만)
- 에이전트가 하지 않은 말을 인용
- 에이전트의 추천을 인용하지 않은 뒤집음
- 없는 순간을 인용
- 그 결정 뒤에 생기지 않은 파일이나 커밋을 근거로 사용

규칙마다 테스트가 있습니다.

## 개인정보

- 스크립트는 네트워크 호출을 하지 않고(`npx`가 패키지를 내려받는 것은 제외), 리포트도 Content-Security-Policy로 외부 요청을 막습니다.
- 흔한 API 키·토큰(OpenAI, Anthropic, Stripe, Google, GitHub, GitLab, npm, HuggingFace, AWS, Slack, JWT, Bearer/Basic 인증 헤더, URL 비밀번호, 개인키), 이메일, IP 주소, 홈 폴더 경로는 파일로 쓰기 전에 가립니다. 패턴 기반 마스킹은 완벽할 수 없으므로 외부에 올리기 전에 확인하거나 `--share`를 쓰세요.
- 판단 단계에서는 에이전트가 기록을 읽습니다. 평소 그 모델을 쓸 때와 같습니다.
- 모든 출력 폴더(기본 `.you-decided/` 및 `--out DIR`)에 `*` 한 줄짜리 `.gitignore`를 만들고, `you-decided`가 만들지 않은 비어 있지 않은 폴더는 거부하므로 git 노출이나 기존 파일 삭제가 일어나지 않습니다.

## 결정 유형

| 유형 | 뜻 |
|---|---|
| 뒤집음 | 에이전트의 추천과 다르게 정함 |
| 바로잡음 | 에이전트의 실수를 고침 |
| 근거 요구 | 에이전트에게 주장의 근거를 요구함 |
| 중단 | 진행 중인 작업을 멈춤 |
| 실행 거부 | 명령이나 수정을 거절함 |
| 범위 | 범위를 정하거나 잘라냄 |
| 방향 | 무엇을 만들지, 다음에 무엇을 할지 정함 |
| 승인 | 위험한 단계를 허락함 |

## 자주 묻는 질문

**내 결정을 왜 AI가 고르나요?**
AI는 고르고 요약만 합니다. 인용과 근거는 코드가 검사하고, `decisions.json`은 직접 고칠 수 있습니다.

**기록이 너무 많아요.**
한 번 실행에 새 순간을 최대 15쪽까지 읽고, 그만큼으로 리포트를 만든 뒤 남은 양을 알려 줍니다. 다음 실행이 거기서 이어갑니다.

**프로젝트가 여러 개 든 폴더에서 실행했어요.**
프로젝트 목록을 보여 주고 어느 것인지 묻습니다. 하나만 보려면 `/you-decided 이름`, 전부 보려면 `/you-decided all`을 입력하세요.

**회사에서 써도 되나요?**
에이전트가 원래 모델에 보내는 것 말고는 PC 밖으로 나가는 것이 없습니다. 올리기 전에는 `--share`를 쓰고 회사 규정을 확인하세요.

## 개발

```bash
git clone https://github.com/keemgdeok/you-decided && cd you-decided
npm test
```

설치할 의존성은 없습니다. 잘못 읽는 기록이 있으면 이슈로 알려 주세요. 실제 기록 대신 지어낸 예시를 붙여 주세요.

## 라이선스

MIT
