export const AGENT_NAMES = { claude: 'Claude Code', codex: 'Codex', antigravity: 'Antigravity' };

export const LABELS = {
  en: {
    wroteLines: (n) => `AI wrote ${n} ${n === '1' ? 'line' : 'lines'}`, made: (n) => `I made ${n} ${n === 1 ? 'decision' : 'decisions'}`,
    me: 'Me',
    checked: (q) => `${q} ${q === 1 ? 'quote' : 'quotes'} checked against the logs`, projects: (n) => `${n} projects`,
    tag: (n, word) => `${n} ${word}`, noun: (k, n) => ({ prompt: 'message', interrupt: 'stop', reject: 'block', decision: 'decision' }[k] + (n === 1 ? '' : 's')),
    proposed: 'AI proposed', aiSaid: 'AI said', outcome: 'Outcome', evidence: 'Evidence',
    mdDecision: 'Decision',
    mdCols: ['Date', 'Topic', 'AI', 'Me', 'Outcome'], followed: 'Followed the AI', mine: 'Decided myself',
  },
  ko: {
    wroteLines: (n) => `AI가 쓴 코드 ${n}줄`, made: (n) => `내가 내린 결정 ${n}개`,
    me: '나',
    checked: (q) => `인용 ${q}개 원문 대조`, projects: (n) => `프로젝트 ${n}개`,
    tag: (n, word) => `${word} ${n}`, noun: (k) => ({ prompt: '메시지', interrupt: '중단', reject: '거부', decision: '결정' }[k]),
    proposed: 'AI 제안', aiSaid: 'AI 원문', outcome: '결과', evidence: '근거',
    mdDecision: '결정',
    mdCols: ['날짜', '주제', 'AI', '나', '결과'], followed: 'AI를 따름', mine: '내가 정함',
  },
};
