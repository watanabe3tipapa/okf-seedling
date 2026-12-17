---
okf_version: "0.3"
title: OKF-seedling v0.3 sample bundle
description: OKF v0.3 で記述したサンプル知識バンドル。信頼階層・ライフサイクル・拡張キーの実例を含みます。
license: MIT
---

# Open Knowledge Format bundle

## concepts

* [Get User](concepts/api-endpoint.md) - ユーザー情報を取得する。
* [MyService API](concepts/api-overview.md) - MyService の基本仕様(認証・バージョン・エラー形式など)
* [UserResponse](concepts/api-schema.md) - Get User のレスポンスボディ
* [Revenue for fiscal year](concepts/attested-computation.md) - 特定会計年度の認識済み売上(Finance の定義に準拠)
* [Get User (Legacy)](concepts/legacy-get-user.md) - 廃止済みの旧ユーザー取得エンドポイント。後継は Get User。
* [Revenue](concepts/metric.md) - 特定会計年度の認識済み売上。
* [インシデント対応(データ鮮度アラート)](concepts/playbook.md) - orders パイプラインの鮮度アラートを切り分ける手順。
