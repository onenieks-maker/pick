#!/usr/bin/env python3
"""주구's Pick — 데이터 빌드 스크립트

data/products.json (원본)을 검증하고, 미니앱·GitHub Pages에서
오프라인으로 바로 읽히는 data/products.js 를 생성합니다.

사용법:
    python3 build.py
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "data" / "products.json"
OUT = ROOT / "data" / "products.js"

REQUIRED_PRODUCT_FIELDS = [
    "id", "category", "tier", "position", "brand", "name", "model",
    "priceText", "searchQuery", "tagline", "compare", "specs",
    "upkeep", "upkeepShort", "pros", "cons", "tiers", "household", "focus",
]


def validate(data: dict) -> list[str]:
    errors: list[str] = []
    cats = data.get("categories", [])
    cat_ids = [c.get("id") for c in cats]
    if len(cat_ids) != len(set(cat_ids)):
        errors.append("category id 중복")

    filters = data.get("filters", {})
    budget_opts = filters.get("budget", [])
    household_opts = filters.get("household", [])
    focus_opts = filters.get("focus", [])

    products = data.get("products", [])
    seen: set[str] = set()
    per_cat = {cid: 0 for cid in cat_ids}

    for p in products:
        pid = p.get("id", "<no-id>")
        if pid in seen:
            errors.append(f"product id 중복: {pid}")
        seen.add(pid)

        for field in REQUIRED_PRODUCT_FIELDS:
            if field not in p or p[field] in (None, "", []):
                errors.append(f"{pid}: 필수 필드 누락/빈값 -> {field}")

        if p.get("category") not in per_cat:
            errors.append(f"{pid}: 알 수 없는 category -> {p.get('category')}")
        else:
            per_cat[p["category"]] += 1

        cat = next((c for c in cats if c.get("id") == p.get("category")), None)
        if cat is not None:
            rows = cat.get("compareRows", [])
            if len(p.get("compare", [])) != len(rows):
                errors.append(f"{pid}: compare 항목 수({len(p.get('compare', []))}) != compareRows({len(rows)})")

        for t in p.get("tiers", []):
            if t not in budget_opts:
                errors.append(f"{pid}: tiers 값 '{t}' 이 필터 옵션에 없음")
        for h in household_opts:
            if h not in p.get("household", {}):
                errors.append(f"{pid}: household '{h}' 점수 누락")
        for f in focus_opts:
            if f not in p.get("focus", {}):
                errors.append(f"{pid}: focus '{f}' 점수 누락")
        if p.get("tier") not in p.get("tiers", []):
            errors.append(f"{pid}: 대표 tier '{p.get('tier')}' 가 tiers 배열에 없음")

    for cid, n in per_cat.items():
        if n < 3:
            errors.append(f"카테고리 {cid}: 상품 {n}개 (최소 3개 필요)")

    if len(products) < 15:
        errors.append(f"전체 상품 {len(products)}개 (최소 15개 필요)")

    return errors


def main() -> int:
    try:
        raw = SRC.read_text(encoding="utf-8")
        data = json.loads(raw)
    except Exception as exc:  # noqa: BLE001
        print(f"[FAIL] products.json 읽기/파싱 실패: {exc}", file=sys.stderr)
        return 1

    errors = validate(data)
    if errors:
        print("[FAIL] 검증 실패:", file=sys.stderr)
        for e in errors:
            print("  -", e, file=sys.stderr)
        return 1

    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:12]
    payload = json.dumps(data, ensure_ascii=False, indent=2)
    js = (
        "/* 자동 생성 파일 — 직접 고치지 말고 data/products.json을 고친 뒤 `python3 build.py`를 실행하세요 */\n"
        f"/* source-sha256: {digest} */\n"
        f"window.JUGU_PICK_DATA = {payload};\n"
    )
    OUT.write_text(js, encoding="utf-8")

    cats = ", ".join(f"{c['name']} {sum(1 for p in data['products'] if p['category'] == c['id'])}종" for c in data["categories"])
    print(f"[OK] {OUT.relative_to(ROOT)} 생성 · 상품 {len(data['products'])}종 · {cats}")
    print(f"     sha256 {digest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
