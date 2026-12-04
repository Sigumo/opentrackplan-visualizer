#!/usr/bin/env bash
# Build the macOS (Apple Silicon) binary locally and attach it to an existing GitHub Release.
# CI publishes Linux + Windows only; macOS is uploaded manually with this script.
#
# Usage: ./scripts/release-macos.sh <tag>
#   e.g. ./scripts/release-macos.sh v0.2.1
#
# Requires: Node >= 20.19, npm, and the GitHub CLI (https://cli.github.com).
# The release must already exist (created by the CI workflow); run this after CI finishes.
set -euo pipefail

TAG="${1:-}"
if [ -z "$TAG" ]; then
  echo "usage: $0 <tag>   (e.g. v0.2.1)" >&2
  exit 2
fi

command -v gh >/dev/null 2>&1 || { echo "error: gh CLI not found (https://cli.github.com)" >&2; exit 1; }

npm ci
npm run build:bin

ARCH="$(node -p 'process.arch')"
BIN="dist/opentrackplan-visualizer-darwin-${ARCH}"
[ -f "$BIN" ] || { echo "error: $BIN not found after build" >&2; exit 1; }
echo "built: $BIN"

# Attach the binary, overwriting an existing asset of the same name.
gh release upload "$TAG" "$BIN" --clobber

# Keep SHA256SUMS.txt consistent so macOS users can verify this binary too.
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
if gh release download "$TAG" --pattern 'SHA256SUMS.txt' --dir "$TMP" >/dev/null 2>&1; then
  HASH="$(shasum -a 256 "$BIN" | awk '{print $1}')"
  printf '%s  %s\n' "$HASH" "$(basename "$BIN")" >> "$TMP/SHA256SUMS.txt"
  gh release upload "$TAG" "$TMP/SHA256SUMS.txt" --clobber
else
  echo "note: no SHA256SUMS.txt on the release; skipping checksum update" >&2
fi

echo "done: $(basename "$BIN") attached to $TAG"
