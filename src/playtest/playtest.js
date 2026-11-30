// [MINE] 사용자 시험 모드 (11/30 본인 결정 — 별도 시험용 저장소 stealth-lab-playtest 전용)
//  · 시작 안내(동의) → 새 게임(튜토리얼부터) → STAGE 1~3 → 끝난 뒤 설문(플레이 경험만) → 결과 화면(요약 + 결과 코드 복사 + 캡처 안내)
//  · 자동 기록: 스테이지별 통과 결과(결과 보고서와 같은 buildResult), 발각마다 장치·종류·위치·시각, 해킹 사용, 해킹 모드 시간, 평균 fps, 환경
//  · 브라우저 저장소에 계속 저장 → 새로 고침해도 이어 감(이어하기), 끝난 뒤에는 결과 화면이 다시 뜸. 주소에 ?reset = 시험 기록 지우기(본인 예행용)
//  · 결과 코드 = 'SLPT1.' + base64url(UTF-8 JSON) — tools/playtest/decode.mjs가 표로 정리
//  · 성공 기준(11/30 확정): ① 위험 인지 = 설문 Q1·Q2 4점 이상 + Q9 '위험한 줄 몰랐어요' 1명 이하 (비전공·처음인 사람 5명 중 4명 이상) ② 성능 = 본인 노트북에서 따로 측정
import { buildResult } from '../ui/report.js';

const KEY = 'stealth-lab.playtest.v1';
const VERSION = 1;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mmss = (t) => `${Math.floor(t / 60)}분 ${String(Math.floor(t % 60)).padStart(2, '0')}초`;
const KIND = { fixed: '고정 카메라', rot: '회전 카메라', drone: '드론' };

// ---------- 설문 문항 (11/30 본인 확정, 비전공자 대상 — 화면 문장 그대로) ----------
const LIKERT = [
  { id: 'q1', text: '빨간 빛을 보고 카메라가 어디를 보고 있는지 알 수 있었다.' },
  { id: 'q2', text: '그림자 속에 있으면 들키지 않는다는 걸 알 수 있었다.' },
  { id: 'q3', text: '들켰을 때, 왜 들켰는지 알 수 있었다.', extra: ['never', '한 번도 안 들켰어요'] },
  { id: 'q4', text: '해킹 모드(Tab 키를 누르면 화면이 빨갛게 바뀌는 상태)가 지나가는 데 도움이 됐다.', extra: ['notused', '안 써 봤어요'] },
  { id: 'q5', text: '연구원의 안내(목소리와 화면 글자)만으로 무엇을 해야 할지 알 수 있었다.' },
  { id: 'q6', text: '걷고 둘러보는 조작이 편했다.' },
  { id: 'q7', text: '게임이 재미있었다.' },
  { id: 'q8', text: '한 번 더 해 보고 싶다.' },
];
const CHOICE = [
  { id: 'q9', sec: '들켰을 때', text: '들켰을 때는 주로 어떤 경우였나요?', opts: [['unaware', '위험한 줄 몰랐어요'], ['couldnt', '위험한 줄 알았는데 피하지 못했어요'], ['unsure', '잘 모르겠어요'], ['never', '한 번도 안 들켰어요']], col: true },
  { id: 'q10', sec: '불편했던 점', text: '하는 동안 어지럽거나 눈이 불편한 적이 있었나요?', opts: [['none', '없었어요'], ['some', '조금 있었어요'], ['lot', '많이 있었어요']] },
];
const FREE = [
  { id: 'q11', text: '가장 헷갈리거나 막혔던 순간은 언제였나요?' },
  { id: 'q12', text: '가장 재미있었던 순간은 언제였나요?' },
  { id: 'q13', text: '그 밖에 하고 싶은 말이 있다면 적어 주세요.' },
];
const ABOUT = [
  { id: 'q14', text: '이 게임을 오늘 처음 해 봤나요?', opts: [['first', '처음이에요'], ['before', '전에 해 본 적 있어요']] },
  { id: 'q15', text: '평소 게임(컴퓨터·휴대폰)을 얼마나 하나요?', opts: [['rare', '거의 안 해요'], ['sometimes', '가끔(한 달에 몇 번)'], ['often', '자주(일주일에 몇 번)'], ['daily', '거의 매일']] },
  { id: 'q16', text: "'내 눈으로 보는 시점'으로 걸어 다니는 게임을 해 본 적 있나요? (예: 배틀그라운드, 마인크래프트)", opts: [['none', '없어요'], ['few', '몇 번 해 봤어요'], ['often', '자주 해요']] },
  { id: 'q17', text: '무엇으로 조작했나요?', opts: [['mouse', '마우스'], ['touchpad', '노트북 터치패드'], ['other', '기타']] },
  { id: 'q18', text: '컴퓨터 관련 학과(컴퓨터공학·소프트웨어 등)를 전공했거나 전공하고 있나요?', opts: [['no', '아니요'], ['yes', '예']] },
];
const REQUIRED = [...LIKERT.map(q => q.id), ...CHOICE.map(q => q.id), ...ABOUT.map(q => q.id)];

/** UTF-8 문자열 → base64url (결과 코드) */
function b64url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const newId = () => Math.random().toString(36).slice(2, 8).toUpperCase();

export class Playtest {
  /** renderer: 그래픽카드 이름 읽기, getOpts: 지금 그래픽 설정, onStart: [시작하기] → 새 게임 (사용자 클릭 안에서 불러 마우스 잠금 허용) */
  constructor({ renderer, getOpts, onStart }) {
    Object.assign(this, { renderer, getOpts, onStart });
    if (new URLSearchParams(location.search).has('reset')) { try { localStorage.removeItem(KEY); } catch { /* */ } history.replaceState(null, '', location.pathname); }
    this.s = this.load();
    this.el = null; this.prevMode = null; this.lastDet = null; this.lastHack = 0; this.fpsWin = { t: 0, n: 0 }; this.saveT = 0;
    const lab = document.querySelector('#menu [data-act="lab"]'); if (lab) lab.hidden = true;   // 시험 버전: 실험실 버튼 숨김 (시험과 관계없는 방)
    document.body.classList.add('playtest');
  }
  load() { try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s?.v === VERSION) return s; } catch { /* */ } return null; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* 저장 불가 환경: 메모리에만 */ } }
  get isOpen() { return !!this.el; }

  /** 메인 화면 + 광과민성 경고가 끝난 뒤: 처음이면 시작 안내, 끝났는데 설문 전이면 설문, 제출했으면 결과 화면 */
  ready() {
    if (!this.s) this.showIntro();
    else if (this.s.submitted) this.showResult();
    else if (this.s.finished) this.openSurvey();
  }
  env() {
    let gpu = '';
    try { const gl = this.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); gpu = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch { /* */ }
    const ua = navigator.userAgent, m = /Edg\/(\d+)/.exec(ua) || /Whale\/(\d+)/.exec(ua) || /Firefox\/(\d+)/.exec(ua) || /Chrome\/(\d+)/.exec(ua) || /Version\/(\d+).*Safari/.exec(ua);
    const name = /Edg\//.test(ua) ? 'Edge' : /Whale\//.test(ua) ? 'Whale' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'other';
    const os = /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'other';
    return { browser: `${name} ${m?.[1] ?? ''}`.trim(), os, gpu: String(gpu).slice(0, 120), screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, opts: this.getOpts?.() ?? null };
  }
  begin() {
    this.s = { v: VERSION, id: newId(), startedAt: new Date().toISOString(), finishedAt: null, finished: false, submitted: false,
      env: this.env(), newGames: 0, stages: [], dets: [], hacks: [], hackSec: {}, fps: { sum: 0, n: 0, min: null, low30: 0 }, survey: null };
    this.save();
  }
  /** 새 게임을 누를 때마다 (시험 도중 처음부터 다시 한 횟수) */
  newGame() { if (!this.s || this.s.finished) return; this.s.newGames++; this.save(); }

  /** 매 프레임 (main.js): 발각·해킹 사용·통과를 지켜보고, 해킹 모드 시간·fps를 모음 */
  frame(dt, { screen, frozen, intro, run }) {
    if (!this.s || this.s.finished || screen !== 'game' || !run.started) { this.prevMode = run?.mode; return; }
    const stage = run.room?.id ?? '?';
    // 발각: 발각 횟수가 늘면 그 순간의 장치·위치 (run.deathCtx는 발각 순간 채워짐)
    if (this.lastDet == null || run.detections < this.lastDet) this.lastDet = run.detections;
    if (run.detections > this.lastDet) {
      this.lastDet = run.detections;
      const who = run.deathWho ?? run.deathCtx?.name ?? '?', D = run.deathCtx ?? {};
      const cam = run.devices?.cams?.find(c => c.def.name === who);
      const kind = D.kind === 'drone' ? 'drone' : cam?.def.sweep ? 'rot' : 'fixed';
      this.s.dets.push({ stage, t: +run.clock.real.toFixed(1), who, kind, x: +(D.pos?.x ?? 0).toFixed(1), z: +(D.pos?.z ?? 0).toFixed(1),
        cause: ['keypad', 'viewing', 'recentOn', 'crouchSafe', 'air', 'hack'].filter(k => D[k]) });
      this.save();
    }
    // 해킹 사용: 해킹 기록이 늘면 (스테이지를 다시 시작하면 기록이 비워지므로 줄면 0부터)
    const log = run.hack?.log ?? [];
    if (log.length < this.lastHack) this.lastHack = 0;
    for (; this.lastHack < log.length; this.lastHack++) { const h = log[this.lastHack]; this.s.hacks.push({ stage, t: h.t, hack: h.hack, target: h.target }); this.save(); }
    // 통과: 모드가 'clear'로 바뀌는 순간 = 결과 보고서와 같은 결과(buildResult)
    if (run.mode === 'clear' && this.prevMode !== 'clear' && !run.lab) { this.s.stages.push(buildResult(run)); this.save(); }
    this.prevMode = run.mode;
    if (frozen || intro) return;
    if (run.mode === 'hack') this.s.hackSec[stage] = +((this.s.hackSec[stage] ?? 0) + dt).toFixed(2);
    // fps: 1초 창마다 (평균·가장 낮은 1초·30 미만이었던 초 수)
    const W = this.fpsWin; W.t += dt; W.n++;
    if (W.t >= 1) { const f = W.n / W.t, F = this.s.fps; F.sum += f; F.n++; F.min = F.min == null ? +f.toFixed(1) : Math.min(F.min, +f.toFixed(1)); if (f < 30) F.low30++; W.t = 0; W.n = 0; }
    this.saveT += dt; if (this.saveT > 5) { this.saveT = 0; this.save(); }
  }
  /** 마지막 스테이지 통과 → 메인 화면으로 돌아온 뒤 (main.js afterClear) */
  finish() { if (!this.s || this.s.finished) return; this.s.finished = true; this.s.finishedAt = new Date().toISOString(); this.save(); this.openSurvey(); }

  // ---------- 화면 ----------
  mount(html, cls) {
    this.close();
    const el = document.createElement('div'); el.id = 'pt'; el.className = cls; el.innerHTML = `<div class="ptp" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(el); this.el = el; return el;
  }
  close() { this.el?.remove(); this.el = null; }

  showIntro() {
    const el = this.mount(`
      <div class="ptk">사용자 시험</div>
      <h2>시험용 버전 안내</h2>
      <p>이 게임은 대학 과제로 만든 게임의 시험 버전이에요.</p>
      <p>플레이하는 동안 걸린 시간, 들킨 횟수 같은 기록이 자동으로 저장돼요. 이름이나 연락처는 저장하지 않고, 결과는 과제 보고서에만 써요.</p>
      <p>모두 끝나면 짧은 설문(2~3분)이 나와요.</p>
      <p class="ptn">🎧 소리를 켜고, 가능하면 마우스를 써 주세요.</p>
      <div class="ptb"><button type="button" data-a="start">시작하기</button></div>`, 'intro');
    el.querySelector('[data-a="start"]').addEventListener('click', () => { this.begin(); this.close(); this.onStart(); });
  }

  openSurvey() {
    const likert = (q) => `<fieldset class="pq" data-q="${q.id}"><legend>${esc(q.text)}</legend>
      <div class="lk"><span class="lo">전혀 아니다</span>${[1, 2, 3, 4, 5].map(v => `<label><input type="radio" name="${q.id}" value="${v}"><b>${v}</b></label>`).join('')}<span class="hi">매우 그렇다</span></div>
      ${q.extra ? `<label class="ex"><input type="radio" name="${q.id}" value="${q.extra[0]}"><span>${esc(q.extra[1])}</span></label>` : ''}</fieldset>`;
    const choice = (q) => `<fieldset class="pq" data-q="${q.id}"><legend>${esc(q.text)}</legend>
      <div class="ch${q.col ? ' col' : ''}">${q.opts.map(([v, t]) => `<label><input type="radio" name="${q.id}" value="${v}"><span>${esc(t)}</span></label>`).join('')}</div></fieldset>`;
    const free = (q) => `<div class="pq free"><label for="${q.id}">${esc(q.text)}</label><textarea id="${q.id}" name="${q.id}" rows="2" maxlength="500"></textarea></div>`;
    const el = this.mount(`
      <div class="ptk">설문</div>
      <h2>마지막으로 짧은 설문이에요.</h2>
      <p class="ptn">정답은 없어요. 느낀 대로 골라 주세요.</p>
      <form novalidate>
        <h3>1. 플레이해 보니</h3><p class="dim">1 전혀 아니다 · 2 · 3 보통 · 4 · 5 매우 그렇다</p>
        ${LIKERT.map(likert).join('')}
        <h3>2. ${esc(CHOICE[0].sec)}</h3>${choice(CHOICE[0])}
        <h3>3. ${esc(CHOICE[1].sec)}</h3>${choice(CHOICE[1])}
        <h3>4. 자유롭게 <small>(선택, 비워 둬도 돼요)</small></h3>${FREE.map(free).join('')}
        <h3>5. 나에 대해</h3>${ABOUT.map(choice).join('')}
        <div class="ptb"><span class="left"></span><button type="submit" disabled>제출하기</button></div>
        <p class="dim">필수 문항을 다 고르면 눌러져요. 제출한 뒤에는 고칠 수 없어요.</p>
      </form>`, 'survey');
    const form = el.querySelector('form'), btn = form.querySelector('[type="submit"]'), left = form.querySelector('.left');
    const answers = () => Object.fromEntries(REQUIRED.map(id => [id, form.querySelector(`input[name="${id}"]:checked`)?.value ?? null]));
    const refresh = () => {
      const a = answers(), miss = REQUIRED.filter(id => a[id] == null);
      btn.disabled = miss.length > 0; left.textContent = miss.length ? `남은 필수 문항 ${miss.length}개` : '';
      for (const f of form.querySelectorAll('fieldset.pq')) f.classList.toggle('done', a[f.dataset.q] != null);
    };
    form.addEventListener('change', refresh); refresh();
    form.addEventListener('submit', (e) => {
      e.preventDefault(); if (btn.disabled) return;
      const a = answers();
      for (const id of REQUIRED) if (/^\d$/.test(a[id])) a[id] = +a[id];
      for (const q of FREE) a[q.id] = form.querySelector(`#${q.id}`).value.trim();
      this.s.survey = a; this.s.submitted = true; this.s.submittedAt = new Date().toISOString(); this.save();
      this.showResult();
    });
  }

  /** 시험자에게 보이는 요약 (가장 많이 들킨 곳 = 스테이지 + 장치) */
  summary() {
    const S = this.s, last = {};
    for (const r of S.stages) last[r.stage] = r;   // 스테이지를 다시 했으면 마지막 통과
    const total = Object.values(last).reduce((a, r) => a + r.time, 0);
    const by = {}; for (const d of S.dets) { const k = `${d.stage}|${d.who}|${d.kind}`; by[k] = (by[k] ?? 0) + 1; }
    const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    let topText = '없음';
    if (top) { const [st, who, kind] = top[0].split('|'); topText = `${st.replace('STAGE ', '')}스테이지의 ${KIND[kind] ?? kind}(${who}) — ${top[1]}번`; }
    return { total, dets: S.dets.length, topText };
  }
  code() { return 'SLPT1.' + b64url(JSON.stringify(this.s)); }
  showResult() {
    const m = this.summary(), code = this.code();
    const el = this.mount(`
      <div class="ptk">시험 완료 · ${esc(this.s.id)}</div>
      <h2>수고하셨어요! 🙌</h2>
      <div class="sum"><div><span>총 걸린 시간</span><b>${mmss(m.total)}</b></div><div><span>들킨 횟수</span><b>${m.dets}번</b></div><div class="w"><span>가장 많이 들킨 곳</span><b>${esc(m.topText)}</b></div></div>
      <ol class="how">
        <li><b>[결과 복사]</b>를 누른 뒤, 카카오톡 대화창에 붙여 넣어 보내 주세요.</li>
        <li>이 화면도 캡처해서 같이 보내 주세요. <span class="dim">(Windows: Win + Shift + S / Mac: Cmd + Shift + 4)</span></li>
      </ol>
      <div class="ptb"><button type="button" data-a="copy">결과 복사</button><a class="sub" role="button" data-a="file" download="playtest-${esc(this.s.id)}.txt" href="data:text/plain;charset=utf-8,${encodeURIComponent(code)}">파일로 저장</a></div>
      <p class="copied dim" aria-live="polite"></p>
      <details><summary>복사가 안 되면 여기를 눌러 아래 글자를 전부 복사해 주세요</summary><textarea readonly rows="4">${esc(code)}</textarea></details>`, 'result');
    const note = el.querySelector('.copied');
    el.querySelector('[data-a="copy"]').addEventListener('click', async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(code); ok = true; } catch {
        const ta = el.querySelector('textarea'); el.querySelector('details').open = true; ta.focus(); ta.select();
        try { ok = document.execCommand('copy'); } catch { /* */ }
      }
      note.textContent = ok ? '복사했어요. 카카오톡에 붙여 넣어 주세요. (글자가 길어도 괜찮아요)' : '복사가 안 됐어요. 아래 칸의 글자를 직접 전부 복사해 주세요.';
    });
  }
}
