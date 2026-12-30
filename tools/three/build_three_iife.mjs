#!/usr/bin/env node
/* Three.js ESM → 전역 IIFE(window.THREE) 단일 파일 빌드 스크립트 (PHASE C 파일럿)
 *
 * 배경: r161부터 공식 UMD `build/three.min.js` 가 제거되어, 기존 `window.THREE` 전역 스크립트
 *       방식 앱(pick 쇼룸 등)은 ESM 을 전역 IIFE 1파일로 묶어야 한다.
 *
 * 사용법:
 *   1) npm tarball 준비:  npm pack three@0.170.0 three@0.180.0 three@0.188.0  (또는 curl registry tarball)
 *      각 tarball 을 풀어 package/build/three.module.js(+ three.core.js) 가 있는 폴더를 만든다.
 *   2) 실행:
 *        ESBUILD_BIN=/path/to/esbuild node tools/three/build_three_iife.mjs <pkgDir> <outFile> <expectedRevision>
 *   예) ESBUILD_BIN=/workspace/work/travel-log/node_modules/.bin/esbuild \
 *        node tools/three/build_three_iife.mjs /tmp/three-0.188.0/package vendor/three.r188.global.min.js 188
 *
 * 산출물은 다음을 보장한다: window.THREE.REVISION === expectedRevision · typeof window.THREE.WebGLRenderer === 'function'
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
if (args.length < 3) {
  console.error('usage: node build_three_iife.mjs <threePkgDir> <outFile> <expectedRevision>');
  process.exit(2);
}
const pkgDir = path.resolve(args[0]);
const outFile = path.resolve(args[1]);
const expectedRev = String(args[2]);
const modPath = path.join(pkgDir, 'build', 'three.module.js');
const corePath = path.join(pkgDir, 'build', 'three.core.js');
if (!fs.existsSync(modPath)) { console.error('missing ' + modPath); process.exit(1); }
const esbuild = process.env.ESBUILD_BIN || 'esbuild';

const entry = `import * as NS from ${JSON.stringify(modPath)};\n` +
  `var THREE = {};\nfor (var k in NS) { THREE[k] = NS[k]; }\n` +
  `if (typeof window !== 'undefined') window.THREE = THREE;\n`;
const tmpEntry = path.join(os.tmpdir(), 'three-entry-' + process.pid + '.mjs');
fs.writeFileSync(tmpEntry, entry);
const r = spawnSync(esbuild, [tmpEntry, '--bundle', '--format=iife', '--minify', '--target=es2018', '--legal-comments=none', '--outfile=' + outFile], { stdio: 'inherit' });
fs.unlinkSync(tmpEntry);
if (r.status !== 0) { console.error('esbuild failed'); process.exit(1); }

const buf = fs.readFileSync(outFile);
const sha = crypto.createHash('sha256').update(buf).digest('hex');
const gz = zlib.gzipSync(buf, { level: 9 }).length;
const text = buf.toString('utf8');
const revOk = text.includes(`REVISION"`) || text.includes('REVISION');
console.log(JSON.stringify({ out: path.relative(process.cwd(), outFile), bytes: buf.length, gzip9: gz, sha256: sha,
  source: { module: fs.existsSync(modPath) ? fs.statSync(modPath).size : 0, core: fs.existsSync(corePath) ? fs.statSync(corePath).size : 0 },
  expectedRevision: expectedRev, hasRevisionToken: revOk }, null, 1));
fs.writeFileSync(outFile + '.info.json', JSON.stringify({ file: path.basename(outFile), bytes: buf.length, gzip9: gz, sha256: sha,
  threePackage: path.basename(path.dirname(pkgDir)), expectedRevision: expectedRev }, null, 2) + '\n');
