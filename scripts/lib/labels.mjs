export const AGENT_NAMES = { claude: 'Claude Code', codex: 'Codex', antigravity: 'Antigravity' };

export const LABELS = {
  en: {
    types: { direction: 'Direction', override: 'Override', scope: 'Scope', correction: 'Correction', challenge: 'Challenge', approval: 'Approval', stop: 'Stop', rejection: 'Rejection' },
    tally: { override: 'overrode the AI', correction: 'corrected the AI', challenge: 'made the AI prove it', stop: 'stopped the agent', rejection: 'blocked a tool call', scope: 'set the scope', direction: 'set the direction', approval: 'approved a risky step' },
    claim: ['The AI wrote the code', 'I made the calls'], wroteLines: (n) => `The AI wrote ${n} ${n === '1' ? 'line' : 'lines'}`,
    sentence: (a, b) => `${a}. ${b}.`,
    legend: 'Gray is what the AI wrote, in order. Ticks are your messages, tall ticks your decisions', featured: 'The clearest call', me: 'Me', all: 'All', key: 'Key',
    decisions: (n) => `${n} decisions`, checked: (n, q) => `${n} decisions, all ${q} quotes match the logs`, projects: (n) => `${n} projects`,
    facts: (f) => f.map(([k, n], i) => {
      const t = n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
      const v = { prompt: `talked to the AI ${t}`, interrupt: `stopped it ${t}`, reject: `blocked it ${t}` }[k];
      return i ? v : v[0].toUpperCase() + v.slice(1);
    }).join(', '),
    proposed: 'AI proposed', aiSaid: 'AI said', quote: 'In your words', outcome: 'Outcome', evidence: 'Evidence', via: 'Agent',
    quickClaim: ['The AI wrote the code', 'I kept the wheel'],
    quickLegend: 'Gray is what the AI wrote, in order. Ticks are your messages, tall ticks where you stopped or blocked it',
    quickStats: { sessions: (n) => (n === 1 ? 'session' : 'sessions'), files: (n) => (n === 1 ? 'file touched' : 'files touched'), commits: (n) => (n === 1 ? 'commit' : 'commits') },
    quickBlocked: 'Blocked the AI', quickStopped: 'Stopped the AI', quickBreakdown: 'Activity breakdown',
    quickBlockedDesc: 'Blocked a tool call', quickStoppedDesc: 'Stopped the agent mid-task',
    quickInterventions: 'Stops & blocks', quickProjects: 'Projects',
    quickFoot: (s, f, c) => `${s} ${s === 1 ? 'session' : 'sessions'} · ${f} ${f === 1 ? 'file' : 'files'} · ${c} ${c === 1 ? 'commit' : 'commits'}`,
    quickCta: 'Want the full decision log with verified AI-vs-Me quotes? Run /you-decided in Claude Code or $you-decided in Codex.',
    quickLines: (n) => `${n} ${n === 1 || n === '1' ? 'line' : 'lines'}`, quickPrompts: (n) => `${n} ${n === 1 ? 'prompt' : 'prompts'}`,
    mdSummary: 'Summary', mdKey: 'Key Decisions', mdAll: 'All Decisions', mdDecision: 'Decision',
    mdCols: ['Date', 'Type', 'Topic', 'Decision', 'Outcome'],
  },
  ko: {
    types: { direction: '방향', override: '뒤집음', scope: '범위', correction: '바로잡음', challenge: '근거 요구', approval: '승인', stop: '중단', rejection: '실행 거부' },
    tally: { override: 'AI의 권고를 뒤집었다', correction: 'AI의 실수를 바로잡았다', challenge: 'AI에게 근거를 요구했다', stop: 'AI 작업을 멈췄다', rejection: 'AI의 실행을 막았다', scope: '범위를 정했다', direction: '방향을 정했다', approval: '위험한 단계를 승인했다' },
    claim: ['코드는 AI가 썼고', '판단은 내가 했다'], wroteLines: (n) => `코드 ${n}줄은 AI가 썼고`,
    sentence: (a, b) => `${a}, ${b}.`,
    legend: '회색은 AI가 쓴 양을 순서대로, 아래 선은 내 메시지, 긴 선은 내 결정', featured: '가장 분명했던 결정', me: '나', all: '전체', key: '핵심',
    decisions: (n) => `${n}건의 결정`, checked: (n, q) => `결정 ${n}건, 인용 ${q}개 모두 기록과 일치`, projects: (n) => `프로젝트 ${n}개`,
    facts: (f) => f.map(([k, n], i) => `${{ prompt: 'AI에게 ', interrupt: '', reject: '' }[k]}${n}번 ${{ prompt: '말했', interrupt: '멈췄', reject: '거부했' }[k]}${i === f.length - 1 ? '다' : '고'}`).join(', '),
    proposed: 'AI 제안', aiSaid: 'AI 원문', quote: '원문', outcome: '결과', evidence: '근거', via: '에이전트',
    quickClaim: ['코드는 AI가 썼고', '방향은 내가 잡았다'],
    quickLegend: '회색은 AI가 쓴 양을 순서대로, 아래 선은 내 메시지, 긴 선은 중단하거나 거부한 순간',
    quickStats: { sessions: () => '세션', files: () => '수정한 파일', commits: () => '커밋' },
    quickBlocked: '실행을 막은 순간', quickStopped: '작업을 멈춘 순간', quickBreakdown: '활동 요약',
    quickBlockedDesc: '도구 실행을 거부했다', quickStoppedDesc: '진행 중인 작업을 중단했다',
    quickInterventions: '중단·거부 기록', quickProjects: '프로젝트',
    quickFoot: (s, f, c) => `세션 ${s}개 · 파일 ${f}개 · 커밋 ${c}개`,
    quickCta: 'AI 원문과 내 원문이 대조된 전체 결정 로그를 만들려면 Claude Code에서 /you-decided 또는 Codex에서 $you-decided를 실행하세요.',
    quickLines: (n) => `${n}줄`, quickPrompts: (n) => `메시지 ${n}회`,
    mdSummary: '요약', mdKey: '핵심 결정', mdAll: '전체 결정', mdDecision: '결정',
    mdCols: ['날짜', '유형', '주제', '결정', '결과'],
  },
};
