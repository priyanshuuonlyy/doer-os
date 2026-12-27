#!/usr/bin/env python3
"""
Doer OS - Automated Training Data Exporter (Alpaca & ChatML JSONL)

Pulls ONLY positively rated interactions (rating == "up" / >= 1) and verified
user corrections from anonymized interaction logs (and optionally Firestore
JSON exports or the global dataset), applies defense-in-depth PII masking,
deduplicates samples, and exports Alpaca and/or ChatML JSONL files.

Usage:
  python scripts/export_training_data.py
  python scripts/export_training_data.py --format both --threshold 500 --dry-run
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterable, List, Tuple

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_LOG_PATH = ROOT_DIR / "backend" / "src" / "data" / "interaction_logs.jsonl"
DEFAULT_GLOBAL_DATASET = ROOT_DIR / "backend" / "src" / "data" / "doer_global_dataset.jsonl"
DEFAULT_OUT_DIR = ROOT_DIR / "backend" / "src" / "data" / "training"
DEFAULT_SYSTEM_PROMPT = (
    "You are Doer, a concise, accurate, privacy-safe AI operator inside Doer OS."
)

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
BEARER_RE = re.compile(r"\b(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}", re.IGNORECASE)
API_KEY_RE = re.compile(
    r"\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{16,})\b"
)
QUERY_SECRET_RE = re.compile(
    r"([?&](?:api_?key|token|access_token|secret|password|auth)=)[^&\s]+",
    re.IGNORECASE,
)
SSN_RE = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
AADHAAR_RE = re.compile(r"\b\d{4}[\s-]\d{4}[\s-]\d{4}\b")
CARD_RE = re.compile(r"\b(?:\d[ -]*?){13,19}\b")
PHONE_RE = re.compile(r"(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\b\d{3,5}[\s.-]?\d{3,5}[\s.-]?\d{2,4}\b")
IPV4_RE = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")


def _mask_digits(match: re.Match[str], low: int, high: int, replacement: str) -> str:
    raw = match.group(0)
    digits = re.sub(r"\D", "", raw)
    return replacement if low <= len(digits) <= high else raw


def _mask_ipv4(match: re.Match[str]) -> str:
    raw = match.group(0)
    try:
        octets = [int(part) for part in raw.split(".")]
        return "[REDACTED_IP]" if all(0 <= n <= 255 for n in octets) else raw
    except ValueError:
        return raw


def mask_pii(text: str) -> str:
    """Defense-in-depth PII & credential scrubber."""
    if not text:
        return ""
    out = QUERY_SECRET_RE.sub(r"\1[REDACTED]", text)
    out = BEARER_RE.sub(r"\1[REDACTED_TOKEN]", out)
    out = API_KEY_RE.sub("[REDACTED_TOKEN]", out)
    out = EMAIL_RE.sub("[REDACTED_EMAIL]", out)
    out = CARD_RE.sub(lambda m: _mask_digits(m, 13, 19, "[REDACTED_CARD]"), out)
    out = SSN_RE.sub("[REDACTED_ID]", out)
    out = AADHAAR_RE.sub("[REDACTED_ID]", out)
    out = PHONE_RE.sub(lambda m: _mask_digits(m, 10, 15, "[REDACTED_PHONE]"), out)
    out = IPV4_RE.sub(_mask_ipv4, out)
    return out


def clean_text(text: Any, max_len: int = 4000) -> str:
    if not isinstance(text, str):
        return ""
    collapsed = re.sub(r"\s+", " ", text).strip()
    return mask_pii(collapsed)[:max_len]


def is_positive_rating(rating: Any) -> bool:
    if rating is None:
        return False
    val = str(rating).strip().lower()
    return val in {"up", "positive", "thumbs_up", "1", "true"}


def iter_jsonl(path: Path) -> Iterable[Dict[str, Any]]:
    if not path.exists():
        return
    with path.open("r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            try:
                record = json.loads(line)
                if isinstance(record, dict):
                    yield record
            except json.JSONDecodeError:
                continue


def iter_firestore_export(path: Path) -> Iterable[Dict[str, Any]]:
    if not path.exists():
        return
    with path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)
    items = data if isinstance(data, list) else data.get("documents", [])
    for item in items:
        if isinstance(item, dict):
            yield item


def extract_qualified_samples(
    log_path: Path,
    firestore_export: Path | None = None,
    include_global_dataset: bool = False,
    global_dataset_path: Path = DEFAULT_GLOBAL_DATASET,
) -> Tuple[List[Dict[str, str]], Dict[str, int]]:
    stats = {
        "total_scanned": 0,
        "positive_rated": 0,
        "verified_corrections": 0,
        "global_dataset_included": 0,
        "rejected_negative_or_unrated": 0,
        "duplicates_removed": 0,
        "rejected_too_short": 0,
    }
    samples: List[Dict[str, str]] = []
    seen_hashes = set()

    def consider(query: str, target: str, context_text: str, source_tag: str) -> None:
        q = clean_text(query, max_len=1000)
        a = clean_text(target, max_len=4000)
        ctx = clean_text(context_text, max_len=1000)

        if len(q) < 4 or len(a) < 8:
            stats["rejected_too_short"] += 1
            return

        digest = hashlib.sha256(f"{q.lower()}||{a.lower()}".encode("utf-8")).hexdigest()
        if digest in seen_hashes:
            stats["duplicates_removed"] += 1
            return
        seen_hashes.add(digest)

        samples.append(
            {
                "instruction": q,
                "input": ctx,
                "output": a,
                "source": source_tag,
            }
        )

    def handle_record(record: Dict[str, Any]) -> None:
        stats["total_scanned"] += 1
        query = record.get("query") or record.get("instruction") or ""
        correction = record.get("correction")
        response = record.get("response") or record.get("output") or ""
        rating = record.get("rating")
        raw_ctx = record.get("context_used") or record.get("contextUsed") or []
        if isinstance(raw_ctx, list):
            ctx = " | ".join(str(x) for x in raw_ctx[:2])
        else:
            ctx = str(raw_ctx)

        if isinstance(correction, str) and correction.strip():
            stats["verified_corrections"] += 1
            consider(str(query), correction, ctx, "verified_correction")
        elif is_positive_rating(rating):
            stats["positive_rated"] += 1
            consider(str(query), str(response), ctx, "positive_feedback")
        else:
            stats["rejected_negative_or_unrated"] += 1

    for rec in iter_jsonl(log_path):
        handle_record(rec)

    if firestore_export:
        for rec in iter_firestore_export(firestore_export):
            handle_record(rec)

    if include_global_dataset:
        for rec in iter_jsonl(global_dataset_path):
            q = rec.get("instruction") or rec.get("query") or ""
            a = rec.get("output") or rec.get("response") or ""
            if q and a:
                stats["global_dataset_included"] += 1
                consider(str(q), str(a), "", "global_dataset")

    return samples, stats


def to_alpaca_record(sample: Dict[str, str]) -> Dict[str, str]:
    return {
        "instruction": sample["instruction"],
        "input": sample["input"],
        "output": sample["output"],
    }


def to_chatml_record(sample: Dict[str, str], system_prompt: str) -> Dict[str, Any]:
    user_content = (
        f"Context:\n{sample['input']}\n\nQuery:\n{sample['instruction']}"
        if sample["input"]
        else sample["instruction"]
    )
    return {
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
            {"role": "assistant", "content": sample["output"]},
        ]
    }


def write_jsonl(path: Path, rows: List[Dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as handle:
        for row in rows:
            handle.write(json.dumps(row, ensure_ascii=False) + "\n")


def compute_dataset_hash(samples: List[Dict[str, str]]) -> str:
    h = hashlib.sha256()
    for sample in samples:
        h.update(sample["instruction"].encode("utf-8"))
        h.update(b"\x00")
        h.update(sample["output"].encode("utf-8"))
        h.update(b"\n")
    return h.hexdigest()[:16]


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Export positively rated interactions & verified corrections for LoRA training."
    )
    parser.add_argument("--logs", type=Path, default=DEFAULT_LOG_PATH)
    parser.add_argument("--firestore-export", type=Path, default=None)
    parser.add_argument("--include-global", action="store_true")
    parser.add_argument("--global-dataset", type=Path, default=DEFAULT_GLOBAL_DATASET)
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR)
    parser.add_argument("--format", choices=["alpaca", "chatml", "both"], default="both")
    parser.add_argument("--threshold", type=int, default=500)
    parser.add_argument("--system-prompt", type=str, default=DEFAULT_SYSTEM_PROMPT)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    samples, stats = extract_qualified_samples(
        log_path=args.logs,
        firestore_export=args.firestore_export,
        include_global_dataset=args.include_global,
        global_dataset_path=args.global_dataset,
    )

    exported_count = len(samples)
    ready_for_lora = exported_count >= args.threshold
    dataset_hash = compute_dataset_hash(samples)
    timestamp = datetime.now(timezone.utc).isoformat()

    manifest: Dict[str, Any] = {
        "generatedAt": timestamp,
        "datasetHash": dataset_hash,
        "format": args.format,
        "exportedSamples": exported_count,
        "threshold": args.threshold,
        "readyForLora": ready_for_lora,
        "dryRun": args.dry_run,
        "stats": stats,
        "outputs": {},
    }

    if not args.dry_run:
        args.out_dir.mkdir(parents=True, exist_ok=True)
        if args.format in ("alpaca", "both"):
            alpaca_path = args.out_dir / "doer_lora_alpaca.jsonl"
            write_jsonl(alpaca_path, [to_alpaca_record(s) for s in samples])
            manifest["outputs"]["alpaca"] = str(alpaca_path)

        if args.format in ("chatml", "both"):
            chatml_path = args.out_dir / "doer_lora_chatml.jsonl"
            write_jsonl(chatml_path, [to_chatml_record(s, args.system_prompt) for s in samples])
            manifest["outputs"]["chatml"] = str(chatml_path)

        manifest_path = args.out_dir / "export_manifest.json"
        with manifest_path.open("w", encoding="utf-8") as handle:
            json.dump(manifest, handle, indent=2)
        manifest["outputs"]["manifest"] = str(manifest_path)

    print(json.dumps(manifest, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
