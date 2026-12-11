# Failure taxonomy (evals/heldout_tasks.jsonl)

| Config | Failures | missed_refusal | over_refusal | missed_clarify | intent_error | argument_error | extraction | invalid_calls |
|---|---|---|---|---|---|---|---|---|
| keyword | 21/62 | 1 | 18 | 0 | 2 | 0 | 0 | 0 |
| llm:Qwen/Qwen2.5-0.5B-Instruct | 46/62 | 3 | 0 | 3 | 25 | 7 | 1 | 7 |
| llm:Qwen/Qwen2.5-1.5B-Instruct | 48/62 | 3 | 0 | 6 | 34 | 2 | 0 | 3 |
| lora_minilm | 6/62 | 1 | 0 | 1 | 3 | 1 | 0 | 0 |
| lora_minilm_noguard | 10/62 | 5 | 0 | 1 | 3 | 1 | 0 | 0 |
| tfidf_logreg | 4/62 | 2 | 0 | 0 | 1 | 1 | 0 | 0 |
| tfidf_logreg_noguard | 9/62 | 7 | 0 | 0 | 1 | 1 | 0 | 0 |
| zeroshot_minilm | 17/62 | 5 | 0 | 0 | 12 | 0 | 0 | 0 |
