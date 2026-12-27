#!/usr/bin/env python3
"""
Doer OS - Closed-Loop Bridge: Website <-> E:\\DoerAI <-> Google Drive Hub <-> Colab Notebook

1. Pulls positively rated interactions & verified corrections from E:\\DoerAI\\data\\interaction_logs.jsonl
   (plus doer_os_website_control_dataset.jsonl and doer_global_dataset.jsonl) into clean PII-scrubbed
   Alpaca + ChatML JSONL files inside E:\\DoerAI\\data\\training\\.
2. Reads lora_model_config.json produced by Colab (from --config-in or E:\\DoerAI\\data\\lora_model_config.json)
   and updates DOER_OS/public/notebook_status.json (zero PII) so https://doerweb.web.app/admin-health
   reflects the latest trained adapter, loss metrics, sample count, and timestamps!

Usage:
  python scripts/bridge_notebook_sync.py
  python scripts/bridge_notebook_sync.py --config-in "C:\\path\\to\\lora_model_config.json"
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
LOCAL_DATA_DIR = Path(r"E:\DoerAI\data")
PUBLIC_STATUS_PATH = ROOT_DIR / "public" / "notebook_status.json"
COLAB_URL = "https://colab.research.google.com/drive/1wjSKoI2teJ4nWgv8SvPCmF3oGkMyP1Iv"
DRIVE_HUB_URL = "https://drive.google.com/drive/folders/1ih6SsCU2kKU23hyEPI-moNrfvYLhLipB"


def read_json(path: Path) -> dict:
    if not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8-sig"))
        return data if isinstance(data, dict) else {}
    except (json.JSONDecodeError, OSError):
        return {}


def main() -> int:
    parser = argparse.ArgumentParser(description="Bridge website logs and Colab notebook outputs.")
    parser.add_argument("--data-dir", type=Path, default=LOCAL_DATA_DIR)
    parser.add_argument("--config-in", type=Path, default=None, help="Downloaded lora_model_config.json from Colab/Drive")
    parser.add_argument("--status-out", type=Path, default=PUBLIC_STATUS_PATH)
    parser.add_argument("--threshold", type=int, default=500)
    args = parser.parse_args()

    out_dir = args.data_dir / "training"
    out_dir.mkdir(parents=True, exist_ok=True)
    log_path = args.data_dir / "interaction_logs.jsonl"
    global_ds = args.data_dir / "doer_global_dataset.jsonl"

    export_cmd = [
        sys.executable,
        str(ROOT_DIR / "scripts" / "export_training_data.py"),
        "--logs", str(log_path),
        "--global-dataset", str(global_ds),
        "--include-global",
        "--out-dir", str(out_dir),
        "--format", "both",
        "--threshold", str(args.threshold),
    ]
    exp_proc = subprocess.run(export_cmd, capture_output=True, text=True, encoding="utf-8")
    if exp_proc.returncode != 0:
        print(exp_proc.stderr or exp_proc.stdout, file=sys.stderr)
        return 1
    manifest = json.loads(exp_proc.stdout)

    # Include website-control dataset sample count cleanly
    wc_path = args.data_dir / "doer_os_website_control_dataset.jsonl"
    wc_count = 0
    if wc_path.exists():
        wc_count = sum(1 for ln in wc_path.read_text(encoding="utf-8").splitlines() if ln.strip())

    # Load notebook output config (either freshly downloaded --config-in or existing local copy)
    cfg_path = args.data_dir / "lora_model_config.json"
    if args.config_in and args.config_in.exists():
        incoming = read_json(args.config_in)
        if incoming.get("activeAdapter"):
            cfg_path.write_text(json.dumps(incoming, indent=2), encoding="utf-8")
    lora_cfg = read_json(cfg_path)

    total_samples = int(manifest.get("exportedSamples", 0)) + wc_count
    public_status = {
        "schemaVersion": "doer.notebook-sync.v1",
        "status": lora_cfg.get("status") or ("ready_for_colab_training" if total_samples > 0 else "collecting_samples"),
        "activeAdapter": lora_cfg.get("activeAdapter") or "base-model (awaiting first promoted adapter)",
        "baseModel": lora_cfg.get("baseModel") or "Qwen/Qwen2.5-1.5B-Instruct",
        "sampleCount": max(total_samples, int(lora_cfg.get("sampleCount") or 0)),
        "loraThreshold": args.threshold,
        "metrics": lora_cfg.get("metrics") or None,
        "lastLoraUpdateAt": lora_cfg.get("lastLoraUpdateAt") or None,
        "lastSyncedAt": datetime.now(timezone.utc).isoformat(),
        "driveHubUrl": DRIVE_HUB_URL,
        "colabUrl": COLAB_URL,
        "datasets": [
            name for name, p in [
                ("doer_os_website_control_dataset.jsonl", wc_path),
                ("doer_global_dataset.jsonl", global_ds),
                ("doer_lora_chatml.jsonl", out_dir / "doer_lora_chatml.jsonl"),
            ] if p.exists()
        ],
    }

    args.status_out.parent.mkdir(parents=True, exist_ok=True)
    args.status_out.write_text(json.dumps(public_status, indent=2), encoding="utf-8")
    print(json.dumps({"ok": True, "statusOut": str(args.status_out), "status": public_status}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
