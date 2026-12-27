# Doer AI Hub — Single Centralized Storage Guide

## 1. Google Drive Hub (`My Drive/Doer_AI_Hub/`)
One tidy cloud folder (5 TB quota) for **all** durable AI data, training exports, backups, and LoRA adapters — zero clutter in Drive root:

- `datasets/` — `doer_global_dataset.jsonl`, `doer_lora_alpaca.jsonl`, `doer_lora_chatml.jsonl`, `export_manifest.json`
- `rag_memory/` — `rag_memory.jsonl`, `interaction_logs.jsonl`, `semantic_cache.json`
- `lora_adapters/` — validated LoRA adapters + `lora_model_config.json`
- `backups/` — automatic rollback snapshots before every LoRA update
- `colab/` — `doer_lora_colab_trainer.ipynb` (free T4 GPU trainer mounted directly to `Doer_AI_Hub/`)
- `models_backup/` — custom Ollama `Modelfile`s & exported GGUF weights

Sync anytime from `DOER_OS`:
```powershell
python scripts/sync_to_gdrive.py
```

## 2. Local Working Hub (`E:\DoerAI\`)
Because live Ollama inference needs fast local disk reads and `C:` only has ~18 GB free, all active local runtime files live together in **one** folder on `E:` (286+ GB free):

- `E:\DoerAI\ollama_models` (`OLLAMA_MODELS`)
- `E:\DoerAI\data` (`DOER_AGENTS_DATA_DIR`)
- `E:\DoerAI\hf_cache` (`HF_HOME`)
- `E:\DoerAI\pip_cache` (`PIP_CACHE_DIR`)

## 3. Recommended Local Models for This PC (Ryzen 3 5300U · 7.3 GB RAM · No NVIDIA GPU)
- `doer-philosopher` (base `qwen2.5:1.5b`, ~1 GB) — default fast chat, Hindi/Hinglish/English, philosophy + research persona.
- `doer-researcher` (base `deepseek-r1:1.5b`, ~1.1 GB) — step-by-step chain-of-thought reasoning for deep research & philosophy.
- Optional upgrade (close heavy browser tabs first): `ollama pull llama3.2:3b` (~2 GB).

## 4. Training Workflow (Free T4 GPU via Google Colab)
1. Export PII-scrubbed dataset: `python scripts/export_training_data.py --format both --threshold 500`
2. Sync to Google Drive Hub: `python scripts/sync_to_gdrive.py`
3. Open `Doer_AI_Hub/colab/doer_lora_colab_trainer.ipynb` in Google Colab → Runtime: **T4 GPU** → Run All.
4. Adapter saves directly into `Doer_AI_Hub/lora_adapters/` with backup in `Doer_AI_Hub/backups/`.
