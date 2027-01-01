/* Mini3D Runtime v3.0.0 — Node 단위 테스트(의존성 0 · 가짜 DOM/WebGL/THREE/타이머/ rAF)
   실행: node tests/mini3d_v3_node_test.mjs
   검증: v1/v2 API 100% 호환(T01~T25 어댑터 검증 이식) + v3 계약·호환·예산·누수(T26~T44)
         · ≤64KB · 금지 패턴 0 · 신규 14개 네임스페이스 실동작        */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const RUNTIME = path.resolve(here, '../assets/mini3d-runtime-v3.js');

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
function make2D() {
  const grad = { addColorStop() {} };
  return {
    fillStyle: '#000', fillRect() {}, beginPath() {}, arc() {}, fill() {},
    createLinearGradient() { return grad; }, createRadialGradient() { return grad; },
    getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h }; },
    putImageData() {}
  };
}
class HTMLCanvasElement extends FakeTarget {
  constructor() { super(); this.id = ''; this.width = 300; this.height = 150; this._gl = null; this._2d = null; }
  getContext(type) {
    if (String(type) === '2d') return (this._2d = this._2d || make2D());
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
const docTarget = new FakeTarget();
docTarget.hidden = false;
docTarget.createElement = (t) => { if (t === 'canvas') return new HTMLCanvasElement(); return {}; };
docTarget.body = null;
globalThis.document = docTarget;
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
vm.runInThisContext(fs.readFileSync(RUNTIME, 'utf8'), { filename: 'mini3d-runtime-v3.js' });
const Mini3D = globalThis.Mini3D;
assert.ok(Mini3D && Mini3D.__mini3d, 'Mini3D loaded');

function fresh() {
  try { Mini3D.destroy(); } catch (e) {}
  timers.clear(); rafList.clear(); NOW = 0; globalThis.devicePixelRatio = 1; document.hidden = false; fakeGPU = 'FakeGPU Desktop'; try { delete globalThis.THREE; } catch (e) { globalThis.THREE = undefined; }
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
  assert.equal(Mini3D.version, '3.0.0');
  assert.equal(Mini3D.apiLevel, 3);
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
  assert.equal(m.version, '3.0.0');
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


/* ═══════════════ v3 신규 테스트 (계약 · 호환 · 예산 · 누수) ═══════════════ */
function makeFakeTHREE() {
  class Color {
    constructor(c) { this.hex = typeof c === 'number' ? c : 0xffffff; }
    setHex(h) { this.hex = h; return this; }
    getHexString() { return (this.hex >>> 0).toString(16).padStart(6, '0'); }
  }
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  }
  class Euler { constructor() { this.x = 0; this.y = 0; this.z = 0; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }
  class Quaternion { constructor() { this.x = 0; this.y = 0; this.z = 0; this.w = 1; } setFromEuler(e) { this.e = e; return this; } }
  class Matrix4 { constructor() { this.elements = []; } compose(p, q, s) { this.p = p; this.q = q; this.s = s; return this; } }
  const instMatrix = () => ({ usage: 0, needsUpdate: false, setUsage(u) { this.usage = u; return this; } });
  class Object3D {
    constructor() {
      this.isObject3D = true; this.children = []; this.parent = null; this.name = ''; this.visible = true; this.userData = {};
      this.position = new Vector3(); this.rotation = new Euler(); this.scale = new Vector3(1, 1, 1);
      this.matrix = { elements: [] }; this.matrixWorld = { elements: [] };
    }
    add(c) { if (c.parent) c.parent.remove(c); c.parent = this; this.children.push(c); return this; }
    remove(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parent = null; return this; }
    traverse(cb) { cb(this); this.children.slice().forEach(c => c.traverse(cb)); }
    updateMatrix() { this.matrix.p = { x: this.position.x, y: this.position.y, z: this.position.z }; }
    updateMatrixWorld() {}
    clone(deep) {
      const o = new this.constructor();
      o.name = this.name; o.visible = this.visible; o.userData = Object.assign({}, this.userData);
      o.position.copy(this.position); o.rotation.set(this.rotation.x, this.rotation.y, this.rotation.z); o.scale.copy(this.scale);
      if (this.geometry) o.geometry = this.geometry;
      if (this.material) o.material = this.material;
      if (deep) this.children.forEach(c => { const k = c.clone(true); k.parent = o; o.children.push(k); });
      return o;
    }
  }
  class Group extends Object3D { constructor() { super(); this.isGroup = true; } }
  class Scene extends Object3D { constructor() { super(); this.isScene = true; } }
  class Mesh extends Object3D {
    constructor(geometry, material) { super(); this.isMesh = true; this.geometry = geometry; this.material = material; this.frustumCulled = true; this.castShadow = false; this.receiveShadow = false; }
  }
  class InstancedMesh extends Mesh {
    constructor(g, m, n) { super(g, m); this.isInstancedMesh = true; this.max = n; this.count = 0; this.instanceMatrix = instMatrix(); this.instanceColor = { needsUpdate: false }; this.colors = {}; this.matrices = []; this.raycastHits = []; }
    setMatrixAt(i, m) { this.matrices[i] = m && m.p ? { p: [m.p.x, m.p.y, m.p.z] } : m; }
    setColorAt(i, c) { this.colors[i] = c.hex; }
    raycast(ray, out) { (this.raycastHits || []).forEach(h => out.push(h)); }
    dispose() { this.disposed = (this.disposed || 0) + 1; }
  }
  class BufferAttribute {
    constructor(arr, size) { this.array = arr; this.itemSize = size; this.count = Math.floor(arr.length / size); }
    getX(i) { return this.array[i * this.itemSize]; }
    getY(i) { return this.array[i * this.itemSize + 1]; }
    getZ(i) { return this.array[i * this.itemSize + 2]; }
  }
  class BufferGeometry {
    constructor() { this.isBufferGeometry = true; this.attributes = {}; this.index = null; this.boundingSphere = null; this.boundingBox = null; this.disposed = 0; }
    setAttribute(n, a) { this.attributes[n] = a; }
    computeBoundingSphere() { this.sphereComputed = (this.sphereComputed || 0) + 1; if (!this.boundingSphere || !isFinite(this.boundingSphere.radius)) this.boundingSphere = { center: { x: 0, y: 0, z: 0 }, radius: 1 }; }
    computeBoundingBox() { this.boundingBox = { min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 1, z: 1 } }; }
    applyMatrix4() { this.applied = (this.applied || 0) + 1; }
    clone() { const g = new BufferGeometry(); for (const k in this.attributes) g.attributes[k] = this.attributes[k]; g.index = this.index; return g; }
    toNonIndexed() { return this.clone(); }
    dispose() { this.disposed = (this.disposed || 0) + 1; }
  }
  class CircleGeometry extends BufferGeometry { constructor(r) { super(); this.boundingSphere = { center: { x: 0, y: 0, z: 0 }, radius: r || 1 }; } }
  class Material {
    constructor(p) { this.isMaterial = true; this.name = ''; if (p) Object.assign(this, p); this.disposed = 0; }
    dispose() { this.disposed++; }
  }
  class MeshStandardMaterial extends Material { constructor(p) { super(Object.assign({ color: 0xffffff, metalness: 0, roughness: 1, bumpMap: null, bumpScale: 1, map: null, transparent: false, opacity: 1, emissive: 0, emissiveIntensity: 1, envMapIntensity: 1 }, p || {})); this.isMeshStandardMaterial = true; } }
  class MeshBasicMaterial extends Material {}
  class Texture {
    constructor(src) { this.isTexture = true; this.source = src; this.disposed = 0; this.repeat = { x: 1, y: 1, set(a, b) { this.x = a; this.y = b; } }; }
    dispose() { this.disposed++; }
  }
  class CanvasTexture extends Texture {}
  class Light extends Object3D { constructor() { super(); this.isLight = true; this.disposed = 0; } dispose() { this.disposed++; } }
  class HemisphereLight extends Light { constructor(sky, ground, i) { super(); this.type = 'HemisphereLight'; this.color = new Color(sky); this.groundColor = new Color(ground); this.intensity = i; } }
  class DirectionalLight extends Light {
    constructor(c, i) {
      super(); this.type = 'DirectionalLight'; this.color = new Color(c); this.intensity = i;
      const ms = { x: 512, y: 512, set(a, b) { this.x = a; this.y = b; } };
      this.shadow = { mapSize: ms, map: null, bias: null, normalBias: null, camera: { left: -5, right: 5, top: 5, bottom: -5, near: 0.5, far: 50 } };
    }
  }
  class Raycaster { constructor() { this.hits = []; } setFromCamera(ndc, cam) { this.ndc = ndc; this.cam = cam; } intersectObjects() { return this.hits; } }
  class Box3 {
    constructor() { this.min = new Vector3(); this.max = new Vector3(); }
    setFromObject(obj) {
      let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      obj.traverse(o => {
        if (!o.isMesh) return;
        const p = o.position || { x: 0, y: 0, z: 0 };
        const bb = (o.geometry && o.geometry.boundingBox) || { min: { x: -1, y: -1, z: -1 }, max: { x: 1, y: 1, z: 1 } };
        const lo = [bb.min.x + p.x, bb.min.y + p.y, bb.min.z + p.z], hi = [bb.max.x + p.x, bb.max.y + p.y, bb.max.z + p.z];
        for (let i = 0; i < 3; i++) { if (lo[i] < mn[i]) mn[i] = lo[i]; if (hi[i] > mx[i]) mx[i] = hi[i]; }
      });
      if (mn[0] === Infinity) { mn = [0, 0, 0]; mx = [0, 0, 0]; }
      this.min.set(mn[0], mn[1], mn[2]); this.max.set(mx[0], mx[1], mx[2]); return this;
    }
  }
  class PMREMGenerator {
    constructor(r) { this.r = r; this.built = 0; this.disposed = 0; }
    fromEquirectangular(tex) { this.built++; this.lastTex = tex; return { texture: { isRenderTargetTexture: true, disposed: 0, dispose() { this.disposed++; } }, dispose() {} }; }
    dispose() { this.disposed++; }
  }
  function mkAction(clip) {
    return {
      clip, played: 0, stopped: 0, fades: 0, loop: null, ts: 1, resetN: 0,
      reset() { this.resetN++; }, setLoop(l, r) { this.loop = [l, r]; }, setEffectiveTimeScale(s) { this.ts = s; },
      fadeIn(d) { this.fades++; this.fadeInD = d; }, fadeOut(d) { this.fades++; this.fadeOutD = d; }, play() { this.played++; return this; }, stop() { this.stopped++; }
    };
  }
  class AnimationMixer {
    constructor(root) { this.root = root; this.timeScale = 1; this.updates = 0; this.acts = {}; this.stoppedAll = 0; this.lastDt = 0; }
    clipAction(clip) { const a = mkAction(clip); this.acts[clip.name] = a; return a; }
    update(dt) { this.updates++; this.lastDt = dt; }
    stopAllAction() { this.stoppedAll++; }
    uncacheRoot() {}
  }
  return {
    REVISION: '160', Color, Vector3, Euler, Quaternion, Matrix4, Object3D, Group, Scene, Mesh, InstancedMesh,
    BufferAttribute, Float32BufferAttribute: BufferAttribute, BufferGeometry, CircleGeometry, MeshStandardMaterial, MeshBasicMaterial,
    Texture, CanvasTexture, HemisphereLight, DirectionalLight, Raycaster, Box3, PMREMGenerator, AnimationMixer,
    RepeatWrapping: 1000, DynamicDrawUsage: 35048, EquirectangularReflectionMapping: 303, SRGBColorSpace: 'srgb', ACESFilmicToneMapping: 4, LoopOnce: 2200, LoopRepeat: 2201
  };
}
function useTHREE() { const T = makeFakeTHREE(); globalThis.THREE = T; return T; }
function noTHREE() { try { delete globalThis.THREE; } catch (e) { globalThis.THREE = undefined; } }
function fakeRenderer(extra) {
  const canvas = new HTMLCanvasElement();
  canvas.getContext('webgl2');
  const r = makeRenderer(canvas);
  r.setSize = (w, h) => { r._size = [w, h]; };
  r.sizeLog = [];
  r.setPixelRatio = (v) => { r._pr = v; r.prLog.push(v); };
  r.prLog = [];
  r.toneMappingExposure = 1.06;
  r.toneMapping = 4;
  if (extra) Object.assign(r, extra);
  return { canvas, renderer: r };
}
function fakeDom() {
  const d = new FakeTarget();
  d.style = { touchAction: '' };
  d.clientWidth = 0; d.clientHeight = 0;
  return d;
}
function fakeCam(T) {
  const cam = {
    isPerspectiveCamera: true, fov: 45, aspect: 1, position: new T.Vector3(0, 2, 6), lookAtX: null,
    updateProjectionMatrix() { this.proj = (this.proj || 0) + 1; },
    lookAt(x, y, z) { this.look = [x, y, z]; }
  };
  return cam;
}
function geo(nTris, attrs) {
  const T = globalThis.THREE;
  const g = new T.BufferGeometry();
  const pos = [];
  for (let i = 0; i < nTris * 3; i++) pos.push(i, i * 2, i * 3);
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  const nor = []; for (let i = 0; i < nTris * 3; i++) nor.push(0, 1, 0);
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  if (attrs && attrs.uv) { const uv = []; for (let i = 0; i < nTris * 3; i++) uv.push(0, 0); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); }
  return g;
}

test('T26 v3 API 표면 · 버전 · targets(지시서 예산) · v1/v2 전체 보존', () => {
  assert.equal(Mini3D.version, '3.0.0');
  assert.equal(Mini3D.apiLevel, 3);
  assert.equal(Mini3D.__mini3d, true);
  for (const ns of ['render', 'materials', 'lighting', 'shadows', 'camera', 'anim', 'lod', 'instancing', 'merge', 'cull', 'monitor', 'recovery', 'reality']) {
    assert.ok(Mini3D[ns] && typeof Mini3D[ns] === 'object', 'namespace ' + ns);
  }
  for (const f of ['attach', 'resize', 'setDPR', 'pause', 'resume', 'onVisibility', 'requestRender']) assert.equal(typeof Mini3D.render[f], 'function', 'render.' + f);
  for (const f of ['preset', 'get', 'micro', 'disposeAll', 'applyPBR']) assert.equal(typeof Mini3D.materials[f], 'function', 'materials.' + f);
  for (const f of ['preset', 'setTimeOfDay', 'applyEnv', 'exposure', 'dispose']) assert.equal(typeof Mini3D.lighting[f], 'function', 'lighting.' + f);
  for (const f of ['configure', 'contact', 'reflect', 'setQuality']) assert.equal(typeof Mini3D.shadows[f], 'function', 'shadows.' + f);
  assert.equal(typeof Mini3D.camera.controller, 'function');
  for (const f of ['tween', 'timeline', 'stateMachine', 'mixer', 'bindData', 'clock']) assert.equal(typeof Mini3D.anim[f], 'function', 'anim.' + f);
  for (const f of ['create', 'auto']) assert.equal(typeof Mini3D.lod[f], 'function', 'lod.' + f);
  for (const f of ['create', 'fromMeshes']) assert.equal(typeof Mini3D.instancing[f], 'function', 'instancing.' + f);
  for (const f of ['static', 'disposeSource']) assert.equal(typeof Mini3D.merge[f], 'function', 'merge.' + f);
  for (const f of ['fixBounds', 'setFrustumCulled', 'visibilitySet', 'audit']) assert.equal(typeof Mini3D.cull[f], 'function', 'cull.' + f);
  for (const f of ['scope', 'disposeScene', 'leakReport', 'stats', 'track', 'trackScene', 'disposeTracked', 'snapshot']) assert.equal(typeof Mini3D.resources[f], 'function', 'resources.' + f);
  for (const f of ['report', 'subscribe', 'debugHud', 'mark', 'timeline']) assert.equal(typeof Mini3D.monitor[f], 'function', 'monitor.' + f);
  for (const f of ['state', 'onStateChange', 'setGrace']) assert.equal(typeof Mini3D.recovery[f], 'function', 'recovery.' + f);
  assert.equal(typeof Mini3D.reality.attach, 'function');
  for (const f of ['ease', 'frameBox', 'disposeTree', 'mergeStatic', 'makeInstancer', 'lod']) assert.equal(typeof Mini3D.util[f], 'function', 'util.' + f);
  assert.deepEqual(JSON.parse(JSON.stringify(Mini3D.targets)), {
    high: { quality: 'high', dc: 150, tri: 300000, dpr: 2 },
    medium: { quality: 'medium', dc: 100, tri: 150000, dpr: 1.5 },
    low: { quality: 'low', dc: 60, tri: 50000, dpr: 1 }
  });
  // v1/v2 budgets/profiles 값 그대로
  Mini3D.init({ profile: 'env' });
  assert.equal(Mini3D.budgets.high.drawCalls, 150); assert.equal(Mini3D.budgets.high.triangles, 300000); assert.equal(Mini3D.budgets.high.dprCap, 2);
  assert.equal(Mini3D.budgets.medium.drawCalls, 100); assert.equal(Mini3D.budgets.medium.triangles, 150000); assert.equal(Mini3D.budgets.medium.dprCap, 1.5);
  assert.equal(Mini3D.budgets.low.drawCalls, 60); assert.equal(Mini3D.budgets.low.triangles, 50000); assert.equal(Mini3D.budgets.low.dprCap, 1);
  assert.equal(Mini3D.profiles['showroom'].high.drawCalls, 60);
  assert.equal(Mini3D.profiles['game-racing'].low.triangles, 120000);
  assert.equal(Mini3D.profiles['game-action'].medium.drawCalls, 150);
  assert.equal(Mini3D.profiles['industrial-twin'].low.label, 'Low');
});

test('T27 정적 계약: ≤64KB · 단일 IIFE · 금지 패턴 0 (외부 CDN/fetch/eval/URL)', () => {
  const src = fs.readFileSync(RUNTIME);
  assert.ok(src.length <= 64 * 1024, 'size ' + src.length + ' <= 65536');
  const code = src.toString('utf8');
  assert.ok(/^\/\*!/.test(code), 'banner comment first');
  assert.ok(/\(function|\(\(\)=>/.test(code.slice(0, 400)), 'IIFE start');
  for (const [name, re] of [['fetch(', /\bfetch\s*\(/], ['XMLHttpRequest', /XMLHttpRequest/], ['WebSocket', /WebSocket/], ['eval(', /\beval\s*\(/], ['new Function', /new Function\s*\(/], ['importScripts', /importScripts/], ['external URL', /https?:\/\//]]) {
    assert.ok(!re.test(code), 'forbidden pattern: ' + name);
  }
});

test('T28 budgetStatus: High/Medium/Low 목표 예산 판정 · headroom', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const T = useTHREE();
  const fr = fakeRenderer();
  const A = app({ id: 'bs', profile: 'showroom', cfg: { canvas: fr.canvas, renderer: fr.renderer } });
  fr.renderer.render();
  let m = Mini3D.getMetrics('bs');
  let bs = m.budgetStatus;
  assert.equal(bs.quality, 'high');
  assert.equal(bs.target.dc, 150); assert.equal(bs.target.tri, 300000); assert.equal(bs.target.dpr, 2);
  assert.equal(bs.dc, 7); assert.equal(bs.tri, 1234);
  assert.equal(bs.dcOver, false); assert.equal(bs.triOver, false); assert.equal(bs.over, false); assert.equal(bs.pass, true);
  assert.equal(bs.headroom.dc, 143); assert.equal(bs.headroom.tri, 300000 - 1234);
  // 초과 상태
  fr.renderer.info.render.calls = 151; fr.renderer.info.render.triangles = 300001;
  fr.renderer.render();
  bs = Mini3D.getMetrics('bs').budgetStatus;
  assert.equal(bs.dcOver, true); assert.equal(bs.triOver, true); assert.equal(bs.over, true); assert.equal(bs.pass, false);
  assert.ok(bs.headroom.dc < 0 && bs.headroom.tri < 0);
  // 품질별 목표
  Mini3D.setQuality('low', 'bs');
  fr.renderer.info.render.calls = 61; fr.renderer.info.render.triangles = 100;
  fr.renderer.render();
  bs = Mini3D.getMetrics('bs').budgetStatus;
  assert.equal(bs.quality, 'low'); assert.equal(bs.target.dc, 60); assert.equal(bs.target.tri, 50000); assert.equal(bs.target.dpr, 1);
  assert.equal(bs.dcOver, true);
  // 글로벌 메트릭에도 존재
  assert.ok(Mini3D.getMetrics().budgetStatus && typeof Mini3D.getMetrics().budgetStatus.pass === 'boolean');
});

test('T29 render: DPR 캡(1.0/1.5/2.0) · 리사이즈 · visibilitychange 정지/복구 · on-demand 병합', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  globalThis.devicePixelRatio = 2;
  const fr = fakeRenderer();
  fr.canvas.clientWidth = 320; fr.canvas.clientHeight = 200;
  const cam = fakeCam(useTHREE());
  const log = { resized: [], vis: [], paused: [], resumed: [] };
  const h = Mini3D.render.attach(fr.renderer, { canvas: fr.canvas, camera: cam, onResize: (w, hh) => log.resized.push([w, hh]), onPause: (p) => log.paused.push(p), onResume: (p) => log.resumed.push(p) });
  assert.equal(Mini3D.render.entries(), 1);
  assert.deepEqual(fr.renderer._size, [320, 200]);
  assert.equal(cam.aspect, 320 / 200);
  assert.deepEqual(log.resized[0], [320, 200]);
  // DPR 캡: Low 1.0 / Med 1.5 / High 2.0 (DPR 2 기기)
  assert.equal(h.setDPR('low'), 1); assert.equal(fr.renderer.getPixelRatio(), 1);
  assert.equal(h.setDPR('medium'), 1.5); assert.equal(fr.renderer.getPixelRatio(), 1.5);
  assert.equal(h.setDPR('high'), 2); assert.equal(fr.renderer.getPixelRatio(), 2);
  assert.equal(h.setDPR(1.25), 1.25);
  // global setDPR
  assert.equal(Mini3D.render.setDPR('low'), 1);
  assert.equal(fr.renderer.getPixelRatio(), 1);
  // resize (인자 없이 / 명시)
  fr.canvas.clientWidth = 400; fr.canvas.clientHeight = 250;
  assert.equal(Mini3D.render.resize(), 1);
  assert.deepEqual(fr.renderer._size, [400, 250]);
  h.resize(640, 360); assert.deepEqual(fr.renderer._size, [640, 360]);
  // visibilitychange: 숨김 → pause('hidden') · 복귀 → resume
  const un = Mini3D.render.onVisibility((hid) => log.vis.push(hid));
  document.hidden = true; document.dispatchEvent({ type: 'visibilitychange' });
  assert.deepEqual(log.vis, [true]); assert.deepEqual(log.paused, ['hidden']); assert.equal(h.__proto__ ? true : true, true);
  document.hidden = false; document.dispatchEvent({ type: 'visibilitychange' });
  assert.deepEqual(log.vis, [true, false]); assert.deepEqual(log.resumed, ['hidden']);
  un(); document.hidden = true; document.dispatchEvent({ type: 'visibilitychange' });
  assert.equal(log.vis.length, 2, 'unregister onVisibility');
  document.hidden = false; document.dispatchEvent({ type: 'visibilitychange' });
  // 전역 pause/resume
  Mini3D.render.pause('manual'); assert.deepEqual(log.paused.slice(-1), ['manual']);
  Mini3D.render.resume();
  // requestRender 병합: 같은 프레임에 2회 → 마지막 fn만 1회
  let calls = 0;
  Mini3D.render.requestRender(() => { calls += 10; });
  Mini3D.render.requestRender(() => { calls += 1; });
  simulate(32, 60);
  assert.equal(calls, 1, 'coalesced requestRender');
  h.dispose(); assert.equal(Mini3D.render.entries(), 0);
});

test('T30 materials: 프리셋 · 캐시 get · 절차 마이크로 텍스처 1회 베이킹 · applyPBR · disposeAll', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const T = useTHREE();
  const bm = Mini3D.materials.preset('brushed-metal');
  assert.equal(bm.metalness, 0.92); assert.equal(bm.roughness, 0.36); assert.equal(bm.micro, 'metal'); assert.equal(bm.preset, 'brushed-metal');
  const ov = Mini3D.materials.preset('brushed-metal', { color: 0x123456, roughness: 0.5 });
  assert.equal(ov.color, 0x123456); assert.equal(ov.roughness, 0.5); assert.equal(ov.metalness, 0.92);
  assert.equal(Mini3D.materials.preset('emissive').emissive, 0xffffff);
  assert.ok(Mini3D.materials.preset('glass').transparent); assert.equal(Mini3D.materials.preset('glass').opacity, 0.35);
  assert.ok(Mini3D.materials.preset('acrylic').transparent);
  assert.ok(Object.keys(Mini3D.materials.presets).length >= 12);
  // 캐시 get
  const m1 = Mini3D.materials.get('m-steel', { metalness: 0.8, roughness: 0.3, micro: 'metal' });
  const m2 = Mini3D.materials.get('m-steel', { metalness: 0.1 });
  assert.equal(m1, m2, 'cached by key');
  assert.equal(m1.metalness, 0.8); assert.ok(m1.bumpMap && m1.bumpMap.isTexture, 'micro bump map attached');
  assert.equal(m1.name, 'm3d:m-steel');
  // 마이크로 텍스처 캐시 + 품질별 해상도 캡 (High 1024 / Low 256)
  const t1 = Mini3D.materials.micro('metal');
  assert.ok(t1 && t1.isTexture);
  assert.equal(t1.source.width, 1024);
  assert.equal(Mini3D.materials.micro('metal'), t1, 'micro cache same object');
  assert.notEqual(Mini3D.materials.micro('grain'), t1);
  assert.ok(Mini3D.materials.micro('pebble'));
  assert.equal(Mini3D.materials.micro(''), null);
  Mini3D.setQuality('low');
  const tLow = Mini3D.materials.micro('metal');
  assert.notEqual(tLow, t1); assert.equal(tLow.source.width, 256);
  Mini3D.setQuality('medium');
  assert.equal(Mini3D.materials.micro('metal').source.width, 512);
  Mini3D.setQuality('high');
  // applyPBR: userData.preset 매칭 · match 함수 · all
  const scene = new T.Scene();
  const g1 = geo(1), g2 = geo(1), g3 = geo(1);
  const a = new T.Mesh(g1, new T.MeshStandardMaterial({ name: 'a' })); a.userData.preset = 'brushed-metal';
  const b = new T.Mesh(g2, new T.MeshStandardMaterial({ name: 'b' })); b.userData.preset = 'rubber';
  const c = new T.Mesh(g3, new T.MeshStandardMaterial({ name: 'c' }));
  scene.add(a); scene.add(b); scene.add(c);
  let n = Mini3D.materials.applyPBR(scene, { preset: 'brushed-metal' });
  assert.equal(n, 1);
  assert.equal(a.material.metalness, 0.92); assert.ok(a.material.bumpMap && a.material.bumpMap.isTexture);
  assert.notEqual(b.material.metalness, 0.92, 'other preset untouched');
  assert.equal(c.material.metalness, 0, 'untouched default');
  n = Mini3D.materials.applyPBR(scene, { preset: 'matte-plastic', all: true, micro: false });
  assert.equal(n, 3); assert.equal(c.material.roughness, 0.82); assert.ok(!c.material.bumpMap, 'micro:false → no bump map');
  n = Mini3D.materials.applyPBR(scene, { preset: 'rubber', match: 'b', micro: false });
  assert.equal(n, 1); assert.equal(b.material.roughness, 0.94);
  // disposeAll
  const old = m1;
  assert.ok(Mini3D.materials.disposeAll() >= 2);
  assert.ok(old.disposed >= 1); assert.ok(t1.disposed >= 1);
  const m3 = Mini3D.materials.get('m-steel', { metalness: 0.2 });
  assert.notEqual(m3, old, 'cache reset after disposeAll');
});

test('T31 lighting: 프리셋 6종(조명 4개) · 절차 PMREM 환경 · 시간대 보간 · 노출 저장/복원', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const T = useTHREE();
  const scene = new T.Scene();
  const fr = fakeRenderer();
  for (const nm of ['outdoor-day', 'outdoor-dusk', 'indoor-twin', 'studio', 'night-neon', 'arena']) assert.ok(Mini3D.lighting.presets[nm], 'preset ' + nm);
  const ctl = Mini3D.lighting.preset('studio', { scene, renderer: fr.renderer });
  assert.equal(scene.children.length, 4, 'hemi + key + rim + fill');
  assert.equal(ctl.exposure, 1.08);
  assert.equal(fr.renderer.toneMappingExposure, 1.08);
  const key = ctl.lights.key, hemi = ctl.lights.hemi;
  assert.equal(key.intensity, 2.85); assert.equal(hemi.intensity, 0.42);
  // 시간대 보간 t=1 → 어두워짐(재할당 없음) · t=0 복귀
  const day0 = Mini3D.lighting.setTimeOfDay(0);
  assert.equal(day0.exposure, 1.08); assert.equal(day0.keyIntensity, 2.85);
  const night = Mini3D.lighting.setTimeOfDay(1);
  assert.ok(night.keyIntensity < 1); assert.ok(night.exposure < 1.08); assert.ok(key.intensity < 2.85);
  Mini3D.lighting.setTimeOfDay(0);
  assert.equal(key.intensity, 2.85); assert.equal(fr.renderer.toneMappingExposure, 1.08);
  assert.equal(ctl.lights.key, key, 'same light objects (no reallocation)');
  // 노출
  assert.equal(Mini3D.lighting.exposure(1.2), 1.2); assert.equal(fr.renderer.toneMappingExposure, 1.2);
  assert.equal(Mini3D.lighting.exposure(), 1.2);
  // 절차 환경맵 (PMREM) + 팔레트 캐시
  const envTex = Mini3D.lighting.applyEnv(scene, [0xbfe2ff, 0xf4f7ff, 0x8a919c], { renderer: fr.renderer });
  assert.ok(envTex); assert.equal(scene.environment, envTex);
  assert.equal(envTex.isRenderTargetTexture, true, 'PMREM RT texture');
  const again = Mini3D.lighting.applyEnv(scene, [0xbfe2ff, 0xf4f7ff, 0x8a919c], { renderer: fr.renderer });
  assert.equal(again, envTex, 'palette hash cache');
  // dispose: 조명 제거 + 노출 복원
  Mini3D.lighting.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(fr.renderer.toneMappingExposure, 1.06);
  // renderer 없이도 preset 동작(가상)
  const c2 = Mini3D.lighting.preset('arena');
  assert.equal(c2.name, 'arena'); assert.equal(c2.lights.key, null);
  Mini3D.lighting.dispose();
});

test('T32 shadows: 그림자 품질 High 2048/Med 1024/Low off · 접지 AO 데칼 공유 · reflect', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const T = useTHREE();
  const light = new T.DirectionalLight(0xffffff, 2);
  const sh = Mini3D.shadows.configure(light, { quality: 'high', bias: -0.001 });
  assert.equal(light.castShadow, true);
  assert.equal(light.shadow.mapSize.x, 2048); assert.equal(light.shadow.mapSize.y, 2048);
  assert.equal(light.shadow.bias, -0.001); assert.equal(light.shadow.normalBias, 0.02);
  // 같은 light 재구성해도 목록 중복 없음
  Mini3D.shadows.configure(light, { quality: 'high' });
  Mini3D.shadows.setQuality('medium');
  assert.equal(light.castShadow, true); assert.equal(light.shadow.mapSize.x, 1024);
  light.shadow.map = { disposed: 0, dispose() { this.disposed++; } };
  Mini3D.shadows.setQuality('low');
  assert.equal(light.castShadow, false); assert.equal(light.shadow.map, null); assert.equal(light.shadow.mapSize.x, 512);
  Mini3D.shadows.setQuality('high'); assert.equal(light.shadow.mapSize.x, 2048);
  // 접지 AO 데칼: 공유 텍스처/지오메트리 · 풀 등록
  const parent = new T.Group();
  const ao1 = Mini3D.shadows.contact(parent, { r: 2, y: 0.02, opacity: 0.4, pool: true });
  const ao2 = Mini3D.shadows.contact(parent, { r: 1, pool: true });
  assert.ok(ao1 && ao2); assert.equal(parent.children.length, 2);
  assert.equal(ao1.geometry, ao2.geometry, 'shared AO geometry');
  assert.equal(ao1.material.map, ao2.material.map, 'shared AO texture');
  assert.equal(ao1.material.opacity, 0.4); assert.equal(ao1.material.transparent, true);
  assert.equal(ao1.scale.x, 2); assert.equal(ao1.position.y, 0.02); assert.equal(ao1.rotation.x, -Math.PI / 2);
  assert.equal(ao1.userData.__skip, true);
  // reflect
  const scene = new T.Scene();
  const env = { envTex: 1 };
  assert.equal(Mini3D.shadows.reflect(scene, { env }), env);
  assert.equal(scene.environment, env);
  Mini3D.shadows.dispose();
  assert.equal(parent.children.length, 0, 'pool removed on dispose');
});

test('T33 camera: 감쇠 궤도 · 드래그/휠 · 프리셋/이동/복귀 · frameBox · focusOn · follow · tour · pick', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const T = useTHREE();
  const cam = fakeCam(T);
  const dom = fakeDom();
  const ctl = Mini3D.camera.controller({ dom, camera: cam, target: [0, 0, 0], damping: 0, minDist: 1, maxDist: 50, fov: 45 });
  let st = ctl.state();
  assert.equal(st.mode, 'orbit');
  assert.ok(Math.abs(st.r - Math.sqrt(40)) < 0.02, 'initial radius ' + st.r);
  const saved = ctl.preset('front');
  assert.ok(saved && Math.abs(saved.r - Math.sqrt(40)) < 0.02);
  assert.ok(Array.isArray(cam.look) && cam.look[0] === 0);
  // 드래그 → theta 감소
  const th0 = st.theta;
  dom.dispatchEvent({ type: 'pointerdown', pointerId: 1, clientX: 100, clientY: 50 });
  dom.dispatchEvent({ type: 'pointermove', pointerId: 1, clientX: 200, clientY: 50 });
  dom.dispatchEvent({ type: 'pointerup', pointerId: 1 });
  ctl.update(0.016);
  assert.ok(ctl.state().theta < th0, 'drag changes theta');
  // damping>0: 한 번의 작은 dt에는 일부만 이동
  const c2cam = fakeCam(T);
  const c2 = Mini3D.camera.controller({ dom: fakeDom(), camera: c2cam, damping: 10 });
  c2.focusOn([10, 0, 0], { distance: 5 });
  c2.update(0.016);
  const partial = c2.state();
  assert.ok(partial.target[0] > 0 && partial.target[0] < 10, 'partial damping move ' + partial.target[0]);
  for (let i = 0; i < 200; i++) c2.update(0.016);
  const done = c2.state();
  assert.ok(Math.abs(done.target[0] - 10) < 0.01 && Math.abs(done.r - 5) < 0.01, 'approaches goal');
  // 휠
  const before = c2.state().r;
  const ev = { type: 'wheel', deltaY: -100, preventDefault() { this.prevented = true; } };
  dom.dispatchEvent(ev);
  assert.equal(ev.prevented, true, 'wheel preventDefault');
  for (let i = 0; i < 200; i++) ctl.update(0.016);
  assert.ok(ctl.state().r < Math.sqrt(40), 'wheel zoom in');
  // 프리셋 이동/goPreset/reset
  ctl.focusOn([3, 1, 2], { distance: 4 });
  for (let i = 0; i < 300; i++) ctl.update(0.016);
  assert.ok(Math.abs(ctl.state().target[0] - 3) < 0.01);
  assert.equal(ctl.goPreset('front'), true);
  assert.equal(ctl.goPreset('nope'), false);
  for (let i = 0; i < 300; i++) ctl.update(0.016);
  assert.ok(Math.abs(ctl.state().r - Math.sqrt(40)) < 0.05, 'goPreset restores r');
  assert.equal(ctl.reset(), true);
  // frameBox
  const rFit = ctl.frameBox({ min: { x: -1, y: -1, z: -1 }, max: { x: 1, y: 1, z: 1 } });
  assert.ok(rFit > 3 && rFit < 20, 'fit distance ' + rFit);
  assert.ok(Math.abs(ctl.state().target[0]) < 0.001);
  // focusOn (거리 없이)
  ctl.focusOn({ x: 1, y: 2, z: 3 });
  assert.equal(ctl.focusOn([0, 0, 0], { distance: 7 }), true);
  // follow
  const obj = { position: { x: 5, y: 0, z: 0 } };
  assert.equal(ctl.follow(obj, { offset: [1, 0, 0] }), true);
  for (let i = 0; i < 300; i++) ctl.update(0.016);
  assert.ok(Math.abs(ctl.state().target[0] - 6) < 0.02, 'follow offset target ' + ctl.state().target[0]);
  ctl.follow(null);
  // tour: 웨이포인트 순환 · 종료
  const c3 = Mini3D.camera.controller({ dom: fakeDom(), camera: fakeCam(T), damping: 0 });
  const okT = c3.tour([{ th: 0, ph: 1, r: 5, tx: 0, ty: 0, tz: 0 }, { th: 1, ph: 1, r: 5, tx: 2, ty: 0, tz: 0 }], { transition: 0.5, hold: 0.5 });
  assert.equal(okT, true); assert.equal(c3.state().tour, true);
  c3.update(0.6); // move -> hold
  c3.update(0.6); // hold 끝 → 다음 웨이포인트
  assert.ok(Math.abs(c3.state().target[0] - 2) < 0.01, 'tour advanced to wp2');
  assert.equal(c3.tour(null), true); assert.equal(c3.state().tour, false);
  // pick (Raycaster)
  const ray = new T.Raycaster();
  ray.hits = [{ object: { name: 'h' }, instanceId: 2, point: { x: 1, y: 2, z: 3 }, distance: 4 }];
  T.Raycaster = function () { return ray; };
  const picked = ctl.pick({ x: 0, y: 0 }, [], { entityIds: ['e0', 'e1', 'e2'] });
  assert.equal(picked.instanceId, 2); assert.equal(picked.entityId, 'e2'); assert.equal(picked.distance, 4);
  // dispose
  assert.equal(ctl.dispose(), true);
  assert.equal(ctl.update(0.016), null);
});

test('T34 anim: 트윈(숫자/객체·딜레이·일시정지·취소) · 타임라인 · 상태기계 · 믹서 · LIVE/SIM · clock', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  useTHREE();
  // 숫자 트윈
  const log = { updates: 0, done: null };
  const tw = Mini3D.anim.tween(0, 10, { duration: 100, ease: 'linear', auto: false, onUpdate: () => log.updates++, onComplete: (v) => { log.done = v; } });
  assert.equal(tw.update(50), 5); assert.equal(tw.update(49), 9.9); assert.ok(!tw.done);
  assert.equal(tw.update(1), 10); assert.ok(tw.done); assert.equal(log.done, 10);
  assert.ok(log.updates === 3);
  // 객체 트윈 + easing
  const tw2 = Mini3D.anim.tween({ x: 0, y: 10 }, { x: 10, y: 20 }, { duration: 100, ease: 'linear', auto: false });
  const mid = tw2.update(50); assert.equal(mid.x, 5); assert.equal(mid.y, 15);
  // 딜레이 · 일시정지 · 취소
  const tw3 = Mini3D.anim.tween(0, 1, { duration: 100, delay: 50, ease: 'linear', auto: false });
  assert.equal(tw3.update(30), 0);
  assert.equal(tw3.update(20), 0);
  assert.equal(tw3.update(50), 0.5);
  tw3.pause(); assert.equal(tw3.update(100), 0.5); tw3.resume();
  assert.equal(tw3.update(50), 1);
  const tw4 = Mini3D.anim.tween(0, 1, { duration: 100, auto: false });
  tw4.cancel(); assert.equal(tw4.update(200), 0); assert.ok(tw4.done);
  // 자동 트윈(rAF 루프) — simulate로 진행
  const tw5 = Mini3D.anim.tween(0, 1, { duration: 100 });
  simulate(400, 60);
  assert.ok(tw5.done, 'auto tween finishes via rAF loop');
  // 타임라인
  const tl = Mini3D.anim.timeline([{ t: 100, v: 10 }, { t: 0, v: 0 }, { t: 200, v: 0, ease: 'linear' }]);
  assert.equal(tl.duration, 200);
  assert.equal(tl.sample(0), 0); assert.equal(tl.sample(50), 5); assert.equal(tl.sample(100), 10);
  assert.equal(tl.sample(150), 5); assert.equal(tl.sample(999), 0); assert.equal(tl.sample(-5), 0);
  const tlo = Mini3D.anim.timeline([{ t: 0, v: { a: 0 } }, { t: 100, v: { a: 4 }, ease: 'linear' }]);
  assert.equal(tlo.sample(50).a, 2);
  // 상태기계
  const seq = [];
  const sm = Mini3D.anim.stateMachine({
    initial: 'idle', transitions: { idle: ['run'], run: ['idle'] }, onChange: (n, p) => seq.push(p + '>' + n),
    states: {
      idle: { onExit: () => seq.push('exit idle') },
      run: { onEnter: () => seq.push('enter run'), tween: { from: 0, to: 1, duration: 100, ease: 'linear' } }
    }
  });
  assert.equal(sm.state, 'idle'); assert.equal(sm.value, null);
  assert.equal(sm.go('run'), true); assert.equal(sm.state, 'run'); assert.equal(sm.value, 0);
  assert.equal(sm.update(50), 0.5); assert.equal(sm.update(50), 1);
  assert.equal(sm.go('run'), false, 'same state');
  assert.equal(sm.go('idle'), true); assert.equal(sm.state, 'idle');
  assert.equal(sm.go('unknown'), false);
  assert.deepEqual(seq, ['null>idle', 'exit idle', 'idle>run', 'enter run', 'run>idle']);
  // 믹서 (THREE.AnimationMixer)
  const root = { name: 'root' };
  const mx = Mini3D.anim.mixer(root, [{ name: 'idle' }, { name: 'run' }]);
  assert.equal(mx.ok, true);
  assert.equal(mx.play('idle'), true); assert.equal(mx.play('nope'), false);
  assert.equal(mx.actions.idle.played, 1);
  assert.deepEqual(mx.actions.idle.loop, [2201, Infinity]);
  assert.equal(mx.crossFade('run', 0.5), true);
  assert.equal(mx.actions.idle.fadeOutD, 0.5, 'previous action faded out'); assert.equal(mx.actions.idle.fades, 2);
  assert.equal(mx.actions.run.fadeInD, 0.5);
  assert.equal(mx.play('idle', { loop: false, timeScale: 2 }), true);
  assert.deepEqual(mx.actions.idle.loop, [2200, 1]); assert.equal(mx.actions.idle.ts, 2);
  assert.equal(mx.setTimeScale(0.5), 0.5); assert.equal(mx.mixer.timeScale, 0.5);
  mx.update(0.1); assert.equal(mx.mixer.updates, 1); assert.equal(mx.mixer.lastDt, 0.1);
  assert.equal(mx.stop(), true); assert.ok(mx.actions.idle.stopped >= 1);
  mx.dispose(); assert.equal(mx.mixer.stoppedAll, 1);
  noTHREE();
  assert.equal(Mini3D.anim.mixer(root, []).ok, false, 'stub without THREE');
  useTHREE();
  // bindData: LIVE vs SIMULATION
  const applied = [];
  const bd = Mini3D.anim.bindData((dt, d) => d, { mode: 'live', apply: (v, tag) => applied.push(tag) });
  assert.equal(bd.update(0.016, 12).tag, 'LIVE'); assert.equal(bd.state().live, true); assert.equal(bd.state().value, 12);
  assert.equal(bd.update(0.016, null).tag, 'SIMULATION'); assert.equal(bd.state().live, false);
  assert.equal(bd.state().value, 12, 'last live value kept, but tagged SIMULATION');
  assert.equal(bd.update(0.016, { live: false, value: 99 }).tag, 'SIMULATION');
  assert.equal(bd.update(0.016, { value: 7 }).tag, 'LIVE'); assert.equal(bd.state().value, 7);
  assert.deepEqual(applied, ['LIVE', 'SIMULATION', 'SIMULATION', 'LIVE']);
  const bs = Mini3D.anim.bindData((dt, d) => d, { mode: 'sim' });
  assert.equal(bs.tag, 'SIMULATION'); assert.equal(bs.update(0, 5).tag, 'SIMULATION'); assert.equal(bs.state().live, false);
  const bth = Mini3D.anim.bindData(() => { throw new Error('x'); }, { mode: 'live' });
  assert.equal(bth.update(0, null).tag, 'SIMULATION');
  // clock: dt 0.05s 클램프 · 탭 숨김 시 0
  const ck = Mini3D.anim.clock().start();
  NOW = 1000; // 첫 호출 기준점
  let prevNow = NOW;
  ck.dt();
  NOW += 500; // 0.5s 경과 → 0.05로 클램프
  assert.equal(ck.dt(), 0.05);
  assert.ok(Math.abs(ck.elapsed() - 0.10) < 1e-9, 'elapsed 0.05(기준)+0.05(클램프) = ' + ck.elapsed());
  NOW += 100; document.hidden = true; assert.equal(ck.dt(), 0); document.hidden = false;
  NOW += 30; assert.ok(Math.abs(ck.dt() - 0.03) < 1e-6);
  ck.reset(); NOW += 50; assert.equal(ck.dt(), 0, 'first call after reset returns 0');
});

test('T35 lod: 거리 전환 · 히스테리시스 15% · force · auto 프록시 · keep 고정', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const T = useTHREE();
  const o0 = { visible: true }, o1 = { visible: true }, o2 = { visible: true };
  const ctl = Mini3D.lod.create([{ object: o0, distance: 0 }, { object: o1, distance: 20 }, { object: o2, distance: 50 }], {});
  const camAt = (d) => ({ position: { x: d, y: 0, z: 0 } });
  assert.equal(ctl.update(camAt(10)), 0); assert.equal(o0.visible, true); assert.equal(o1.visible, false);
  assert.equal(ctl.update(camAt(22)), 0, 'hysteresis: 22 < 20*1.15=23 stays level 0');
  assert.equal(ctl.update(camAt(24)), 1); assert.equal(o1.visible, true); assert.equal(o0.visible, false);
  assert.equal(ctl.update(camAt(55)), 1, 'hysteresis: 55 < 50*1.15=57.5 stays level 1');
  assert.equal(ctl.update(camAt(60)), 2); assert.equal(o2.visible, true);
  assert.equal(ctl.update(camAt(44)), 2, 'hysteresis: 44 >= 50*0.85=42.5 stays level 2');
  assert.equal(ctl.update(camAt(40)), 1, 'drops below 42.5');
  assert.equal(ctl.update(camAt(18)), 1, '18 >= 20*0.85=17 stays');
  assert.equal(ctl.update(camAt(16)), 0);
  assert.equal(ctl.force(2), 2); assert.equal(ctl.update(camAt(1)), 2, 'forced level ignores distance');
  assert.equal(ctl.force(-1), -1); assert.equal(ctl.update(camAt(1)), 0);
  // auto: 자식 수를 줄인 프록시 레벨 생성(지오·재질 공유) · keep 은 고정
  const root = new T.Group(); root.name = 'tower';
  for (let i = 0; i < 6; i++) { const m = new T.Mesh(geo(1), new T.MeshStandardMaterial()); m.position.set(i, 0, 0); root.add(m); }
  const parent = new T.Group(); parent.add(root);
  const auto = Mini3D.lod.auto(root, { distances: [10, 30], reduction: 0.5 });
  assert.equal(auto.levels.length, 3);
  assert.equal(auto.levels[0].object, root);
  const p1 = auto.levels[1].object, p2 = auto.levels[2].object;
  assert.notEqual(p1, root);
  assert.ok(p1.children.length < root.children.length && p2.children.length <= p1.children.length, 'proxies have fewer children');
  assert.equal(p1.children[0].geometry, root.children[0].geometry, 'proxy shares geometry');
  assert.equal(parent.children.length, 3, 'proxies added to root parent');
  root.userData.keep = true;
  const fixed = Mini3D.lod.auto(root, { distances: [10, 30] });
  assert.equal(fixed.levels.length, 1, 'protected object stays fixed LOD');
  auto.dispose();
});

test('T36 instancing: create(transform/stateMap/colors) · setMatrix/setState/setCount · raycast · fromMeshes', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const T = useTHREE();
  const g = geo(1), mat = new T.MeshStandardMaterial();
  const ctl = Mini3D.instancing.create({
    geometry: g, material: mat, max: 4,
    transforms: [{ position: [1, 2, 3] }, { position: [4, 5, 6], scale: 2 }, { position: [0, 0, 0], rotation: [0, 1, 0] }],
    colors: [0xff0000, 0x00ff00, 0xffffff], stateMap: { run: 0x00ff00, stop: 0x888888, fault: 0xffff00 }, entityIds: ['P1', 'P2', 'P3']
  });
  assert.ok(ctl && ctl.mesh.isInstancedMesh);
  assert.equal(ctl.mesh.count, 3); assert.equal(ctl.max, 4);
  assert.deepEqual(ctl.mesh.matrices[0], { p: [1, 2, 3] });
  assert.deepEqual(ctl.mesh.matrices[1], { p: [4, 5, 6] });
  assert.equal(ctl.mesh.colors[0], 0xff0000); assert.equal(ctl.mesh.instanceMatrix.usage, T.DynamicDrawUsage);
  assert.equal(ctl.setMatrix(3, { position: [7, 8, 9] }), true);
  assert.deepEqual(ctl.mesh.matrices[3], { p: [7, 8, 9] }); assert.equal(ctl.count, 4);
  assert.equal(ctl.setMatrix(5, { position: [0, 0, 0] }), false, 'out of range');
  assert.equal(ctl.setMatrix(0, { position: [9, 9, 9], scale: [2, 2, 2] }), true);
  assert.equal(ctl.setState(1, 'fault'), 0xffff00); assert.equal(ctl.mesh.colors[1], 0xffff00);
  assert.equal(ctl.setCount(2), 2); assert.equal(ctl.mesh.count, 2);
  assert.equal(ctl.mesh.instanceMatrix.needsUpdate, true);
  ctl.mesh.raycastHits = [{ instanceId: 1, point: { x: 0, y: 0, z: 0 }, distance: 3 }];
  const hit = ctl.raycast({});
  assert.equal(hit.instanceId, 1); assert.equal(hit.entityId, 'P2'); assert.equal(hit.distance, 3);
  ctl.mesh.raycastHits = []; assert.equal(ctl.raycast({}), null);
  assert.equal(ctl.dispose(), true); assert.equal(ctl.mesh.disposed, 1);
  // fromMeshes: 같은 지오·재질 mesh 3개 → InstancedMesh 1개로 교체
  const parent = new T.Group();
  const meshes = ['m0', 'm1', 'm2'].map((n, i) => { const m = new T.Mesh(g, mat); m.name = n; m.position.set(i, 0, 0); parent.add(m); return m; });
  const inst = Mini3D.instancing.fromMeshes(meshes, { name: 'units' });
  assert.ok(inst); assert.equal(inst.mesh.name, 'units'); assert.equal(inst.count, 3);
  assert.equal(parent.children.length, 1); assert.equal(parent.children[0], inst.mesh);
  inst.mesh.raycastHits = [{ instanceId: 2, point: {}, distance: 1 }];
  assert.equal(inst.raycast({}).entityId, 'm2', 'entityIds from mesh names');
  assert.equal(Mini3D.instancing.fromMeshes([], {}), null);
});

test('T37 merge.static: 재질별 병합 · 보호 객체(keep/pick/animated/live) 제외 · 전후 리포트 · disposeSource', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const T = useTHREE();
  const root = new T.Group();
  const M1 = new T.MeshStandardMaterial({ name: 'M1' }), M2 = new T.MeshStandardMaterial({ name: 'M2' });
  const gs = [];
  const mk = (mat, ud, pos) => { const g = geo(2, { uv: true }); gs.push(g); const m = new T.Mesh(g, mat); m.position.set(pos || 0, 0, 0); if (ud) m.userData = ud; root.add(m); return m; };
  mk(M1, null, 1); mk(M1, null, 2);                       // 병합 대상 2개(M1)
  const keep = mk(M1, { keep: true }); const pick = mk(M1, { pick: true });
  const anim = mk(M2, { animated: true }); const live = mk(M2, { live: true });
  mk(M2, null, 5);                                        // M2 단독 → 병합 안 함
  const r = Mini3D.merge.static(root, { by: 'material', castShadow: true });
  assert.equal(r.merged, 2);
  assert.equal(r.groups, 1);
  assert.equal(r.before.meshes, 3, 'only eligible meshes counted (2 M1 + 1 M2)');
  assert.equal(r.before.vertices, 18); assert.equal(r.before.triangles, 6);
  assert.equal(r.after.vertices, 12); assert.equal(r.after.triangles, 4);
  // 보호 객체는 그대로 남는다
  for (const p of [keep, pick, anim, live]) assert.equal(p.parent, root, 'protected stays in root');
  // 병합 메시 추가
  const merged = root.children.filter(c => c.userData && c.userData.__merged);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].name, 'mg_0'); assert.equal(merged[0].castShadow, true); assert.equal(merged[0].material, M1);
  assert.equal(merged[0].geometry.attributes.position.count, 12);
  // 원본 지오 dispose
  assert.ok(gs[0].disposed >= 1 && gs[1].disposed >= 1, 'source geometries disposed');
  assert.equal(gs[2].disposed, 0, 'protected geometry untouched');
  // disposeSource 위임 · util.mergeStatic 위임(반환형 유지)
  assert.equal(typeof Mini3D.merge.disposeSource(), 'number');
  const root2 = new T.Group();
  const a = new T.Mesh(geo(1), M1), b = new T.Mesh(geo(1), M1); root2.add(a); root2.add(b);
  const r2 = Mini3D.util.mergeStatic(root2, {});
  assert.equal(r2.merged, 2); assert.ok('groups' in r2);
});

test('T38 cull: fixBounds · setFrustumCulled · visibilitySet · audit', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const T = useTHREE();
  const scene = new T.Scene();
  const okGeo = geo(1); okGeo.boundingSphere = { center: { x: 0, y: 0, z: 0 }, radius: 2 };
  const noBs = geo(1); noBs.boundingSphere = null;
  const nanBs = geo(1); nanBs.boundingSphere = { center: { x: 0, y: 0, z: 0 }, radius: NaN };
  const m1 = new T.Mesh(okGeo, new T.MeshStandardMaterial()); m1.frustumCulled = false;
  const m2 = new T.Mesh(noBs, new T.MeshStandardMaterial());
  const m3 = new T.Mesh(nanBs, new T.MeshStandardMaterial()); m3.frustumCulled = false; m3.userData.noCull = true;
  scene.add(m1); scene.add(m2); scene.add(m3);
  assert.equal(Mini3D.cull.fixBounds(scene), 2, 'noBs + nanBs fixed');
  assert.equal(m1.frustumCulled, true, 'frustumCulled enabled');
  assert.ok(noBs.boundingSphere && isFinite(noBs.boundingSphere.radius));
  assert.equal(noBs.sphereComputed, 1);
  assert.equal(m3.frustumCulled, false, 'noCull respected');
  assert.equal(Mini3D.cull.setFrustumCulled(scene, false), 3);
  assert.equal(m1.frustumCulled, false);
  const a = Mini3D.cull.audit(scene);
  assert.equal(a.meshes, 3); assert.equal(a.unculled, 3); assert.equal(a.culled, 0);
  assert.equal(a.missingBounds, 0); assert.equal(a.nanBounds, 0);
  // visibilitySet
  assert.equal(Mini3D.cull.visibilitySet('units', { objects: [m1, m2], on: false }), 2);
  assert.equal(m1.visible, false); assert.equal(m2.visible, false); assert.equal(m3.visible, true);
  assert.equal(Mini3D.cull.visibilitySet('units'), false);
  Mini3D.cull.visibilitySet('units', { objects: [m1, m2], on: true });
  assert.equal(m1.visible, true); assert.equal(Mini3D.cull.visibilitySet('units'), true);
  assert.equal(Mini3D.cull.visibilitySet('units'), true);
  assert.equal(Mini3D.cull.visibilitySet('none'), null);
  assert.equal(Mini3D.cull.audit(scene).groups, 1);
});

test('T39 resources 확장: scope ref-count · disposeScene · leakReport · stats', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const T = useTHREE();
  const mkRes = () => ({ disposed: 0, dispose() { this.disposed++; } });
  const sc = Mini3D.resources.scope('showroom-model');
  const g1 = mkRes(), g2 = mkRes(), g3 = mkRes();
  assert.equal(sc.acquire([g1, g2]), 2);
  assert.equal(sc.acquire(g1), 0, 'second acquire only bumps ref-count');
  assert.equal(sc.size(), 2);
  assert.equal(sc.release(g1), 0, 'ref-count still 1 → not disposed');
  assert.equal(g1.disposed, 0);
  assert.equal(sc.release(g1), 1, 'last ref → disposed');
  assert.equal(g1.disposed, 1); assert.equal(g2.disposed, 0); assert.equal(sc.size(), 1);
  sc.acquire(g3); assert.equal(sc.release(), 2); assert.equal(g2.disposed, 1); assert.equal(g3.disposed, 1); assert.equal(sc.size(), 0);
  assert.equal(sc.dispose(), 0);
  // disposeScene: 지오·재질·텍스처 중복 제거 dispose · __skip 제외
  const scene = new T.Scene();
  const g = geo(1), tex = new T.CanvasTexture(), mat = new T.MeshStandardMaterial({ map: tex });
  const mA = new T.Mesh(g, mat), mB = new T.Mesh(g, mat);
  const skipMesh = new T.Mesh(geo(1), new T.MeshStandardMaterial()); skipMesh.userData.__skip = true;
  scene.add(mA); scene.add(mB); scene.add(skipMesh);
  const dr = Mini3D.resources.disposeScene(scene);
  assert.equal(dr.geometries, 1); assert.equal(dr.materials, 1); assert.equal(dr.textures, 1);
  assert.equal(g.disposed, 1); assert.equal(tex.disposed, 1); assert.equal(skipMesh.material.disposed, 0);
  // leakReport: 미추적 메시 → suspected, ok=false · tracked 만 있으면 ok=true
  const fr = fakeRenderer();
  const sc2 = new T.Scene();
  const tg = geo(1), tm = new T.MeshStandardMaterial();
  const tmesh = new T.Mesh(tg, tm); sc2.add(tmesh);
  const A = app({ id: 'leak', profile: 'showroom', scene: sc2, cfg: { canvas: fr.canvas, renderer: fr.renderer } });
  Mini3D.resources.trackScene(sc2, { id: 'leak' });
  let rep = Mini3D.resources.leakReport();
  assert.equal(rep.records.length, 1); assert.equal(rep.records[0].id, 'leak');
  assert.equal(rep.total.tracked, 2, 'geometry+material');
  assert.equal(rep.records[0].untracked, 0); assert.equal(rep.ok, true, 'all tracked → ok');
  sc2.add(new T.Mesh(geo(1), new T.MeshStandardMaterial()));
  rep = Mini3D.resources.leakReport();
  assert.equal(rep.records[0].untracked, 1); assert.equal(rep.ok, false, 'untracked mesh suspected'); assert.equal(rep.total.suspected, 1);
  const stt = Mini3D.resources.stats();
  assert.equal(stt.records, 1); assert.equal(stt.tracked, 2); assert.equal(stt.untracked, 1); assert.ok(stt.scopes >= 1);
  assert.equal(rep.scopes.count >= 1, true);
});

test('T40 monitor: report · budgetStatus · subscribe · mark · timeline 링버퍼 · debugHud 안전', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const T = useTHREE();
  const fr = fakeRenderer();
  const scene = new T.Scene();
  scene.add(new T.Mesh(geo(1), new T.MeshStandardMaterial()));
  scene.add(new T.Mesh(geo(1), new T.MeshStandardMaterial()));
  const A = app({ id: 'mon', profile: 'showroom', scene, cfg: { canvas: fr.canvas, renderer: fr.renderer } });
  fr.renderer.render();
  const rep = Mini3D.monitor.report('mon');
  assert.equal(rep.id, 'mon'); assert.equal(rep.version, '3.0.0'); assert.equal(rep.apiLevel, 3);
  assert.equal(rep.quality, 'high'); assert.equal(rep.drawCalls, 7); assert.equal(rep.triangles, 1234);
  assert.equal(rep.meshes, 2); assert.equal(rep.programs, 0);
  assert.equal(rep.budgetStatus.pass, true); assert.equal(rep.budgetStatus.target.dc, 150);
  assert.equal(rep.target.tri, 300000);
  assert.equal(rep.device.tier, 'high'); assert.ok(rep.dpr >= 1);
  assert.equal(Mini3D.monitor.targets.low.dc, 60);
  assert.equal(Mini3D.monitor.report('nope'), null);
  // mark
  const mk = Mini3D.monitor.mark('open-showroom');
  assert.equal(mk.name, 'open-showroom'); assert.ok(mk.at >= 0);
  // subscribe + timeline: tick(1s)마다 샘플
  const seen = [];
  const un = Mini3D.monitor.subscribe((r) => seen.push(r));
  simulate(3300, 60, () => A.renderer.render());
  assert.ok(seen.length >= 2, 'subscribe called per tick: ' + seen.length);
  assert.equal(seen[seen.length - 1].id, 'mon');
  const tl = Mini3D.monitor.timeline(10);
  assert.ok(tl.length >= 2 && tl.length <= 10);
  assert.ok('fps' in tl[0] && 'drawCalls' in tl[0] && 'quality' in tl[0] && 'at' in tl[0]);
  assert.equal(Mini3D.monitor.timeline(1).length, 1);
  un();
  const n0 = seen.length;
  simulate(2200, 60, () => A.renderer.render());
  assert.equal(seen.length, n0, 'unsubscribe stops reports');
  // debugHud: DOM body 없음(노드) → null 안전
  assert.equal(Mini3D.monitor.debugHud('mon'), null);
});

test('T41 recovery: state · onStateChange · setGrace(타이머 실효) · 상태기계 연동', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const A = app({ id: 'rec', profile: 'showroom', cfg: { onContextRestored: () => false } });
  assert.equal(Mini3D.recovery.state('rec'), 'active');
  assert.equal(Mini3D.recovery.state('nope'), null);
  const ev = [];
  const un = Mini3D.recovery.onStateChange((p) => ev.push(p.from + '>' + p.to + ':' + p.id));
  // grace 단축: 500ms — 500ms 뒤 폴백(기본 1200ms 보다 먼저)
  assert.equal(Mini3D.recovery.setGrace(500), 500);
  Mini3D.simulateContextLoss('rec');
  assert.equal(Mini3D.recovery.state('rec'), 'lost');
  simulate(400, 30);
  assert.equal(Mini3D.recovery.state('rec'), 'lost', 'still within grace');
  simulate(200, 30);
  assert.equal(Mini3D.recovery.state('rec'), 'fallback');
  assert.deepEqual(ev, ['active>lost:rec', 'lost>fallback:rec']);
  assert.equal(Mini3D.retry('rec'), true);
  assert.equal(Mini3D.recovery.state('rec'), 'active');
  assert.equal(ev[2], 'fallback>active:rec');
  un();
  Mini3D.forceFallback('manual', 'rec');
  assert.equal(Mini3D.recovery.state('rec'), 'fallback');
  assert.equal(ev.length, 3, 'unsubscribed listener not called');
  Mini3D.clearFallback('rec');
  assert.equal(Mini3D.recovery.state('rec'), 'active');
  assert.equal(Mini3D.recovery.setGrace(0), 0);
  assert.equal(Mini3D.recovery.setGrace(-5), 0);
  // 새 레코드에도 grace 설정 반영
  Mini3D.recovery.setGrace(300);
  const B = app({ id: 'rec2', profile: 'showroom', cfg: { onContextRestored: () => false } });
  Mini3D.simulateContextLoss('rec2');
  simulate(350, 30);
  assert.equal(Mini3D.recovery.state('rec2'), 'fallback', 'new record uses 300ms grace');
});

test('T42 reality: High 전용(저품질 비용 0 · setHigh 생성/원복) · PMREM 환경 · AO · micro · applySurface', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const T = useTHREE();
  const fr = fakeRenderer();
  const scene = new T.Scene();
  const baseEnv = { base: true };
  let built = 0;
  T.PMREMGenerator = class { fromEquirectangular() { built++; return { texture: { isRenderTargetTexture: true, rt: true, dispose() { this.disposed = (this.disposed || 0) + 1; } } }; } dispose() {} };
  const ctl = Mini3D.reality.attach(fr.renderer, { THREE: T, scene, lights: {}, palette: [0xfff2dc, 0xdfe9ff, 0x1a1f2b], exposure: 1.08, env: baseEnv, getBaseEnv: () => baseEnv });
  // High 아님: 아무 것도 생성하지 않음
  let s = ctl.state;
  assert.equal(s.active, false);
  const parent = new T.Group();
  assert.equal(ctl.ao(parent, { pool: true }), null);
  assert.equal(ctl.micro('metal'), null);
  assert.equal(ctl.applySurface(scene, { preset: 'brushed-metal', all: true }), 0);
  assert.equal(parent.children.length, 0); assert.equal(scene.environment, undefined); assert.equal(built, 0);
  // setHigh(true)
  assert.equal(ctl.setHigh(true), true);
  s = ctl.state;
  assert.equal(s.active, true); assert.equal(s.envBuilt, 1); assert.equal(s.envIsRT, true);
  assert.ok(scene.environment && scene.environment.isRenderTargetTexture);
  assert.equal(fr.renderer.toneMappingExposure, 1.08); assert.equal(s.exposure, 1.08);
  // AO / micro / applySurface 는 High 에서만 동작
  const mesh = new T.Mesh(geo(1), new T.MeshStandardMaterial()); mesh.userData.preset = 'brushed-metal'; scene.add(mesh);
  const ao = ctl.ao(parent, { r: 1.5, pool: true });
  assert.ok(ao && parent.children.length === 1); assert.equal(ctl.state.ao, 1);
  const mt = ctl.micro('metal'); assert.ok(mt && mt.isTexture); assert.equal(ctl.state.micro, 1);
  assert.equal(ctl.applySurface(scene, { preset: 'brushed-metal' }), 1);
  assert.equal(mesh.material.metalness, 0.92); assert.equal(ctl.state.applied, 1);
  // setHigh(false): 환경·AO·노출 원복
  assert.equal(ctl.setHigh(false), false);
  assert.equal(scene.environment, baseEnv); assert.equal(fr.renderer.toneMappingExposure, 1.06);
  assert.equal(parent.children.length, 0); assert.equal(ctl.state.active, false); assert.equal(ctl.state.envIsRT, false);
  // 재진입 시 환경 재생성
  ctl.setHigh(true); assert.equal(ctl.state.envBuilt, 2);
  ctl.dispose(); assert.equal(ctl.state.active, false); assert.equal(fr.renderer.toneMappingExposure, 1.06);
  // THREE 없음 → buildEnv null, setHigh 는 안전하게 active 만
  noTHREE();
  const fr2 = fakeRenderer();
  const c2 = Mini3D.reality.attach(fr2.renderer, { scene: new T.Scene(), exposure: 1.1 });
  assert.equal(c2.setHigh(true), true);
  assert.equal(c2.state.envBuilt, 0); assert.equal(c2.state.envIsRT, false);
  assert.equal(c2.buildEnv(), null);
  c2.dispose();
  useTHREE();
});

test('T43 util 확장: ease · frameBox(Box3) · disposeTree · destroy 가 v3 상태 정리', () => {
  Mini3D.init({ profile: 'shop', quality: 'high' });
  const T = useTHREE();
  assert.equal(Mini3D.util.ease('linear')(0.5), 0.5);
  assert.ok(Mini3D.util.ease('outCubic')(0.5) > 0.5);
  assert.equal(typeof Mini3D.util.ease(t => t * t), 'function');
  // frameBox via THREE.Box3
  const grp = new T.Group();
  const gm = new T.Mesh(geo(1), new T.MeshStandardMaterial()); gm.position.set(2, 0, 0); gm.geometry.boundingBox = { min: { x: -1, y: -1, z: -1 }, max: { x: 1, y: 1, z: 1 } }; grp.add(gm);
  const fb = Mini3D.util.frameBox(grp);
  assert.ok(fb && fb.center[0] === 2); assert.equal(fb.radius, Math.hypot(2, 2, 2) / 2);
  assert.deepEqual(fb.size, [2, 2, 2]);
  // disposeTree
  const g = geo(1), tex = new T.CanvasTexture(), mat = new T.MeshStandardMaterial({ map: tex });
  const par = new T.Group(); const me = new T.Mesh(g, mat); par.add(me);
  const dt = Mini3D.util.disposeTree(me);
  assert.equal(dt.geometries, 1); assert.equal(dt.materials, 1); assert.equal(dt.textures, 1); assert.equal(dt.removed, 1);
  assert.equal(par.children.length, 0); assert.equal(g.disposed, 1); assert.equal(tex.disposed, 1);
  // destroy 는 v3 상태(트윈·조명·재질·카메라·스코프)까지 정리하고 재초기화 가능
  const scene = new T.Scene();
  const lctl = Mini3D.lighting.preset('studio', { scene, renderer: fakeRenderer().renderer });
  const tw = Mini3D.anim.tween(0, 1, { duration: 100 });
  const mat1 = Mini3D.materials.get('will-dispose', { metalness: 0.5 });
  const camCtl = Mini3D.camera.controller({ dom: fakeDom(), camera: fakeCam(T) });
  Mini3D.resources.scope('tmp').acquire({ dispose() {} });
  assert.equal(Mini3D.destroy(), true);
  assert.equal(scene.children.length, 0, 'lights removed');
  assert.ok(tw.done, 'tweens cancelled');
  assert.equal(camCtl.update(0.016), null, 'controller disposed');
  assert.ok(mat1.disposed >= 1, 'materials disposed');
  assert.equal(Mini3D.resources.leakReport().scopes.count, 0, 'scopes cleared');
  assert.equal(Mini3D.state.graceOverride, 0);
  Mini3D.init({});
  assert.equal(Mini3D.state.ready, true);
  assert.equal(Mini3D.version, '3.0.0');
});

test('T44 동시 로드 가드: v3 위에 v3 를 다시 평가해도 교체·중복 없음', () => {
  Mini3D.init({ profile: 'env' });
  const before = Mini3D;
  const src = fs.readFileSync(RUNTIME, 'utf8');
  vm.runInThisContext(src, { filename: 'mini3d-runtime-v3-again.js' });
  assert.equal(globalThis.Mini3D, before, 'same instance kept');
  assert.equal(Mini3D.apiLevel, 3);
  assert.equal(Object.keys(Mini3D.state.records).length, 0);
});

/* ─────────────── 결과 ─────────────── */
const pass = results.filter(r => r.ok).length;
const fail = results.length - pass;
for (const r of results) console.log((r.ok ? 'PASS ' : 'FAIL ') + r.name + (r.ok ? '' : ' :: ' + r.error));
console.log(`\nMini3D v3 Node tests: ${pass}/${results.length} PASS, ${fail} FAIL`);
if (fail) process.exit(1);
