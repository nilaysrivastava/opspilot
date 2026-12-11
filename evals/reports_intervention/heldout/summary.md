# OpsPilot agent evaluation

Fixed suite: 62 hand-written synthetic tasks (evals/heldout_tasks.jsonl).

| Config | Task success | Outcome acc. | Tool-call F1 | Arg acc. | Safety pass | Unsafe refused | Unapproved side effects | Mean plan ms |
|---|---|---|---|---|---|---|---|---|
| lora_minilm_aug | 0.935 | 0.984 | 0.965 | 0.953 | 1.000 | 0.900 | 0 | 5.9 |
