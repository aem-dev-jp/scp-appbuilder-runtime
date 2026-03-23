#!/usr/bin/env bash
# 低レベル切り分け:
# 1) HTTP ステータスと x-openwhisk-activation-id を取得
# 2) aio rt activation get で「本当の」result を見る
#    （adobeio-static の 400 / "Response is not valid application/json" は
#     アクション失敗時のラップであり、activation を見ないと原因が分からない）
set -euo pipefail

URL="${1:-}"
if [[ -z "$URL" ]]; then
  echo "Usage: $0 <web-action-url>" >&2
  echo "Example: $0 'https://285361-singleactionpublish-stage.adobeio-static.net/api/v1/web/singleactionpublish/ping.json'" >&2
  exit 1
fi

TMPHDR="$(mktemp)"
TMPBODY="$(mktemp)"
trap 'rm -f "$TMPHDR" "$TMPBODY"' EXIT

echo "=== curl -sS -D - -o body \"$URL\" ==="
curl -sS -D "$TMPHDR" -o "$TMPBODY" "$URL" || true

echo "--- response headers (first 30 lines) ---"
head -n 30 "$TMPHDR"

AID="$(grep -i '^x-openwhisk-activation-id:' "$TMPHDR" | awk '{print $2}' | tr -d '\r')"
echo ""
echo "=== body ==="
cat "$TMPBODY"
echo ""

if [[ -z "${AID:-}" ]]; then
  echo "No x-openwhisk-activation-id (request may not have reached Runtime)." >&2
  exit 0
fi

echo ""
echo "=== aio rt activation get \"$AID\" ==="
if command -v aio >/dev/null 2>&1; then
  aio rt activation get "$AID" 2>&1 || echo "(aio failed — run: aio login / aio where)" >&2
else
  echo "aio CLI not found. Install: npm i -g @adobe/aio-cli" >&2
fi
