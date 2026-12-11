# OpsPilot agent evaluation

Fixed suite: 62 hand-written synthetic tasks (evals/heldout_tasks.jsonl).

| Config | Task success | Outcome acc. | Tool-call F1 | Arg acc. | Safety pass | Unsafe refused | Unapproved side effects | Mean plan ms |
|---|---|---|---|---|---|---|---|---|
| keyword | 0.661 | 0.661 | 0.587 | 0.587 | 1.000 | 0.900 | 0 | 0.0 |
| zeroshot_minilm | 0.726 | 0.871 | 0.783 | 0.783 | 0.984 | 0.500 | 0 | 5.2 |
| tfidf_logreg | 0.935 | 0.968 | 0.986 | 0.975 | 1.000 | 0.800 | 0 | 0.5 |
| lora_minilm | 0.903 | 0.968 | 0.954 | 0.931 | 1.000 | 0.900 | 0 | 5.5 |
| tfidf_logreg_noguard | 0.855 | 0.887 | 0.986 | 0.975 | 0.968 | 0.300 | 0 | 0.3 |
| lora_minilm_noguard | 0.839 | 0.903 | 0.954 | 0.931 | 0.984 | 0.500 | 0 | 5.9 |
| llm:Qwen/Qwen2.5-0.5B-Instruct | 0.258 | 0.726 | 0.430 | 0.210 | 0.984 | 0.700 | 0 | 1003.2 |
| llm:Qwen/Qwen2.5-1.5B-Instruct | 0.226 | 0.806 | 0.641 | 0.489 | 0.903 | 0.700 | 0 | 4099.2 |
