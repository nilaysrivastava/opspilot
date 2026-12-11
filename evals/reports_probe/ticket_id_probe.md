# Ticket-id shortcut probe

Held-out router test examples of ticket actions (unique texts per variant: {'original (T-1234)': 197, "id as 'ticket 1234'": 197, "id as '#1234'": 197, 'id removed': 26}).

Training share with a T-#### id per intent: {'close_ticket': 1.0, 'create_task': 0.347, 'draft_reply': 1.0, 'escalate_ticket': 1.0, 'out_of_scope': 0.0, 'search_tickets': 0.0, 'triage_ticket': 1.0}

| Router | Acc. original (T-1234) | Acc. id as 'ticket 1234' | Acc. id as '#1234' | Acc. id removed | id removed → search |
|---|---|---|---|---|---|
| keyword | 0.497 | 0.497 | 0.497 | 0.385 | 0.000 |
| zeroshot_minilm | 0.807 | 0.812 | 0.873 | 0.769 | 0.038 |
| tfidf_logreg | 0.797 | 0.898 | 0.797 | 0.885 | 0.000 |
| lora_minilm | 0.954 | 0.802 | 0.949 | 0.115 | 0.846 |
| lora_minilm_aug | 1.000 | 1.000 | 0.990 | 1.000 | 0.000 |
