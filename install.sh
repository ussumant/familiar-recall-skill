#!/bin/bash
# Install familiar-recall skill for Claude Code
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "Installing familiar-recall skill..."

# Copy extraction engine
mkdir -p ~/.claude/scripts
cp "$SCRIPT_DIR/scripts/familiar-extract.js" ~/.claude/scripts/familiar-extract.js

# Copy skill definition
mkdir -p ~/.claude/skills/recall
cp "$SCRIPT_DIR/skills/recall/SKILL.md" ~/.claude/skills/recall/SKILL.md

echo "Done! Restart Claude Code, then use /recall"
echo ""
echo "Optional: Set FAMILIAR_STILLS env var if your stills aren't in the default location:"
echo "  export FAMILIAR_STILLS=/path/to/familiar/stills-markdown"
