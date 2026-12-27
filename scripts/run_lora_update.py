#!/usr/bin/env python3
"""
Doer OS - Automated LoRA Micro-Update Pipeline with Validation & Rollback

Checks whether enough new high-quality samples have accumulated (default: 500),
backs up the current active adapter and config for instant rollback, optionally
runs lightweight PEFT LoRA fine-tuning (when torch/transformers/peft/datasets/trl
are installed), validates the candidate adapter before promoting it, and updates
backend/src/data/lora_model_config.json (read by /admin-health).

Usage:
  python scripts/run_lora_update.py --dry-run
  python scripts/run_lora_update.py --min-samples 500 --base-model Qwen/Qwen2.5-1.5B-Instruct
  python scripts/run_lora_update.py --rollback latest
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Tuple

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "backend" / "src" / "data"
DEFAULT_DATASET_PATH = DATA_DIR / "training" / "doer_lora_chatml.jsonl"
DEFAULT_MANIFEST_PATH = DATA_DIR / "training" / "export_manifest.json"
DEFAULT_ADAPTERS_DIR = DATA_DIR / "adapters"
DEFAULT_BACKUPS_DIR = DEFAULT_ADAPTERS_DIR / "backups"
DEFAULT_CONFIG_PATH = DATA_DIR / "lora_model_config.json"

REQUIRED_ML_PACKAGES = ("torch", "transformers", "peft", "datasets")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def utc_stamp() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def read_json(path: Path) -> Dict[str, Any]:
    if not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (json.JSONDecodeError, OSError):
        return {}


def write_json(path: Path, payload: Dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2), encoding="utf-8")


def count_jsonl_rows(path: Path) -> int:
    if not path.exists():
        return 0
    count = 0
    with path.open("r", encoding="utf-8") as handle:
        for line in handle:
            if line.strip():
                count += 1
    return count


def validate_jsonl_dataset(path: Path, max_errors: int = 5) -> Tuple[bool, int, List[str]]:
    """Validates ChatML or Alpaca JSONL formatting before launching fine-tuning."""
    if not path.exists():
        return False, 0, [f"Dataset file not found: {path}"]

    valid_rows = 0
    errors: List[str] = []
    with path.open("r", encoding="utf-8") as handle:
        for lineno, raw in enumerate(handle, start=1):
            raw = raw.strip()
            if not raw:
                continue
            try:
                obj = json.loads(raw)
            except json.JSONDecodeError as exc:
                errors.append(f"Line {lineno}: invalid JSON ({exc.msg})")
                if len(errors) >= max_errors:
                    break
                continue

            is_chatml = isinstance(obj.get("messages"), list) and len(obj["messages"]) >= 2
            is_alpaca = bool(obj.get("instruction")) and bool(obj.get("output"))
            if is_chatml or is_alpaca:
                valid_rows += 1
            else:
                errors.append(f"Line {lineno}: missing ChatML messages or Alpaca instruction/output")
                if len(errors) >= max_errors:
                    break

    return len(errors) == 0 and valid_rows > 0, valid_rows, errors


def check_ml_dependencies() -> List[str]:
    return [pkg for pkg in REQUIRED_ML_PACKAGES if importlib.util.find_spec(pkg) is None]


def backup_active_state(
    config_path: Path,
    backups_dir: Path,
    stamp: str,
) -> Path | None:
    """Backs up the active adapter directory and model config before any swap."""
    cfg = read_json(config_path)
    active_adapter = cfg.get("activeAdapterPath")
    backup_root = backups_dir / stamp
    backup_created = False

    if config_path.exists():
        backup_root.mkdir(parents=True, exist_ok=True)
        shutil.copy2(config_path, backup_root / "lora_model_config.json")
        backup_created = True

    if active_adapter:
        adapter_path = Path(active_adapter)
        if adapter_path.exists() and adapter_path.is_dir():
            backup_root.mkdir(parents=True, exist_ok=True)
            shutil.copytree(adapter_path, backup_root / "adapter", dirs_exist_ok=True)
            backup_created = True

    return backup_root if backup_created else None


def restore_backup(
    backup_selector: str,
    backups_dir: Path,
    config_path: Path,
) -> Dict[str, Any]:
    if not backups_dir.exists():
        return {"ok": False, "status": "no_backups_found", "backupsDir": str(backups_dir)}

    candidates = sorted(p for p in backups_dir.iterdir() if p.is_dir())
    if not candidates:
        return {"ok": False, "status": "no_backups_found", "backupsDir": str(backups_dir)}

    target = candidates[-1] if backup_selector == "latest" else backups_dir / backup_selector
    if not target.exists():
        return {"ok": False, "status": "backup_not_found", "requested": backup_selector}

    saved_cfg = target / "lora_model_config.json"
    if saved_cfg.exists():
        restored_cfg = read_json(saved_cfg)
        restored_cfg["status"] = "rolled_back"
        restored_cfg["lastRollbackAt"] = utc_now_iso()
        restored_cfg["rolledBackFrom"] = target.name
        write_json(config_path, restored_cfg)

    return {
        "ok": True,
        "status": "rolled_back",
        "backupRestored": target.name,
        "configPath": str(config_path),
    }


def validate_candidate_adapter(candidate_dir: Path) -> Tuple[bool, List[str]]:
    """Checks adapter integrity before allowing active pointer swap."""
    issues: List[str] = []
    if not candidate_dir.exists() or not candidate_dir.is_dir():
        return False, [f"Candidate adapter directory missing: {candidate_dir}"]

    config_file = candidate_dir / "adapter_config.json"
    if not config_file.exists():
        issues.append("Missing adapter_config.json")
    else:
        parsed = read_json(config_file)
        if not parsed or "r" not in parsed:
            issues.append("Invalid adapter_config.json (missing LoRA rank 'r')")

    weight_files = list(candidate_dir.glob("*.safetensors")) + list(candidate_dir.glob("*.bin"))
    if not weight_files:
        issues.append("Missing adapter weight files (.safetensors or .bin)")
    elif all(f.stat().st_size == 0 for f in weight_files):
        issues.append("Adapter weight file(s) are empty (0 bytes)")

    return len(issues) == 0, issues


def train_lora_adapter(
    dataset_path: Path,
    candidate_dir: Path,
    base_model: str,
    lora_r: int,
    lora_alpha: int,
    epochs: int,
    max_seq_len: int,
) -> Dict[str, Any]:
    """Executes lightweight LoRA SFT when ML packages are installed."""
    import torch  # type: ignore
    from datasets import load_dataset  # type: ignore
    from peft import LoraConfig, get_peft_model  # type: ignore
    from transformers import (  # type: ignore
        AutoModelForCausalLM,
        AutoTokenizer,
        DataCollatorForLanguageModeling,
        Trainer,
        TrainingArguments,
    )

    candidate_dir.mkdir(parents=True, exist_ok=True)
    raw_ds = load_dataset("json", data_files=str(dataset_path), split="train")
    split = raw_ds.train_test_split(test_size=min(0.1, max(0.05, 1 / max(len(raw_ds), 10))), seed=42)

    tokenizer = AutoTokenizer.from_pretrained(base_model)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    def format_example(ex: Dict[str, Any]) -> Dict[str, str]:
        if "messages" in ex and isinstance(ex["messages"], list):
            text = "\n".join(f"<|{m['role']}|>\n{m['content']}" for m in ex["messages"])
        else:
            inp = f"\n{ex.get('input', '')}" if ex.get("input") else ""
            text = f"### Instruction:\n{ex.get('instruction', '')}{inp}\n\n### Response:\n{ex.get('output', '')}"
        return {"text": text}

    def tokenize(batch: Dict[str, List[str]]) -> Dict[str, Any]:
        return tokenizer(batch["text"], truncation=True, max_length=max_seq_len, padding="max_length")

    train_tok = split["train"].map(format_example).map(tokenize, batched=True)
    eval_tok = split["test"].map(format_example).map(tokenize, batched=True)

    dtype = torch.float16 if torch.cuda.is_available() else torch.float32
    model = AutoModelForCausalLM.from_pretrained(base_model, torch_dtype=dtype)
    peft_config = LoraConfig(
        r=lora_r,
        lora_alpha=lora_alpha,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=["q_proj", "v_proj"],
    )
    model = get_peft_model(model, peft_config)

    import inspect
    eval_key = "eval_strategy" if "eval_strategy" in inspect.signature(TrainingArguments.__init__).parameters else "evaluation_strategy"
    ta_kwargs: Dict[str, Any] = {
        "output_dir": str(candidate_dir / "checkpoints"),
        "per_device_train_batch_size": 1,
        "gradient_accumulation_steps": 4,
        "num_train_epochs": epochs,
        "learning_rate": 2e-4,
        "logging_steps": 10,
        eval_key: "epoch",
        "save_strategy": "no",
        "fp16": torch.cuda.is_available(),
        "report_to": [],
    }
    args = TrainingArguments(**ta_kwargs)
    trainer = Trainer(
        model=model,
        args=args,
        train_dataset=train_tok,
        eval_dataset=eval_tok,
        data_collator=DataCollatorForLanguageModeling(tokenizer=tokenizer, mlm=False),
    )
    train_result = trainer.train()
    eval_metrics = trainer.evaluate()
    model.save_pretrained(str(candidate_dir))
    tokenizer.save_pretrained(str(candidate_dir))

    return {
        "trainLoss": float(train_result.training_loss),
        "evalLoss": float(eval_metrics.get("eval_loss", 0.0)),
    }


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Trigger lightweight LoRA update when threshold is reached, with validation & rollback."
    )
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET_PATH)
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST_PATH)
    parser.add_argument("--adapters-dir", type=Path, default=DEFAULT_ADAPTERS_DIR)
    parser.add_argument("--backups-dir", type=Path, default=DEFAULT_BACKUPS_DIR)
    parser.add_argument("--config", type=Path, default=DEFAULT_CONFIG_PATH)
    parser.add_argument("--min-samples", type=int, default=500)
    parser.add_argument("--base-model", type=str, default="Qwen/Qwen2.5-1.5B-Instruct")
    parser.add_argument("--lora-r", type=int, default=8)
    parser.add_argument("--lora-alpha", type=int, default=16)
    parser.add_argument("--epochs", type=int, default=1)
    parser.add_argument("--max-seq-len", type=int, default=512)
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--rollback", type=str, default=None, help="Restore 'latest' or a backup timestamp ID")
    args = parser.parse_args(argv)

    if args.rollback:
        result = restore_backup(args.rollback, args.backups_dir, args.config)
        print(json.dumps(result, indent=2))
        return 0 if result["ok"] else 1

    manifest = read_json(args.manifest)
    valid_ds, row_count, ds_errors = validate_jsonl_dataset(args.dataset)
    if args.dataset.exists() and not valid_ds:
        report = {
            "ok": False,
            "status": "dataset_validation_failed",
            "errors": ds_errors,
            "dataset": str(args.dataset),
        }
        print(json.dumps(report, indent=2))
        return 1

    sample_count = row_count if args.dataset.exists() else int(manifest.get("exportedSamples", 0))
    previous_cfg = read_json(args.config)

    if sample_count < args.min_samples and not args.force:
        report = {
            "ok": True,
            "status": "waiting_for_threshold",
            "sampleCount": sample_count,
            "minSamples": args.min_samples,
            "samplesNeeded": args.min_samples - sample_count,
            "activeAdapter": previous_cfg.get("activeAdapter", "base-model (no adapter promoted)"),
            "timestamp": utc_now_iso(),
        }
        print(json.dumps(report, indent=2))
        return 0

    missing_ml = check_ml_dependencies()
    if args.dry_run:
        report = {
            "ok": True,
            "status": "dry_run_ready" if not missing_ml else "dry_run_missing_ml_deps",
            "sampleCount": sample_count,
            "minSamples": args.min_samples,
            "baseModel": args.base_model,
            "loraConfig": {"r": args.lora_r, "alpha": args.lora_alpha, "epochs": args.epochs},
            "missingPackages": missing_ml,
            "wouldBackup": str(args.backups_dir),
            "timestamp": utc_now_iso(),
        }
        print(json.dumps(report, indent=2))
        return 0

    if missing_ml:
        report = {
            "ok": True,
            "status": "skipped_missing_ml_deps",
            "missingPackages": missing_ml,
            "hint": "Install GPU/ML dependencies on training worker: pip install torch transformers peft datasets",
            "sampleCount": sample_count,
            "timestamp": utc_now_iso(),
        }
        print(json.dumps(report, indent=2))
        return 0

    stamp = utc_stamp()
    backup_path = backup_active_state(args.config, args.backups_dir, stamp)
    candidate_dir = args.adapters_dir / f"doer-lora-{stamp}"

    try:
        train_metrics = train_lora_adapter(
            dataset_path=args.dataset,
            candidate_dir=candidate_dir,
            base_model=args.base_model,
            lora_r=args.lora_r,
            lora_alpha=args.lora_alpha,
            epochs=args.epochs,
            max_seq_len=args.max_seq_len,
        )
    except Exception as exc:
        report = {
            "ok": False,
            "status": "training_failed_preserved_active",
            "error": str(exc),
            "backupPath": str(backup_path) if backup_path else None,
            "timestamp": utc_now_iso(),
        }
        print(json.dumps(report, indent=2))
        return 1

    adapter_ok, adapter_issues = validate_candidate_adapter(candidate_dir)
    if not adapter_ok:
        report = {
            "ok": False,
            "status": "validation_failed_kept_previous_adapter",
            "issues": adapter_issues,
            "backupPath": str(backup_path) if backup_path else None,
            "timestamp": utc_now_iso(),
        }
        print(json.dumps(report, indent=2))
        return 1

    # Promote validated adapter & keep rollback pointer
    new_config = {
        "activeAdapter": candidate_dir.name,
        "activeAdapterPath": str(candidate_dir),
        "backupAdapter": backup_path.name if backup_path else previous_cfg.get("activeAdapter"),
        "baseModel": args.base_model,
        "datasetHash": manifest.get("datasetHash"),
        "sampleCount": sample_count,
        "minSamples": args.min_samples,
        "lora": {"r": args.lora_r, "alpha": args.lora_alpha, "epochs": args.epochs},
        "metrics": train_metrics,
        "status": "promoted",
        "lastLoraUpdateAt": utc_now_iso(),
    }
    write_json(args.config, new_config)

    print(json.dumps({"ok": True, "status": "promoted", "config": new_config}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
