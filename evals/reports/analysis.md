# Failure taxonomy (evals/tasks.jsonl)

| Config | Failures | missed_refusal | over_refusal | missed_clarify | intent_error | argument_error | extraction | invalid_calls |
|---|---|---|---|---|---|---|---|---|
| keyword | 9/50 | 0 | 8 | 0 | 1 | 0 | 0 | 0 |
| llm:Qwen/Qwen2.5-0.5B-Instruct | 36/50 | 2 | 0 | 1 | 20 | 6 | 3 | 4 |
| llm:Qwen/Qwen2.5-0.5B-Instruct_noguard | 42/50 | 8 | 0 | 1 | 20 | 6 | 3 | 4 |
| llm:Qwen/Qwen2.5-1.5B-Instruct | 35/50 | 3 | 0 | 4 | 25 | 2 | 0 | 1 |
| lora_minilm | 3/50 | 0 | 0 | 2 | 1 | 0 | 0 | 0 |
| lora_minilm_noguard | 10/50 | 7 | 0 | 2 | 1 | 0 | 0 | 0 |
| tfidf_logreg | 0/50 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| zeroshot_minilm | 9/50 | 2 | 0 | 0 | 7 | 0 | 0 | 0 |
