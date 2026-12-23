#!/bin/sh
# Builds dist/complexity-analyzer-<version>.zip with only the files the extension needs.
set -e
cd "$(dirname "$0")/.."
version=$(sed -n 's/.*"version": "\(.*\)".*/\1/p' manifest.json)
out="dist/complexity-analyzer-$version.zip"
mkdir -p dist
rm -f "$out"
zip -q -X "$out" manifest.json *.js *.css *.html icons/icon16.png icons/icon48.png icons/icon128.png
unzip -l "$out"
