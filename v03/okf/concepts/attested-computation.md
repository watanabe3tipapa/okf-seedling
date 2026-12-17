---
type: AttestedComputation
title: "Revenue for fiscal year"
description: 特定会計年度の認識済み売上(Finance の定義に準拠)
tags: [finance, revenue]
status: stable
runtime: bigquery
parameters:
  - { name: year, type: integer, required: true }
executor:
  resource: /references/skills/run-on-bq.md
  receipt: [job_id, executed_sql, result]
attester:
  resource: /references/attesters/sql-equality.py
generated: { by: human:okf-seedling, at: 2026-08-11T00:00:00Z }
verified:
  - { by: human:okf-seedling, at: 2026-08-11T00:00:00Z }
stale_after: "2026-12-31T00:00:00Z"
sources:
  - id: rev-policy
    resource: https://wiki.example/finance/revenue-recognition
    title: 売上認識ポリシー
    author: "team:finance-fpa"
    last_modified: "2026-04-02T00:00:00Z"
usage_window: { from: "2026-06-01T00:00:00Z", to: "2026-06-30T00:00:00Z" }
---
# Computation

```sql
SELECT SUM(amount) AS revenue
FROM finance.recognized_revenue
WHERE fiscal_year = @year
```

この計算は宣言した `parameters` のみをバインドし、売上認識ポリシーに従う。[^rev-policy]

[^rev-policy]: 売上認識ポリシー
