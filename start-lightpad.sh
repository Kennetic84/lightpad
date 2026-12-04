#!/bin/sh
# Lightpad – starts the bridge and opens the app (macOS / Linux). Needs Node.js 18+.
cd "$(dirname "$0")"
( sleep 1; (open http://localhost:8090 2>/dev/null || xdg-open http://localhost:8090 2>/dev/null) ) &
exec node bridge/bridge.js "$@"
