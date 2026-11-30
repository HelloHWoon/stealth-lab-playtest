// [MINE] 사용자 시험 결과 코드 → 보고서용 표 (11/30)
// 사용: node tools/playtest/decode.mjs 결과.txt [더.txt …] [--exclude ID,ID] > 정리.md   (--exclude = 빼고 셀 시험 id, 예: 본인 예행)
//  · 파일 안 어디든 'SLPT1.…' 코드가 있으면 읽음 (카카오톡 대화 내보내기를 그대로 넣어도 됨). 같은 시험 id는 마지막 제출만
//  · P1~Pn = 제출 시각 순. 성공 기준 1(위험 인지, 11/30 확정)은 '이 게임 처음 + 비전공'인 사람만 대상
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2), xi = args.indexOf('--exclude');
const exclude = new Set(xi >= 0 ? (args[xi + 1] ?? '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean) : []);
const files = args.filter((a, i) => i !== xi && i !== xi + 1 || xi < 0);
if (!files.length) { console.error('사용: node tools/playtest/decode.mjs 결과.txt [...]'); process.exit(1); }
const decode = (code) => JSON.parse(Buffer.from(code.slice(6).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
const byId = new Map();
for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/SLPT1\.[A-Za-z0-9_-]+/g)) {
  try { const s = decode(m[0]); if (exclude.has(s.id)) continue; if (s.submitted) { const o = byId.get(s.id); if (!o || o.submittedAt < s.submittedAt) byId.set(s.id, s); } } catch (e) { console.error('읽지 못한 코드:', m[0].slice(0, 24), '…', e.message); }
}
const P = [...byId.values()].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)).map((s, i) => ({ ...s, P: `P${i + 1}` }));
if (!P.length) { console.error('제출된 결과 코드가 없습니다.'); process.exit(1); }

const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;
const KIND = { fixed: '고정', rot: '회전', drone: '드론' };
const LBL = {
  q9: { unaware: '몰랐음', couldnt: '알았지만 못 피함', unsure: '모르겠음', never: '안 들킴' },
  q10: { none: '없음', some: '조금', lot: '많이' }, q14: { first: '처음', before: '해 봄' },
  q15: { rare: '거의 안 함', sometimes: '가끔', often: '자주', daily: '거의 매일' }, q16: { none: '없음', few: '몇 번', often: '자주' },
  q17: { mouse: '마우스', touchpad: '터치패드', other: '기타' }, q18: { no: '비전공', yes: '전공' },
  q3: { never: '안 들킴' }, q4: { notused: '안 씀' },
};
const lbl = (q, v) => LBL[q]?.[v] ?? v;
const STAGES = ['STAGE 1', 'STAGE 2', 'STAGE 3'];
const lastClear = (s, st) => [...s.stages].reverse().find(r => r.stage === st);
/** 같은 스테이지 안에서 바로 앞 발각과 같은 장치에 다시 들킨 횟수 */
const repeats = (s) => s.dets.filter((d, i) => i > 0 && s.dets[i - 1].stage === d.stage && s.dets[i - 1].who === d.who).length;
const row = (cells) => `| ${cells.join(' | ')} |`;
const out = [];
const eligible = P.filter(s => s.survey.q14 === 'first' && s.survey.q18 === 'no');
const need = Math.ceil(eligible.length * 0.8);

out.push(`# 사용자 시험 결과 (${P.length}명, ${new Date().toISOString().slice(0, 10)} 정리)`, '');
out.push(row(['', '시험 id']), row(['---', '---']), ...P.map(s => row([s.P, s.id])), '');
if (exclude.size) out.push(`뺀 시험 id: ${[...exclude].join(', ')}`, '');
out.push('## 성공 기준 1 — 위험 인지 (설문)', '');
out.push(`대상: 이 게임 처음 + 비전공 = ${eligible.length}명 (${eligible.map(s => s.P).join(', ') || '없음'}). 통과선: 대상의 80% 이상 = ${need}명 이상, ③은 1명 이하.`, '');
const c1 = eligible.filter(s => s.survey.q1 >= 4).length, c2 = eligible.filter(s => s.survey.q2 >= 4).length, c3 = eligible.filter(s => s.survey.q9 === 'unaware').length;
out.push(row(['조건', '결과', '판정']), row(['---', '---', '---']));
out.push(row(['① Q1 빨간 빛 → 카메라가 보는 곳 4점 이상', `${c1} / ${eligible.length}`, c1 >= need && eligible.length ? '통과' : '미달']));
out.push(row(['② Q2 그림자 = 안 들킴 4점 이상', `${c2} / ${eligible.length}`, c2 >= need && eligible.length ? '통과' : '미달']));
out.push(row(['③ Q9 "위험한 줄 몰랐어요"', `${c3}명`, c3 <= 1 ? '통과' : '미달']));
out.push('', `**종합: ${c1 >= need && c2 >= need && c3 <= 1 && eligible.length ? '통과' : '미달'}**${eligible.length < 5 ? ` (대상 ${eligible.length}명 — 기준은 5명)` : ''}`, '');

// 자료 점검: 설문 답과 자동 기록이 어긋나는 사람, 화면이 느렸던 사람 (해석할 때 따로 표시)
const flags = [];
for (const s of P) {
  const a = s.survey, n = s.dets.length, F = s.fps, slow = F.n ? F.low30 / F.n : 0;
  if (n > 0 && (a.q9 === 'never' || a.q3 === 'never')) flags.push(`${s.P}: 설문은 '한 번도 안 들킴'(${[a.q3 === 'never' && 'Q3', a.q9 === 'never' && 'Q9'].filter(Boolean).join('·')})인데 자동 기록은 ${n}번 들킴 → 이 사람의 Q3·Q9는 신뢰하기 어려움`);
  if (n === 0 && a.q9 && a.q9 !== 'never') flags.push(`${s.P}: 자동 기록은 0번 들켰는데 Q9를 '${lbl('q9', a.q9)}'로 답함`);
  if (slow > 0.5) flags.push(`${s.P}: 플레이한 시간의 ${Math.round(slow * 100)}%가 30fps 미만(평균 ${(F.sum / F.n).toFixed(1)}fps) → 시간·발각 횟수에 기기 성능이 크게 섞임`);
  if (s.newGames > 0) flags.push(`${s.P}: '새 게임'을 ${s.newGames}번 눌러 처음부터 다시 함 → 발각 목록에 그 전 시도의 발각도 들어 있음(스테이지 표는 마지막 통과 기준)`);
}
if (flags.length) out.push('## 자료 점검 (해석할 때 주의)', '', ...flags.map(f => `- ${f}`), '');

out.push('## 사람별 설문', '');
out.push(row(['', '처음', '전공', '게임', '1인칭', '조작', 'Q1 빛', 'Q2 그림자', 'Q3 이유', 'Q4 해킹', 'Q5 안내', 'Q6 조작', 'Q7 재미', 'Q8 또', 'Q9 들킨 경우', 'Q10 어지러움']));
out.push(row(Array(16).fill('---')));
for (const s of P) { const a = s.survey; out.push(row([s.P, lbl('q14', a.q14), lbl('q18', a.q18), lbl('q15', a.q15), lbl('q16', a.q16), lbl('q17', a.q17), a.q1, a.q2, lbl('q3', a.q3), lbl('q4', a.q4), a.q5, a.q6, a.q7, a.q8, lbl('q9', a.q9), lbl('q10', a.q10)])); }
const avg = (k) => { const v = P.map(s => s.survey[k]).filter(x => typeof x === 'number'); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(2) : '-'; };
out.push('', `평균 (점수로 답한 사람만): Q1 ${avg('q1')} · Q2 ${avg('q2')} · Q3 ${avg('q3')} · Q4 ${avg('q4')} · Q5 ${avg('q5')} · Q6 ${avg('q6')} · Q7 ${avg('q7')} · Q8 ${avg('q8')}`, '');

out.push('## 보조 자료 — 자동 기록 (합격선 없음, 조작 실력·기기 성능이 섞인 값)', '');
out.push('스테이지 시간 = 그 스테이지 시계(튜토리얼·생성 연출·엘리베이터·일시 정지 제외, 들켜서 다시 한 시간 포함). 실제 경과 = 시작 안내에서 [시작하기] → 마지막 스테이지 통과(로딩·튜토리얼·일시 정지 포함).', '');
out.push(row(['', ...STAGES.map(st => `${st} 시간(발각)`), '스테이지 합', '실제 경과', '발각', '같은 장치 연달아', '해킹 사용', '해킹 모드(초)', '새 게임', '튜토리얼']));
out.push(row(Array(12).fill('---')));
for (const s of P) {
  const cl = STAGES.map(st => lastClear(s, st)), tot = cl.reduce((a, r) => a + (r?.time ?? 0), 0);
  const hs = Object.values(s.hackSec ?? {}).reduce((a, b) => a + b, 0);
  const wall = s.finishedAt && s.startedAt ? (Date.parse(s.finishedAt) - Date.parse(s.startedAt)) / 1000 : null;
  out.push(row([s.P, ...cl.map(r => (r ? `${mmss(r.time)} (${r.detections})` : '미통과')), mmss(tot), wall != null ? mmss(wall) : '-', s.dets.length, repeats(s), s.hacks.length, hs.toFixed(0), s.newGames, lastClear(s, 'STAGE 1')?.tutorial ?? '-']));
}
out.push('');
out.push('### 발각 목록', '');
out.push(row(['', '스테이지', '시각(초)', '장치', '종류', '위치 (x, z)', '상황']), row(Array(7).fill('---')));
for (const s of P) for (const d of s.dets) out.push(row([s.P, d.stage, d.t, d.who, KIND[d.kind] ?? d.kind, `${d.x}, ${d.z}`, d.cause.join(' ') || '-']));
out.push('');
out.push('### 장치별 발각 합계', '');
const dev = {}; for (const s of P) for (const d of s.dets) { const k = `${d.stage} · ${d.who} (${KIND[d.kind] ?? d.kind})`; dev[k] = (dev[k] ?? 0) + 1; }
out.push(row(['장치', '발각']), row(['---', '---']), ...Object.entries(dev).sort((a, b) => b[1] - a[1]).map(([k, v]) => row([k, v])), '');

out.push('## 환경', '');
out.push(row(['', '브라우저', 'OS', '그래픽카드', '화면', '평균 fps', '가장 낮은 1초', '30fps 미만(초)', '그래픽 설정']), row(Array(9).fill('---')));
for (const s of P) { const e = s.env, F = s.fps, o = e.opts; out.push(row([s.P, e.browser, e.os, e.gpu, e.screen, F.n ? (F.sum / F.n).toFixed(1) : '-', F.min ?? '-', F.low30, o ? `${Math.round(o.scale * 100)}% MSAA ${o.msaa}${o.volume ? ' 부피광' : ''}` : '-'])); }
out.push('');

out.push('## 자유 의견', '');
for (const [q, t] of [['q11', '가장 헷갈리거나 막혔던 순간'], ['q12', '가장 재미있었던 순간'], ['q13', '그 밖에']]) {
  out.push(`**${t}**`, '');
  for (const s of P) if (s.survey[q]) out.push(`- ${s.P}: ${s.survey[q].replace(/\s+/g, ' ')}`);
  out.push('');
}
console.log(out.join('\n'));
