#!/bin/sh
# Copies index.html to each agency's address and to 404.html (which catches any address set later in
# Admin > Companies > Web address that has no folder yet). Run after any change to index.html.
cd "$(dirname "$0")" || exit 1
for slug in slate travelong allied; do mkdir -p "$slug" && cp index.html "$slug/index.html"; done
cp index.html 404.html
echo "Copied index.html to: slate travelong allied 404.html"
