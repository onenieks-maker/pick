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
| `index.html` | 화면 전체(HTML + CSS + JS, 외부 리소스 없음) |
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

> QA 폴더는 페이지 폴더 밖(`work/jugu-pick-shop-qa/`)에 있습니다. 페이지 폴더 안에 두면 미니앱 번들에 스크린샷까지 딸려 들어가기 때문입니다.
