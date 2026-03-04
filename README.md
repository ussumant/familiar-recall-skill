# /recall — Screen History Skill for Claude Code

A [Claude Code](https://claude.ai/claude-code) skill that turns [Familiar](https://familiar.com) screen captures into queryable activity history. Ask Claude what you were doing, which apps you used, or search for anything that appeared on your screen.

## What it does

Familiar captures a screenshot every 4 seconds and extracts OCR text into markdown files. This skill gives Claude Code a fast extraction engine to read through those files and answer questions about your screen activity.

**Example:**

```
You: /recall today
Claude: You spent 6.5 hours on screen today. Mostly Cursor (3h 20m)
        and Chrome (2h 10m). Focused coding block 10am–1pm on the
        prototype, then Figma around 3pm.
```

## Prerequisites

- [Claude Code](https://claude.ai/claude-code) installed
- [Familiar](https://familiar.com) installed and capturing screenshots
- Node.js 18+

## Install

```bash
git clone https://github.com/ussumant/familiar-recall-skill.git
cd familiar-recall-skill
./install.sh
```

Then **restart Claude Code**. The `/recall` command will be available.

### Custom stills path

The script auto-detects your Familiar stills directory from `~/.familiar/settings.json`. If that doesn't work, set the env var:

```bash
export FAMILIAR_STILLS="/path/to/familiar/stills-markdown"
```

Add to your `~/.zshrc` or `~/.bashrc` to persist.

## Usage

| Command | What it does |
|---------|-------------|
| `/recall` | 7-day overview — timeline + app breakdown |
| `/recall today` | Today's activity |
| `/recall yesterday` | Yesterday's activity |
| `/recall 30` | Last 30 days |
| `/recall apps` | App usage breakdown for last 7 days |
| `/recall apps 30` | App usage for last 30 days |
| `/recall search "figma"` | Find sessions where "figma" appeared on screen |
| `/recall deep yesterday` | Read sampled OCR text from yesterday |

### Natural language

You can also just ask:

- "What was I doing at 2pm yesterday?"
- "How much time did I spend in Cursor this week?"
- "Find when I was looking at Amplitude"
- "How productive was I today?"

## How it works

The skill has two parts:

1. **`scripts/familiar-extract.js`** — Node.js extraction engine with 6 commands
2. **`skills/recall/SKILL.md`** — Skill definition that teaches Claude Code when and how to use the engine

### Performance

Familiar generates ~5,000-10,000 captures per day (~27MB). The engine stays fast by:

- **Metadata scan**: Reads only the first 1KB of each file (frontmatter only)
- **Native grep**: Searches use system `grep` instead of reading files into memory
- **Sampling**: Deep dives read every 15th capture (~1 per minute) to avoid overwhelming context
- **Deduplication**: Consecutive identical screens are collapsed

### Commands under the hood

| Command | Speed | What it reads |
|---------|-------|---------------|
| `timeline` | Fast | 1KB of 1 file per session |
| `apps` | Fast | 1KB of 1 file per session |
| `search` | 10-30s | Native grep across all files |
| `deep` | Medium | Sampled OCR text (every 15th file) |
| `sessions` | Fast | Directory listing only |
| `raw` | Slow | Full file content (capped at 30 files) |

## Files installed

```
~/.claude/
├── scripts/
│   └── familiar-extract.js    # Extraction engine
└── skills/
    └── recall/
        └── SKILL.md           # Skill definition
```

## Permissions

The script needs `Bash(node *)` in your Claude Code allow list. Add it in `~/.claude/settings.json`:

```json
{
  "permissions": {
    "allow": [
      "Bash(node *)"
    ]
  }
}
```

## License

MIT
