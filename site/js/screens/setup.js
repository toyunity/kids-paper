// 설정 링크 → 도장 PIN → 이 기기에서 쓸 아이 추가(아이마다 리워드 정하기 단계) → 홈
import { parseSetup, setupFromLink, addKid, hashPin, NAME_RE, LEVEL_LABEL } from '../logic/state.js';
import { esc } from '../ui/dom.js';
import { rewardEditor } from '../ui/rewards.js';
import { enqueueState } from '../sync.js';

const LINK_ERR = {
  'bad-relay': '중계 주소가 https로 시작하지 않아요.',
  'bad-family': '가족 이름에는 한글, 영문, 숫자만 쓸 수 있어요.',
  'short-code': '가족 코드가 너무 짧아요(12자 이상).',
  'bad-link': '받은 링크를 통째로 붙여 넣어 주세요.',
};

const frame = body => `<header class="topbar"><h1 style="font-size:28px">우리 신문 처음 설정</h1></header><div class="page">${body}</div>`;

export async function render(el, ctx) {
  const p = ctx.params;
  if (p.relay || p.family || p.code) {
    const r = parseSetup(p);
    history.replaceState(null, '', '#/setup');     // 가족 코드를 주소창과 방문 기록에서 지운다
    if (ctx.state.pinHash) return render(el, { ...ctx, params: {} });   // PIN을 정한 뒤에는 링크로 가족 설정을 바꾸지 않는다(부모 화면에서)
    if (!r.ok) {
      el.innerHTML = frame(`<p class="note">설정 링크가 맞지 않아요. ${LINK_ERR[r.error]} 아빠에게 새 링크를 받아 주세요.</p>`);
      return;
    }
    await ctx.save({ ...ctx.state, family: r.family });
  }
  if (!ctx.state.family) return linkStep(el, ctx);
  if (!ctx.state.pinHash) return pinStep(el, ctx);
  kidsStep(el, ctx);
}

// 홈 화면에 추가한 앱은 브라우저와 저장소가 따로일 수 있어서, 링크를 눌러 열 수 없으면 붙여 넣는다
function linkStep(el, ctx) {
  el.innerHTML = frame(`
    <form class="sheet stack" id="link-form">
      <h2>설정 링크 넣기</h2>
      <p>아빠에게 받은 설정 링크를 눌러 열거나, 링크를 복사해서 아래에 붙여 넣어 주세요.</p>
      <label>설정 링크 <input id="link" type="url" autocomplete="off" required></label>
      <p class="err" id="err" role="alert"></p>
      <div><button class="primary">설정 시작</button></div>
    </form>`);
  el.querySelector('#link-form').onsubmit = async e => {
    e.preventDefault();
    const r = setupFromLink(el.querySelector('#link').value);
    if (!r.ok) return void (el.querySelector('#err').textContent = LINK_ERR[r.error]);
    await ctx.save({ ...ctx.state, family: r.family });
    pinStep(el, ctx);
  };
}

function pinStep(el, ctx) {
  el.innerHTML = frame(`
    <form class="sheet stack" id="pin">
      <h2>도장 PIN 정하기</h2>
      <p>도장을 찍을 때 쓰는 숫자 4자리예요. 아이에게는 알려 주지 마세요.</p>
      <label>PIN 4자리 <input id="pin1" type="password" inputmode="numeric" autocomplete="new-password" maxlength="4" required></label>
      <label>한 번 더 <input id="pin2" type="password" inputmode="numeric" autocomplete="new-password" maxlength="4" required></label>
      <p class="err" id="err" role="alert"></p>
      <div><button class="primary">PIN 저장</button></div>
    </form>`);
  el.querySelector('#pin').onsubmit = async e => {
    e.preventDefault();
    const a = el.querySelector('#pin1').value, b = el.querySelector('#pin2').value;
    const err = el.querySelector('#err');
    if (!/^\d{4}$/.test(a)) return void (err.textContent = '숫자 4자리를 넣어 주세요.');
    if (a !== b) return void (err.textContent = '두 번 넣은 숫자가 달라요.');
    await ctx.save({ ...ctx.state, pinHash: await hashPin(a) });
    kidsStep(el, ctx);
  };
}

function kidsStep(el, ctx) {
  const s = ctx.state;
  const list = s.deviceKids.map(id => s.kids.find(k => k.id === id)).filter(Boolean)
    .map(k => `<li class="row"><span class="avatar">${esc(k.name[0])}</span><span class="j" style="font-size:22px">${esc(k.name)}</span><span class="small">${LEVEL_LABEL[k.level]}</span></li>`).join('');
  el.innerHTML = frame(`
    <div class="sheet stack">
      <h2>이 기기에서 쓸 아이</h2>
      ${list ? `<ul class="stack" style="list-style:none;padding:0;margin:0">${list}</ul>` : '<p>아직 없어요. 아래에서 추가해 주세요.</p>'}
      <form class="stack" id="add">
        <label>이름 <input id="name" maxlength="20" autocomplete="off" required></label>
        <div class="choice" role="radiogroup" aria-label="수준">
          ${Object.entries(LEVEL_LABEL).map(([v, t], i) => `<input type="radio" name="level" id="lv-${v}" value="${v}" ${i === 0 ? 'checked' : ''}><label for="lv-${v}">${t}</label>`).join('')}
        </div>
        <p class="err" id="err" role="alert"></p>
        <div><button>아이 추가</button></div>
      </form>
      <div><button class="primary" id="done" ${s.deviceKids.length ? '' : 'disabled'}>다 됐어요</button></div>
    </div>`);
  el.querySelector('#add').onsubmit = async e => {
    e.preventDefault();
    const name = el.querySelector('#name').value.trim();
    const level = el.querySelector('input[name=level]:checked').value;
    const err = el.querySelector('#err');
    if (!NAME_RE.test(name)) return void (err.textContent = '이름은 한글, 영문, 숫자로 20자까지 쓸 수 있어요.');
    if (ctx.state.kids.some(k => k.id === name)) return void (err.textContent = '이미 있는 이름이에요.');
    const next = addKid(ctx.state, { name, level });
    await ctx.save(enqueueState({ ...next, deviceKids: [...next.deviceKids, name] }, name));
    rewardStep(el, ctx, name);
  };
  el.querySelector('#done').onclick = () => ctx.go('#/');
}

// 아이마다 리워드 정하기 (부모가 직접). 건너뛰고 나중에 부모 모드에서 정해도 된다.
function rewardStep(el, ctx, name) {
  el.innerHTML = frame(`
    <div class="sheet stack" style="max-width:760px">
      <h2>${esc(name)}의 리워드 정하기</h2>
      <p>도장을 몇 개 모으면 무엇을 해 줄지 엄마 아빠가 정해요. 나중에 부모 모드에서 정해도 돼요.</p>
      <div id="rewards"></div>
      <div><button class="primary" id="next">다음</button></div>
    </div>`);
  rewardEditor(el.querySelector('#rewards'), ctx, name);
  el.querySelector('#next').onclick = () => kidsStep(el, ctx);
}
