# 주구's Pick · 실용 아이템 비교샵

쿠팡 파트너스 · 네이버 쇼핑 커넥트 제휴 링크를 붙여 수익화하는 **실용 아이템 큐레이션 페이지**입니다.
국내에서 실제 판매 중인 모델만 골라 스펙·예상 가격대·유지비·장단점을 비교하고, 조건(예산대·가구 형태·중시 포인트)으로 추천합니다.

- 공개 주소(GitHub Pages): <https://onenieks-maker.github.io/pick/>
- 저장소: <https://github.com/onenieks-maker/pick>
- Pickle 미니앱: `주구's Pick · 실용 가전 비교샵` (앱 내 탭, id `00a2f6dd-5f03-43a3-a491-11f4a145c17c`)

## 디자인 톤 (v3.1 · 4섹터 15카테고리 · 59종 · 2026-12-27)

- 딥 블랙/옵시디언(`#0B0D12` 배경 · `#11151C` 카드 · `#171D27` 추천 카드) + 화이트(`#F5F7FA`) 타이포 + 샴페인 골드(`#E7C98A`) 포인트. 다크 모드에서는 배경이 더 짙어집니다.
- 본문 명암비 8:1 이상, 골드 CTA·가격·1위 배지 10:1 이상(Playwright QA에서 실측 검사).
- 앱형 구조: 상단 **4개 섹터 필**(🏠 생활·가전 6 · 💻 디지털·스마트 3 · 🧰 현장·차량 3 · ✈️ 여행·입학 3) → 선택한 섹터의 **아이콘+짧은 라벨 카테고리 바**(6개 또는 3개) → 첫 화면에 **1위 추천 히어로 카드 + 쿠팡/네이버 버튼**. 모바일 하단 고정 바(추천 · 비교표 · 전체상품 · 공유).
- 섹터를 누르면 카테고리 바와 TOP3 추천·비교표가 해당 섹터의 첫 카테고리로 바로 전환됩니다.
- 관리자용 `🔗 제휴 링크 설정`은 헤더 오른쪽 작은 ⚙ 아이콘과 푸터에만 둡니다.

## Phase 3 (v3.2 · 2026-12-28) — 3D 쇼룸 · 모션 · UI 사운드

- **공통 `Mini3D` v1.0.0** (`assets/mini3d-runtime.js`, Phase 1/2와 바이트 동일 사본 · sha256 `0ff2cf5ad61eba4d…`)을 `profile: 'shop'`으로 적용.
- **3D 쇼룸**: 1위 추천 히어로의 `3D로 보기` · 상품 카드의 `3D 쇼룸에서 보기`로 엽니다.
  - 카테고리별 대표 절차적 3D 실루엣(15카테고리 · 세부 유형 29종: 드라이기·공기청정기·제습기·청소기·로봇청소기·가습기/서큘레이터·노트북/태블릿·모니터/키보드/마우스·이어폰/워치·안전화/마스크·드릴/멀티미터/열화상/소음계·블랙박스/에어펌프·캐리어/어댑터·가방/독서대/로봇강아지·충전기/보조배터리)을 드래그 회전 · 휠/핀치·버튼 확대하며 봅니다. 외부 모델 파일 0(전부 코드 생성).
  - **핵심 스펙 핀 3개**(상품 `compare` 3값) — 3D 번호 핀 클릭 또는 스펙 행 탭으로 확인 · **성능·용량 상대 막대 3개** + 치수·중량 스펙 · **색상 변형 3종(샘플 팔레트)** · 자동 회전/시점 초기화/2D 보기.
  - **Three.js r160 지연 로드**: `vendor/three.min.js`(1.28MB, r160)는 쇼룸을 처음 열 때만 불러옵니다(초기 로딩 영향 0 · 오프라인 `file://` 동작).
  - **품질 자동**: 저사양·모바일·소프트웨어 GPU → Low(DPR 1.0), 45fps 미만 3연속 → 1단계 하향, 30fps 미만 2연속 → Low, Low에서 30fps 미만 5초 지속 → 2D 폴백.
  - **2D 스펙 카드 자동 폴백**: WebGL 미지원 · Three 로드 실패 · `webglcontextlost`(즉시 표시 → 1.6초 내 복구 시 3D 재개, 실패 시 타임아웃 폴백) 시 카테고리 2D 실루엣 SVG·스펙 3행·CTA·색상·`3D 다시 시도` 버튼으로 폴백합니다.
  - 닫기 시 RAF 정지 + 씬 지오메트리·재질·텍스처 dispose + `renderer.dispose()`/`forceContextLoss()` + 캔버스 교체(20회 반복 진입·종료 누수 0).
- **모션**: 섹터/카테고리 전환(`main-enter`), 필터 추천 결과(`hero-pop`·`rec-enter`), 비교표 열기(`cmp-reveal`) — transform/opacity만 사용, `prefers-reduced-motion`이면 전부 끔(자동 회전도 기본 OFF).
- **PickAudio**(Web Audio 합성 · 외부 파일 0): 기본 **음소거**, 헤더 `🔇/🔊` 토글로 켜고 끄며 `localStorage` `pick:set:sound`('1'/'0')에 유지됩니다. 사용자 제스처 뒤에만 AudioContext를 만들고 선택(`tap`/`select`) · 추천 결과(`recommend`) · 복사(`copy`) · 비교(`compare`) · 3D 열기/닫기 · 핀에 짧은 클릭음을 냅니다.
- 기존 v3.1 자산(딥 블랙·화이트·샴페인 골드, 4섹터 15카테고리 59종, 파트너스 링크 5종·네이버 폴백, 관리자 패널·PIN·대가성 문구, 첫 화면 구성, `localStorage` 키)은 그대로입니다.

## Phase 6~10 (v3.4 · 2026-12-29) — 3D 쇼룸 단일 렌더러 재사용 · 모바일 UI/UX

- **단일 WebGL 엔진 재사용**: 쇼룸을 처음 열 때 Renderer·Scene·Camera·조명·바닥을 한 번만 만들고(`window.__PICK__.showroom.state()`의 `engineCreated`), 상품 전환(‹ › 버튼)·2D 보기↔3D 복귀·모달 닫기/다시 열기에서는 **같은 컨텍스트를 그대로** 재사용합니다. 상품이 바뀔 때는 이전 모델의 geometry/material/texture만 정확히 `dispose()`하고 새 모델을 올립니다(`modelBuilds`/`modelDisposals`). 이전 버전은 열 때마다 새 Renderer를 만들어 20회 전환 시 컨텍스트가 2→22로 늘고 FPS가 하락했습니다.
- **3D 현실화**: 절차적 스튜디오 환경맵(반사광) · 키/림/필/헤미 조명 · 스튜디오 바닥(그림자 수신) · 받침 골드 링 · 접지 그림자. 품질 예산에 따라 High는 `MeshPhysicalMaterial`(clearcoat)+PCFSoft 그림자 1024, Medium은 Standard+그림자(비모바일), Low·소프트웨어 GL은 그림자 OFF·환경맵 OFF. 드래그 관성 회전 · 휠/핀치 줌 · 키보드(←→↑↓·R) · 더블클릭 초기화.
- **상품 이동 ‹ ›**: 쇼룸 헤더에 같은 카테고리 이전/다음 상품 버튼(44×44)을 넣어 닫지 않고 연속으로 봅니다. 제목은 `aria-live`로 읽어 줍니다.
- **모바일 390px UI/UX**: CSS `font-size` 12px 미만 0(이전 10~11.5px 59곳) · 3D 핀 터치 영역 44×44(보이는 원 30px) · 쇼룸 조작 버튼 최소 44px · 라벨 줄바꿈으로 잘림 0 · 저대비 0.
- **모달 1개 원칙**: 관리자 시트·복사 시트·3D 쇼룸은 한 번에 하나만 표시(스택). 쇼룸에서 요약 복사 시트를 열면 쇼룸을 숨기고, 닫으면 쇼룸으로 복귀합니다. Esc는 최상위 모달만 닫고, 닫힘 시 직전 포커스로 돌아갑니다.
- **상태 처리**: 3D 로딩 문구/배지 유지, WebGL·Three 로드 실패·컨텍스트 손실 시 2D 스펙 카드 폴백(정책 `restore=false`, `3D 다시 시도`는 새 Renderer), 빈 카테고리 안내, 잘못된 `?id=`/`?cat=` 안내 토스트. `lowfps`는 자동 2D 전환이 아니라 안내 토스트만(느린 기기에서 쇼룸이 사라지지 않게).
- 보존: 상품 59종·파트너스 링크 5종(`AF6108732`)·딥링크(`?sector=&cat=&id=`)·SEO 메타/JSON-LD·`robots.txt`·`sitemap.xml`·Mini3D v1.0.0·Three r160 사본은 바이트 동일.

## SEO · OG · 딥링크 (v3.3 · 2026-12-28)

- **딥링크**: `https://onenieks-maker.github.io/pick/?sector=life&cat=robot`
  - `sector`: `life | digital | field | travel` · `cat`: `hair, air, dehum, vacuum, robot, humidair, laptop, monitor, audio, safety, tools, car, luggage, school, charging`
  - `?cat=robot`만 있으면 소속 섹터를 자동 선택 · `?sector=digital`만 있으면 그 섹터의 첫 카테고리 선택 · `?id=<상품id>`는 상품의 카테고리를 자동 선택하고 해당 상품 카드로 스크롤·플래시합니다.
  - 섹터·카테고리를 바꾸면 `history.replaceState`로 주소창이 `?sector=...&cat=...`로 갱신됩니다(히스토리 항목 추가 없음). 공유 버튼·비교표 요약·상품 요약에는 현재 카테고리/상품 딥링크가 들어갑니다.
  - 잘못된 값은 무시하고 기본값(`life`·`hair`)으로 안전하게 폴백합니다. 기존 `sessionStorage`·`localStorage` 키는 그대로입니다.
- **메타 태그**: `<meta name="description">`, `canonical`, Open Graph(`og:type`·`og:site_name`·`og:locale`·`og:title`·`og:description`·`og:url`·`og:image` 1200×630), Twitter Card(`summary_large_image`), favicon(`assets/favicon.svg`·`assets/apple-touch-icon.png`). `<title>`은 미니앱 탭 이름과 묶여 있어 `주구's Pick · 실용 가전 비교샵` 그대로 유지합니다.
- **JSON-LD**: `WebSite` + `ItemList`(15개 카테고리 이름·순서·딥링크 URL) — `build.py`가 데이터와 일치 여부를 검증합니다.
- **`robots.txt` · `sitemap.xml`**: `build.py`가 `data/products.json`에서 자동 생성합니다(루트 1 + 섹터 4 + 카테고리 15 = 20개 URL, `lastmod 2026-12-28`).
- **대표 이미지**: `assets/og-pick.png` 1200×630 · 생성 스크립트 `../pick_seo_20261228/make_og.py`.

## 4섹터 · 15개 카테고리 · 59종 (`data/products.json`)

| 섹터 | 카테고리 (상품 수) | 합계 |
| --- | --- | --- |
| 🏠 `life` 생활·가전 | 헤어드라이기(4) · 공기청정기(4) · 제습기(4) · 무선청소기(5) · **로봇청소기(4)** · **가습기·에어서큘레이터(3)** | 6개 · 24종 |
| 💻 `digital` 디지털·스마트 | **노트북·태블릿(6)** · **모니터·키보드·마우스(4)** · **무선이어폰·스마트워치(4)** | 3개 · 14종 |
| 🧰 `field` 현장·차량 | **안전화·보호구·마스크(4)** · **측정기·전동공구(4)** · **블랙박스·차량용품(3)** | 3개 · 11종 |
| ✈️ `travel` 여행·입학 | **캐리어·여행 어댑터(3)** · **초등 책가방·입학 선물(4)** · **고속충전기·보조배터리(3)** | 3개 · 10종 |

- v2의 음식물처리기(`food`) 5종과 예정(`planned`) 섹터·`upcoming` 탭은 제거했습니다. 음식·저단가 잡화는 넣지 않습니다.
- 신규 11개 카테고리 38종은 공개 판매가·제조사 공고·가격비교 사이트(다나와·에누리 등) 기준으로 조사해 넣었습니다. 가격은 `priceText`(표시용)·`priceNote`(기준일)에 함께 적습니다.
- 모든 카테고리는 활성 섹터 4개 중 한 곳에 정확히 한 번씩 속해야 하며, `build.py`가 검사합니다.

## 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 화면 전체(HTML + CSS + JS 인라인 · Phase 3 3D 쇼룸/모션/PickAudio · SEO/OG/JSON-LD · 딥링크 · 히스토리 뒤로가기 포함) |
| `manifest.json` | PWA 매니페스트(`주구's Pick · 실용 가전 비교샵` · `standalone` · `#0B0D12` · 아이콘 192/512) |
| `assets/og-pick.png` | OG/Twitter 대표 카드 이미지(1200×630) |
| `assets/favicon.svg` · `assets/icon-192.png` · `assets/icon-512.png` · `assets/apple-touch-icon.png` | 골드 P SVG favicon + 전용 앱 아이콘(쇼핑백·체크 심볼 · 192/512/180px PNG) |
| `robots.txt` · `sitemap.xml` | `build.py`가 생성하는 검색 색인용 파일(Sitemap 20 URL) |
| `assets/mini3d-runtime.js` | 공통 Mini3D v1.0.0 런타임(25KB · Phase 1/2와 동일 사본) |
| `assets/mini3d-runtime-v3.js` | **Mini3D Runtime v3.0.0(기본 사용 · apiLevel 3 · 63.6KB 단일 IIFE)** — v1/v2 API 100% 호환 + `render`·`materials`·`lighting`·`shadows`·`camera`·`anim`·`lod`·`instancing`·`merge`·`cull`·`resources`(scope/leakReport)·`monitor`·`recovery`·`reality` + `targets`/`budgetStatus` |
| `assets/mini3d-runtime-v2.js` | Mini3D Runtime v2.0.0(롤백용 보존 · `?mini3d=2` — 프로파일 4종·레코드별 품질·리소스 트래커) |
| `assets/pick-reality.js` | High 전용 3D 리얼리티 레이어 `PickReality` — 절차적 PMREM 환경맵(`fromScene`)·PBR `CanvasTexture`(대리석·원목·브러시드 금속·래커·무광·아크릴)·접지 AO·노출/조명 밸런스(외부 HDR/CDN 0, Low/Medium 무영향) |
| `vendor/three.min.js` | Three.js r160(1.28MB · 3D 쇼룸을 처음 열 때만 지연 로드) |
| `data/products.json` | **상품 데이터 원본** (가격·스펙·장단점·카테고리·`sectors`) |
| `data/products.js` | `build.py`가 만드는 오프라인 번들(파일로 직접 열거나 미니앱에서도 로드됨) |
| `build.py` | 데이터 검증 + `products.json` → `products.js` 생성 |
| `../jugu-pick-shop-qa/` | Playwright 실측 스크립트·리포트·스크린샷·`build_v3_data.py` (저장소에는 올리지 않음) |

## 파트너스 링크 5종 (v3.1 · 2026-12-27, 쿠팡 파트너스 `AF6108732`)

상품 데이터의 선택 필드 `links.coupang`에 **기본 파트너스 링크**를 넣어 두면, 방문자 모두에게 같은 링크가 적용됩니다(관리자 패널에서 브라우저별로 덮어쓰기 가능).

| 상품 id | 상품 | 파트너스 단축 링크 | 쿠팡 상품번호 |
| --- | --- | --- | --- |
| `laptop-apple-macbook-air-m5-13` | 맥북 에어 13 (M5, 2026 · 16GB·512GB) | `https://link.coupang.com/a/jOwPTja89A` | 9410641464 |
| `school-kangaroo-stunt-dog` | KANGAROO 스턴트 독 로봇 강아지 (화이트) | `https://link.coupang.com/a/jOxyariSPs` | 8563860368 |
| `audio-senotalk-prime-translator` | AI 통역 이어폰 세노톡 프라임 (144개 언어) | `https://link.coupang.com/a/jOxzVwUul2` | 9796235295 |
| `laptop-lg-gram14-i5-1135g7` | LG 그램 14 코어i5 화이트 (11세대·16GB·512GB) | `https://link.coupang.com/a/jOy21yOWiW` | 9608130050 |
| `laptop-lg-grambook-ai15-2026` | LG 그램북 AI 15 (2026 · Ultra5·16GB·512GB) | `https://link.coupang.com/a/jOy4VDzBIW` | 9710533601 |

- 파트너스 링크가 있는 상품: 카드·히어로에 **`파트너스` 배지 + 금색 `파트너스 바로가기` 버튼**(`data-partner="1"`), 보조 버튼은 `네이버에서 보기`.
- 파트너스 링크가 없는 상품: **`네이버 최저가 검색`** 버튼 하나로 연결됩니다(`https://search.naver.com/search.naver?where=shopping&query=<searchQuery>`).
  - 이전에 쓰던 `coupang.com/np/search?q=...` 는 Akamai 보안이 403(“요청하신 페이지의 사용권한이 없습니다”)으로 막아서 **쓰지 않습니다**. `search.shopping.naver.com/search/all` 도 현재 네이버 로그인으로 넘어가므로 쓰지 않습니다.
- 링크 우선순위: 관리자 입력(`localStorage` `pick:aff:<채널>:<상품id>`) → 상품 데이터 `links` → 네이버 검색 폴백.

## 가격·제휴 링크 고치는 법

1. `data/products.json`을 고칩니다. (상품 1개 = `products` 배열의 객체 1개)
   - `priceText` / `priceNote` · `compare`(비교표 3칸) · `specs` · `upkeep` · `upkeepShort` · `pros` / `cons`
   - `tiers`(가성비/중간/프리미엄) · `household`(0~5) · `focus`(0~5) → 조건 추천 점수에 쓰임
   - `searchQuery` → 파트너스 링크가 없을 때 연결되는 네이버 최저가 검색어
   - `links`: `{ "coupang": "https://link.coupang.com/a/..." }` (선택 · 기본 파트너스 링크)
2. `python3 build.py` 실행 → 검증 후 `data/products.js` 재생성
3. 커밋·푸시 (`git add . && git commit -m "..." && git push`) → GitHub Pages 자동 반영 (1~2분)

> 상품을 추가할 때는 `categories[].compareRows` 개수와 각 상품의 `compare` 개수가 같아야 하고, 카테고리는 활성 섹터의 `categories` 배열에 넣어야 합니다. `build.py`가 검사합니다.

## 제휴 링크 설정 (수익화)

헤더 오른쪽 ⚙ 아이콘(또는 푸터의 **🔗 제휴 링크 설정** 버튼)을 누르면 관리자 패널이 열립니다.

- 상품별 **쿠팡 파트너스 URL**(`https://link.coupang.com/a/...`) · **네이버 커넥트 URL**을 붙여넣고 저장 (59종 × 2 = 118칸)
- 저장 위치는 브라우저 `localStorage` (키: `pick:aff:coupang:<상품id>`, `pick:aff:naver:<상품id>`) — **기존 키 그대로 유지**되어 v2에서 저장한 링크도 그대로 적용됩니다
- 비워 두면 상품의 기본 파트너스 링크(`links.coupang`) → 없으면 **네이버 최저가 검색**으로 연결됩니다
- **쿠팡 파트너스 대가성 문구 배너** ON/OFF 토글 (`pick:set:disclosure`)
- **간단 잠금**: 4자리 PIN 설정 (`pick:set:pin`) — 패널을 열 때 PIN을 묻습니다
- 저장 후 바로 상품 카드의 쿠팡/네이버 버튼 링크와 상태 문구가 갱신됩니다

## 블로그·유튜브 공유

- 상품 카드의 **📋 요약 복사** → 상품 1종 요약 텍스트(스펙·유지비·장단점·링크)
- **📋 비교표 요약 복사** → 카테고리 전체 비교표를 네이버 블로그 본문·유튜브 설명란에 붙여넣기 좋은 텍스트로 복사
- 하단에 `주구의 일상이야기`(blog.naver.com/onenieks) · 유튜브 `@akajugu` 링크가 함께 들어갑니다

## 로컬에서 열어보기

```bash
python3 -m http.server 8080
# http://localhost:8080/index.html
```

`index.html`을 파일로 직접 열어도(`file://`) 로컬 `data/products.js`를 읽어 정상 동작합니다. 외부 네트워크 요청은 없습니다.

## QA

```bash
python3 ../jugu-pick-shop-qa/test_shop.py
```

PC 1280×800 · 모바일 390×844에서 콘솔 에러 0, 가로 넘침 0, 4섹터·15카테고리 전수 전환, 카테고리별 카드 3종 이상·TOP3·비교표, 필터·복사·제휴 링크 저장(`localStorage` 키 유지·기존 저장값 호환)·대가성 문구 토글·PIN 잠금·다크 모드·`file://` 오프라인 로드를 실측합니다(총 256개 체크). 결과는 `../jugu-pick-shop-qa/qa_report.json`, 스크린샷은 `../jugu-pick-shop-qa/*.png`.

파트너스 링크 5종·폴백·레이아웃은 별도 스크립트로 검사합니다(총 481개 체크).

```bash
python3 ../jugu-pick-shop-qa/test_partners.py
# → ../jugu-pick-shop-qa/qa_report_partners.json · partner-*.png
```

- 59종 전수: 파트너스 상품은 `파트너스 바로가기`(`link.coupang.com/a/...`, `data-partner="1"`)·`파트너스` 배지·안내 문구, 나머지는 `네이버 최저가 검색`(네이버 검색) CTA 인지
- 모든 카테고리에서 `coupang.com/np/search`·`search.shopping.naver.com/search/all` 링크 0건, 버튼 텍스트 잘림 0
- 관리자 패널 연결 5/118·기본 파트너스 상태 표시, 요약 복사에 파트너스 링크 포함

Phase 3(3D 쇼룸·모션·사운드) 전용 QA:

```bash
python3 ../jugu-pick-shop-qa/test_phase3.py
# → ../jugu-pick-shop-qa/qa_report_phase3.json · phase3-*.png
```

SEO·OG·JSON-LD·robots/sitemap·딥링크 전용 QA:

```bash
python3 ../jugu-pick-shop-qa/test_seo.py
# → ../jugu-pick-shop-qa/qa_report_seo.json · seo-*.png
```

- 정적: meta description·canonical·OG/Twitter·JSON-LD(`WebSite`/`ItemList` 15) 데이터 일치, `assets/og-pick.png` 1200×630, `robots.txt`, `sitemap.xml` 20 URL 유효 XML
- HTTP 200: `/` · `/?sector=life&cat=robot` · `robots.txt` · `sitemap.xml` · `assets/og-pick.png` · `assets/favicon.svg`
- PC 1280×800 · 모바일 390×844: 15개 카테고리 `?sector=&cat=`(15/15) · `?cat=` 단독(15/15) · `?sector=` 단독 · `?id=` 상품 포커스 · 잘못된 값 8종 폴백 · 탭/섹터 전환 URL 동기화(v3.3 당시 `replaceState` → 2026-12-31부터는 아래 「뒤로가기 = 직전 화면 복귀」의 `pushState` 히스토리로 변경) · 공유/요약 복사 딥링크 · 새로고침 유지 · 가로 넘침 0 · 콘솔/페이지/HTTP 오류 0(총 76개 체크)

- PC 1280×800 · 모바일 390×844에서 3D 쇼룸 열기/회전/휠·버튼 확대/핀/색상/자동 회전/2D 보기/닫기, `webglcontextlost` → 즉시 2D → 타임아웃 폴백 → `3D 다시 시도`, 손실→1.6초 내 복구 → 3D 재개, 저FPS 자동 2D 가드, WebGL 미지원 즉시 2D, 20회 반복 진입·회전·종료(RAF 0 · attach 0 · 컨텍스트 생성=해제), PickAudio 기본 음소거·토글·`localStorage` 유지·새로고침 유지, 모션 클래스·`prefers-reduced-motion`, 가로 넘침 0, 콘솔/페이지 오류 0을 실측합니다(총 58개 체크).

> QA 폴더는 페이지 폴더 밖(`work/jugu-pick-shop-qa/`)에 있습니다. 페이지 폴더 안에 두면 미니앱 번들에 스크린샷까지 딸려 들어가기 때문입니다.

## 앱 아이콘 · manifest.json (2026-12-31)

- `주구's Pick` 전용 PWA 아이콘: 딥 네이비(`#0B0D12`) + 샴페인 골드(`#E7C98A`) 톤, 골드 쇼핑백 + 체크(픽) 심볼.
  - `assets/icon-192.png` (192×192) · `assets/icon-512.png` (512×512) · `assets/apple-touch-icon.png` (180×180 · 기존 골드 P PNG 교체)
  - 512 아이콘은 maskable 안전 영역(중심 반지름 80%) 안에 콘텐츠가 들어갑니다.
  - 생성 스크립트: `../pick_icon_20261231/make_icons.py` (Python Pillow · 4x 슈퍼샘플 · 외부 CDN 0)
- `manifest.json`: `name` `"주구's Pick · 실용 가전 비교샵"` · `short_name` `"주구's Pick"` · `start_url` `./` · `display` `standalone` · `theme_color`/`background_color` `#0B0D12` · 아이콘 `any`/`maskable`.
- `index.html` `<head>`: `<link rel="manifest">` · PNG `icon` 192/512 · `apple-touch-icon` 180 · `theme-color` `#0B0D12`.

## 뒤로가기 = 직전 화면 복귀 (2026-12-31)

- 안드로이드 하단 뒤로가기(`popstate`)로 앱을 나가지 않고 **직전 화면으로 돌아갑니다**. 2026-12-25 사용자 원칙(모든 미니웹·GitHub 뒤로가기 = 직전 화면) 반영.
- 히스토리 항목(`history.state.pickHist = 1`): 섹터·카테고리 이동, 필터 변경/조건 초기화, '쉬운 용어로 보기' 펼침, 3D 쇼룸·관리자 패널·복사 시트 모달 열기.
  - **3D 쇼룸이 열려 있으면 뒤로가기 = 쇼룸만 닫고 직전 카테고리 유지** → 한 번 더 뒤로가기 = 직전 섹터/카테고리 복귀.
  - 모달 X·배경·Esc 로 닫으면 `history.back()` 으로 스택을 동기화합니다. 쇼룸 내부 상품 ‹ › 이동은 `replaceState`(뒤로가기는 항상 쇼룸 닫기).
  - 초기 로드/복원은 `replaceState` 만(초기 push 0) · 같은 상태 연속 클릭은 push 0 · 루트(가장 첫 항목)에서만 일반 브라우저 뒤로가기 허용.
  - 화면 이동 중에도 `?three=r188`·`?mini3d=v1` 같은 쿼리 플래그를 URL 에 보존합니다.
- 디버그 API: `window.__PICK__.nav.state()` · `nav.usable()` · `nav.modal()`.
- Playwright 검증(로컬·라이브): `work/pick_icon_20261231/test_pick_local.py`, `work/pick_icon_20261231/test_pick_live.py` — 결과 `work/pick_icon_20261231/out/`.

## PHASE C 파일럿 — Mini3D Runtime v2.0.0 + Three.js r188 전역 번들 (2026-12-31)

`env`·`env7`·`JuGu` 는 건드리지 않고 **pick 1개 저장소에서만** 검증하는 브랜치 `feature/mini3d-v2-three-pilot` 작업입니다. 기본값은 기존과 동일(**r160 + v2 런타임**)이며, 아래 쿼리 플래그로 즉시 A/B·롤백할 수 있습니다.

| 쿼리 플래그 | 로드되는 파일 | 버전 |
|---|---|---|
| (없음, 기본) | `assets/mini3d-runtime-v2.js` + `vendor/three.min.js` | Mini3D 2.0.0 · Three r160(기존 보존) |
| `?three=r170` | `vendor/three.r170.global.min.js` | Three r170 전역 IIFE 번들 |
| `?three=r180` | `vendor/three.r180.global.min.js` | Three r180 |
| `?three=r188` | `vendor/three.r188.global.min.js` | Three r188 (PCFSoftShadowMap → PCFShadowMap 자동 전환) |
| `?mini3d=2` (또는 `?mini3d=v2`) | `assets/mini3d-runtime-v2.js` | Mini3D 2.0.0 (v3 롤백용, 파일 보존) |
| `?mini3d=v1` | `assets/mini3d-runtime.js` | Mini3D 1.0.0 (롤백용, 파일 보존) |

- **외부 CDN 0 · 오프라인 실행**: 세 번들 모두 로컬 파일이며 `window.THREE` 전역을 그대로 제공(기존 앱 코드 무수정).
- **빌드**: `tools/three/build_three_iife.mjs` (esbuild, ESM→IIFE·minify). 산출물 해시·크기는 `tools/three/build_info.json`.
- **r182+ 그림자**: `PCFSoftShadowMap` 이 폐기 경고로 대체되므로 `THREE.REVISION >= 182` 일 때만 `PCFShadowMap` 을 지정(r160~r180 은 기존 `PCFSoftShadowMap` 유지).
- **Mini3D v2**: v1 API 100% 호환 + 프로파일 4종(`industrial-twin`/`game-action`/`game-racing`/`showroom`, `env`/`game`/`shop` 별칭), 레코드별 품질, 명시적 컨텍스트 상태기계(폴백 후 늦은 `restored` 무시), GPU 리소스 트래커(자동 dispose), `getMetrics(id)`/`getMetricsAll()`, `retry`, `destroy`.
- 쇼룸은 v2 에서 `profile:'shop'`(→`showroom`, on-demand 렌더), `recovery:'once'`, `canRestore:()=>false`(G-04 2D 유지 정책 그대로), `resources.trackScene` 사용.

### 테스트

```bash
node tests/mini3d_v2_node_test.mjs          # Mini3D v2 Node 단위 테스트 25건(v1 호환 + V1-01~20 · v2 파일 검증)
node tests/mini3d_v3_node_test.mjs          # Mini3D v3 Node 단위 테스트 44건(v1/v2 호환 25건 이식 + v3 계약·호환·예산·누수 19건)
# 브라우저 실 WebGL 하네스: 로컬 서버에서 tests/mini3d_v2_test.html 열고 window.__M3D2_TEST__ 확인 (26건)
```

CI: `.github/workflows/quality-gate.yml` — push(main) / pull_request 마다 위 Node 단위 테스트(25건)와 `python3 build.py` 재현 빌드(실행 후 저장소 diff 0)를 자동 검사합니다.

파일럿 QA(Playwright Chromium, SwiftShader) 결과·스크린샷: `work/threejs_pilot_20261231/qa/`, 비교 보고서: `downloads/THREEJS_PHASE_C_PICK_파일럿결과_20261231.md`.

### 롤백

1. 기본(플래그 없음)은 r160 + v2 이므로 three 롤백은 플래그를 빼거나 `?mini3d=v1` 만 붙이면 됩니다.
2. 코드 롤백: `git revert <커밋>` 또는 `feature/mini3d-v2-three-pilot` 브랜치를 버리고 `main`(`7e76149`) 유지. `vendor/three.min.js`·`assets/mini3d-runtime.js` 는 삭제하지 않았습니다.

## 3D 리얼리티 업그레이드 3단계 — High 품질 전용 (v3.6 · 2027-01-01)

사용자가 승인한 「3D 리얼리티 업그레이드(High 품질 전용)」 3단계(마지막 단계)로, `ENV` 1단계(`31bad8a`)·`JuGu` 2단계에 이어 `pick` 쇼룸에 High 전용 리얼리티 레이어를 넣었습니다. **High 품질에서만** 동작하며 Low/Medium 은 기존과 동일(리얼리티 비활성·리소스 0·픽셀 동일)합니다.

| 요소 | 구현 (`assets/pick-reality.js` · `window.PickReality`) |
|---|---|
| 절차적 환경맵 | `PMREMGenerator.fromScene()` — 어두운 스튜디오 셸 + 천장 웜 키 소프트박스 + 쿨 필 + 쿨 림 스트립 + 샴페인 골드 액센트 + 갠트리 스포트(HDR 컬러 패널) → `scene.environment` |
| 절차적 PBR 텍스처 | 대리석 바닥(albedo/roughness/bump · 결 vein 도메인 워프), 호두나무 원목 인레이(albedo/roughness/bump · 나이테+섬유), 모델 재질별 마이크로 디테일 — 브러시드 금속(금속 성분 높음)·래커(클리어코트/오렌지필)·무광 그레인·아크릴(투명 유리) bump+roughness `CanvasTexture` |
| 접지 AO | 방사형 그라디언트 AO 데칼을 상품 발자국(`S.modelFoot`)에 맞춰 스케일해 `__pr_ao` 로 부착(모델 교체마다 재부착) |
| 디스플레이 베이스 | 원목 인레이 링(`__pr_wood_inlay` 1.16~1.36R) + 골드 헤어라인 트림(`__pr_gold_trim`) |
| 톤·조명 | `ACESFilmicToneMapping` + `toneMappingExposure 1.08`(기본 1.06) · 웜 키(`#ffe7c6` 2.85) · 쿨 필(`#a8c8ff` 0.55) · 쿨 림(`#8fb2ff` 1.75) · 헤미 0.42 — 원본 값 저장 후 이탈 시 복원 |
| 안전 전환 | `applyShadowQuality(q)` → `PickReality.setHigh(q === 'high')`. High→Medium/Low·컨텍스트 손실·teardown 시 PMREM RT·CanvasTexture·데코·AO 해제 + 재질/바닥/조명/노출 원복. Medium→High·Low→High 재진입 시 환경맵 재생성 |
| 진단 | `window.__PICK__.showroom.state().reality` (= `PickReality.state()`) — active·envIsRT·envBuilt·mats·ao·decor·texOwned·lastError |

- 외부 HDR/CDN 없음: 모든 텍스처는 `document.createElement('canvas')` 절차 생성(100% 로컬·인라인), 새 파일은 `assets/pick-reality.js` 하나(미니앱 동기화·GitHub Pages 모두 로컬 제공).
- 기존 기능 100% 보존: 4섹터 15카테고리 59종·쿠팡 파트너스 링크·필터·검색·딥링크·SEO·2D 폴백·히스토리 뒤로가기·PWA. Low 렌더는 적용 전과 픽셀 동일(before/after diff mean 0.000).
- High 비용(SwiftShader 실측, 헤어드라이기): draw 12→15 · triangle 1,804→2,286(+482, 데코 링 2 + AO 1개) · 텍스처 6→18. Low 는 12/1,804 그대로.
- QA: `work/pick_3d_reality_20270101/` — `out/matrix_all.json`(24/24 PASS), `shots/`(전/후 PC 1280×800·MO 390×844 High/Low), 기존 v3.5 회귀 `qa/test_regress.py` 33/33 PASS, `node tests/mini3d_v2_node_test.mjs` 25/25 PASS.
- 롤백: `index.html` 의 `<script src="assets/pick-reality.js">` 한 줄과 `S.reality` 호출부(6곳)를 빼면 이전 상태로 돌아갑니다(파일은 남겨도 무해).

## 인앱 상품 검색 (v3.7 · 2027-01-01)

- `index.html` 상단(섹터 필 아래·카테고리 탭 바 위)에 59종 통합 검색창(`#productSearch`)을 추가했습니다.
  - **PC 1280px+**: 섹터 필 아래 1행(검색창 + 오른쪽 결과 건수) · **모바일 390px**: 검색창 전체 너비 단독 행, 건수는 아래 줄.
  - **검색 대상**: 상품명·브랜드·모델·포지션·태그라인·카테고리/섹터 이름(키워드). 대소문자·공백 무시 — 소문자로 바꾸고 공백으로 토큰을 나눈 AND 매칭이며, `LG그램`처럼 붙여 쓴 복합어는 2글자 이상 조각으로 나눠 모두 발견되면 일치로 봅니다.
  - 결과는 관련도(브랜드·상품명 우선) 순으로 카테고리 배지·섹터·가격·태그라인을 함께 보여 줍니다. **건수 표시**(`검색 결과 N건` / 빈 검색어 `전체 59종`), 0건이면 안내 문구 + `검색어 지우기` 버튼, 입력창 `✕` 버튼·`Esc`로 지우기.
  - **히스토리 규약**: 검색 입력 자체는 URL·history를 바꾸지 않고(`state.query`), 결과를 누르면 기존 `renderCategory` + `syncUrl()` → `histPushView`/`histSnapshot`(`pickHist:1`) 경로로 해당 상품 카테고리로 이동한 뒤 카드로 스크롤·플래시합니다. 같은 화면이면 중복 push 없음, 뒤로가기 = 직전 화면 복귀. 섹터·탭·필터·하단 바·popstate로 이동하면 검색어가 자동으로 비워집니다.
  - 기존 59종 데이터·제휴 링크·TOP3 추천·필터·비교표·3D 쇼룸(`Mini3D v2`/`pick-reality.js`)·딥링크(`?sector=&cat=&id=`)·`localStorage` 키는 그대로입니다.
- 앱 버전: `window.__PICK__.version = 3.7.0-search`
- QA: `work/pick_search_20270101/qa/test_search.py` — **59/59 PASS**(PC 1280·MO 390·`file://` 오프라인·59종 전수 매칭·오버플로 0·콘솔 에러 0·3D 쇼룸 회귀), 결과 `out/search_qa.json`, 스크린샷 `shots/`.

## Mini3D Runtime v3.0.0 — P0 코어 구축 + Pick 시범 적용 (2027-01-01)

`downloads/JUGU_3D_ENGINE_MASTER_AUDIT_20270101.md` §4 설계에 따라 **Mini3D Runtime v3.0.0**(`apiLevel 3`, 단일 IIFE 파일, ≤64KB, 외부 의존 0)을 구축하고 1순위 시범 앱인 `pick`에 하위호환 적용했습니다.

| 항목 | 내용 |
|---|---|
| 로드 | 기본 `assets/mini3d-runtime-v3.js` · **`?mini3d=2`(또는 `?mini3d=v2`) → v2.0.0 즉시 롤백** · `?mini3d=v1` → v1.0.0 |
| 하위호환 | v1.0.0 + v2.0.0 공개 API·이벤트·메트릭 키·`budgets`/`profiles` 값 100% 보존(어댑터). `version:'3.0.0'`, `apiLevel:3` |
| v3 신규 | `render`(DPR 캡 1.0/1.5/2.0·리사이즈·visibilitychange 정지/복구·on-demand) · `materials`(PBR 프리셋 12종·절차 마이크로 텍스처 캐시·applyPBR) · `lighting`(프리셋 6종·절차 PMREM 환경·시간대 보간·노출) · `shadows`(High 2048/Med 1024/Low off·접지 AO 데칼·reflect) · `camera`(자체 궤도 컨트롤러·감쇠·프리셋·투어·추적·복귀·frameBox·pick) · `anim`(트윈·타임라인·상태기계·AnimationMixer·LIVE/SIM 구분 `bindData`·clock 0.05s 클램프) · `lod`(히스테리시스 15%·force·auto 프록시) · `instancing`(InstancedMesh·상태색·instanceId↔entityId·fromMeshes) · `merge`(재질별 병합·keep/pick/animated/live 자동 제외·전후 리포트) · `cull`(fixBounds·setFrustumCulled·visibilitySet·audit) · `resources.scope`(ref-count)/`disposeScene`/`leakReport`/`stats` · `monitor`(report·budgetStatus·subscribe·mark·1분 timeline) · `recovery`(state·onStateChange·setGrace) · `reality`(High 전용 공통 인터페이스 — Low/Med 비용 0) |
| 목표 예산 | `Mini3D.targets` = High `150 DC / 300,000 TRI / DPR 2.0` · Medium `100 / 150,000 / 1.5` · Low `60 / 50,000 / 1.0` → `getMetrics().budgetStatus`·`monitor.report()`가 판정 |
| 파일 크기 | `assets/mini3d-runtime-v3.js` **63.64KB(65,170B) ≤ 64KB** · 정본 소스 `tools/mini3d/v3/mini3d-runtime-v3.src.js` + `build.mjs`(esbuild minify) |
| 보존 | 기존 `mini3d-runtime.js`(v1)·`mini3d-runtime-v2.js`(v2)·`pick-reality.js` **바이트 동일 동결** · 쇼룸·검색·비교·데이터·UI 변경 0 (스크립트 로더 1줄만 v3 기본으로 교체, `PickReality`와 `Mini3D.reality` 이중 적용 없음) |
| 테스트 | `node tests/mini3d_v3_node_test.mjs` → **44/44 PASS** · `node tests/mini3d_v2_node_test.mjs` → **25/25 PASS** · 정적 계약(≤64KB·금지 패턴 fetch/eval/외부 URL 0) 통과 |

## 차세대 1단계 — 내 보관함 · 비교 이어하기 · 상황별 AI 큐레이터 (v3.8, 2027-01-02)

- **찜(즐겨찾기)**: 상품 카드·1위 추천 히어로·큐레이터의 `☆ 찜` 버튼(`[data-fav-toggle]`) → `localStorage['pick:set:fav']`(상품 id 배열). 상단 `★ 찜 N` 버튼으로 **내 보관함**(찜한 상품 목록 · 개별 해제 · 전체 해제 · 카드에서 3D/이동).
- **최근 본 상품**: 3D 쇼룸 열기(‹ › 이동 포함)·상품 카드로 이동(`data-jump`)·검색 결과 이동(`data-goto-product`)·`?id=` 딥링크에서 자동 기록 → `localStorage['pick:set:recent']`(최대 12개, 최신순). `🕘 최근 본 N` 보관함 탭 · 기록 비우기.
- **비교 이어하기**: 마지막으로 보던 카테고리·조건(예산·가구·중시 포인트)을 `localStorage['pick:set:last']`에 저장. 세션에 조건이 없이 다시 열면(딥링크 없는 기본 주소) 지난 방문 화면을 자동 복원하고 토스트로 안내, 다른 화면으로 이동하면 상단에 `↩ 이어하기` 버튼이 나타나 한 번에 복귀합니다. 보관함 열기/닫기는 히스토리(popstate 뒤로가기)와 연동.
- **상황별 AI 큐레이터(규칙 기반 · 오프라인)**: 카테고리 화면 하단에 6가지 상황 칩 — 💰 가성비 최우선 · 🤫 조용한 침실·서재 · 🧒 아이·반려동물 있는 집 · 🏠 원룸·좁은 공간 · 🛠 오래 쓰는 유지비 · 🎁 선물·첫 구매. 상품 데이터(가격·스펙·장단점·유지비·가구·포인트)만으로 점수를 계산해 1순위와 근거·다른 후보를 보여 줍니다(외부 API·키·네트워크 0). `__PICK__.mybox.curate(catId, scenarioId)`.
- **터치 스와이프**: 모바일에서 카테고리 영역을 좌우로 쓸면 다음/이전 카테고리로 이동(비교표·칩·모달 등 가로 스크롤 영역은 제외, 64px 이상·수평 우세일 때만).
- **호환**: 버전 `__PICK__.version = '3.8.0-mybox'`. 기존 키(`pick:set:*` 설정·세션)와 상품 데이터·Mini3D v3·검색(v3.7)·쇼룸·비교·제휴 링크 로직은 그대로이며, `build.py` 재생성 결과 diff 0.
- **검증**: Playwright 1280×720 · 390×844 — 찜/보관함/최근 본/이어하기 자동 복원·버튼/큐레이터 6상황/스와이프/검색 실측, pageerror 0 · console error 0 · 가로 오버플로 0 · `mini3d_v2_node_test` 25/25 · `mini3d_v3_node_test` 44/44 PASS.
