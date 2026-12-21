# you-decided

[English](README.md) | 한국어

에이전트와 나눈 지난 대화를 읽고, 내가 내린 결정을 원문과 함께 정리해 주는 스킬입니다. Claude Code와 Codex에서 쓸 수 있습니다.

<img src="docs/demo.png" width="760" alt="예시 카드. AI가 쓴 코드 9,893줄, 내가 내린 결정 7개. AI: 메모리 카운터로 IP별 제한을 두는 것이 가장 간단합니다. 나: IP가 아니라 API 키별로 제한해. 결과: API 키별로 제한.">

git에는 API 키별로 요청을 제한했다는 사실만 남습니다. 에이전트가 IP별 제한을 권했고 내가 거절했다는 사실은 남지 않습니다. 그 대화는 세션 기록에만 있는데, Claude Code는 기본적으로 [30일이 지나면 기록을 지웁니다](https://code.claude.com/docs/en/data-usage).

## 사용법

```bash
npx skills add keemgdeok/you-decided -g
```

[skills](https://github.com/vercel-labs/skills) 설치 도구를 쓰며 Node 22.20 이상이 필요합니다. Node 20이라면 저장소를 `~/.claude/skills/you-decided`나 `~/.codex/skills/you-decided`에 clone하세요. Codex는 기록을 대부분 압축해 두는데, 이를 읽으려면 Node 22.15 이상이 필요합니다.

에이전트와 작업했던 프로젝트를 열고 `/you-decided`를 입력하세요. Codex에서는 `$you-decided`입니다.

설치하지 않고 예시만 보려면:

```bash
npx github:keemgdeok/you-decided demo
```

## 결과물

프로젝트의 `.you-decided/` 폴더에 생기고, git에는 올라가지 않습니다.

- `report.html`: 내가 정한 결정과 AI를 따른 결정의 개수, 그리고 결정마다 AI가 한 말과 내가 한 말을 나란히
- `card.png`: 결정 하나를 담은 이미지 (Chrome, Chromium, Edge 중 하나 필요)
- `decisions.json`: 위 두 파일의 데이터, 직접 고쳐도 됨

PR에 붙일 Markdown이나, 인용과 파일 경로를 뺀 공유용이 필요하면 에이전트에게 말하세요.

## 동작 방식

1. 스크립트가 Claude Code, Codex, Antigravity 기록에서 내 메시지와 그 직전에 에이전트가 한 말을 모읍니다. 키, 이메일, IP 주소는 가립니다.
2. 에이전트가 읽고 결정을 고릅니다.
3. 스크립트가 모든 인용을 기록에서 찾아봅니다. 하나라도 다르면 리포트를 만들지 않습니다.

인용은 코드가 확인하지만, 무엇이 결정인지는 에이전트가 판단합니다. 빠뜨리거나 사소한 것을 고를 수 있으니, 빼거나 더할 것을 말해 주세요.

## 실행하기 전에

- **시간과 비용:** 메시지 216개짜리 프로젝트에서 144초가 걸렸고, Claude Code(Opus 5.5) 비용은 $2.34였습니다. 기록이 더 많으면 최근 세션부터 15쪽까지 읽고 멈춥니다. 다시 실행하면 이어서 읽습니다.
- **개인정보:** 스크립트는 아무것도 전송하지 않습니다. 다만 에이전트가 기록을 읽으므로, 평소 대화처럼 모델 제공사로 전달됩니다.
- **공유:** 가리기는 패턴을 찾는 방식이라 놓칠 수 있습니다. 공유용에도 프로젝트 이름과 결정 요약은 남으니, 올리기 전에 확인하세요.
- **줄 수:** 기록에 남은 수정 내용으로 어림한 값입니다. `+`는 기록에 일부만 남아 있다는 뜻입니다.
- **환경:** macOS에서 써 봤고, 테스트는 Linux에서도 통과합니다. Windows와 Antigravity 안에서 스킬로 실행하는 것은 확인하지 않았습니다.

## 개발

설치할 것 없이 `npm test`로 전체 테스트를 실행합니다. 기록을 잘못 읽으면 이슈로 알려 주세요. 실제 기록 대신 지어낸 예시를 붙여 주세요.

[MIT](LICENSE)
