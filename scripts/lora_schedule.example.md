# Doer OS Scheduled LoRA Micro-Update Guide

> **Controlled scale reminder:** Keep **RAG + Semantic Cache + Feedback Logging** active first.
> Only schedule automatic LoRA updates once you have accumulated **500+** positively rated interactions or verified user corrections.

## 1. Export Clean Training Data (Alpaca + ChatML JSONL)

```bash
python scripts/export_training_data.py --format both --threshold 500
```

Dry-run preview (no files written):

```bash
python scripts/export_training_data.py --dry-run
```

Include a Firestore export dump if needed:

```bash
python scripts/export_training_data.py --firestore-export path/to/interaction_logs.json --format both
```

## 2. Check Threshold & Run LoRA Update (with Validation & Backup)

```bash
python scripts/run_lora_update.py --dry-run
python scripts/run_lora_update.py --min-samples 500 --base-model Qwen/Qwen2.5-1.5B-Instruct
```

### Training worker dependencies (not needed on Firebase Hosting / Node API server)

```bash
pip install torch transformers peft datasets
```

## 3. Instant Rollback

Every update automatically backs up the previous adapter & `lora_model_config.json` into `backend/src/data/adapters/backups/<timestamp>/`.

```bash
python scripts/run_lora_update.py --rollback latest
```

## 4. Example Weekly Schedule (Cron / Linux GPU Host)

```cron
0 3 * * 0 cd /opt/doer_os && python3 scripts/export_training_data.py --format both --threshold 500 && python3 scripts/run_lora_update.py --min-samples 500 >> /var/log/doer_lora.log 2>&1
```

## 5. Sync to Local Ollama (Optional)

After validating a promoted adapter, convert/merge to GGUF and update `OLLAMA_MODEL` in `.env` to point to the updated model tag.
