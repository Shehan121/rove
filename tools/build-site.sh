#!/bin/sh
# Copies only what the live prototype needs into a new folder, with a version on every script and style.
# Both publishing and the pull request checks use it. Usage: sh tools/build-site.sh <new folder> <version>
set -eu
[ -n "${1:-}" ] && [ -n "${2:-}" ] || { echo "Give a new folder and a version" >&2; exit 1; }
mkdir "$1"
cp -R index.html assets css js vendor runtime bridge .well-known agent-manifest.json agent-mcp.json links.json rove_huddle.network.json "$1/"
node tools/stamp.mjs "$1" "$2"
