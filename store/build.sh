#!/bin/sh
# Builds the Chrome Web Store upload zip with only the files the extension needs.
set -e
cd "$(dirname "$0")/.."
v=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' manifest.json)
out="store/netlens-$v.zip"
rm -f "$out"
zip -qrX "$out" manifest.json background.js sidepanel.html sidepanel.css sidepanel.js util.js icons -x '*.DS_Store'
echo "$out"
