---
type: APIEndpoint
title: "Get User (Legacy)"
description: 廃止済みの旧ユーザー取得エンドポイント。後継は Get User。
resource: https://example.com/api/v1/legacy/users/{userId}
method: GET
path: /v1/legacy/users/{userId}
tags: [read, users, legacy]
status: deprecated
superseded_by: /concepts/api-endpoint.md
generated: { by: human:okf-seedling, at: 2026-08-11T00:00:00Z }
verified:
  - { by: human:okf-seedling, at: 2026-08-11T00:00:00Z }
stale_after: "2026-12-31T00:00:00Z"
---
# Summary

旧 `/v1/legacy/users` 配下のユーザー取得エンドポイントです。v0.3 のライフサイクル実例として残します。

# Path Params

- `userId` (string, required): ユーザーID。

# Query Params

- なし。

# Headers

- `Authorization: Bearer <token>`

# Responses

- 410: Gone。[Get User](api-endpoint.md) へ移行してください。

# Examples

### Request

```
GET /v1/legacy/users/123
```

### Response (410)

```json
{ "error": "gone", "superseded_by": "/concepts/api-endpoint.md" }
```

