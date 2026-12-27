# 주구's Pick · 실용 생활가전 비교샵

쿠팡 파트너스 · 네이버 쇼핑 커넥트 제휴 링크를 붙여 수익화하는 **실용 생활가전 큐레이션 페이지**입니다.
국내에서 실제 판매 중인 모델만 골라 스펙·예상 가격대·유지비·장단점을 비교하고, 조건(예산대·가구 형태·중시 포인트)으로 추천합니다.

- 공개 주소(GitHub Pages): <https://onenieks-maker.github.io/pick/>
- 저장소: <https://github.com/onenieks-maker/pick>
- Pickle 미니앱: `주구's Pick · 실용 가전 비교샵` (앱 내 탭)

## 디자인 톤 (v2 · Deep Black App Edition · 2026-12-27)

- 딥 블랙/옵시디언(`#0B0D12` 배경 · `#11151C` 카드 · `#171D27` 추천 카드) + 화이트(`#F5F7FA`) 타이포 + 샴페인 골드(`#E7C98A`) 포인트. 다크 모드에서는 배경이 더 짙어집니다.
- 본문 명암비 8:1 이상, 골드 CTA·가격·1위 배지 10:1 이상(Playwright QA에서 실측 검사).
- 앱형 구조: 상단 **섹터 필**(🏠 생활·가전 · 🧰 현장·안전 · ✈️ 여행·입학 · 💳 금융·절약) → **아이콘+짧은 라벨 카테고리 바** → 첫 화면에 **1위 추천 히어로 카드 + 쿠팡/네이버 버튼**. 모바일 하단 고정 바(추천 · 비교표 · 전체상품 · 공유).
- 관리자용 `🔗 제휴 링크 설정`은 헤더 오른쪽 작은 ⚙ 아이콘과 푸터에만 둡니다.

## 멀티 섹터 (`data/products.json`의 `sectors`)

| id | 이름 | 상태 | 내용 |
| --- | --- | --- | --- |
| `life` | 🏠 생활·가전 | active | 5개 카테고리 · 실제 판매 모델 22종 (기존 그대로) |
| `field` | 🧰 현장·안전 | planned | 예정 테마(보호구·현장 측정기·안전관리 도구·점검 체크리스트) + 블로그·제휴 확장 방향 |
| `travel` | ✈️ 여행·입학 | planned | `upcoming`(여행·입학 준비물) 그룹을 그대로 참조 + 확장 방향 |
| `money` | 💳 금융·절약 | planned | 예정 테마(카드 혜택·통신비·구독 관리·생활비 절약) + 확장 방향 |

`status: "planned"` 섹터에는 상품·가격·제휴 링크를 넣지 않습니다(가짜 상품/가격 금지). 실제 상품 데이터가 준비된 섹터만 `status: "active"`로 바꾸고 `products`에 해당 `category` 상품을 추가하면 기존 추천 엔진·카드·비교표가 그대로 동작합니다.

## 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 화면 전체(HTML + CSS + JS, 외부 리소스 없음) |
| `data/products.json` | **상품 데이터 원본** (가격·스펙·장단점·카테고리·예고 탭·`sectors`) |
| `data/products.js` | `build.py`가 만드는 오프라인 번들(파일로 직접 열거나 미니앱에서도 로드됨) |
| `build.py` | 데이터 검증 + `products.json` → `products.js` 생성 |
| `qa/` | Playwright 실측 스크립트·리포트·스크린샷 (저장소에는 올리지 않음) |

## 가격·제휴 링크 고치는 법

1. `data/products.json`을 고칩니다. (상품 1개 = `products` 배열의 객체 1개)
   - `priceText` / `priceNote` / `priceMid`(숫자) · `compare`(비교표 3칸) · `specs` · `upkeep` · `pros` · `cons`
   - `tiers`(가성비/중간/프리미엄) · `household`(0~5) · `focus`(0~5) → 조건 추천 점수에 쓰임
   - `searchQuery` → 제휴 URL 미입력 시 연결되는 쿠팡/네이버 검색어
2. `python3 build.py` 실행 → 검증 후 `data/products.js` 재생성
3. 커밋·푸시 (`git add . && git commit -m "..." && git push`) → GitHub Pages 자동 반영 (1~2분)

> 상품을 추가할 때는 `categories[].compareRows` 개수와 각 상품의 `compare` 개수가 같아야 합니다. `build.py`가 검사합니다.

## 제휴 링크 설정 (수익화)

페이지 상단/하단의 **🔗 제휴 링크 설정** 버튼을 누르면 관리자 패널이 열립니다.

- 상품별 **쿠팡 파트너스 URL**(`https://link.coupang.com/a/...`) · **네이버 커넥트 URL**을 붙여넣고 저장
- 저장 위치는 브라우저 `localStorage` (키: `pick:aff:coupang:<상품id>`, `pick:aff:naver:<상품id>`) — 저장소에는 링크가 들어가지 않습니다
- 비워 두면 자동으로 해당 모델의 쿠팡/네이버 **검색 링크**로 연결됩니다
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

PC 1280×800 · 모바일 390×844에서 콘솔 에러 0, 가로 넘침 0, 탭·필터·복사·제휴 링크 저장·대가성 문구 토글·PIN 잠금·다크 모드·`file://` 오프라인 로드를 실측하고, v2 검사(딥 블랙 팔레트·WCAG 명암비·섹터 4개 전환·하단 고정 바 이동·above-the-fold 1위 추천 CTA·아이콘 탭)를 함께 확인합니다(총 129개 체크). 결과는 `../jugu-pick-shop-qa/qa_report.json`, 스크린샷은 `../jugu-pick-shop-qa/*.png`.

> QA 폴더는 페이지 폴더 밖(`work/jugu-pick-shop-qa/`)에 있습니다. 페이지 폴더 안에 두면 미니앱 번들에 스크린샷까지 딸려 들어가기 때문입니다.
