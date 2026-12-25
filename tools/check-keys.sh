#!/bin/sh
# Stops a key, password file or private key from being merged. Prints the file and line, never the key itself.
set -eu
found=0
files=$(git ls-files | grep -E '(^|/)\.env($|\.)' | grep -vE '(^|/)\.env\.example$' || true)
[ -z "$files" ] || { echo "These files must not be in the repo:"; echo "$files"; found=1; }
pattern='sk-[A-Za-z0-9_-]{20,}|tk_[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AIza[A-Za-z0-9_-]{30,}|AKIA[A-Z0-9]{16}|-----BEGIN [A-Z ]*PRIVATE KEY'
# The challenge's runtime is copied unchanged, so it is left out.
lines=$(git grep -nIE -e "$pattern" -- . ':!runtime' | cut -d: -f1,2 || true)
[ -z "$lines" ] || { echo "This looks like a key:"; echo "$lines"; found=1; }
[ "$found" = 0 ] && echo "No keys found."
exit "$found"
