export const AGENT_NAMES = { claude: 'Claude Code', codex: 'Codex', antigravity: 'Antigravity' };

export const LABELS = {
  en: {
    types: { direction: 'Direction', override: 'Override', scope: 'Scope', correction: 'Correction', challenge: 'Challenge', approval: 'Approval', stop: 'Stop', rejection: 'Rejection' },
    wroteLines: (n) => `AI wrote ${n} ${n === '1' ? 'line' : 'lines'}`, made: (n) => `I made ${n} ${n === 1 ? 'decision' : 'decisions'}`,
    me: 'Me', all: 'All', key: 'Key',
    checked: (q) => `${q} ${q === 1 ? 'quote' : 'quotes'} checked against the logs`, projects: (n) => `${n} projects`,
    tag: (n, word) => `${n} ${word}`, noun: (k, n) => ({ prompt: 'message', interrupt: 'stop', reject: 'block', decision: 'decision' }[k] + (n === 1 ? '' : 's')),
    proposed: 'AI proposed', aiSaid: 'AI said', outcome: 'Outcome', evidence: 'Evidence', via: 'Agent',
    mdSummary: 'Summary', mdKey: 'Key Decisions', mdAll: 'All Decisions', mdDecision: 'Decision',
    mdCols: ['Date', 'Type', 'Topic', 'Decision', 'Outcome'],
  },
  ko: {
    types: { direction: '방향', override: '뒤집음', scope: '범위', correction: '바로잡음', challenge: '근거 요구', approval: '승인', stop: '중단', rejection: '실행 거부' },
    wroteLines: (n) => `AI가 쓴 코드 ${n}줄`, made: (n) => `내가 내린 결정 ${n}개`,
    me: '나', all: '전체', key: '핵심',
    checked: (q) => `인용 ${q}개 원문 대조`, projects: (n) => `프로젝트 ${n}개`,
    tag: (n, word) => `${word} ${n}`, noun: (k) => ({ prompt: '메시지', interrupt: '중단', reject: '거부', decision: '결정' }[k]),
    proposed: 'AI 제안', aiSaid: 'AI 원문', outcome: '결과', evidence: '근거', via: '에이전트',
    mdSummary: '요약', mdKey: '핵심 결정', mdAll: '전체 결정', mdDecision: '결정',
    mdCols: ['날짜', '유형', '주제', '결정', '결과'],
  },
};
