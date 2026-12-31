/*! ══════════════════════════════════════════════════════════════════════════
   Pick Reality High v1.0 — 주구's Pick 3D 쇼룸 High 품질 전용 리얼리티 레이어
   ──────────────────────────────────────────────────────────────────────────
   · High 품질에서만 동작한다(Low/Medium 에서는 아무 것도 만들지 않고 즉시 비활성 → 예산·동작 100% 보존).
   · 외부 HDR/CDN 텍스처 없이 100% 로컬 절차 생성(CanvasTexture + PMREMGenerator.fromScene):
       1) 절차적 스튜디오 환경맵 — PMREMGenerator.fromScene() (웜 키 소프트박스·쿨 필·쿨 림·샴페인 골드 액센트)
       2) 절차적 PBR CanvasTexture — 대리석 바닥(albedo/roughness/bump), 원목 인레이(albedo/roughness/bump),
          브러시드 금속·래커(오렌지필)·무광 그레인·아크릴(유리) 마이크로 bump/roughness
       3) 접지 AO 데칼 — 방사형 그라디언트 접촉 그림자(모델 발자국에 맞춰 스케일)
       4) 원목 인레이 + 골드 트림 디스플레이 베이스 링
       5) ACESFilmicToneMapping + 노출/조명 밸런스(웜 키 · 쿨 필 · 쿨 림) — 원본 값 저장 후 Low 전환 시 복원
   · 사용법:
       var ctl = PickReality.attach({ THREE, renderer, scene, ground, ring, blob, modelRoot,
                                      lights: { hemi, key, rim, fill }, getBaseEnv: fn, exposure: 1.14 });
       ctl.setHigh(true/false)                  // 품질 변경 시
       ctl.applyModel(group, { w, d, h })       // 모델(상품) 생성/교체 시
       ctl.dispose()                            // 엔진 정리(컨텍스트 손실 재시도·teardown)
       PickReality.state()                      // 진단(읽기 전용)
   ══════════════════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';
  if (global.PickReality && global.PickReality.__pr) return;

  var VERSION = '1.0.0';
  var TAU = Math.PI * 2;

  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function cvs(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function hash2(ix, iy, s) { var n = Math.sin(ix * 127.1 + iy * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); }
  /* 주기성 value-noise — 캔버스 경계에서 끊김 없이 타일링 */
  function vnoise(u, v, f, seed) {
    var x = u * f, y = v * f, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    var sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    var i0 = ((x0 % f) + f) % f, j0 = ((y0 % f) + f) % f, i1 = (i0 + 1) % f, j1 = (j0 + 1) % f;
    var a = hash2(i0, j0, seed), b = hash2(i1, j0, seed), c = hash2(i0, j1, seed), d = hash2(i1, j1, seed);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
  function fbm(u, v, f, seed, oct) {
    var s = 0, amp = 0.5, fr = f, norm = 0, o;
    for (o = 0; o < (oct || 3); o++) { s += amp * vnoise(u, v, fr, seed + o * 17); norm += amp; amp *= 0.5; fr *= 2; }
    return s / norm;
  }
  function bakeGrey(N, fn) {
    var c = cvs(N, N), g = c.getContext('2d'), im = g.createImageData(N, N), d = im.data, x, y, i, v;
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      i = (y * N + x) * 4; v = fn((x + 0.5) / N, (y + 0.5) / N, x, y);
      v = Math.round(clamp01(v) * 255);
      d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c;
  }
  function bakeRGB(N, fn) {
    var c = cvs(N, N), g = c.getContext('2d'), im = g.createImageData(N, N), d = im.data, x, y, i, v;
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      i = (y * N + x) * 4; v = fn((x + 0.5) / N, (y + 0.5) / N, x, y);
      d[i] = Math.round(clamp01(v[0]) * 255); d[i + 1] = Math.round(clamp01(v[1]) * 255); d[i + 2] = Math.round(clamp01(v[2]) * 255); d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c;
  }
  function smoothstep(a, b, x) { var t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }

  /* ── 대리석 결(vein) — 도메인 워프한 사인 결을 가늘게 뽑는다 ── */
  function marbleVein(u, v) {
    var w1 = fbm(u, v, 3, 7, 4);
    var w2 = fbm(u + 0.17 * w1, v - 0.13 * w1, 4, 11, 4);
    var a = Math.abs(Math.sin(TAU * (u * 1.10 + v * 0.75 + w2 * 1.35)));
    var b = Math.abs(Math.sin(TAU * (u * 0.55 - v * 1.40 + w1 * 1.70 + 0.35)));
    var v1 = Math.pow(1 - a, 15);
    var v2 = Math.pow(1 - b, 22) * 0.65;
    return Math.min(1, v1 + v2);
  }
  /* ── 호두나무 결(wood grain) — 나이테 밴드 + 섬유 방향 스트리크 ── */
  function woodGrain(u, v) {
    var warp = fbm(u, v, 3, 3, 3) - 0.5;
    var bands = 0.5 + 0.5 * Math.sin(TAU * (v * 6.5 + warp * 2.6 + 0.22 * Math.sin(TAU * (u * 1.25 + warp * 0.8))));
    var fiber = 0.5 + 0.5 * Math.sin(TAU * (v * 52 + warp * 10 + 0.35 * Math.sin(TAU * (u * 2))));
    return { bands: bands, fiber: fiber };
  }

  /* ── CPU 캔버스 캐시(엔진과 무관 · 최초 1회만 굽는다) ── */
  var CB = null;
  function caches() {
    if (CB) return CB;
    var MN = 128;
    CB = {
      marble: {
        albedo: bakeRGB(192, function (u, v) {
          var base = 0.52 + 0.10 * fbm(u, v, 5, 31, 4) + 0.05 * (fbm(u, v, 36, 37, 2) - 0.5) + 0.03 * (vnoise(u, v, 80, 33) - 0.5);
          var vein = marbleVein(u, v);
          var l = base * (1 - 0.40 * vein);
          return [l * 0.86 + vein * 0.50, l * 0.91 + vein * 0.48, l * 0.99 + vein * 0.43];
        }),
        rough: bakeGrey(MN, function (u, v) {
          var vein = marbleVein(u, v);
          return 0.17 + 0.13 * fbm(u, v, 4, 41, 3) + 0.17 * vein + 0.04 * (vnoise(u, v, 90, 43) - 0.5);
        }),
        bump: bakeGrey(MN, function (u, v) {
          var vein = marbleVein(u, v);
          return 0.5 + 0.18 * (fbm(u, v, 8, 51, 3) - 0.5) - 0.20 * vein + 0.05 * (vnoise(u, v, 110, 53) - 0.5);
        })
      },
      wood: {
        albedo: bakeRGB(192, function (u, v) {
          var g = woodGrain(u, v);
          var l = 0.12 + 0.07 * g.bands + 0.028 * g.fiber + 0.04 * (fbm(u, v, 7, 23, 3) - 0.5);
          return [l * 1.05, l * 0.95, l * 0.82];
        }),
        rough: bakeGrey(MN, function (u, v) {
          var g = woodGrain(u, v);
          return 0.58 + 0.14 * (1 - g.bands) + 0.08 * (fbm(u, v, 28, 61, 2) - 0.5);
        }),
        bump: bakeGrey(MN, function (u, v) {
          var g = woodGrain(u, v);
          return 0.5 + 0.24 * (g.bands - 0.5) + 0.10 * (g.fiber - 0.5) + 0.06 * (fbm(u, v, 20, 67, 2) - 0.5);
        })
      },
      /* 상품 모델용 마이크로 디테일(그레이스케일 bump/roughness — 알베도 색은 건드리지 않는다) */
      micro: {
        brushed: {
          bump: bakeGrey(MN, function (u, v) {
            return 0.5 + 0.34 * (vnoise(0.5, v, 96, 5) - 0.5) + 0.18 * (vnoise(0.5, v, 23, 9) - 0.5) + 0.06 * (fbm(u, v, 4, 13, 2) - 0.5);
          }),
          rough: bakeGrey(MN, function (u, v) {
            return 0.86 + 0.20 * (vnoise(0.5, v, 72, 21) - 0.5) + 0.10 * (fbm(u, v, 5, 27, 2) - 0.5);
          })
        },
        lacquer: {
          bump: bakeGrey(MN, function (u, v) {
            return 0.5 + 0.16 * (fbm(u, v, 64, 61, 2) - 0.5) + 0.07 * (fbm(u, v, 10, 67, 2) - 0.5);
          }),
          rough: bakeGrey(MN, function (u, v) {
            return 0.94 + 0.10 * (fbm(u, v, 40, 71, 2) - 0.5);
          })
        },
        matte: {
          bump: bakeGrey(MN, function (u, v, x, y) {
            return 0.5 + 0.24 * (fbm(u, v, 48, 31, 2) - 0.5) + 0.14 * (hash2(x, y, 37) - 0.5) + 0.10 * (fbm(u, v, 6, 41, 2) - 0.5);
          }),
          rough: bakeGrey(MN, function (u, v) {
            return 0.96 + 0.10 * (fbm(u, v, 36, 51, 2) - 0.5);
          })
        },
        acrylic: {
          bump: bakeGrey(MN, function (u, v) {
            return 0.5 + 0.10 * (fbm(u, v, 18, 85, 2) - 0.5);
          }),
          rough: bakeGrey(MN, function (u, v) {
            return 0.92 + 0.12 * (vnoise(u, v, 24, 81) - 0.5) + 0.06 * (fbm(u, v, 4, 83, 2) - 0.5);
          })
        }
      },
      /* 접지 AO — 방사형 소프트 그라디언트(알파) */
      ao: (function () {
        var c = cvs(128, 128), g = c.getContext('2d');
        var gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
        gr.addColorStop(0, 'rgba(255,255,255,0.95)');
        gr.addColorStop(0.36, 'rgba(255,255,255,0.66)');
        gr.addColorStop(0.70, 'rgba(255,255,255,0.20)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
        return c;
      })(),
      /* 원목 인레이 링 알파 — 안쪽·바깥쪽 가장자리를 부드럽게 페이드 */
      ringAlpha: (function () {
        var N = 128, c = cvs(N, N), g = c.getContext('2d'), im = g.createImageData(N, N), d = im.data, x, y, i;
        for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
          i = (y * N + x) * 4;
          var du = (x + 0.5) / N - 0.5, dv = (y + 0.5) / N - 0.5;
          var rr = Math.sqrt(du * du + dv * dv) / 0.5;
          var a = smoothstep(0.822, 0.876, rr) * (1 - smoothstep(0.962, 1.0, rr));
          var v = Math.round(a * 255);
          d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255;
        }
        g.putImageData(im, 0, 0); return c;
      })()
    };
    return CB;
  }

  var KIND_CFG = {
    brushed: { bumpScale: 0.014, repK: 1.6, envBoost: 1.28 },
    lacquer: { bumpScale: 0.0055, repK: 1.15, envBoost: 1.26 },
    matte:   { bumpScale: 0.009, repK: 1.9, envBoost: 1.22 },
    acrylic: { bumpScale: 0.0025, repK: 1.2, envBoost: 1.20 }
  };

  /* 누적 카운터(엔진 재생성·재부착을 넘어 진단용으로 유지) */
  var TOT = { controllers: 0, envBuilt: 0, envFailed: 0, toggles: 0, aoBuilt: 0, texBuilt: 0, disposals: 0 };
  var CUR = null;

  function attach(opts) {
    opts = opts || {};
    var T = opts.THREE || global.THREE;
    var renderer = opts.renderer, scene = opts.scene;
    if (!T || !renderer || !scene) return null;

    var ctl = {
      version: VERSION, active: false, disposed: false,
      envRT: null, envTex: null, envBuilt: 0, envFailed: 0, toggles: 0,
      mats: [], matDone: null, texCache: {}, ownedTex: [], texClones: 0,
      ao: null, aoGeo: null, aoMat: null, aoCount: 0,
      decor: [], decorCount: 0, orig: null,
      modelGroup: null, modelFoot: null, applied: 0, scans: 0, lastError: ''
    };
    ctl.matDone = new WeakSet();
    TOT.controllers++;
    var maxAn = 4;
    try { maxAn = Math.min(4, renderer.capabilities.getMaxAnisotropy()); } catch (e0) {}

    /* ---------- 텍스처 헬퍼 ---------- */
    function own(t) { t.__pickReality = true; ctl.ownedTex.push(t); ctl.texClones++; return t; }
    function mkTex(canvas, o) {
      o = o || {};
      var t = new T.CanvasTexture(canvas);
      t.wrapS = t.wrapT = o.clamp ? T.ClampToEdgeWrapping : T.RepeatWrapping;
      if (o.rx || o.ry) t.repeat.set(o.rx || 1, o.ry || 1);
      if ('colorSpace' in t) t.colorSpace = o.srgb ? (T.SRGBColorSpace || t.colorSpace) : (T.NoColorSpace || '');
      t.anisotropy = o.aniso == null ? maxAn : o.aniso;
      return own(t);
    }

    /* ---------- 1) 절차적 PMREM 환경맵 — PMREMGenerator.fromScene() ---------- */
    function buildEnvMap() {
      try {
        var s = new T.Scene();
        var geo = new T.BoxGeometry(1, 1, 1), geos = [geo], mats = [];
        function panel(w, h, d, x, y, z, r, g, b, ry) {
          var mm = new T.MeshBasicMaterial({ color: new T.Color(r, g, b) });
          mats.push(mm);
          var m = new T.Mesh(geo, mm);
          m.scale.set(w, h, d); m.position.set(x, y, z); if (ry) m.rotation.y = ry;
          s.add(m); return m;
        }
        /* 어두운 스튜디오 쇼룸 셸 */
        var sg = new T.BoxGeometry(64, 40, 64); geos.push(sg);
        var sm = new T.MeshBasicMaterial({ color: new T.Color(0.014, 0.017, 0.026), side: T.BackSide }); mats.push(sm);
        s.add(new T.Mesh(sg, sm));
        /* 천장 웜 키 소프트박스(HDR 값) */
        panel(30, 0.5, 9, -1, 16.5, 5, 4.6, 3.85, 2.95);
        /* 쿨 필 패널(우측 상단) */
        panel(14, 0.5, 7, 13, 13.5, -1, 1.25, 1.75, 2.9);
        /* 쿨 림 스트립(뒤쪽) */
        panel(26, 0.45, 1.5, 0, 11.5, -19, 1.6, 2.05, 3.2);
        /* 샴페인 골드 액센트(왼쪽 벽) */
        panel(0.5, 7, 13, -23, 4, 2, 1.5, 1.0, 0.45);
        /* 틸 사이드 필(오른쪽 벽) */
        panel(0.45, 9, 20, 24, 4.5, 0, 0.42, 0.85, 1.15);
        /* 갠트리 스포트 글린트 */
        for (var i = 0; i < 5; i++) panel(1.6, 0.3, 0.7, -16 + i * 8, 12.5 - (i % 2) * 1.3, 10 - i * 3.4, 3.4, 3.05, 2.5);
        /* 웜 바닥 바운스 */
        panel(46, 0.3, 46, 0, -12, 0, 0.10, 0.085, 0.065);
        var pm = new T.PMREMGenerator(renderer);
        try { if (pm.compileCubemapShader) pm.compileCubemapShader(); } catch (e1) {}
        var rt = pm.fromScene(s, 0.035, 0.1, 120);
        try { pm.dispose(); } catch (e2) {}
        s.traverse(function (o) { if (o.material && o.material.dispose) { try { o.material.dispose(); } catch (e3) {} } });
        for (var k = 0; k < geos.length; k++) { try { geos[k].dispose(); } catch (e4) {} }
        if (!rt || !rt.texture) throw new Error('empty-rt');
        TOT.envBuilt++; ctl.envBuilt++;
        return rt;
      } catch (e) {
        ctl.envFailed++; TOT.envFailed++;
        ctl.lastError = 'env:' + String(e && e.message || e).slice(0, 90);
        return null;
      }
    }

    /* ---------- 원본 값 스냅샷/복원(노출·톤·조명·바닥 재질) ---------- */
    function snapshotOrig() {
      var o = { exposure: renderer.toneMappingExposure, tone: renderer.toneMapping, cs: renderer.outputColorSpace, ground: null, lights: [] };
      try {
        var g = opts.ground && opts.ground.material;
        if (g) o.ground = { color: g.color.getHex(), map: g.map || null, roughnessMap: g.roughnessMap || null, bumpMap: g.bumpMap || null,
          bumpScale: g.bumpScale, roughness: g.roughness, metalness: g.metalness, envMapIntensity: g.envMapIntensity };
      } catch (e0) {}
      var L = opts.lights || {};
      ['hemi', 'key', 'rim', 'fill'].forEach(function (k) {
        var l = L[k];
        if (l) o.lights.push({ obj: l, hex: l.color ? l.color.getHex() : null, i: l.intensity });
      });
      ctl.orig = o;
    }
    function restoreOrig() {
      var o = ctl.orig; if (!o) return;
      ctl.orig = null;
      try {
        if (o.ground && opts.ground && opts.ground.material) {
          var g = opts.ground.material;
          g.color.setHex(o.ground.color); g.map = o.ground.map; g.roughnessMap = o.ground.roughnessMap; g.bumpMap = o.ground.bumpMap;
          g.bumpScale = o.ground.bumpScale; g.roughness = o.ground.roughness; g.metalness = o.ground.metalness; g.envMapIntensity = o.ground.envMapIntensity;
          g.needsUpdate = true;
        }
      } catch (e0) {}
      try {
        for (var i = 0; i < o.lights.length; i++) {
          var l = o.lights[i];
          if (l.obj.color && l.hex != null) l.obj.color.setHex(l.hex);
          l.obj.intensity = l.i;
        }
      } catch (e1) {}
      try {
        renderer.toneMapping = o.tone; renderer.toneMappingExposure = o.exposure;
        if (o.cs !== undefined && 'outputColorSpace' in renderer) renderer.outputColorSpace = o.cs;
      } catch (e2) {}
    }

    /* ---------- 재질 분류/마이크로 텍스처 ---------- */
    function classify(m) {
      if (!m || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) return null;
      if (m.__pickReality) return null;
      if (m.transparent && (m.opacity < 0.88 || m.depthWrite === false)) return 'acrylic';      /* 유리·아크릴 */
      if (m.emissive && m.emissive.getHex() !== 0 && (m.emissiveIntensity || 0) >= 0.3) return null;   /* 발광 스크린 제외 */
      if (m.isMeshPhysicalMaterial && (m.clearcoat || 0) > 0.05) return 'lacquer';             /* 클리어코트 래커 */
      var met = (typeof m.metalness === 'number') ? m.metalness : 0;
      var rgh = (typeof m.roughness === 'number') ? m.roughness : 1;
      if (met >= 0.55 && rgh <= 0.6) return 'brushed';                                         /* 브러시드 금속 */
      if (rgh >= 0.45 && met < 0.45) return 'matte';                                           /* 무광 플라스틱 */
      return 'lacquer';
    }
    function getMicro(kind, rep) {
      var key = kind + '@' + rep;
      if (ctl.texCache[key]) return ctl.texCache[key];
      var cb = caches().micro[kind];
      var e = { bump: mkTex(cb.bump, { rx: rep, ry: rep }), rough: mkTex(cb.rough, { rx: rep, ry: rep }) };
      ctl.texCache[key] = e;
      return e;
    }
    function applyOne(mat, geo) {
      if (!mat || ctl.mats.length >= 500) return;
      if (ctl.matDone.has(mat)) return;
      ctl.matDone.add(mat);
      var kind = classify(mat);
      if (!kind) return;
      if (!geo.boundingSphere) { try { geo.computeBoundingSphere(); } catch (e0) {} }
      var r = (geo.boundingSphere && geo.boundingSphere.radius) || 1;
      if (!(r > 0)) r = 1;
      var cfg = KIND_CFG[kind] || KIND_CFG.lacquer;
      var rep = clamp(Math.round(r * cfg.repK), 1, 24);
      var tx = getMicro(kind, rep);
      var rec = {
        mat: mat, kind: kind, rep: rep,
        bumpMap: mat.bumpMap || null, bumpScale: (typeof mat.bumpScale === 'number') ? mat.bumpScale : 1,
        roughnessMap: mat.roughnessMap || null,
        envMapIntensity: (typeof mat.envMapIntensity === 'number') ? mat.envMapIntensity : null
      };
      mat.bumpMap = tx.bump;
      mat.bumpScale = cfg.bumpScale;
      mat.roughnessMap = tx.rough;
      if (rec.envMapIntensity != null) mat.envMapIntensity = rec.envMapIntensity * cfg.envBoost;
      mat.needsUpdate = true;
      ctl.mats.push(rec); ctl.applied = ctl.mats.length;
    }
    function restoreModel() {
      for (var i = 0; i < ctl.mats.length; i++) {
        var rec = ctl.mats[i], m = rec.mat;
        try {
          m.bumpMap = rec.bumpMap; m.bumpScale = rec.bumpScale; m.roughnessMap = rec.roughnessMap;
          if (rec.envMapIntensity != null) m.envMapIntensity = rec.envMapIntensity;
          m.needsUpdate = true;
        } catch (e0) {}
      }
      ctl.mats = []; ctl.matDone = new WeakSet(); ctl.applied = 0;
    }

    /* ---------- 접지 AO 데칼 ---------- */
    function removeAO() {
      if (ctl.ao) { try { if (ctl.ao.parent) ctl.ao.parent.remove(ctl.ao); } catch (e0) {} ctl.ao = null; }
    }
    function disposeAOAids() {
      removeAO();
      try { if (ctl.aoGeo) ctl.aoGeo.dispose(); } catch (e0) {}
      try { if (ctl.aoMat) ctl.aoMat.dispose(); } catch (e1) {}
      ctl.aoGeo = null; ctl.aoMat = null;
    }
    function ensureAOAssets() {
      if (ctl.aoGeo && ctl.aoMat) return;
      ctl.aoGeo = new T.PlaneGeometry(1, 1); ctl.aoGeo.__pickReality = true;
      ctl.aoMat = new T.MeshBasicMaterial({
        map: mkTex(caches().ao, { srgb: true, clamp: true }),
        color: 0x000000, transparent: true, opacity: 0.58, depthWrite: false, toneMapped: false, fog: false
      });
      ctl.aoMat.__pickReality = true;
    }
    function placeAO(foot) {
      try {
        ensureAOAssets();
        removeAO();
        var f = foot || ctl.modelFoot || null;
        var w = (f && f.w) ? clamp(f.w * 1.22, 0.55, 2.35) : 1.7;
        var d = (f && f.d) ? clamp(f.d * 1.22, 0.55, 2.35) : 1.7;
        var m = new T.Mesh(ctl.aoGeo, ctl.aoMat);
        m.rotation.x = -Math.PI / 2;
        m.scale.set(w, d, 1);
        m.position.set(0, 0.02, 0);
        m.renderOrder = 2; m.name = '__pr_ao';
        m.userData.__skip = true;   /* PickReality 가 직접 수명 관리 — Mini3D 리소스 트래커의 자동 dispose 대상에서 제외 */
        var parent = opts.modelRoot || scene;
        parent.add(m);
        ctl.ao = m; ctl.aoCount++; TOT.aoBuilt++;
      } catch (e) { ctl.lastError = 'ao:' + String(e && e.message || e).slice(0, 90); }
    }

    /* ---------- 원목 인레이 + 골드 트림 데코(디스플레이 베이스) ---------- */
    function removeDecor() {
      for (var i = 0; i < ctl.decor.length; i++) {
        var d = ctl.decor[i];
        try { if (d.parent) d.parent.remove(d); } catch (e0) {}
        try { if (d.geometry) d.geometry.dispose(); } catch (e1) {}
        try { if (d.material && d.material.dispose) d.material.dispose(); } catch (e2) {}
      }
      ctl.decor = [];
    }
    function buildDecor() {
      var cb = caches();
      var wT = mkTex(cb.wood.albedo, { srgb: true, rx: 2.2, ry: 2.2 });
      var wR = mkTex(cb.wood.rough, { rx: 2.2, ry: 2.2 });
      var wB = mkTex(cb.wood.bump, { rx: 2.2, ry: 2.2 });
      var rA = mkTex(cb.ringAlpha, { clamp: true });
      var woodMat = new T.MeshStandardMaterial({
        color: 0xffffff, map: wT, roughnessMap: wR, bumpMap: wB, bumpScale: 0.012, alphaMap: rA,
        roughness: 1.0, metalness: 0.02, transparent: true, opacity: 0.97, depthWrite: false, envMapIntensity: 0.55
      });
      woodMat.__pickReality = true;
      var ringGeo = new T.RingGeometry(1.16, 1.36, 120, 1); ringGeo.__pickReality = true;
      var woodMesh = new T.Mesh(ringGeo, woodMat);
      woodMesh.rotation.x = -Math.PI / 2; woodMesh.position.y = 0.008; woodMesh.name = '__pr_wood_inlay'; woodMesh.renderOrder = 0;
      woodMesh.userData.__skip = true;   /* PickReality 소유 — Mini3D 트래커 자동 dispose 제외 */
      scene.add(woodMesh); ctl.decor.push(woodMesh); ctl.decorCount++;

      var trimMat = new T.MeshStandardMaterial({ color: 0xE7C98A, roughness: 0.24, metalness: 0.85, envMapIntensity: 1.25 });
      trimMat.__pickReality = true;
      var trimGeo = new T.RingGeometry(1.364, 1.386, 120, 1); trimGeo.__pickReality = true;
      var trimMesh = new T.Mesh(trimGeo, trimMat);
      trimMesh.rotation.x = -Math.PI / 2; trimMesh.position.y = 0.010; trimMesh.name = '__pr_gold_trim';
      trimMesh.userData.__skip = true;
      scene.add(trimMesh); ctl.decor.push(trimMesh); ctl.decorCount++;
    }

    function disposeOwned() {
      for (var i = 0; i < ctl.ownedTex.length; i++) { try { ctl.ownedTex[i].dispose(); } catch (e0) {} }
      ctl.ownedTex = []; ctl.texCache = {};
    }

    /* ---------- 활성화(High) ---------- */
    function activate() {
      if (ctl.active) return true;
      ctl.active = true; ctl.toggles++; TOT.toggles++;
      snapshotOrig();
      var cb = caches();

      /* 1) 절차적 PMREM 환경맵(fromScene) */
      var rt = buildEnvMap();
      if (rt) { ctl.envRT = rt; ctl.envTex = rt.texture; try { scene.environment = ctl.envTex; } catch (e0) {} }

      /* 2) 바닥 = 대리석 PBR */
      try {
        var g = opts.ground && opts.ground.material;
        if (g) {
          g.map = mkTex(cb.marble.albedo, { srgb: true, rx: 2.4, ry: 2.4 });
          g.roughnessMap = mkTex(cb.marble.rough, { rx: 2.4, ry: 2.4 });
          g.bumpMap = mkTex(cb.marble.bump, { rx: 2.4, ry: 2.4 });
          g.bumpScale = 0.016;
          g.color.setHex(0x3c4351);
          g.roughness = 1.0; g.metalness = 0.08; g.envMapIntensity = 0.95;
          g.needsUpdate = true;
        }
      } catch (e1) { ctl.lastError = 'floor:' + String(e1 && e1.message || e1).slice(0, 90); }

      /* 3) 디스플레이 원목 인레이 + 골드 트림 */
      try { buildDecor(); } catch (e2) { ctl.lastError = 'decor:' + String(e2 && e2.message || e2).slice(0, 90); }

      /* 4) 톤매핑·노출·조명 밸런스(웜 키 · 쿨 필 · 쿨 림) */
      try {
        if (T.ACESFilmicToneMapping !== undefined) renderer.toneMapping = T.ACESFilmicToneMapping;
        if (T.SRGBColorSpace !== undefined && 'outputColorSpace' in renderer) renderer.outputColorSpace = T.SRGBColorSpace;
        renderer.toneMappingExposure = (opts.exposure != null ? opts.exposure : 1.08);
        var L = opts.lights || {};
        if (L.hemi) L.hemi.intensity = 0.42;
        if (L.key) { if (L.key.color) L.key.color.setHex(0xffe7c6); L.key.intensity = 2.85; }
        if (L.fill) { if (L.fill.color) L.fill.color.setHex(0xa8c8ff); L.fill.intensity = 0.55; }
        if (L.rim) { if (L.rim.color) L.rim.color.setHex(0x8fb2ff); L.rim.intensity = 1.75; }
      } catch (e3) { ctl.lastError = 'lights:' + String(e3 && e3.message || e3).slice(0, 90); }

      /* 5) 현재 모델이 있으면 재질·AO 적용 */
      var cur = ctl.modelGroup || (opts.getModel ? opts.getModel() : null);
      if (cur) applyModel(cur, ctl.modelFoot);
      return true;
    }

    /* ---------- 비활성화(Low/Medium) — 원복 및 리소스 해제 ---------- */
    function deactivate() {
      if (!ctl.active) return;
      ctl.active = false; ctl.toggles++; TOT.toggles++;
      restoreModel();
      disposeAOAids();
      removeDecor();
      try { if (ctl.envTex && scene.environment === ctl.envTex) scene.environment = (opts.getBaseEnv ? opts.getBaseEnv() : null) || null; } catch (e0) {}
      try { if (ctl.envRT && ctl.envRT.dispose) ctl.envRT.dispose(); } catch (e1) {}
      ctl.envRT = null; ctl.envTex = null;
      disposeOwned();
      restoreOrig();
    }

    /* ---------- 모델(상품) 적용 ---------- */
    function applyModel(group, foot) {
      if (!group) return false;
      if (group !== ctl.modelGroup) { ctl.modelGroup = group; ctl.mats = []; ctl.matDone = new WeakSet(); ctl.applied = 0; removeAO(); }
      if (foot) ctl.modelFoot = foot;
      if (!ctl.active) return false;
      ctl.scans++;
      try {
        group.traverse(function (o) {
          if (!(o.isMesh || o.isInstancedMesh || o.isSkinnedMesh)) return;
          if (o.__pickReality) return;
          if (!o.visible && o.isMesh) return;
          var geo = o.geometry;
          if (!geo || !geo.attributes || !geo.attributes.uv) return;
          var m = o.material; if (!m) return;
          if (Array.isArray(m)) { for (var i = 0; i < m.length; i++) applyOne(m[i], geo); }
          else applyOne(m, geo);
        });
      } catch (e0) { ctl.lastError = 'scan:' + String(e0 && e0.message || e0).slice(0, 90); }
      placeAO(foot || ctl.modelFoot);
      return true;
    }

    /* ---------- 공개 메서드 ---------- */
    ctl.setHigh = function (hi) {
      if (ctl.disposed) return false;
      try {
        if (hi) {
          if (!ctl.active) activate();
          /* 이미 활성인데 씬 환경맵이 기본값으로 되돌아갔으면(재적용·품질 재통지) PMREM 환경맵을 다시 보장 */
          else if (ctl.envTex && scene.environment !== ctl.envTex) { try { scene.environment = ctl.envTex; } catch (eE) {} }
        } else if (ctl.active) deactivate();
      } catch (e) { ctl.lastError = 'setHigh:' + String(e && e.message || e).slice(0, 100); }
      return ctl.active;
    };
    ctl.applyModel = applyModel;
    ctl.dispose = function () {
      if (ctl.disposed) return;
      try {
        if (ctl.active) deactivate();
        else { removeAO(); removeDecor(); disposeOwned(); }
      } catch (e0) {}
      try { if (ctl.aoGeo) ctl.aoGeo.dispose(); if (ctl.aoMat) ctl.aoMat.dispose(); } catch (e1) {}
      ctl.aoGeo = null; ctl.aoMat = null; ctl.ao = null;
      ctl.disposed = true; ctl.modelGroup = null;
      TOT.disposals++;
    };
    ctl.state = function () {
      var lightsOut = {};
      try {
        var L = opts.lights || {};
        ['hemi', 'key', 'rim', 'fill'].forEach(function (k) {
          if (L[k]) lightsOut[k] = { i: +Number(L[k].intensity).toFixed(2), hex: L[k].color ? L[k].color.getHexString() : null };
        });
      } catch (e0) {}
      var envIsRT = false, envActive = false;
      try { envIsRT = !!(scene.environment && scene.environment.isRenderTargetTexture); envActive = !!(ctl.envTex && scene.environment === ctl.envTex); } catch (e1) {}
      return {
        version: VERSION, active: ctl.active, disposed: ctl.disposed, toggles: ctl.toggles,
        envBuilt: ctl.envBuilt, envFailed: ctl.envFailed, envActive: envActive, envIsRT: envIsRT,
        totalEnvBuilt: TOT.envBuilt, totalEnvFailed: TOT.envFailed, totalToggles: TOT.toggles, totalDisposals: TOT.disposals, controllers: TOT.controllers,
        mats: ctl.mats.length, applied: ctl.applied, scans: ctl.scans,
        ao: !!(ctl.ao && ctl.ao.parent), aoCount: ctl.aoCount, decor: ctl.decor.length, decorCount: ctl.decorCount,
        texOwned: ctl.ownedTex.length, texCache: Object.keys(ctl.texCache).length, texClones: ctl.texClones,
        exposure: +Number(renderer.toneMappingExposure).toFixed(3), tone: renderer.toneMapping, lights: lightsOut, lastError: ctl.lastError
      };
    };

    CUR = ctl;
    return ctl;
  }

  global.PickReality = {
    __pr: true, version: VERSION,
    attach: attach,
    state: function () { return CUR ? CUR.state() : null; },
    active: function () { return !!(CUR && CUR.active); }
  };
})(typeof window !== 'undefined' ? window : this);
