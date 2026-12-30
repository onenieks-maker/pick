/* Mini3D Runtime v2.0.0 — Node 단위 테스트(의존성 0 · 가짜 DOM/WebGL/타이머/ rAF)
   실행: node tests/mini3d_v2_node_test.mjs
   검증: v1 API 호환 + V1-01~V1-20 결함 수정 + 프로파일 4종 + 리소스 트래커 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const RUNTIME = path.resolve(here, '../assets/mini3d-runtime-v2.js');

/* ─────────────── 가짜 환경 ─────────────── */
let NOW = 0;
let seq = 1;
const timers = new Map();
let rafSeq = 1;
const rafList = new Map();

class FakeTarget {
  constructor() { this._l = {}; }
  addEventListener(t, f) { (this._l[t] = this._l[t] || []).push(f); }
  removeEventListener(t, f) { const a = this._l[t] || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); }
  dispatchEvent(ev) { const a = (this._l[ev.type] || []).slice(); for (const f of a) f(ev); return !ev.defaultPrevented; }
}
class FakeGL {
  constructor(canvas) { this.canvas = canvas; this._lost = false; }
  isContextLost() { return this._lost; }
  getExtension(n) {
    if (n === 'WEBGL_lose_context') {
      const gl = this;
      return {
        loseContext() { if (gl._lost) return; gl._lost = true; gl.canvas.dispatchEvent({ type: 'webglcontextlost', preventDefault() { this.defaultPrevented = true; } }); },
        restoreContext() { if (!gl._lost) return; gl._lost = false; gl.canvas.dispatchEvent({ type: 'webglcontextrestored' }); }
      };
    }
    if (n === 'WEBGL_debug_renderer_info') return { UNMASKED_RENDERER_WEBGL: 0x9246 };
    return null;
  }
  getParameter() { return fakeGPU; }
}
let fakeGPU = 'FakeGPU Desktop';
class HTMLCanvasElement extends FakeTarget {
  constructor() { super(); this.id = ''; this.width = 300; this.height = 150; this._gl = null; }
  getContext(type) {
    if (/webgl/i.test(String(type))) { if (!this._gl) this._gl = new FakeGL(this); return this._gl; }
    return null;
  }
}
function makeRenderer(canvas) {
  const gl = canvas.getContext('webgl2');
  return {
    domElement: canvas, info: { render: { calls: 7, triangles: 1234 }, memory: { geometries: 3, textures: 2 }, programs: [] }, _pr: 1, _renders: 0,
    render() { this._renders++; },
    setPixelRatio(v) { this._pr = v; }, getPixelRatio() { return this._pr; },
    getContext() { return gl; },
    dispose() { this._disposed = (this._disposed || 0) + 1; },
    resetState() { this._resets = (this._resets || 0) + 1; },
    forceContextLoss() {}, shadowMap: {}
  };
}

globalThis.window = globalThis;
globalThis.HTMLCanvasElement = HTMLCanvasElement;
globalThis.document = {
  hidden: false,
  addEventListener() {}, removeEventListener() {},
  createElement(t) { if (t === 'canvas') return new HTMLCanvasElement(); return {}; },
  body: null
};
try {
  Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: 8, deviceMemory: 8, userAgent: 'M3D2-NodeTest', maxTouchPoints: 0 }, configurable: true });
} catch (e) {}
globalThis.innerWidth = 1280;
globalThis.devicePixelRatio = 1;
globalThis.performance = { now: () => NOW, memory: { usedJSHeapSize: 10 * 1048576 } };
globalThis.setInterval = (fn, ms) => { const id = seq++; timers.set(id, { fn, ms, next: NOW + ms, interval: true, id }); return { id, unref() {} }; };
globalThis.clearInterval = (h) => { if (h && h.id) timers.delete(h.id); };
globalThis.setTimeout = (fn, ms) => { const id = seq++; timers.set(id, { fn, ms, at: NOW + ms, interval: false, id }); return { id }; };
globalThis.clearTimeout = (h) => { if (h && h.id) timers.delete(h.id); };
globalThis.requestAnimationFrame = (fn) => { const id = rafSeq++; rafList.set(id, fn); return id; };
globalThis.cancelAnimationFrame = (id) => { rafList.delete(id); };

function simulate(ms, fps = 60, onFrame = null) {
  const frameDt = 1000 / fps;
  let nextFrame = NOW + frameDt;
  const end = NOW + ms;
  let guard = 0;
  while (guard++ < 200000) {
    let due = Infinity, kind = null, key = null;
    for (const [id, t] of timers) { const d = t.interval ? t.next : t.at; if (d < due) { due = d; kind = 'timer'; key = id; } }
    if (nextFrame < due) { due = nextFrame; kind = 'frame'; }
    if (due > end) break;
    NOW = due;
    if (kind === 'timer') {
      const t = timers.get(key);
      if (!t) continue;
      if (t.interval) t.next += t.ms; else timers.delete(key);
      t.fn();
    } else {
      nextFrame += frameDt;
      const list = [...rafList.values()]; rafList.clear();
      for (const fn of list) fn(NOW);
      if (onFrame) onFrame();
    }
  }
  NOW = end;
}

/* ─────────────── 런타임 로드 ─────────────── */
vm.runInThisContext(fs.readFileSync(RUNTIME, 'utf8'), { filename: 'mini3d-runtime-v2.js' });
const Mini3D = globalThis.Mini3D;
assert.ok(Mini3D && Mini3D.__mini3d, 'Mini3D loaded');

function fresh() {
  try { Mini3D.destroy(); } catch (e) {}
  timers.clear(); rafList.clear(); NOW = 0; globalThis.devicePixelRatio = 1; document.hidden = false; fakeGPU = 'FakeGPU Desktop';
}
function events(rec) {
  const ev = [];
  ['contextlost', 'contextrestored', 'restored', 'fallback', 'fallbackcleared', 'quality', 'lowfps', 'statechange', 'retry', 'resourcewarn'].forEach(n => Mini3D.on(n, p => ev.push({ ev: n, p })));
  return ev;
}
function app(opts = {}) {
  const canvas = new HTMLCanvasElement();
  canvas.getContext('webgl2');
  const renderer = makeRenderer(canvas);
  const log = { calls: [], lost: 0, restoredCb: 0, restoreCb: 0, fallback: [], disposed: 0 };
  const cfg = Object.assign({
    id: opts.id || 'app', canvas, renderer, scene: opts.scene || null, camera: {},
    applyQuality: (q, b, reason) => log.calls.push({ q, dprCap: b.dprCap, drawCalls: b.drawCalls, triangles: b.triangles, reason }),
    fallback: (reason) => log.fallback.push(reason),
    disposeResources: () => { log.disposed++; }
  }, opts.cfg || {});
  if (opts.profile) cfg.profile = opts.profile;
  if (opts.id2) cfg.id = opts.id2;
  const handle = Mini3D.attach(cfg);
  return { canvas, renderer, handle, log };
}

const results = [];
function test(name, fn) {
  try { fresh(); fn(); results.push({ name, ok: true }); }
  catch (e) { results.push({ name, ok: false, error: String(e && e.message || e) }); }
}

/* ─────────────── 테스트 ─────────────── */
test('T01 v1 API 표면·버전', () => {
  for (const k of ['init', 'attach', 'dispose', 'restore', 'setQuality', 'getQuality', 'cycleQuality', 'registerScene', 'activateScene',
    'getMetrics', 'forceFallback', 'clearFallback', 'simulateContextLoss', 'detectDevice', 'on', 'off', 'budgets', 'state']) {
    assert.ok(k in Mini3D, 'missing ' + k);
  }
  assert.equal(Mini3D.version, '2.0.0');
  assert.equal(Mini3D.apiLevel, 2);
  assert.equal(Mini3D.__mini3d, true);
  for (const k of ['getMetricsAll', 'retry', 'destroy', 'subscribe', 'debugHud', 'resources', 'util']) assert.ok(k in Mini3D, 'missing v2 ' + k);
  assert.ok(Mini3D.budgets.high && Mini3D.budgets.medium && Mini3D.budgets.low);
  for (const k of ['dprCap', 'fpsTarget', 'particles', 'maxTexture', 'drawCalls', 'triangles', 'shadows', 'post']) assert.ok(k in Mini3D.budgets.high, 'budget key ' + k);
});

test('T02 v1 호출만으로 동작(0수정 앱) + attach 반환 핸들', () => {
  Mini3D.init({ profile: 'env', quality: 'auto', fallback: '2d' });
  const a = app({ id: 'legacy' });
  assert.equal(a.handle.id, 'legacy');
  assert.equal(typeof a.handle.dispose, 'function');
  assert.equal(a.handle.isLost(), false);
  assert.ok(a.log.calls.length >= 1, 'applyQuality called on attach');
  assert.equal(a.log.calls[0].reason, 'attach');
  const m = Mini3D.getMetrics();
  assert.equal(m.version, '2.0.0');
  assert.equal(m.activeId, 'legacy');
  assert.equal(m.profile, 'env');
  assert.equal(m.profileCanonical, 'industrial-twin');
  assert.deepEqual(m.attached, ['legacy']);
  assert.equal(m.drawCalls, 0); // 아직 render 없음
  a.renderer.render();
  assert.equal(Mini3D.getMetrics().drawCalls, 7);
  assert.equal(Mini3D.getMetrics().triangles, 1234);
  assert.equal(Mini3D.dispose('legacy'), true);
  assert.equal(a.log.disposed, 1);
});

test('T03 V1-02 없는 id → null/false(마지막 레코드 대체 금지)', () => {
  Mini3D.init({});
  const a = app({ id: 'real' });
  assert.equal(Mini3D.dispose('nope'), false);
  assert.equal(Mini3D.restore('nope'), false);
  assert.equal(Mini3D.simulateContextLoss('nope'), false);
  assert.equal(Mini3D.retry('nope'), false);
  assert.equal(Mini3D.getMetrics('nope'), null);
  assert.deepEqual(Mini3D.getMetrics().attached, ['real']);
  assert.equal(a.handle.isLost(), false);
  assert.ok(Mini3D.state.records.real, 'real record untouched');
});

test('T04 V1-03 getMetrics(id)·getMetricsAll', () => {
  Mini3D.init({ profile: 'game', quality: 'high' });
  const a = app({ id: 'A', profile: 'industrial-twin' });
  const b = app({ id: 'B', profile: 'showroom' });
  const mA = Mini3D.getMetrics('A'), mB = Mini3D.getMetrics('B');
  assert.equal(mA.id, 'A'); assert.equal(mA.profileCanonical, 'industrial-twin');
  assert.equal(mB.id, 'B'); assert.equal(mB.profileCanonical, 'showroom');
  assert.equal(Mini3D.getMetrics().id, 'B'); // v1 호환: 인자 없으면 마지막 레코드
  const all = Mini3D.getMetricsAll();
  assert.deepEqual(Object.keys(all).sort(), ['A', 'B', '__global']);
  assert.deepEqual(all.__global.attached.sort(), ['A', 'B']);
  assert.equal(all.A.profileCanonical, 'industrial-twin');
});

test('T05 V1-04·V1-06 컨텍스트 집계: 프로브 제외 · dispose 시 해제(누적 0)', () => {
  Mini3D.init({});
  let m = Mini3D.getMetrics();
  assert.equal(m.contexts.created, 0, 'probe excluded');
  assert.equal(m.device.webgl2, true);
  for (let i = 0; i < 3; i++) {
    const a = app({ id: 'cyc' + i });
    m = Mini3D.getMetrics();
    assert.equal(m.contexts.created, 1, 'cycle ' + i + ' created==1');
    assert.equal(m.contexts.live, 1);
    Mini3D.dispose('cyc' + i);
    m = Mini3D.getMetrics();
    assert.equal(m.contexts.created, 0, 'cycle ' + i + ' released');
    assert.equal(m.contexts.live, 0);
  }
  assert.equal(Mini3D.state.contextsTotalCreated, 3);
});

test('T06 V1-05 restored 시 lostEvt 해제', () => {
  Mini3D.init({});
  const ev = events();
  const a = app({ id: 'r', profile: 'game-racing' }); // auto recovery, 콜백 없음 → 복구 성공
  a.canvas._gl.getExtension('WEBGL_lose_context').loseContext();
  let m = Mini3D.getMetrics();
  assert.equal(m.contexts.lost, 1); assert.equal(m.contexts.live, 0);
  assert.equal(m.state, 'lost');
  a.canvas._gl.getExtension('WEBGL_lose_context').restoreContext();
  m = Mini3D.getMetrics();
  assert.equal(m.contexts.lost, 0); assert.equal(m.contexts.live, 1);
  assert.equal(m.state, 'active');
  assert.deepEqual(ev.filter(e => e.ev !== 'statechange').map(e => e.ev), ['contextlost', 'contextrestored', 'restored']);
});

test('T07 V1-07 onContextRestored/restore 같은 함수 중복 호출 없음 · canRestore 우선', () => {
  Mini3D.init({});
  const calls = { on: 0, legacy: 0, can: 0, rebuild: 0, reset: 0 };
  const canvas = new HTMLCanvasElement();
  canvas.getContext('webgl2');
  const renderer = makeRenderer(canvas);
  const same = function () { calls.on++; return true; };
  Mini3D.attach({ id: 'dup', canvas, renderer, applyQuality() {}, onContextRestored: same, restore: same, rebuild: [() => { calls.rebuild++; }] });
  canvas._gl.getExtension('WEBGL_lose_context').loseContext();
  canvas._gl.getExtension('WEBGL_lose_context').restoreContext();
  assert.equal(calls.on, 1, 'same function called once');
  assert.equal(calls.rebuild, 1, 'rebuild called before restore');
  assert.equal(Mini3D.getMetrics('dup').state, 'active');
  // canRestore 가 있으면 legacy 콜백은 부르지 않는다
  const c2 = new HTMLCanvasElement(); c2.getContext('webgl2');
  const r2 = makeRenderer(c2);
  let legacyCalled = 0;
  Mini3D.attach({ id: 'can', canvas: c2, renderer: r2, applyQuality() {}, canRestore: () => { calls.can++; return true; }, onContextRestored: () => { legacyCalled++; return false; } });
  c2._gl.getExtension('WEBGL_lose_context').loseContext();
  c2._gl.getExtension('WEBGL_lose_context').restoreContext();
  assert.equal(calls.can, 1);
  assert.equal(legacyCalled, 0);
  assert.equal(Mini3D.getMetrics('can').state, 'active');
});

test('T08 V1-08 상태기계: timeout → fallback 1회 · 늦은 restored 무시 · retry 규격', () => {
  Mini3D.init({});
  const ev = events();
  const a = app({ id: 'late', profile: 'showroom', cfg: { onContextRestored: () => false, restore: () => false } });
  a.canvas._gl.getExtension('WEBGL_lose_context').loseContext();
  assert.equal(Mini3D.getMetrics('late').state, 'lost');
  simulate(1300, 30); // showroom grace 1200ms
  let m = Mini3D.getMetrics('late');
  assert.equal(m.state, 'fallback');
  assert.equal(m.fallbackActive, true);
  assert.equal(m.fallbackReason, 'context-lost-timeout');
  assert.deepEqual(a.log.fallback, ['context-lost-timeout']);
  assert.equal(ev.filter(e => e.ev === 'fallback').length, 1);
  // 늦은 restored 이벤트 — 무시되어야 함
  a.canvas._gl.getExtension('WEBGL_lose_context').restoreContext();
  m = Mini3D.getMetrics('late');
  assert.equal(m.state, 'fallback');
  assert.equal(m.fallbacks, 1);
  assert.equal(ev.filter(e => e.ev === 'fallback').length, 1, 'no duplicate fallback');
  assert.equal(ev.filter(e => e.ev === 'restored').length, 0, 'late restored ignored');
  assert.equal(ev.filter(e => e.ev === 'contextrestored').length, 0, 'late contextrestored ignored');
  assert.equal(Mini3D.retry('late'), true);
  assert.equal(Mini3D.getMetrics('late').state, 'active');
  assert.equal(ev.filter(e => e.ev === 'retry').length, 1);
});

test('T09 restore 실패(canRestore=false) → restore-failed 1회, 타이머 중복 없음', () => {
  Mini3D.init({});
  const ev = events();
  const a = app({ id: 'fail', profile: 'showroom', cfg: { canRestore: () => false } });
  a.canvas._gl.getExtension('WEBGL_lose_context').loseContext();
  a.canvas._gl.getExtension('WEBGL_lose_context').restoreContext();
  simulate(3000, 30);
  const m = Mini3D.getMetrics('fail');
  assert.equal(m.state, 'fallback');
  assert.equal(m.fallbackReason, 'restore-failed');
  assert.equal(m.fallbacks, 1);
  assert.deepEqual(a.log.fallback, ['restore-failed']);
  assert.equal(ev.filter(e => e.ev === 'fallback').length, 1);
});

test('T10 V1-01·V1-12 레코드별 품질 독립 · setQuality(id)', () => {
  Mini3D.init({ profile: 'game' });                 // quality auto
  const A = app({ id: 'A', profile: 'showroom' });   // on-demand
  const B = app({ id: 'B', profile: 'showroom' });   // on-demand(유휴)
  assert.equal(A.log.calls[0].q, 'high');
  // A: 20fps 로 렌더 → 2틱(<30) → low 강제
  simulate(4200, 20, () => A.renderer.render());
  const mA = Mini3D.getMetrics('A'), mB = Mini3D.getMetrics('B');
  assert.equal(mA.quality, 'low');
  // B 는 아무 렌더 없음 → 다운그레이드 없어야 함(V1-01: 레코드별 독립)
  assert.equal(mB.quality, 'high');
  assert.equal(B.log.calls.length, 1, 'idle record not re-applied');
  assert.equal(B.log.calls[0].q, 'high');
  // 레코드별 수동 잠금
  Mini3D.setQuality('medium', 'A');
  assert.equal(Mini3D.getQuality('A'), 'medium');
  assert.equal(B.log.calls.length, 1);
  Mini3D.setQuality('high');
  assert.equal(Mini3D.getQuality('A'), 'high');
  assert.equal(Mini3D.getQuality('B'), 'high');
});

test('T11 V1-10 on-demand 유휴 오판 없음(렌더 0 → 저하·lowfps 없음)', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const ev = events();
  const A = app({ id: 'idle', profile: 'showroom' });
  simulate(15000, 60, null); // 렌더 없음
  const m = Mini3D.getMetrics('idle');
  assert.equal(m.quality, 'high');
  assert.equal(m.fps, 0);
  assert.equal(ev.filter(e => e.ev === 'lowfps').length, 0);
  assert.equal(A.log.calls.length, 1);
  // 단발 렌더(색 변경 등)도 저하를 유발하지 않는다
  A.renderer.render();
  simulate(2500, 60, null);
  assert.equal(Mini3D.getMetrics('idle').quality, 'high');
});

test('T12 V1-10 passesPerFrame(한 프레임 다중 render 정규화)', () => {
  Mini3D.init({ profile: 'game', quality: 'high' });
  const A = app({ id: 'passes', profile: 'industrial-twin' }); // 연속형(rAF 모니터)
  simulate(2000, 60, () => { A.renderer.render(); A.renderer.render(); }); // rAF 프레임당 render 2회
  const m = Mini3D.getMetrics('passes');
  assert.ok(m.fps >= 50 && m.fps <= 70, 'fps via rAF: ' + m.fps);
  assert.equal(m.passesPerFrame, 2);
});

test('T13 V1-20 fps<30 2틱 → low · 이후 cooldown 3초 · low 에서 5틱마다 lowfps 경고', () => {
  Mini3D.init({ profile: 'game' });   // quality auto
  const ev = events();
  const A = app({ id: 'slow', profile: 'game-action' });
  simulate(2000, 25); // 워밍업
  assert.equal(Mini3D.getMetrics('slow').quality, 'high');
  simulate(2000, 25); // 2틱 <30 → low
  const m = Mini3D.getMetrics('slow');
  assert.equal(m.quality, 'low');
  assert.equal(m.autoDowngrades, 1);
  assert.equal(ev.filter(e => e.ev === 'quality').length, 1);
  simulate(14000, 25);
  assert.ok(Mini3D.getMetrics('slow').lowFpsWarnAt > 0);
  assert.ok(ev.filter(e => e.ev === 'lowfps').length >= 1);
});

test('T14 V1-20 fps<45 3틱 → 1단계 하향 + 쿨다운(히스테리시스)', () => {
  Mini3D.init({ profile: 'game' });   // quality auto
  const A = app({ id: 'mid', profile: 'game-action' });
  simulate(2000, 40);   // 워밍업(tick 1000 skip)
  assert.equal(Mini3D.getMetrics('mid').quality, 'high');
  simulate(3000, 40);   // ticks 3000,4000,5000? 3연속 <45 → medium
  let m = Mini3D.getMetrics('mid');
  assert.equal(m.quality, 'medium');
  // 변경 직후 바로 다음 틱은 쿨다운(3초)으로 무시
  simulate(1000, 40);
  assert.equal(Mini3D.getMetrics('mid').quality, 'medium');
  assert.equal(A.log.calls.filter(c => c.reason === 'auto-fps<45').length, 1);
});

test('T15 모바일·game-racing DPR −0.25 선행 후 1.0 도달 시 품질 단계 하향', () => {
  Mini3D.init({ profile: 'game-racing', quality: 'auto', device: { cores: 8, memGB: 8, touch: true, mobile: true, width: 390, reducedMotion: false, webgl: true, webgl2: true, softGL: false, gpu: 'Mobile', dpr: 3 } });
  globalThis.devicePixelRatio = 3;
  const A = app({ id: 'race', profile: 'game-racing' });
  assert.equal(A.log.calls[0].dprCap, 2.0);
  assert.equal(Mini3D.getMetrics('race').quality, 'high');
  simulate(2000, 40); // 워밍업
  simulate(3000, 40); // 3틱 → dpr 2.0 → 1.75
  let m = Mini3D.getMetrics('race');
  assert.equal(m.quality, 'high');
  assert.equal(m.budget.dprCap, 1.75);
  assert.equal(m.dprSteps, 1);
  // 쿨다운 3초 + 3틱 반복: 1.5, 1.25, 1.0
  for (const exp of [1.5, 1.25, 1.0]) { simulate(3000, 40); simulate(3000, 40); assert.equal(Mini3D.getMetrics('race').budget.dprCap, exp, 'dpr ' + exp); }
  assert.equal(Mini3D.getMetrics('race').quality, 'high');
  // 1.0 도달 후 3틱 → 품질 medium
  simulate(3000, 40); simulate(3000, 40);
  m = Mini3D.getMetrics('race');
  assert.equal(m.quality, 'medium');
  assert.ok(m.budget.dprCap <= 1.5 && m.budget.dprCap >= 1.0, 'medium 예산 dprCap ' + m.budget.dprCap);
});

test('T16 V1-11 같은 renderer 2레코드 attach — 후크 1개·원본 1회 호출', () => {
  Mini3D.init({ profile: 'game', quality: 'high' });
  const canvas = new HTMLCanvasElement(); canvas.getContext('webgl2');
  const renderer = makeRenderer(canvas);
  let origCalls = 0; const orig = renderer.render.bind(renderer);
  renderer.render = function () { origCalls++; orig(); };
  Mini3D.attach({ id: 'h1', canvas, renderer, applyQuality() {}, profile: 'showroom' });
  Mini3D.attach({ id: 'h2', canvas, renderer, applyQuality() {}, profile: 'showroom' });
  renderer.render();
  assert.equal(origCalls, 1, '원본 render 1회만');
  simulate(1000, 60, null);
  assert.equal(Mini3D.getMetrics('h1').drawCalls, 7);
  assert.equal(Mini3D.getMetrics('h2').drawCalls, 7);
  Mini3D.dispose('h1');
  renderer.render();
  assert.equal(origCalls, 2);
  Mini3D.dispose('h2');
  renderer.render();
  assert.equal(origCalls, 3, 'hook removed after last dispose');
  assert.equal(Mini3D.state.order.length, 0);
});

test('T17 V1-15 init 재호출이 수동 품질 잠금을 풀지 않음', () => {
  Mini3D.init({ profile: 'shop', quality: 'auto' });
  Mini3D.setQuality('low');
  assert.equal(Mini3D.state.mode, 'low');
  Mini3D.init({ profile: 'shop', quality: 'auto' });
  assert.equal(Mini3D.state.mode, 'low', 'manual lock preserved');
  Mini3D.init({ profile: 'env', quality: 'auto', force: true });
  assert.equal(Mini3D.state.mode, 'auto');
  assert.equal(Mini3D.state.profile, 'env');
});

test('T18 V1-16 3단계 기기 판정', () => {
  assert.equal(Mini3D.classifyDevice({ cores: 8, memGB: 8, mobile: false, softGL: false }), 'high');
  assert.equal(Mini3D.classifyDevice({ cores: 4, memGB: 4, mobile: false, softGL: false }), 'medium');
  assert.equal(Mini3D.classifyDevice({ cores: 2, memGB: 2, mobile: false, softGL: false }), 'low');
  assert.equal(Mini3D.classifyDevice({ cores: 8, memGB: 8, mobile: true, softGL: false }), 'high');
  assert.equal(Mini3D.classifyDevice({ cores: 6, memGB: 4, mobile: true, softGL: false }), 'medium');
  assert.equal(Mini3D.classifyDevice({ cores: 8, memGB: 8, mobile: true, softGL: false, reducedMotion: false }), 'high');
  assert.equal(Mini3D.classifyDevice({ cores: 8, memGB: 8, mobile: false, softGL: false, reducedMotion: true }), 'low');
  assert.equal(Mini3D.classifyDevice({ cores: 8, memGB: 16, mobile: false, softGL: true }), 'low');
  Mini3D.init({ profile: 'game', quality: 'auto', device: { cores: 6, memGB: 4, mobile: true, touch: true, softGL: false, webgl: true, webgl2: true } });
  assert.equal(Mini3D.getQuality(), 'medium');
  const A = app({ id: 'mob' });
  assert.equal(A.log.calls[0].q, 'medium');
});

test('T19 V1-17 requireWebGL2: webgl2 없으면 no-webgl 폴백', () => {
  Mini3D.init({ requireWebGL2: true, device: { cores: 8, memGB: 8, mobile: false, softGL: false, webgl: true, webgl2: false } });
  const ev = events();
  const A = app({ id: 'no2' });
  const m = Mini3D.getMetrics('no2');
  assert.equal(m.state, 'fallback');
  assert.equal(m.fallbackReason, 'no-webgl');
  assert.deepEqual(A.log.fallback, ['no-webgl']);
  assert.equal(ev.filter(e => e.ev === 'fallback').length, 1);
});

test('T20 V1-13 clearFallback 이벤트·상태 복귀 / forceFallback', () => {
  Mini3D.init({ profile: 'shop' });
  const ev = events();
  const A = app({ id: 'fb', profile: 'showroom' });
  assert.equal(Mini3D.forceFallback('manual'), true);
  assert.equal(Mini3D.getMetrics('fb').state, 'fallback');
  assert.equal(Mini3D.forceFallback('manual'), true); // 중복 발행 없음
  assert.equal(ev.filter(e => e.ev === 'fallback').length, 1);
  Mini3D.clearFallback();
  assert.equal(Mini3D.getMetrics('fb').state, 'active');
  assert.equal(ev.filter(e => e.ev === 'fallbackcleared').length, 1);
  assert.equal(Mini3D.state.fallbackActive, false);
});

test('T21 프로파일 4종 예산 전달값·별칭(env/game/shop)', () => {
  Mini3D.init({ profile: 'env' });
  assert.equal(Mini3D.getMetrics().profileCanonical, 'industrial-twin');
  const cfgProfile = (p, want) => {
    Mini3D.init({ force: true, profile: p, quality: 'high' });
    const A = app({ id: 'p_' + p, profile: p });
    const c = A.log.calls[0];
    assert.equal(c.q, 'high');
    assert.equal(c.dprCap, want.dprCap); assert.equal(c.drawCalls, want.drawCalls); assert.equal(c.triangles, want.triangles);
    assert.equal(Mini3D.getMetrics('p_' + p).profileCanonical, want.canon);
  };
  cfgProfile('industrial-twin', { dprCap: 2.0, drawCalls: 150, triangles: 300000, canon: 'industrial-twin' });
  cfgProfile('env', { dprCap: 2.0, drawCalls: 150, triangles: 300000, canon: 'industrial-twin' });
  cfgProfile('game-action', { dprCap: 2.0, drawCalls: 200, triangles: 300000, canon: 'game-action' });
  cfgProfile('game', { dprCap: 2.0, drawCalls: 200, triangles: 300000, canon: 'game-action' });
  cfgProfile('game-racing', { dprCap: 2.0, drawCalls: 200, triangles: 400000, canon: 'game-racing' });
  cfgProfile('showroom', { dprCap: 2.0, drawCalls: 60, triangles: 200000, canon: 'showroom' });
  cfgProfile('shop', { dprCap: 2.0, drawCalls: 60, triangles: 200000, canon: 'showroom' });
  Mini3D.init({ force: true, profile: 'game-racing', quality: 'low' });
  const L = app({ id: 'p_low', profile: 'game-racing' });
  assert.equal(L.log.calls[0].drawCalls, 110); assert.equal(L.log.calls[0].triangles, 120000); assert.equal(L.log.calls[0].dprCap, 1.0);
});

test('T22 V1-14 destroy — ticker·rAF 정리', () => {
  Mini3D.init({ profile: 'game', quality: 'high' });
  const A = app({ id: 'd', profile: 'game-action' });
  simulate(1200, 60);
  assert.ok(Mini3D.state.rafH, 'monitor running');
  assert.equal(Mini3D.destroy(), true);
  assert.equal(Mini3D.state.records && Object.keys(Mini3D.state.records).length, 0);
  assert.equal(Mini3D.state.rafH, 0);
  assert.equal(timers.size, 0, 'no timer left');
  simulate(3000, 60);
  assert.equal(A.log.disposed, 1);
  Mini3D.init({});
  assert.equal(Mini3D.state.ready, true);
});

test('T23 GPU 리소스 트래커: trackScene → 자동 dispose · snapshot · untracked', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const geo = { isBufferGeometry: true, dispose() { this.n = (this.n || 0) + 1; } };
  const tex = { isTexture: true, dispose() { this.n = (this.n || 0) + 1; } };
  const mat = { isMaterial: true, map: tex, dispose() { this.n = (this.n || 0) + 1; } };
  const unt = { isBufferGeometry: true, dispose() { this.n = (this.n || 0) + 1; } };
  const mesh1 = { isMesh: true, geometry: geo, material: mat, children: [] };
  const mesh2 = { isMesh: true, geometry: unt, material: mat, children: [] };
  const scene = { isScene: true, children: [mesh1, mesh2], traverse(cb) { cb(this); for (const m of this.children) cb(m); } };
  const A = app({ id: 'res', profile: 'showroom', scene });
  const n = Mini3D.resources.trackScene(scene, { id: 'res', skip: [unt] });
  assert.equal(n, 3, 'geo+mat+tex');
  let m = Mini3D.getMetrics('res');
  assert.equal(m.resources.tracked, 3);
  assert.equal(m.resources.untracked, 1, 'skip 한 mesh2.geometry 는 untracked 로 보고');
  // 중복 등록은 refs 만 증가(목록은 그대로)
  Mini3D.resources.trackScene(scene, { id: 'res', skip: [unt] });
  assert.equal(Mini3D.getMetrics('res').resources.tracked, 3);
  Mini3D.dispose('res');
  assert.equal(A.log.disposed, 1, 'app disposeResources first');
  assert.equal(geo.n, 1); assert.equal(mat.n, 1); assert.equal(tex.n, 1);
  assert.equal(unt.n || 0, 0, 'skip 한 geometry 는 트래커가 dispose 하지 않음');
});

test('T24 resources.track() 단건 · disposeTracked · resourcewarn', () => {
  Mini3D.init({ profile: 'shop' });
  const ev = events();
  const g1 = { isBufferGeometry: true, dispose() { this.n = (this.n || 0) + 1; } };
  const g2 = { isBufferGeometry: true, dispose() { throw new Error('fail'); } };
  const A = app({ id: 'r2', profile: 'showroom' });
  assert.equal(Mini3D.resources.track(g1, { id: 'r2' }), 1);
  assert.equal(Mini3D.resources.track([g1, g2], { id: 'r2' }), 1);
  assert.equal(Mini3D.resources.snapshot('r2').tracked, 2);
  const r = Mini3D.resources.disposeTracked('r2');
  assert.equal(r.tracked, 2); assert.equal(r.disposed, 1); assert.equal(r.leaked, 1);
  assert.equal(g1.n, 1);
  assert.equal(ev.filter(e => e.ev === 'resourcewarn').length, 1, 'leaked warning on disposeTracked');
  Mini3D.dispose('r2');
  assert.equal(ev.filter(e => e.ev === 'resourcewarn').length, 2, 'leaked warning again on dispose');
});

test('T25 subscribe·이벤트 순서·scene·cycleQuality·simulateContextLoss(실경로)', () => {
  Mini3D.init({ profile: 'env' });
  const sub = [];
  Mini3D.subscribe(e => sub.push(e.event));
  const A = app({ id: 's', profile: 'game-racing' });
  assert.equal(Mini3D.simulateContextLoss('s'), true);         // WEBGL_lose_context 경유
  assert.equal(Mini3D.getMetrics('s').state, 'lost');
  A.canvas._gl.getExtension('WEBGL_lose_context').restoreContext();
  assert.equal(Mini3D.getMetrics('s').state, 'active');
  assert.ok(sub.includes('contextlost') && sub.includes('contextrestored') && sub.includes('restored'));
  Mini3D.registerScene('s3d', { type: '3d', activate() {} });
  Mini3D.registerScene('s2d', { type: '2d', fallback: true });
  assert.equal(Mini3D.activateScene('s3d'), true);
  assert.equal(Mini3D.activateScene('s2d'), true);
  assert.equal(Mini3D.state.fallbackActive, true);
  assert.equal(Mini3D.activateScene('s3d'), true);
  assert.equal(Mini3D.state.fallbackActive, false);
  Mini3D.setQuality('high');
  const q1 = Mini3D.cycleQuality();
  assert.equal(q1, 'medium');
  assert.equal(Mini3D.cycleQuality(), 'low');
});

/* ─────────────── 결과 ─────────────── */
const pass = results.filter(r => r.ok).length;
const fail = results.length - pass;
for (const r of results) console.log((r.ok ? 'PASS ' : 'FAIL ') + r.name + (r.ok ? '' : ' :: ' + r.error));
console.log(`\nMini3D v2 Node tests: ${pass}/${results.length} PASS, ${fail} FAIL`);
if (fail) process.exit(1);
