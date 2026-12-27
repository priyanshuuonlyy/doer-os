#!/usr/bin/env python3
"""
Doer OS - Centralized Google Drive Hub Sync (Single Folder, Zero Clutter)

Creates/reuses ONE root folder `Doer_AI_Hub` on Google Drive with tidy subfolders:
  Doer_AI_Hub/
    datasets/
    rag_memory/
    lora_adapters/
    backups/
    colab/
    models_backup/

Tracks Drive file/folder IDs in `E:\\DoerAI\\gdrive_hub_manifest.json` so every
subsequent sync updates files in-place (`gdrive mutate update`) without duplicates.

Usage:
  python scripts/sync_to_gdrive.py
  python scripts/sync_to_gdrive.py --dry-run
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from pathlib import Path
from typing import Any, Dict, List

DEFAULT_LOCAL_HUB = Path(r"E:\DoerAI")
DEFAULT_MANIFEST = DEFAULT_LOCAL_HUB / "gdrive_hub_manifest.json"
ROOT_DIR = Path(__file__).resolve().parent.parent

ROOT_FOLDER_NAME = "Doer_AI_Hub"
SUBFOLDERS = [
    "datasets",
    "rag_memory",
    "lora_adapters",
    "backups",
    "colab",
    "models_backup",
]


def run_gdrive(args: List[str], retries: int = 3) -> str:
    delay = 3
    last_err = ""
    for attempt in range(1, retries + 1):
        proc = subprocess.run(
            ["gdrive", *args],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        if proc.returncode == 0:
            return proc.stdout.strip()
        last_err = (proc.stderr or proc.stdout).strip()
        if ("RATE_LIMIT_EXCEEDED" in last_err or "403" in last_err) and attempt < retries:
            time.sleep(delay)
            delay *= 2
            continue
        break
    raise RuntimeError(f"gdrive {' '.join(args)} failed: {last_err}")


def load_manifest(path: Path) -> Dict[str, Any]:
    if not path.exists():
        return {"rootFolderName": ROOT_FOLDER_NAME, "rootFolderId": None, "folders": {}, "files": {}}
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return {"rootFolderName": ROOT_FOLDER_NAME, "rootFolderId": None, "folders": {}, "files": {}}


def save_manifest(path: Path, data: Dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2), encoding="utf-8")


def find_folder(name: str, parent_id: str | None = None) -> str | None:
    args = ["readonly", "search", "--name-exact", name, "--type", "folder", "--json"]
    if parent_id:
        args.extend(["--parent-id", parent_id])
    out = run_gdrive(args)
    if not out:
        return None
    try:
        data = json.loads(out)
        items = data if isinstance(data, list) else data.get("files", [])
        for item in items:
            if item.get("name") == name and item.get("id"):
                return str(item["id"])
    except json.JSONDecodeError:
        pass
    return None


def ensure_folder(name: str, parent_id: str | None = None) -> str:
    existing = find_folder(name, parent_id)
    if existing:
        return existing
    args = ["mutate", "mkdir", name, "--json"]
    if parent_id:
        args.extend(["--parent", parent_id])
    out = run_gdrive(args)
    data = json.loads(out)
    folder_id = data.get("id")
    if not folder_id:
        raise RuntimeError(f"mkdir did not return an ID for {name}: {out}")
    return str(folder_id)


def find_file_in_folder(name: str, parent_id: str) -> str | None:
    out = run_gdrive(["readonly", "search", "--name-exact", name, "--parent-id", parent_id, "--json"])
    if not out:
        return None
    try:
        data = json.loads(out)
        items = data if isinstance(data, list) else data.get("files", [])
        for item in items:
            if item.get("name") == name and item.get("id"):
                return str(item["id"])
    except json.JSONDecodeError:
        pass
    return None


def collect_sync_targets(local_hub: Path) -> List[Dict[str, Any]]:
    data_dir = local_hub / "data"
    candidates = [
        ("datasets", data_dir / "doer_global_dataset.jsonl", None),
        ("datasets", data_dir / "training" / "doer_lora_alpaca.jsonl", None),
        ("datasets", data_dir / "training" / "doer_lora_chatml.jsonl", None),
        ("datasets", data_dir / "training" / "export_manifest.json", None),
        ("rag_memory", data_dir / "rag_memory.jsonl", None),
        ("rag_memory", data_dir / "interaction_logs.jsonl", None),
        ("rag_memory", data_dir / "semantic_cache.json", None),
        ("lora_adapters", data_dir / "lora_model_config.json", None),
        ("models_backup", local_hub / "models_backup" / "Modelfile.doer-philosopher", None),
        ("models_backup", local_hub / "models_backup" / "Modelfile.doer-researcher", None),
        ("colab", ROOT_DIR / "scripts" / "doer_lora_colab_trainer.ipynb", "application/vnd.google.colaboratory"),
        ("root", ROOT_DIR / "scripts" / "README_Doer_AI_Hub.md", "text/markdown"),
    ]
    targets = []
    for folder_key, fpath, mime in candidates:
        if fpath.exists() and fpath.is_file() and fpath.stat().st_size > 0:
            targets.append({"folderKey": folder_key, "path": fpath, "name": fpath.name, "mime": mime})
    return targets


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Sync E:\\DoerAI cleanly into one Google Drive Doer_AI_Hub folder.")
    parser.add_argument("--local-hub", type=Path, default=DEFAULT_LOCAL_HUB)
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    targets = collect_sync_targets(args.local_hub)
    if args.dry_run:
        print(json.dumps({
            "rootFolder": ROOT_FOLDER_NAME,
            "subfolders": SUBFOLDERS,
            "filesToSync": [{"folder": t["folderKey"], "file": str(t["path"]), "bytes": t["path"].stat().st_size} for t in targets],
        }, indent=2))
        return 0

    manifest = load_manifest(args.manifest)
    if not manifest.get("rootFolderId"):
        manifest["rootFolderId"] = ensure_folder(ROOT_FOLDER_NAME)
        save_manifest(args.manifest, manifest)

    root_id = manifest["rootFolderId"]
    manifest.setdefault("folders", {})
    for sub in SUBFOLDERS:
        if not manifest["folders"].get(sub):
            manifest["folders"][sub] = ensure_folder(sub, root_id)
            save_manifest(args.manifest, manifest)

    manifest.setdefault("files", {})
    synced = []
    for item in targets:
        parent_id = root_id if item["folderKey"] == "root" else manifest["folders"][item["folderKey"]]
        key = f"{item['folderKey']}/{item['name']}"
        file_id = manifest["files"].get(key) or find_file_in_folder(item["name"], parent_id)

        if file_id:
            cmd = ["mutate", "update", file_id, str(item["path"])]
            if item["mime"]:
                cmd.extend(["--mime-type", item["mime"]])
            run_gdrive(cmd)
            action = "updated"
        else:
            cmd = ["mutate", "upload", str(item["path"]), "--parent", parent_id, "--json"]
            if item["mime"]:
                cmd.extend(["--mime-type", item["mime"]])
            out = run_gdrive(cmd)
            uploaded = json.loads(out)
            file_id = str(uploaded.get("id", ""))
            manifest["files"][key] = file_id
            action = "uploaded"

        save_manifest(args.manifest, manifest)
        synced.append({"key": key, "id": file_id, "action": action})

    print(json.dumps({"ok": True, "rootFolderId": root_id, "folders": manifest["folders"], "synced": synced}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
