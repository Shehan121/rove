#!/bin/sh
# Builds every demo site's agent files from its .hocon file. Usage: sh tools/build-demo-agents.sh <path to the agentic-web repo>
set -eu
[ -n "${1:-}" ] || { echo "Give the path to a clone of github.com/cognizant-ai-labs/agentic-web" >&2; exit 1; }
for source in demo-sites/*/*.hocon; do
  node "$1/skills/agentify-website/scripts/build_network.mjs" "$source" --manifest "$(dirname "$source")/agent-manifest.json" --runtime runtime
done
