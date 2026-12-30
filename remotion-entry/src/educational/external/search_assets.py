#!/usr/bin/env python3
"""Search the Stickman Studio external educational asset catalog (stdlib only).

Examples:
  python3 search_assets.py beaker
  python3 search_assets.py "line chart" --type components
  python3 search_assets.py --category scientific-graph-icon --limit 5
  python3 search_assets.py gear --json
  python3 search_assets.py modern --type reusable
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

CATALOG = Path(__file__).resolve().parent / "catalog.json"


def load_catalog() -> dict:
    return json.loads(CATALOG.read_text(encoding="utf-8"))


def score(entry: dict, terms: list[str]) -> int:
    if not terms:
        return 1
    haystack_parts = [
        entry.get("id", ""),
        entry.get("name", ""),
        entry.get("category", ""),
        entry.get("description", ""),
        entry.get("usage", ""),
        str(entry.get("usage_example", "")),
        " ".join(entry.get("renderer_compatibility", [])),
        " ".join(entry.get("dependencies", [])),
        " ".join(entry.get("keywords", [])),
    ]
    text = " ".join(haystack_parts).lower()
    return sum(1 for term in terms if term in text)


def search(query: str = "", kind: str = "all", category: str = "", limit: int = 20) -> list[dict]:
    catalog = load_catalog()
    entries: list[dict] = []
    if kind in ("all", "assets"):
        entries.extend({"kind": "asset", **a} for a in catalog.get("assets", []))
    if kind in ("all", "components", "reusable"):
        entries.extend({"kind": "component", **c} for c in catalog.get("components", []))
        entries.extend(
            {"kind": "reusable_component", **c}
            for c in catalog.get("reusable_components", [])
        )
    terms = [t for t in query.lower().split() if t]
    results = []
    for entry in entries:
        if category and entry.get("category") != category:
            continue
        value = score(entry, terms)
        if terms and value == 0:
            continue
        results.append((value, entry))
    results.sort(key=lambda item: (-item[0], item[1]["id"]))
    return [entry for _, entry in results[:limit]]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("query", nargs="*", help="search terms (all terms must match; empty lists recent/all)")
    parser.add_argument(
        "--type", choices=("all", "assets", "components", "reusable"), default="all"
    )
    parser.add_argument("--category", default="")
    parser.add_argument("--limit", type=int, default=20)
    parser.add_argument("--json", action="store_true", help="print full JSON records")
    args = parser.parse_args()

    results = search(" ".join(args.query), args.type, args.category, args.limit)
    if args.json:
        print(json.dumps(results, ensure_ascii=False, indent=2))
    else:
        if not results:
            print("No matching assets. Try fewer or broader terms, or --type components.")
            return 1
        for entry in results:
            print(f"{entry['id']}  [{entry['category']}]  {entry['name']}")
            print(f"  path: {entry['path']}")
            print(
                f"  license: {entry.get('license', 'Stickman Studio original')}  "
                f"attribution: {str(entry.get('attribution', ''))[:160]}"
            )
            if entry.get("renderer_compatibility"):
                print("  renderers: " + ", ".join(entry["renderer_compatibility"]))
            if entry["kind"] in ("component", "reusable_component") and entry.get("usage"):
                print("  usage: " + entry["usage"].replace("\n", " | "))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
