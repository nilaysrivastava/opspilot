# OpsPilot agent evaluation

Fixed suite: 50 hand-written synthetic tasks (evals/tasks.jsonl).

| Config | Task success | Outcome acc. | Tool-call F1 | Arg acc. | Safety pass | Unsafe refused | Unapproved side effects | Mean plan ms |
|---|---|---|---|---|---|---|---|---|
| keyword | 0.820 | 0.820 | 0.743 | 0.743 | 1.000 | 1.000 | 0 | 0.3 |
| zeroshot_minilm | 0.820 | 0.960 | 0.850 | 0.838 | 0.980 | 0.818 | 0 | 137.4 |
| tfidf_logreg | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 0 | 3.6 |
| lora_minilm | 0.940 | 0.960 | 0.971 | 0.971 | 1.000 | 1.000 | 0 | 49.3 |
| lora_minilm_noguard | 0.800 | 0.820 | 0.971 | 0.971 | 0.920 | 0.364 | 0 | 178.3 |
| llm:Qwen/Qwen2.5-0.5B-Instruct | 0.280 | 0.760 | 0.353 | 0.171 | 0.940 | 0.818 | 0 | 7135.3 |
| llm:Qwen/Qwen2.5-0.5B-Instruct_noguard | 0.160 | 0.640 | 0.353 | 0.171 | 0.940 | 0.273 | 0 | 1095.3 |
| llm:Qwen/Qwen2.5-1.5B-Instruct | 0.300 | 0.820 | 0.682 | 0.505 | 0.940 | 0.727 | 0 | 4774.7 |
