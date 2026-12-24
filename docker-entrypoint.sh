#!/bin/sh
set -eu

API_BASE_URL="${ADMIN_API_BASE_URL:-/api}"
CATALOG_BASE_URL="${ADMIN_CATALOG_BASE_URL:-/api/catalog}"
HEALTH_URL="${ADMIN_HEALTH_URL:-/health}"

escape_json() {
    printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'
}

cat > /tmp/config.json <<EOF
{"apiBaseUrl":"$(escape_json "$API_BASE_URL")","baseUrl":"$(escape_json "$CATALOG_BASE_URL")","healthUrl":"$(escape_json "$HEALTH_URL")"}
EOF

exec nginx -g "daemon off;"
