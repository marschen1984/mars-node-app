#!/bin/sh
set -e

if [ -z "$UUID" ]; then
  echo "error: UUID environment variable is required" >&2
  exit 1
fi

WS_PATH="${WS_PATH:-/ws}"
PORT="${PORT:-3000}"

mkdir -p /etc/xray

sed -e "s|__UUID__|${UUID}|g" \
    -e "s|__WS_PATH__|${WS_PATH}|g" \
    -e "s|__PORT__|${PORT}|g" \
    /usr/local/share/xray/config.template.json > /etc/xray/config.json

echo "starting: port=${PORT} ws_path=${WS_PATH}"

exec /usr/local/bin/xray run -c /etc/xray/config.json
