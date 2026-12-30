/*! ══════════════════════════════════════════════════════════════════════════
   Mini3D Runtime v2.0.0 — 3D 공통 런타임 (PHASE C 파일럿 · Pick 쇼룸 적용)
   ──────────────────────────────────────────────────────────────────────────
   설계: downloads/THREEJS_NEXTGEN_UPGRADE_2027_PHASE_AB_20261231.md §5
   · v1.0.0 공개 API 100% 호환(어댑터) — init/attach/applyQuality/onContextLost/
     onContextRestored/restore/dispose/setQuality/cycleQuality/getQuality/
     registerScene/activateScene/getMetrics/forceFallback/clearFallback/
     simulateContextLoss/detectDevice/on/off/state/budgets/version/__mini3d
   · v1 결함 V1-01~V1-20 처리
       V1-01 레코드별 품질(프로파일 상속) — 한 레코드의 저FPS가 다른 레코드를 끌어내리지 않음
       V1-02 없는 id → null 반환(마지막 레코드 대체 금지)
       V1-03 getMetrics(id?) · getMetricsAll()
       V1-04 컨텍스트 집계: dispose 시 releaseContext·WeakRef(가능 시) — 누적 방지
       V1-05 webglcontextrestored 에서 lostEvt 해제
       V1-06 프로브(detectDevice) 컨텍스트는 집계 제외
       V1-07 onContextRestored / canRestore / restore(별칭) 중복 호출 제거
       V1-08 명시적 상태기계(active→lost→restoring→active|fallback) — 폴백 후 늦은 restored 무시
       V1-09 (문서화) 자체 리스너 허용 · onStateChange/state 로 단일 경로 권장
       V1-10 FPS: rAF 타임스탬프 기반(연속형) / 렌더 이벤트 시각 기반(on-demand) + passesPerFrame
       V1-11 renderer.render 후킹은 renderer당 1개(레지스트리) — 다중 attach 중첩 방지
       V1-12 setQuality(q, id?) — 레코드별 수동 잠금(인자 없으면 v1처럼 전체)
       V1-13 clearFallback → 'fallbackcleared' 이벤트·상태 복귀
       V1-14 destroy() — ticker·rAF·리스너 정리
       V1-15 init 재호출 시 최초 1회만 모드 설정(force 옵션)
       V1-16 3단계 기기 판정(high/medium/low) — cores·mem·GPU 문자열·softGL·mobile
       V1-17 requireWebGL2 옵션(webgl2 없으면 폴백 사유 'no-webgl')
       V1-18 retry(id) — 폴백 후 재시도 규격(onRetry 훅)
       V1-19 canvas 미지정 시 renderer.domElement 사용
       V1-20 품질 변경 후 3초 쿨다운(히스테리시스) · 모바일/레이싱 DPR −0.25 선행
   · v2 신규: 프로파일 4종(industrial-twin/game-action/game-racing/showroom, 기존 env/game/shop 별칭),
     GPU 리소스 트래커(resources.track/trackScene/disposeTracked/snapshot + 자동 dispose),
     retry/destroy/subscribe/debugHud, util(mergeStatic/makeInstancer/lod)
   · 외부 의존성 0 · 단일 파일 IIFE · 오프라인 실행
   ══════════════════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';
  if (global.Mini3D && global.Mini3D.__mini3d && (Number(global.Mini3D.apiLevel) || 1) >= 2) return;

  var VERSION = '2.0.0';
  var API_LEVEL = 2;
  var LEVELS = ['low', 'medium', 'high'];

  function mkBudget(name, label, dprCap, fpsTarget, particles, maxTexture, drawCalls, triangles, shadows, post) {
    return { name: name, label: label, dprCap: dprCap, fpsTarget: fpsTarget, particles: particles, maxTexture: maxTexture,
      drawCalls: drawCalls, triangles: triangles, shadows: shadows, post: post };
  }
  /* §5.4 렌더링 프로파일 4종 예산 */
  var PROFILE_BUDGETS = {
    'industrial-twin': {
      high:   mkBudget('high',   'High',   2.0, [50, 60], 500, 2048, 150, 300000, 'optional', 'optional'),
      medium: mkBudget('medium', 'Medium', 1.5, [45, 60], 250, 1024, 100, 150000, 'limited',  'minimal'),
      low:    mkBudget('low',    'Low',    1.0, [30, 45], 100, 512,  60,  50000,  'off',      'off')
    },
    'game-action': {
      high:   mkBudget('high',   'High',   2.0, [50, 60], 500, 2048, 200, 300000, 'optional', 'optional'),
      medium: mkBudget('medium', 'Medium', 1.5, [45, 60], 250, 1024, 150, 150000, 'limited',  'minimal'),
      low:    mkBudget('low',    'Low',    1.0, [30, 45], 100, 512,  100,  80000, 'off',      'off')
    },
    'game-racing': {
      high:   mkBudget('high',   'High',   2.0, [55, 60], 500, 2048, 200, 400000, 'optional', 'optional'),
      medium: mkBudget('medium', 'Medium', 1.5, [45, 60], 300, 1024, 150, 250000, 'limited',  'minimal'),
      low:    mkBudget('low',    'Low',    1.0, [30, 45], 120, 512,  110, 120000, 'off',      'off')
    },
    'showroom': {
      high:   mkBudget('high',   'High',   2.0, [50, 60], 200, 2048, 60, 200000, 'optional', 'optional'),
      medium: mkBudget('medium', 'Medium', 1.5, [45, 60], 100, 1024, 40, 120000, 'limited',  'minimal'),
      low:    mkBudget('low',    'Low',    1.0, [30, 45], 50,  512,  30,  60000, 'off',      'off')
    }
  };
  var PROFILE_META = {
    'industrial-twin': { recovery: 'once',   graceMs: 1200, onDemand: false, dprStepFirst: false },
    'game-action':     { recovery: 'manual', graceMs: 1600, onDemand: false, dprStepFirst: false },
    'game-racing':     { recovery: 'auto',   graceMs: 1600, onDemand: false, dprStepFirst: true },
    'showroom':        { recovery: 'once',   graceMs: 1200, onDemand: true,  dprStepFirst: false }
  };
  var PROFILE_ALIAS = { env: 'industrial-twin', game: 'game-action', shop: 'showroom', racing: 'game-racing' };
  function canonicalProfile(p) {
    if (p && PROFILE_BUDGETS[p]) return p;
    if (p && PROFILE_ALIAS[p]) return PROFILE_ALIAS[p];
    return 'industrial-twin';
  }

  function nowMs() { try { return performance.now(); } catch (e) { return Date.now(); } }
  function round1(v) { return Math.round((Number(v) || 0) * 10) / 10; }
  function round2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function heapMB() {
    try { if (global.performance && performance.memory) return Math.round(performance.memory.usedJSHeapSize / 1048576 * 10) / 10; } catch (e) {}
    return null;
  }
  function warnOnce(rec, key, msg) {
    rec._warned = rec._warned || {};
    if (rec._warned[key]) return;
    rec._warned[key] = true;
    try { if (global.console && console.warn) console.warn('[Mini3D] ' + msg); } catch (e) {}
  }

  /* ── WebGL 컨텍스트 집계(전역 1회 후킹 · 프로브 제외 · restored 반영 · release 지원) ── */
  var ctxEntries = [];
  var probeDepth = 0;
  function glTypeOf(type) {
    var t = String(type || '').toLowerCase();
    return (t === 'webgl' || t === 'webgl2' || t === 'experimental-webgl');
  }
  function ctxDeref(ref) { try { return ref && ref.deref ? ref.deref() : ref; } catch (e) { return null; } }
  function makeRef(o) { try { return (typeof WeakRef !== 'undefined' && o) ? new WeakRef(o) : o; } catch (e) { return o; } }
  function ctxCounts() {
    var live = 0, created = 0, lost = 0;
    for (var i = ctxEntries.length - 1; i >= 0; i--) {
      var e = ctxEntries[i];
      if (e.released) { ctxEntries.splice(i, 1); continue; }
      var cv = ctxDeref(e.canvasRef), cx = ctxDeref(e.ctxRef);
      if ((e.canvasRef && typeof WeakRef !== 'undefined' && !cv) || (e.ctxRef && typeof WeakRef !== 'undefined' && !cx)) { ctxEntries.splice(i, 1); continue; }
      created++;
      var isLost = !!e.lostEvt;
      if (!isLost && cx && cx.isContextLost) { try { isLost = !!cx.isContextLost(); } catch (err) { isLost = true; } }
      if (isLost) lost++; else live++;
    }
    return { created: created, lost: lost, live: live };
  }
  function registerContext(canvas, ctx) {
    if (!canvas || !ctx) return;
    for (var i = 0; i < ctxEntries.length; i++) { var c0 = ctxDeref(ctxEntries[i].ctxRef); if (c0 === ctx) return; }
    var entry = { canvasRef: makeRef(canvas), ctxRef: makeRef(ctx), at: nowMs(), lostEvt: false, released: false };
    ctxEntries.push(entry);
    S.contextsTotalCreated++;
    try {
      if (!canvas.__mini3dCtxHooked) {
        canvas.__mini3dCtxHooked = true;
        canvas.addEventListener('webglcontextlost', function () {
          for (var k = 0; k < ctxEntries.length; k++) { if (ctxDeref(ctxEntries[k].canvasRef) === canvas) ctxEntries[k].lostEvt = true; }
        }, false);
        canvas.addEventListener('webglcontextrestored', function () {   /* V1-05 */
          for (var k = 0; k < ctxEntries.length; k++) { if (ctxDeref(ctxEntries[k].canvasRef) === canvas) ctxEntries[k].lostEvt = false; }
        }, false);
      }
    } catch (e1) {}
  }
  function releaseContext(canvas) {
    if (!canvas) return 0;
    var n = 0;
    for (var i = ctxEntries.length - 1; i >= 0; i--) {
      if (ctxDeref(ctxEntries[i].canvasRef) === canvas) { ctxEntries[i].released = true; ctxEntries.splice(i, 1); n++; }
    }
    return n;
  }
  (function installCtxHook() {
    try {
      var proto = global.HTMLCanvasElement && global.HTMLCanvasElement.prototype;
      if (!proto || !proto.getContext) return;
      var orig = proto.getContext;
      if (orig.__mini3dCtxPatch) return;
      var wrapped = function (type) {
        var ctx = orig.apply(this, arguments);
        if (glTypeOf(type) && ctx) {
          if (probeDepth > 0) return ctx;                 /* V1-06 프로브 컨텍스트는 집계 제외 */
          try { registerContext(this, ctx); } catch (e) {}
        }
        return ctx;
      };
      wrapped.__mini3dCtxPatch = true;
      proto.getContext = wrapped;
    } catch (e0) {}
  })();

  /* ── 상태 ──────────────────────────────────────────────────────────── */
  var S = {
    ready: false,
    destroyed: false,
    profile: 'env',
    mode: 'auto',
    quality: 'high',
    fallbackPref: '2d',
    device: null,
    deviceClass: 'high',
    records: {},
    order: [],
    scenes: {},
    activeScene: null,
    fallbackActive: false,
    fallbackReason: '',
    fallbacks: 0,
    restores: 0,
    autoDowngrades: 0,
    qualityChanges: 0,
    contextLostEvents: 0,
    contextsTotalCreated: 0,
    lastFps: 0,
    lastFrameMs: 16,
    fpsMin: 0,
    lowFpsWarnAt: 0,
    heap: null,
    tickTimer: 0,
    rafH: 0,
    visAbort: null,
    listeners: {},
    subscribers: [],
    opts: { requireWebGL2: false, debug: false },
    initialized: false
  };

  function emit(name, payload) {
    var list = S.listeners[name];
    if (list && list.length) {
      for (var i = 0; i < list.length; i++) { try { list[i](payload); } catch (e) {} }
    }
    if (S.subscribers.length) {
      for (var j = 0; j < S.subscribers.length; j++) { try { S.subscribers[j]({ event: name, payload: payload }); } catch (e2) {} }
    }
  }
  function on(name, fn) { if (typeof fn !== 'function') return; (S.listeners[name] = S.listeners[name] || []).push(fn); }
  function off(name, fn) {
    var list = S.listeners[name]; if (!list) return;
    for (var i = list.length - 1; i >= 0; i--) if (list[i] === fn) list.splice(i, 1);
  }
  function subscribe(cb) {
    if (typeof cb !== 'function') return function () {};
    S.subscribers.push(cb);
    return function () { var i = S.subscribers.indexOf(cb); if (i >= 0) S.subscribers.splice(i, 1); };
  }

  /* ── 장치 성능 감지 ────────────────────────────────────────────────── */
  function classifyDevice(d) {
    if (!d) return 'high';
    if (d.softGL) return 'low';
    var cores = Number(d.cores) || 0, mem = Number(d.memGB) || 0;
    if (d.mobile) {
      if (cores >= 8 && mem >= 8) return 'high';
      if (cores >= 6 && mem >= 4) return 'medium';
      return 'low';
    }
    if (d.reducedMotion) return 'low';
    if (cores && cores <= 2) return 'low';
    if (mem && mem <= 2) return 'low';
    if (cores >= 8 && (mem === 0 || mem >= 8)) return 'high';
    if (cores >= 4 && (mem === 0 || mem >= 4)) return 'medium';
    return 'low';
  }
  function detectDevice(probe) {
    var d = { cores: 0, memGB: 0, touch: false, width: 0, mobile: false, reducedMotion: false, webgl: null, webgl2: null, softGL: false, gpu: '', ua: '', dpr: 1, lowEnd: false, tier: 'high' };
    try {
      var nav = global.navigator || {};
      d.cores = Number(nav.hardwareConcurrency) || 0;
      d.memGB = (typeof nav.deviceMemory !== 'undefined') ? Number(nav.deviceMemory) || 0 : 0;
      d.ua = String(nav.userAgent || '');
      d.touch = !!(('ontouchstart' in global) || (nav.maxTouchPoints && nav.maxTouchPoints > 0));
      d.width = Number(global.innerWidth) || 0;
      d.dpr = Number(global.devicePixelRatio) || 1;
      try { d.reducedMotion = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e0) {}
      d.mobile = d.width <= 768 || d.touch || /Mobi|Android|iPhone|iPad|iPod/i.test(d.ua);
    } catch (e) {}
    if (probe !== false) {
      probeDepth++;
      try {
        var c = global.document.createElement('canvas');
        var g2 = c.getContext('webgl2');
        var g = g2 || c.getContext('webgl') || c.getContext('experimental-webgl');
        d.webgl = !!g; d.webgl2 = !!g2;
        if (g) {
          try {
            var rx = g.getExtension('WEBGL_debug_renderer_info');
            d.gpu = rx ? String(g.getParameter(rx.UNMASKED_RENDERER_WEBGL) || '') : '';
          } catch (e1) {}
          d.softGL = /swiftshader|llvmpipe|software/i.test(d.gpu);
          try { var lx = g.getExtension('WEBGL_lose_context'); if (lx) lx.loseContext(); } catch (e2) {}
        }
      } catch (e3) { d.webgl = false; d.webgl2 = false; }
      probeDepth = Math.max(0, probeDepth - 1);
    }
    d.tier = classifyDevice(d);
    d.lowEnd = (d.tier === 'low');
    return d;
  }
  function autoQuality(dev) {
    var d = dev || S.device;
    if (!d) return 'high';
    return classifyDevice(d);
  }

  /* ── 초기화 ────────────────────────────────────────────────────────── */
  function init(opts) {
    opts = opts || {};
    if (!S.ready) {
      S.ready = true;
      S.destroyed = false;
      S.profile = opts.profile || S.profile || 'env';
      S.fallbackPref = opts.fallback || S.fallbackPref || '2d';
      S.device = detectDevice();
      S.deviceClass = autoQuality(S.device);
      S.heap = heapMB();
      bindVisibility();
      startTicker();
      if (opts.quality && (opts.quality === 'auto' || LEVELS.indexOf(opts.quality) >= 0)) S.mode = opts.quality;
      S.initialized = true;
    } else {
      /* V1-15: 재호출 시 최초 1회만 모드/프로파일 설정(force 옵션 예외) */
      if (opts.force) {
        if (opts.profile) S.profile = opts.profile;
        if (opts.quality && (opts.quality === 'auto' || LEVELS.indexOf(opts.quality) >= 0)) S.mode = opts.quality;
      }
      if (S.mode === 'auto') { S.deviceClass = autoQuality(S.device); S.quality = deviceTier(); }
    }
    if (opts.device && typeof opts.device === 'object') {
      S.device = opts.device;
      S.deviceClass = autoQuality(S.device);
    }
    if (opts.requireWebGL2) S.opts.requireWebGL2 = true;
    if (opts.debug) S.opts.debug = true;
    S.quality = (S.mode === 'auto') ? deviceTier() : S.mode;
    emit('init', { quality: S.quality, device: S.device, profile: S.profile });
    return api;
  }
  function deviceTier() { return S.device ? classifyDevice(S.device) : 'high'; }

  function bindVisibility() {
    try {
      if (S.visAbort) { try { S.visAbort.abort(); } catch (e0) {} }
      var ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      S.visAbort = ac;
      var sig = ac ? { signal: ac.signal } : undefined;
      var doc = global.document;
      if (doc && doc.addEventListener) {
        doc.addEventListener('visibilitychange', function () {
          var t = nowMs();
          var ids = Object.keys(S.records);
          for (var i = 0; i < ids.length; i++) {
            var r = S.records[ids[i]];
            r.tickAt = t; r.frameTimes = []; r._burstStart = t; r._lastFrameT = null; r._lastRenderAt = null;
          }
        }, sig);
      }
    } catch (e) {}
  }

  function startTicker() {
    if (S.tickTimer) return;
    S.tickTimer = global.setInterval(tick, 1000);
    try { if (S.tickTimer && S.tickTimer.unref) S.tickTimer.unref(); } catch (e) {}
  }

  /* ── 연속형(rAF) 모니터 — on-demand 레코드만 있으면 돌지 않는다 ───── */
  function hasContinuous() {
    var ids = S.order;
    for (var i = 0; i < ids.length; i++) {
      var r = S.records[ids[i]];
      if (r && r.active && !r.onDemand && r.state === 'active') return true;
    }
    return false;
  }
  function startMonitor() {
    if (S.rafH || S.destroyed) return;
    if (!global.requestAnimationFrame || !hasContinuous()) return;
    S.rafH = global.requestAnimationFrame(rafStep);
  }
  function stopMonitor() {
    if (S.rafH && global.cancelAnimationFrame) { try { global.cancelAnimationFrame(S.rafH); } catch (e) {} }
    S.rafH = 0;
  }
  function rafStep(ts) {
    S.rafH = 0;
    if (S.destroyed || !hasContinuous()) return;
    var t = (typeof ts === 'number') ? ts : nowMs();
    var hidden = false; try { hidden = !!(global.document && global.document.hidden); } catch (e) {}
    if (!hidden) {
      var ids = S.order;
      for (var i = 0; i < ids.length; i++) {
        var r = S.records[ids[i]];
        if (r && r.active && !r.onDemand && r.state === 'active') pushFrame(r, t);
      }
    }
    S.rafH = global.requestAnimationFrame(rafStep);
  }
  function pushSample(rec, dt) {
    rec.samples.push(dt);
    if (rec.samples.length > 90) rec.samples.shift();
  }
  function pushFrame(rec, t) {
    rec.frameTimes.push(t);
    if (rec.frameTimes.length > 240) rec.frameTimes.shift();
    if (rec._lastFrameT != null) {
      var dt = t - rec._lastFrameT;
      if (dt > 0 && dt < 2000) { rec.frameMs = rec.frameMs * 0.9 + dt * 0.1; pushSample(rec, dt); }
    }
    rec._lastFrameT = t;
    rec.frames++;
  }

  /* ── FPS 감시·자동 품질(레코드별) ───────────────────────────────────── */
  function computeStats(rec) {
    var s = rec.samples;
    if (!s || !s.length) { rec.p50 = 0; rec.p95 = 0; rec.over33 = 0; return; }
    var a = s.slice().sort(function (x, y) { return x - y; });
    var n = a.length;
    rec.p50 = a[Math.min(n - 1, Math.floor(n * 0.5))];
    rec.p95 = a[Math.min(n - 1, Math.floor(n * 0.95))];
    var c = 0; for (var i = 0; i < n; i++) if (a[i] > 33.4) c++;
    rec.over33 = Math.round(1000 * c / n) / 10;
  }
  function tick() {
    S.heap = heapMB();
    var t = nowMs();
    var hidden = false; try { hidden = !!(global.document && global.document.hidden); } catch (e) {}
    var ids = S.order;
    for (var i = 0; i < ids.length; i++) {
      var rec = S.records[ids[i]];
      if (!rec || !rec.active) continue;
      var ft = rec.frameTimes;
      var cut = t - 1000;
      while (ft.length && ft[0] < cut) ft.shift();
      var windowMs = Math.min(1000, Math.max(1, t - (rec._burstStart != null ? rec._burstStart : rec.attachedAt)));
      var fps = 0;
      if (ft.length > 0 && windowMs > 100) {
        if (rec.onDemand && ft.length < 3 && (t - ft[ft.length - 1]) > 250) fps = 0;   /* 단발 렌더는 유휴로 간주 */
        else fps = ft.length * 1000 / windowMs;
      }
      rec._tickFrames = rec.frames - (rec._framesAtLastTick || 0);
      rec._framesAtLastTick = rec.frames;
      if (!rec.onDemand) rec.passesPerFrame = rec._tickFrames > 0 ? round2((rec._tickRenders || 0) / rec._tickFrames) : 1;
      rec._tickRenders = 0;
      rec.fps = round1(fps);
      if (fps > 0) {
        if (!rec.fpsMin || fps < rec.fpsMin) rec.fpsMin = fps;
        S.lastFps = rec.fps; S.lastFrameMs = rec.frameMs;
        if (!S.fpsMin || fps < S.fpsMin) S.fpsMin = fps;
      }
      computeStats(rec);
      if (rec === lastRecord()) { S.quality = rec.quality; }
      if (hidden || rec.state !== 'active') continue;
      if (!(fps > 0)) { rec.idleTicks++; continue; }
      rec.idleTicks = 0;
      evaluateFps(rec, fps, t);
    }
    if (hudRec) updateHud();
  }

  function evaluateFps(rec, fps, t) {
    if (rec.mode !== 'auto') return;
    if (t - rec.attachedAt < 1800) return;       /* 워밍업 제외 */
    if (t < (rec.cooldownUntil || 0)) return;    /* V1-20 쿨다운(히스테리시스) */
    if (fps < 30) {
      rec.veryLowStreak++; rec.lowStreak++;
      if (rec.veryLowStreak >= 2 && rec.quality !== 'low') {
        changeQuality(rec, 'low', 'auto-fps<30', t);
      } else if (rec.quality === 'low') {
        if (rec.veryLowStreak === 5 || (rec.veryLowStreak > 5 && rec.veryLowStreak % 10 === 0)) {
          rec.lowFpsWarnAt = t; S.lowFpsWarnAt = t;
          emit('lowfps', { id: rec.id, fps: round1(fps), quality: 'low' });
        }
      }
    } else if (fps < 45) {
      rec.veryLowStreak = 0; rec.lowStreak++;
      if (rec.lowStreak >= 3) {
        if (canStepDpr(rec)) { stepDpr(rec, t); }
        else if (rec.quality !== 'low') {
          var idx = LEVELS.indexOf(rec.quality);
          var next = LEVELS[Math.max(0, idx - 1)] || 'low';
          changeQuality(rec, next, 'auto-fps<45', t);
        } else {
          rec.lowStreak = 0;
        }
      }
    } else {
      rec.lowStreak = 0; rec.veryLowStreak = 0;
    }
  }
  function effectiveDpr(rec) {
    var b = getBudget(rec.profile, rec.quality);
    var devDpr = Number(global.devicePixelRatio) || 1;
    var cur = Math.min(devDpr, b.dprCap);
    if (rec.dprLimit != null) cur = Math.min(cur, rec.dprLimit);
    return cur;
  }
  function canStepDpr(rec) {
    var meta = PROFILE_META[rec.profile] || PROFILE_META['industrial-twin'];
    var dev = S.device || {};
    if (!(meta.dprStepFirst || dev.mobile)) return false;
    return effectiveDpr(rec) > 1.0 + 1e-6;
  }
  function stepDpr(rec, t) {
    var cur = effectiveDpr(rec);
    var nd = Math.max(1.0, Math.round((cur - 0.25) * 100) / 100);
    if (nd >= cur) return false;
    rec.dprLimit = nd;
    rec.dprSteps = (rec.dprSteps || 0) + 1;
    rec.qualityChanges++; S.qualityChanges++;
    applyRecordQuality(rec, rec.quality, 'auto-dpr', true);
    rec.cooldownUntil = t + 3000;
    rec.lowStreak = 0;
    emit('quality', { id: rec.id, quality: rec.quality, mode: rec.mode, reason: 'auto-dpr', dprCap: effectiveBudget(rec, rec.quality).dprCap });
    return true;
  }
  function changeQuality(rec, q, reason, t) {
    if (!rec || rec.quality === q) return;
    rec.qualityChanges++; S.qualityChanges++;
    if (String(reason || '').indexOf('auto') === 0) { rec.autoDowngrades++; S.autoDowngrades++; }
    rec.dprLimit = null;
    rec.quality = q;
    rec.lowStreak = 0; rec.veryLowStreak = 0;
    rec.cooldownUntil = t + 3000;
    applyRecordQuality(rec, q, reason, rec.mode === 'auto');
    if (rec === lastRecord()) { S.quality = q; }
    emit('quality', { id: rec.id, quality: q, mode: rec.mode, reason: reason || '' });
  }

  function getBudget(profile, q) {
    var tbl = PROFILE_BUDGETS[profile] || PROFILE_BUDGETS['industrial-twin'];
    return tbl[q] || tbl.high;
  }
  function effectiveBudget(rec, q) {
    var b = getBudget(rec.profile, q);
    var cap = b.dprCap;
    if (rec.dprLimit != null) cap = Math.min(cap, rec.dprLimit);
    if (cap === b.dprCap) return b;
    var o = {}; for (var k in b) o[k] = b[k];
    o.dprCap = cap; o.baseDprCap = b.dprCap;
    return o;
  }
  function applyRecordQuality(rec, q, reason, keepMode) {
    if (!rec || !rec.active) return;
    var budget = effectiveBudget(rec, q);
    rec.quality = q;
    rec.cfg.quality = q;
    rec._budget = budget;
    if (typeof rec.cfg.applyQuality === 'function') {
      try { rec.cfg.applyQuality(q, budget, reason || 'apply', rec); }
      catch (e) { try { console.warn('[Mini3D] applyQuality', e); } catch (e2) {} }
    } else if (rec.renderer && typeof rec.renderer.setPixelRatio === 'function') {
      try {
        rec.renderer.setPixelRatio(Math.min(Number(global.devicePixelRatio) || 1, budget.dprCap));
        if (typeof rec.cfg.resize === 'function') rec.cfg.resize(q, budget, rec);
      } catch (e3) {}
    }
    if (rec === lastRecord()) S.quality = rec.quality;
  }
  function applyGlobalQuality(q, reason) {
    if (!PROFILE_BUDGETS[canonicalProfile(S.profile)][q]) return;
    S.quality = q;
    var ids = S.order.slice();
    for (var i = 0; i < ids.length; i++) {
      var rec = S.records[ids[i]];
      if (!rec) continue;
      rec.dprLimit = null; rec.lowStreak = 0; rec.veryLowStreak = 0;
      applyRecordQuality(rec, q, reason || 'apply', S.mode === 'auto');
    }
  }

  /* ── renderer.render 후킹 레지스트리(V1-11: renderer당 1후크) ───────── */
  var rendererHooks = (typeof WeakMap !== 'undefined') ? new WeakMap() : null;
  function hookRenderer(rec) {
    var r = rec.renderer;
    if (!r || typeof r.render !== 'function') return;
    var hook = rendererHooks ? rendererHooks.get(r) : r.__mini3dHook;
    if (!hook) {
      hook = { orig: r.render, records: [], render: null };
      hook.render = function () {
        var out = hook.orig.apply(this, arguments);
        for (var i = 0; i < hook.records.length; i++) {
          var rc = hook.records[i];
          if (rc && rc.active) { try { onRender(rc); } catch (e) {} }
        }
        return out;
      };
      if (rendererHooks) rendererHooks.set(r, hook); else { try { r.__mini3dHook = hook; } catch (e0) {} }
      try { r.render = hook.render; } catch (e1) {}
    }
    hook.records.push(rec);
    rec._hook = hook;
  }
  function unhookRenderer(rec) {
    var hook = rec._hook;
    if (!hook) return;
    var i = hook.records.indexOf(rec);
    if (i >= 0) hook.records.splice(i, 1);
    if (!hook.records.length) {
      try { if (rec.renderer) rec.renderer.render = hook.orig; } catch (e) {}
      if (rendererHooks) { try { rendererHooks.delete(rec.renderer); } catch (e2) {} }
      try { if (rec.renderer) delete rec.renderer.__mini3dHook; } catch (e3) {}
    }
    rec._hook = null;
  }

  function onRender(rec) {
    var t = nowMs();
    var gap = (rec._lastRenderAt != null) ? (t - rec._lastRenderAt) : Infinity;
    if (rec.onDemand) {
      if (gap >= 4) {
        /* 새 프레임 */
        if (rec._lastRenderAt != null && gap < 1500) {
          rec.frameMs = rec.frameMs * 0.9 + gap * 0.1;
          pushSample(rec, gap);
        }
        if (gap > 800 || rec._burstStart == null) rec._burstStart = t;
        rec.frameTimes.push(t);
        if (rec.frameTimes.length > 240) rec.frameTimes.shift();
        rec.frames++;
        rec.passes = 1;
      } else {
        rec.passes = (rec.passes || 1) + 1;
        rec.passesPerFrame = rec.passes;
      }
    } else {
      if (gap >= 4) rec.passes = 1; else rec.passes = (rec.passes || 1) + 1;
      rec._tickRenders = (rec._tickRenders || 0) + 1;
    }
    rec._lastRenderAt = t;
    try {
      if (rec.renderer && rec.renderer.info) {
        rec.drawCalls = rec.renderer.info.render.calls || 0;
        rec.triangles = rec.renderer.info.render.triangles || 0;
        rec.textures = rec.renderer.info.memory.textures || 0;
        rec.geometries = rec.renderer.info.memory.geometries || 0;
      }
    } catch (e) {}
  }

  /* ── 레코드 ────────────────────────────────────────────────────────── */
  function makeRecord(cfg) {
    var profKey = cfg.profile || S.profile;
    var prof = canonicalProfile(profKey);
    var meta = PROFILE_META[prof];
    var t = nowMs();
    return {
      id: cfg.id || 'default',
      cfg: cfg,
      canvas: cfg.canvas || (cfg.renderer && cfg.renderer.domElement) || null,
      renderer: cfg.renderer || null,
      scene: cfg.scene || null,
      camera: cfg.camera || null,
      profileKey: profKey,
      profile: prof,
      recovery: (cfg.recovery === 'auto' || cfg.recovery === 'once' || cfg.recovery === 'manual') ? cfg.recovery : meta.recovery,
      graceMs: Number(cfg.graceMs) > 0 ? Number(cfg.graceMs) : meta.graceMs,
      onDemand: (cfg.onDemand != null) ? !!cfg.onDemand : !!meta.onDemand,
      attachedAt: t, tickAt: t,
      active: true,
      state: 'active',
      lost: false,
      frames: 0, _framesAtLastTick: 0, _tickRenders: 0, _tickFrames: 0,
      frameTimes: [], _burstStart: t, _lastFrameT: null, _lastRenderAt: null,
      samples: [], p50: 0, p95: 0, over33: 0,
      passes: 1, passesPerFrame: 1,
      frameMs: 16, fps: 0, fpsMin: 0,
      lowStreak: 0, veryLowStreak: 0, idleTicks: 0,
      mode: S.mode, quality: S.quality,
      dprLimit: null, dprSteps: 0, cooldownUntil: 0,
      qualityChanges: 0, autoDowngrades: 0,
      fallbackReason: '', fallbackCount: 0, lowFpsWarnAt: 0,
      drawCalls: 0, triangles: 0, textures: 0, geometries: 0,
      restoreTimer: 0, ac: (typeof AbortController !== 'undefined') ? new AbortController() : null,
      _hook: null, _onLost: null, _onRestored: null,
      resources: { list: [], seen: [], disposed: 0, leaked: 0, warnings: 0, refs: 0 },
      _warned: {}
    };
  }
  function getRecord(id) {
    if (id != null && id !== '') {
      var r = Object.prototype.hasOwnProperty.call(S.records, id) ? S.records[id] : null;
      if (!r) { try { if (S.opts.debug && console.warn) console.warn('[Mini3D] unknown record id:', id); } catch (e) {} }
      return r;                                                   /* V1-02: 없는 id → null */
    }
    return lastRecord();
  }
  function lastRecord() {
    var ids = S.order;
    for (var i = ids.length - 1; i >= 0; i--) { if (S.records[ids[i]]) return S.records[ids[i]]; }
    return null;
  }
  function setState(rec, st) {
    if (!rec || rec.state === st) return;
    var prev = rec.state;
    rec.state = st;
    var p = { id: rec.id, from: prev, to: st };
    emit('statechange', p);
    emit('statedchange', p);
    if (typeof rec.cfg.onStateChange === 'function') { try { rec.cfg.onStateChange(st, prev, rec); } catch (e) {} }
  }

  function attach(cfg) {
    if (!S.ready) init({});
    cfg = cfg || {};
    var id = cfg.id || 'default';
    if (S.records[id]) dispose(id);
    var rec = makeRecord(cfg);
    rec.cfg.id = id;

    hookRenderer(rec);

    if (rec.canvas && rec.canvas.addEventListener) {
      rec._onLost = function (ev) {
        try { if (ev && ev.preventDefault) ev.preventDefault(); } catch (e) {}
        if (!rec.active) return;
        if (rec.state !== 'active') return;                       /* lost/restoring/fallback 중복 무시 */
        rec.lost = true;
        S.contextLostEvents++;
        setState(rec, 'lost');
        emit('contextlost', { id: rec.id });
        try { if (typeof rec.cfg.onContextLost === 'function') rec.cfg.onContextLost(rec); } catch (e1) {}
        try { clearTimeout(rec.restoreTimer); } catch (e2) {}
        rec.restoreTimer = global.setTimeout(function () {
          if (rec.active && rec.state === 'lost') triggerFallback(rec, 'context-lost-timeout');
        }, rec.graceMs);
      };
      rec._onRestored = function () {
        if (!rec.active) return;
        if (rec.state === 'fallback') return;                     /* V1-08: 폴백 후 늦은 restored 무시 */
        if (rec.state !== 'lost') return;
        try { clearTimeout(rec.restoreTimer); } catch (e) {}
        S.restores++;
        setState(rec, 'restoring');
        emit('contextrestored', { id: rec.id });
        var ok = doRestore(rec);
        if (ok) {
          rec.lost = false;
          setState(rec, 'active');
          if (rec.fallbackReason) { rec.fallbackReason = ''; }
          S.fallbackActive = false; S.fallbackReason = '';
          rec._burstStart = nowMs(); rec.frameTimes = []; rec._lastFrameT = null; rec._lastRenderAt = null;
          rec.cooldownUntil = nowMs() + 1500;
          emit('restored', { id: rec.id });
        } else {
          triggerFallback(rec, 'restore-failed');
        }
      };
      try { rec.canvas.addEventListener('webglcontextlost', rec._onLost, false); } catch (e3) {}
      try { rec.canvas.addEventListener('webglcontextrestored', rec._onRestored, false); } catch (e4) {}
    }

    S.records[id] = rec;
    if (S.order.indexOf(id) < 0) S.order.push(id);

    rec.mode = S.mode;
    rec.quality = (S.mode === 'auto') ? deviceTier() : S.mode;
    if (!PROFILE_BUDGETS[rec.profile][rec.quality]) rec.quality = 'high';
    applyRecordQuality(rec, rec.quality, 'attach', true);
    if (S.opts.requireWebGL2 && S.device && S.device.webgl2 === false) triggerFallback(rec, 'no-webgl');
    startMonitor();
    emit('attach', { id: id });
    return {
      id: id,
      record: rec,
      dispose: function () { return dispose(id); },
      restore: function () { return restore(id); },
      isLost: function () { return rec.state === 'lost' || rec.state === 'restoring' || !!rec.lost; },
      state: function () { return rec.state; }
    };
  }

  /* ── 컨텍스트 복구(V1-07: canRestore/onContextRestored/restore 별칭) ── */
  function doRestore(rec) {
    try { if (rec.renderer && typeof rec.renderer.resetState === 'function') rec.renderer.resetState(); } catch (e0) {}
    var rb = rec.cfg.rebuild;
    if (rb) {
      var list = (typeof rb === 'function') ? [rb] : (rb.length ? rb : []);
      for (var i = 0; i < list.length; i++) {
        try { if (typeof list[i] === 'function' && list[i](rec) === false) return false; } catch (e1) { return false; }
      }
    }
    var c = rec.cfg;
    var hasCan = (typeof c.canRestore === 'function');
    var hasOn = (typeof c.onContextRestored === 'function');
    var hasRs = (typeof c.restore === 'function');
    if (!hasCan && !hasOn && !hasRs) return rec.recovery !== 'manual';
    if (hasCan) { try { return !!c.canRestore(rec); } catch (e2) { return false; } }
    var ok = true;
    if (hasOn) { try { ok = c.onContextRestored(rec) !== false; } catch (e3) { ok = false; } }
    if (ok && hasRs && c.restore !== c.onContextRestored) { try { ok = c.restore(rec) !== false; } catch (e4) { ok = false; } }
    return ok;
  }

  function dispose(id) {
    var rec = getRecord(id);
    if (!rec) return false;
    rec.active = false;
    setState(rec, 'disposed');
    try { clearTimeout(rec.restoreTimer); } catch (e) {}
    try { if (rec.ac) rec.ac.abort(); } catch (e1) {}
    try { if (rec.canvas && rec._onLost) rec.canvas.removeEventListener('webglcontextlost', rec._onLost, false); } catch (e2) {}
    try { if (rec.canvas && rec._onRestored) rec.canvas.removeEventListener('webglcontextrestored', rec._onRestored, false); } catch (e3) {}
    unhookRenderer(rec);
    if (typeof rec.cfg.disposeResources === 'function') { try { rec.cfg.disposeResources(rec); } catch (e5) {} }
    /* 자동 dispose: 앱 정리 후 트래커에 남은 GPU 리소스 정리(§5.5) */
    var before = rendererMemory(rec);
    var res = disposeRecResources(rec);
    var after = rendererMemory(rec);
    if (before && after && (after.geometries > before.geometries || after.textures > before.textures)) {
      rec.resources.warnings++;
      emit('resourcewarn', { id: rec.id, tracked: res.tracked, disposed: res.disposed, leaked: res.leaked, before: before, after: after });
    }
    /* V1-04: 컨텍스트 집계 항목 해제 */
    try { releaseContext(rec.canvas); } catch (e6) {}
    delete S.records[rec.id];
    var ix = S.order.indexOf(rec.id);
    if (ix >= 0) S.order.splice(ix, 1);
    if (!hasContinuous()) stopMonitor();
    if (lastRecord() == null) { S.fallbackActive = false; S.fallbackReason = ''; }
    emit('dispose', { id: rec.id });
    return true;
  }

  function restore(id) {
    var rec = getRecord(id);
    if (!rec) return false;
    if (rec.state === 'lost') { if (rec._onRestored) rec._onRestored(); return true; }
    if (rec.state === 'fallback') return false;     /* 폴백 상태는 retry(id) 로만 */
    var ok = doRestore(rec);
    if (!ok) triggerFallback(rec, 'restore-failed');
    return ok;
  }

  function triggerFallback(rec, reason) {
    if (!rec || !rec.active) return;
    if (rec.state === 'fallback') return;           /* V1-08: 손실 사이클당 1회 */
    rec.fallbackReason = String(reason || 'fallback');
    rec.fallbackCount++;
    rec.lowStreak = 0; rec.veryLowStreak = 0;
    setState(rec, 'fallback');
    S.fallbacks++;
    S.fallbackActive = true;
    S.fallbackReason = rec.fallbackReason;
    emit('fallback', { id: rec.id, reason: rec.fallbackReason });
    try { if (typeof rec.cfg.fallback === 'function') rec.cfg.fallback(rec.fallbackReason, rec); } catch (e) {}
    /* §5.7: 폴백 시 추적 리소스 자동 정리 */
    try { if (rec.resources.list.length) disposeRecResources(rec); } catch (e2) {}
  }
  function forceFallback(reason, id) {
    var rec = getRecord(id);
    if (!rec) return false;
    triggerFallback(rec, reason || 'manual');
    return rec.state === 'fallback';
  }
  function clearFallback(id) {
    S.fallbackActive = false; S.fallbackReason = '';
    var targets = id != null ? [getRecord(id)] : S.order.map(function (k) { return S.records[k]; });
    for (var i = 0; i < targets.length; i++) {
      var rec = targets[i];
      if (rec && rec.state === 'fallback') { rec.lost = false; rec.fallbackReason = ''; setState(rec, 'active'); }
    }
    emit('fallbackcleared', { id: id != null ? id : null });
  }
  function retry(id) {
    var rec = getRecord(id);
    if (!rec) return false;
    if (rec.state !== 'fallback' && rec.state !== 'lost') return false;
    var ok = true;
    if (typeof rec.cfg.onRetry === 'function') { try { ok = rec.cfg.onRetry(rec) !== false; } catch (e) { ok = false; } }
    if (!ok) return false;
    if (rec.state === 'fallback') { rec.lost = false; rec.fallbackReason = ''; setState(rec, 'active'); }
    S.fallbackActive = false; S.fallbackReason = '';
    rec._burstStart = nowMs(); rec.frameTimes = []; rec._lastFrameT = null; rec._lastRenderAt = null;
    rec.cooldownUntil = nowMs() + 1500;
    startMonitor();
    emit('retry', { id: rec.id });
    return true;
  }

  /* ── 품질 공개 API ─────────────────────────────────────────────────── */
  function setQuality(q, id) {
    if (id != null) {                                             /* V1-12: 레코드별 */
      var rec = getRecord(id);
      if (!rec) return null;
      if (q !== 'auto' && !PROFILE_BUDGETS[rec.profile][q]) return rec.quality;
      rec.mode = q;
      rec.dprLimit = null; rec.lowStreak = 0; rec.veryLowStreak = 0;
      var lvl = (q === 'auto') ? deviceTier() : q;
      rec.qualityChanges++;
      applyRecordQuality(rec, lvl, 'manual:' + q, true);
      rec.cooldownUntil = nowMs() + 3000;
      emit('quality', { id: rec.id, quality: lvl, mode: q, reason: 'manual:' + q });
      return rec.quality;
    }
    if (q === 'auto') {
      S.mode = 'auto';
      var aq = deviceTier();
      S.quality = aq;
      var ids = S.order.slice();
      for (var i = 0; i < ids.length; i++) {
        var r = S.records[ids[i]]; if (!r) continue;
        r.mode = 'auto'; r.dprLimit = null; r.lowStreak = 0; r.veryLowStreak = 0;
        applyRecordQuality(r, aq, 'manual-auto', true);
        r.cooldownUntil = nowMs() + 3000;
      }
      emit('quality', { quality: aq, mode: 'auto', reason: 'manual-auto' });
      return S.quality;
    }
    if (!PROFILE_BUDGETS[canonicalProfile(S.profile)][q]) return S.quality;
    S.mode = q;
    S.quality = q;
    var ids2 = S.order.slice();
    for (var j = 0; j < ids2.length; j++) {
      var r2 = S.records[ids2[j]]; if (!r2) continue;
      r2.mode = q; r2.dprLimit = null; r2.cooldownUntil = nowMs() + 3000;
      applyRecordQuality(r2, q, 'manual:' + q, false);
    }
    emit('quality', { quality: q, mode: q, reason: 'manual:' + q });
    return S.quality;
  }
  function getQuality(id) { if (id != null) { var r = getRecord(id); return r ? r.quality : null; } return S.quality; }
  function cycleQuality() {
    var cur = S.mode;
    var seq = (cur === 'auto') ? ['high', 'medium', 'low', 'auto'] : (cur === 'high' ? ['medium', 'low', 'auto'] : (cur === 'medium' ? ['low', 'auto'] : ['auto']));
    return setQuality(seq[0]);
  }

  /* ── 씬 등록·전환 ───────────────────────────────────────────────────── */
  function registerScene(id, cfg) { S.scenes[id] = cfg || {}; return S.scenes[id]; }
  function activateScene(id) {
    if (!S.scenes[id]) return false;
    if (S.activeScene === id) return true;
    var prev = S.scenes[S.activeScene];
    if (prev && typeof prev.suspend === 'function') { try { prev.suspend(); } catch (e) {} }
    S.activeScene = id;
    var next = S.scenes[id];
    var isFallback = !!(next.fallback || next.type === '2d');
    if (isFallback) { S.fallbackActive = true; } else { S.fallbackActive = false; S.fallbackReason = ''; }
    if (typeof next.activate === 'function') { try { next.activate(); } catch (e2) {} }
    emit('scene', { id: id, fallback: isFallback });
    return true;
  }

  /* ── 컨텍스트 손실 시뮬레이션(QA) ───────────────────────────────────── */
  function simulateContextLoss(id) {
    var rec = getRecord(id);
    if (!rec || !rec.renderer) return false;
    try {
      var gl = rec.renderer.getContext();
      var ext = gl && gl.getExtension('WEBGL_lose_context');
      if (!ext) return false;
      ext.loseContext();
      return true;
    } catch (e) { return false; }
  }

  /* ── GPU 리소스 트래커(§5.5) ────────────────────────────────────────── */
  function kindOf(obj) {
    if (!obj) return null;
    if (obj.isBufferGeometry) return 'geometry';
    if (obj.isMaterial) return 'material';
    if (obj.isTexture) return 'texture';
    if (obj.isWebGLRenderTarget || obj.isRenderTarget) return 'renderTarget';
    if (typeof obj.dispose === 'function' && (obj.isObject3D || obj.isScene)) return 'object';
    return null;
  }
  function trackOne(rec, obj, kind) {
    if (!rec || !obj) return 0;
    var r = rec.resources;
    for (var i = 0; i < r.list.length; i++) { if (r.list[i].obj === obj) { r.list[i].refs++; r.refs++; return 0; } }
    r.list.push({ obj: obj, kind: kind || kindOf(obj) || 'other', refs: 1 });
    r.refs++;
    return 1;
  }
  function trackObj(obj, idOrRec, kind) {
    var rec = (idOrRec && typeof idOrRec === 'object') ? idOrRec : getRecord(idOrRec);
    if (!rec) return 0;
    if (Array.isArray(obj)) { var n = 0; for (var i = 0; i < obj.length; i++) n += trackObj(obj[i], rec, kind); return n; }
    if (obj && obj.isObject3D) return trackScene(obj, { id: rec.id });
    return trackOne(rec, obj, kind);
  }
  function trackScene(scene, opts) {
    opts = opts || {};
    var rec = opts.id != null ? getRecord(opts.id) : lastRecord();
    if (!rec || !scene) return 0;
    var skip = opts.skip || [];
    var n = 0;
    function skipMat(m) { for (var s = 0; s < skip.length; s++) if (m === skip[s]) return true; return false; }
    function visit(o) {
      if (!o) return;
      if (o.userData && (o.userData.__skip || o.userData.__fxGeo)) return;
      if (o.geometry && !skipMat(o.geometry) && !(o.userData && o.userData.__skipGeo)) n += trackOne(rec, o.geometry, 'geometry');
      if (o.material) {
        var ms = Array.isArray(o.material) ? o.material : [o.material];
        for (var i = 0; i < ms.length; i++) {
          var m = ms[i]; if (!m || skipMat(m)) continue;
          n += trackOne(rec, m, 'material');
          for (var k in m) {
            try { var v = m[k]; if (v && v.isTexture && !skipMat(v)) n += trackOne(rec, v, 'texture'); } catch (e) {}
          }
        }
      }
      if (o.children) for (var c = 0; c < o.children.length; c++) visit(o.children[c]);
    }
    visit(scene);
    if (!rec.resources.scene) rec.resources.scene = scene;
    return n;
  }
  function disposeRecResources(rec) {
    var out = { tracked: 0, disposed: 0, leaked: 0 };
    if (!rec || !rec.resources) return out;
    var r = rec.resources;
    out.tracked = r.list.length;
    for (var i = 0; i < r.list.length; i++) {
      var e = r.list[i];
      if (e.done) continue;
      try { if (e.obj && typeof e.obj.dispose === 'function') { e.obj.dispose(); e.done = true; r.disposed++; out.disposed++; } else { e.done = true; out.disposed++; } }
      catch (err) { r.warnings++; }
    }
    var remain = [];
    for (var j = 0; j < r.list.length; j++) if (!r.list[j].done) remain.push(r.list[j]);
    out.leaked = remain.length;
    r.list = remain;                                   /* 실패 항목은 남겨 재시도·누수 보고 */
    if (!remain.length) r.scene = null;
    if (out.leaked > 0) {
      r.leaked = (r.leaked || 0) + out.leaked;
      r.warnings++;
      emit('resourcewarn', { id: rec.id, tracked: out.tracked, disposed: out.disposed, leaked: out.leaked });
    }
    return out;
  }
  function countUntracked(rec) {
    if (!rec || !rec.scene) return 0;
    var r = rec.resources, n = 0;
    try {
      rec.scene.traverse(function (o) {
        if (!o || !o.isMesh || !o.geometry) return;
        var found = false;
        for (var i = 0; i < r.list.length; i++) if (r.list[i].obj === o.geometry) { found = true; break; }
        if (!found) n++;
      });
    } catch (e) {}
    return n;
  }
  function rendererMemory(rec) {
    try {
      if (rec && rec.renderer && rec.renderer.info && rec.renderer.info.memory) {
        return { geometries: rec.renderer.info.memory.geometries || 0, textures: rec.renderer.info.memory.textures || 0,
          programs: rec.renderer.info.programs ? rec.renderer.info.programs.length : 0 };
      }
    } catch (e) {}
    return null;
  }
  function resourcesSnapshot(rec) {
    if (!rec) return { tracked: 0, disposed: 0, leaked: 0, untracked: 0, warnings: 0, refs: 0 };
    var r = rec.resources;
    return { tracked: r.list.length, disposed: r.disposed, leaked: r.leaked || 0, untracked: countUntracked(rec), warnings: r.warnings, refs: r.refs };
  }
  var resourcesApi = {
    track: function (obj, meta) { var id = (meta && meta.id) || (meta && typeof meta === 'string' ? meta : null); return trackObj(obj, id, meta && meta.kind); },
    trackScene: trackScene,
    disposeTracked: function (id) { var rec = getRecord(id); return rec ? disposeRecResources(rec) : { tracked: 0, disposed: 0, leaked: 0 }; },
    snapshot: function (id) { return resourcesSnapshot(getRecord(id)); }
  };

  /* ── util (§5.2 선택 도우미) ────────────────────────────────────────── */
  function getTHREE(opt) { return opt || global.THREE || null; }
  var utilApi = {
    lod: function (levels, opt) {
      var T = getTHREE(opt); if (!T || !T.LOD) return null;
      var lod = new T.LOD();
      var list = levels || [];
      for (var i = 0; i < list.length; i++) { if (list[i] && list[i].obj) lod.addLevel(list[i].obj, Number(list[i].distance) || 0); }
      return lod;
    },
    makeInstancer: function (geometry, material, max, opt) {
      var T = getTHREE(opt); if (!T || !T.InstancedMesh) return null;
      var im = new T.InstancedMesh(geometry, material, Math.max(1, Number(max) || 1));
      im.instanceMatrix.setUsage(T.DynamicDrawUsage || im.instanceMatrix.usage);
      im.count = 0;
      return im;
    },
    /* 같은 재질의 정적 Mesh 들을 하나의 BufferGeometry 로 병합(위치·법선·UV, 비인덱스) */
    mergeStatic: function (root, opts) {
      opts = opts || {};
      var T = getTHREE(opts.THREE); if (!T || !root) return root || null;
      var skipTag = opts.skip || '__skip';
      var buckets = [], posMap = [];
      root.updateMatrixWorld(true);
      var meshes = [];
      root.traverse(function (o) { if (o && o.isMesh && !o.isInstancedMesh && o.visible !== false && !(o.userData && o.userData[skipTag])) meshes.push(o); });
      for (var i = 0; i < meshes.length; i++) {
        var m = meshes[i], mat = m.material;
        if (!mat || Array.isArray(mat) || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position) continue;
        var bi = posMap.indexOf(mat);
        if (bi < 0) { bi = buckets.length; posMap.push(mat); buckets.push({ material: mat, items: [] }); }
        buckets[bi].items.push(m);
      }
      var merged = 0;
      for (var b = 0; b < buckets.length; b++) {
        var items = buckets[b].items;
        if (items.length < 2) continue;
        var pos = [], nor = [], uv = [];
        var hasUv = false;
        for (var k = 0; k < items.length; k++) {
          var mesh = items[k];
          var g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
          g.applyMatrix4(mesh.matrixWorld);
          var pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv;
          for (var p = 0; p < pa.count; p++) {
            pos.push(pa.getX(p), pa.getY(p), pa.getZ(p));
            if (na) nor.push(na.getX(p), na.getY(p), na.getZ(p)); else nor.push(0, 1, 0);
            if (ua) { uv.push(ua.getX(p), ua.getY(p)); hasUv = true; } else uv.push(0, 0);
          }
          try { if (g !== mesh.geometry) g.dispose(); } catch (e) {}
          mesh.parent && mesh.parent.remove(mesh);
          merged++;
        }
        var bg = new T.BufferGeometry();
        bg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        bg.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
        if (hasUv) bg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        var mm = new T.Mesh(bg, buckets[b].material);
        mm.name = 'merged_' + b;
        root.add(mm);
      }
      return { merged: merged, groups: buckets.length };
    }
  };

  /* ── 메트릭 ────────────────────────────────────────────────────────── */
  function activeCount() {
    var n = 0;
    for (var i = 0; i < S.order.length; i++) { var r = S.records[S.order[i]]; if (r && r.active && r.state === 'active') n++; }
    return n;
  }
  function metricsFor(rec) {
    var c = ctxCounts();
    var ids = Object.keys(S.records);
    if (!rec) {
      return { version: VERSION, apiLevel: API_LEVEL, profile: S.profile, profileCanonical: canonicalProfile(S.profile), quality: S.quality,
        qualityLabel: getBudget(canonicalProfile(S.profile), S.quality).label, qualityMode: S.mode, fps: round1(S.lastFps), frameMs: round1(S.lastFrameMs),
        fpsMin: round1(S.fpsMin), dpr: 0, drawCalls: 0, triangles: 0, textures: 0, geometries: 0, heapMB: S.heap,
        contexts: c, liveContexts: c.live, rafActive: activeCount(), activeId: null, restores: S.restores, fallbacks: S.fallbacks,
        fallbackActive: S.fallbackActive, fallbackReason: S.fallbackReason, contextLostEvents: S.contextLostEvents,
        lowFpsWarnAt: S.lowFpsWarnAt || 0, lost: false, activeScene: S.activeScene, scenes: Object.keys(S.scenes), attached: ids,
        device: S.device, budget: getBudget(canonicalProfile(S.profile), S.quality), lowEndClass: S.deviceClass,
        resources: { tracked: 0, disposed: 0, leaked: 0, untracked: 0, warnings: 0, refs: 0 } };
    }
    var dpr = 0;
    try { dpr = rec.renderer && rec.renderer.getPixelRatio ? rec.renderer.getPixelRatio() : 0; } catch (e) {}
    var budget = rec._budget || effectiveBudget(rec, rec.quality);
    var res = resourcesSnapshot(rec);
    res.untracked = res.untracked || 0;
    return {
      version: VERSION, apiLevel: API_LEVEL,
      id: rec.id,
      profile: rec.profileKey, profileCanonical: rec.profile,
      quality: rec.quality,
      qualityLabel: budget.label,
      qualityMode: rec.mode,
      recovery: rec.recovery, onDemand: rec.onDemand,
      state: rec.state,
      autoDowngrades: rec.autoDowngrades || S.autoDowngrades,
      qualityChanges: rec.qualityChanges || S.qualityChanges,
      dprSteps: rec.dprSteps || 0,
      fps: round1(rec.fps), frameMs: round1(rec.frameMs), fpsMin: round1(rec.fpsMin),
      fpsP50: round1(rec.p50), fpsP95: round1(rec.p95), over33Pct: rec.over33,
      passesPerFrame: rec.passesPerFrame || 1,
      dpr: dpr, drawCalls: rec.drawCalls || 0, triangles: rec.triangles || 0, textures: rec.textures || 0, geometries: rec.geometries || 0,
      heapMB: S.heap,
      contexts: c, liveContexts: c.live,
      rafActive: activeCount(), activeId: rec.id,
      restores: S.restores, fallbacks: S.fallbacks,
      fallbackActive: rec.state === 'fallback', fallbackReason: rec.fallbackReason || '',
      contextLostEvents: S.contextLostEvents, lowFpsWarnAt: rec.lowFpsWarnAt || S.lowFpsWarnAt || 0,
      lost: rec.state === 'lost' || rec.state === 'restoring' || (rec.state === 'fallback' && !!rec.lost),
      activeScene: S.activeScene, scenes: Object.keys(S.scenes), attached: ids,
      device: S.device, budget: budget, lowEndClass: S.deviceClass,
      resources: res
    };
  }
  function getMetrics(id) {
    if (id != null) { var r = getRecord(id); return r ? metricsFor(r) : null; }
    return metricsFor(lastRecord());                                  /* v1 호환: 인자 없으면 마지막 레코드 */
  }
  function getMetricsAll() {
    var out = {};
    for (var i = 0; i < S.order.length; i++) { var r = S.records[S.order[i]]; if (r) out[r.id] = metricsFor(r); }
    out.__global = { contexts: ctxCounts(), attached: Object.keys(S.records), fallbacks: S.fallbacks, restores: S.restores, heapMB: S.heap };
    return out;
  }

  /* ── 진단 HUD(개발 모드) ───────────────────────────────────────────── */
  var hudRec = null, hudEl = null;
  function debugHud(id) {
    var rec = getRecord(id);
    if (hudEl) { try { hudEl.parentNode.removeChild(hudEl); } catch (e) {} hudEl = null; hudRec = null; if (!rec) return null; }
    if (!rec) return null;
    var doc = global.document;
    if (!doc || !doc.body) return null;
    hudRec = rec;
    hudEl = doc.createElement('div');
    hudEl.id = 'mini3d-hud';
    hudEl.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:99999;background:rgba(8,12,20,.82);color:#dbe7ff;font:11px/1.4 monospace;padding:6px 8px;border-radius:6px;pointer-events:none;white-space:pre';
    doc.body.appendChild(hudEl);
    updateHud();
    return hudEl;
  }
  function updateHud() {
    if (!hudEl || !hudRec) return;
    var m = metricsFor(hudRec);
    hudEl.textContent = 'Mini3D v' + VERSION + ' · ' + m.profileCanonical + '\n' +
      'fps ' + m.fps + ' · ' + m.quality + ' · dpr ' + round2(m.dpr) + '\n' +
      'draw ' + m.drawCalls + ' · tri ' + m.triangles + '\n' +
      'ctx ' + m.contexts.live + '/' + m.contexts.created + ' · ' + m.state;
  }

  /* ── v1 호환: 전역 상태 미러 ───────────────────────────────────────── */
  function syncGlobal(rec) {
    if (!rec) return;
    S.quality = rec.quality; S.mode = rec.mode;
    S.lastFps = rec.fps; S.lastFrameMs = rec.frameMs;
    S.fallbackActive = rec.state === 'fallback'; S.fallbackReason = rec.fallbackReason || '';
  }

  /* ── destroy (V1-14) ───────────────────────────────────────────────── */
  function destroy() {
    stopMonitor();
    if (S.tickTimer) { try { clearInterval(S.tickTimer); } catch (e) {} S.tickTimer = 0; }
    if (S.visAbort) { try { S.visAbort.abort(); } catch (e1) {} S.visAbort = null; }
    if (hudEl) { try { hudEl.parentNode.removeChild(hudEl); } catch (e2) {} hudEl = null; hudRec = null; }
    var ids = S.order.slice();
    for (var i = 0; i < ids.length; i++) { try { dispose(ids[i]); } catch (e3) {} }
    S.records = {}; S.order = []; S.scenes = {}; S.activeScene = null;
    S.ready = false; S.initialized = false; S.destroyed = true;
    S.fallbackActive = false; S.fallbackReason = '';
    S.fallbacks = 0; S.restores = 0; S.autoDowngrades = 0; S.qualityChanges = 0; S.contextLostEvents = 0;
    S.lastFps = 0; S.fpsMin = 0; S.lowFpsWarnAt = 0; S.contextsTotalCreated = 0; S.device = null; S.deviceClass = 'high';
    S.mode = 'auto'; S.quality = 'high';
    emit('destroy', {});
    return true;
  }

  /* ── 공개 API ──────────────────────────────────────────────────────── */
  var api = {
    __mini3d: true,
    version: VERSION,
    apiLevel: API_LEVEL,
    init: init,
    attach: attach,
    dispose: dispose,
    restore: restore,
    setQuality: setQuality,
    getQuality: getQuality,
    cycleQuality: cycleQuality,
    registerScene: registerScene,
    activateScene: activateScene,
    getMetrics: getMetrics,
    getMetricsAll: getMetricsAll,
    forceFallback: forceFallback,
    clearFallback: clearFallback,
    retry: retry,
    simulateContextLoss: simulateContextLoss,
    detectDevice: detectDevice,
    classifyDevice: classifyDevice,
    resources: resourcesApi,
    util: utilApi,
    subscribe: subscribe,
    debugHud: debugHud,
    destroy: destroy,
    on: on,
    off: off
  };
  Object.defineProperty(api, 'budgets', {
    enumerable: true,
    get: function () { return PROFILE_BUDGETS[canonicalProfile(S.profile)]; }
  });
  Object.defineProperty(api, 'profiles', {
    enumerable: true,
    get: function () { return PROFILE_BUDGETS; }
  });
  Object.defineProperty(api, 'state', { enumerable: true, get: function () { return S; } });

  global.Mini3D = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
