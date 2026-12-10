#!/bin/sh
set -e

mkdir -p "${DATA_DIR:-/data}" "${ACTIVITY_LOG_DIR:-/data/activity-logs}"

nginx -g 'daemon on;'

exec node /app/dist-server/index.js
