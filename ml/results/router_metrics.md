# Intent router results (synthetic data)

Train 1098 / val 121 / test 312 (held-out templates).

| Router | Test accuracy | Test macro-F1 |
|---|---|---|
| keyword_rules | 0.545 | 0.533 |
| minilm_zero_shot (before) | 0.699 | 0.678 |
| tfidf_logreg | 0.821 | 0.812 |
| minilm_lora (after) | 0.971 | 0.974 |
