#!/bin/sh
# Copies one demo site into a new folder, ready for a static host.
# Usage: sh tools/build-demo-site.sh <site> <new folder> [the backend's address]
set -eu
[ -f "demo-sites/${1:-}/index.html" ] && [ -n "${2:-}" ] || { echo "Give a folder name from demo-sites and a new folder" >&2; exit 1; }
case "${3:-}" in *[!A-Za-z0-9.:/-]*|*/) echo "The address must look like https://example.com, with no final slash" >&2; exit 1;; esac
mkdir "$2"
cp -R "demo-sites/$1/." "$2/"
cp -R runtime "$2/runtime"
sed "s|data-backend=\"\"|data-backend=\"${3:-}\"|" "demo-sites/$1/index.html" > "$2/index.html"
touch "$2/.nojekyll" # so GitHub Pages also serves .well-known
