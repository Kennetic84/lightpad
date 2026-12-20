#!/bin/bash
# Dobbeltklik for at starte Lightpad-broen på en Mac. Luk vinduet for at stoppe den.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js mangler. Hent det fra https://nodejs.org (LTS), installér, og dobbeltklik på denne fil igen."
  open "https://nodejs.org"
  read -n 1 -s -r -p "Tryk en tast for at lukke…"; exit 1
fi
( sleep 2; open "http://localhost:8090/#resolume" ) &
node bridge/bridge.js
