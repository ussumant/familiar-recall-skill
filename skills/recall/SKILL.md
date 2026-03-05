# Recall — Familiar Screen History Digest

**Trigger:** `/recall` or when user asks "what was I doing", "recall my screen", "screen history", "what did I work on"

**What it does:** Reads Familiar's screen capture markdown files (OCR-extracted every 4 seconds) and produces structured digests of activity over any time range. Works in two phases: fast metadata scan, then targeted content extraction.

---

## Execution Rules — CRITICAL

1. **DO NOT ask for permission** — run all commands immediately
2. **DO NOT ask clarifying questions** unless the request is truly ambiguous
3. **Always start with `timeline`** to get the big picture, then drill down
4. **All commands use**: `node ~/.claude/scripts/familiar-extract.js <command> [args]`
5. **Output can be large** — always analyze and summarize for the user, don't dump raw output

---

## Commands

### Quick Reference

| User says | Run this |
|-----------|----------|
| `/recall` | `timeline 7` then `apps 7` |
| `/recall today` | `timeline today` |
| `/recall yesterday` | `timeline yesterday` |
| `/recall 3` | `timeline 3` |
| `/recall apps` | `apps 7` |
| `/recall apps 30` | `apps 30` |
| `/recall search "figma"` | `search figma 7` |
| `/recall deep yesterday` | `deep yesterday` |
| `/recall 2026-03-01 2026-03-03` | `timeline 2026-03-01 2026-03-03` |
| "what was I working on at 2pm yesterday" | `timeline yesterday` → find 14:xx sessions → `raw <session>` |
| "how much time on Cursor this week" | `apps 7` → extract Cursor line |
| "find when I used Amplitude" | `search Amplitude 14` |
| "how did I debug that bug?" | `forensic yesterday app:Cursor find:error` |
| "what exactly happened in Figma at 2pm" | `forensic 2026-03-04 app:Figma` |

### Command Details

**`timeline [range]`** — Activity timeline (1 line per session, fast)
- Best starting point for any question
- Shows: time range, app, window title, URL, capture count, estimated minutes
- Run this FIRST, then drill down based on what you see

**`apps [range]`** — App usage breakdown
- Shows: percentage, app name, estimated time, session count
- Includes total screen time calculation
- Good for "how did I spend my time" questions

**`search <term> [range]`** — Search screen content via grep
- Searches inside OCR text across all captures
- Uses native grep for speed
- Shows which sessions contain the term and how many hits

**`deep [range] [end] [N]`** — Sampled OCR content
- Reads actual screen text, sampling every Nth capture (default: 15 = ~1 minute)
- Deduplicates consecutive identical screens
- Use when you need to understand WHAT was on screen, not just WHICH app
- WARNING: Can produce large output — summarize for the user

**`sessions [range]`** — List session folders
- Shows session names with file counts and start times
- Useful for identifying specific sessions to `raw` into

**`raw <session_pattern> [max_files]`** — Full content of a session
- Reads complete markdown files including full OCR
- Pattern matching: pass any substring of the session name (e.g., "2026-03-04T14")
- Default: 30 files max. Increase for longer sessions.
- Use for deep investigation of specific time periods

**`forensic [range] [end] [app:<name>] [find:<term>]`** — Every frame, deduped, with layout
- Reads EVERY capture (not sampled) — the frame-by-frame reconstruction tool
- Deduplicates consecutive identical screens automatically
- Optional `app:` filter to focus on specific apps (e.g., `app:Cursor`, `app:Figma`)
- Optional `find:` filter to only show frames containing a search term (e.g., `find:error`)
- Shows per-frame metadata (app, window, URL) and layout block counts
- Best for: "how did I solve that bug?", "reconstruct my debugging session", "what sequence of steps did I take?"
- This is the `/familiar` skill's power, wrapped in a single command (no permission spam)

### Date Range Syntax

| Input | Meaning |
|-------|---------|
| `7` | Last 7 days (default) |
| `today` | Today only |
| `yesterday` | Yesterday only |
| `14` | Last 14 days |
| `30` | Last 30 days |
| `2026-03-01` | Specific date only |
| `2026-03-01 2026-03-03` | March 1-3 inclusive |

---

## Analysis Patterns

### Default `/recall` (no args)
1. Run `timeline 7` — get the activity log
2. Run `apps 7` — get the usage breakdown
3. Synthesize into a narrative:
   - Top apps and time spent
   - Key activity patterns (when coding, when browsing, when in meetings)
   - Notable sessions (long focus blocks, unusual apps)
   - Day-by-day rhythm

### "What was I doing at [time]?"
1. Run `timeline [date]` to find the right session
2. Identify session(s) overlapping with the requested time
3. Run `raw <session_pattern>` to read the actual content
4. Describe what was on screen

### "How productive was I?"
1. Run `apps [range]` for usage breakdown
2. Categorize apps: productive (Cursor, Figma, terminal) vs passive (social media, YouTube)
3. Calculate productive vs passive ratio
4. Identify longest uninterrupted focus blocks from timeline

### "What did I learn/research about X?"
1. Run `search <X> [range]` to find relevant sessions
2. Run `deep` on the matching date range with relevant sessions
3. Extract key information from OCR content
4. Summarize findings

---

## Technical Notes

- **1 capture = 4 seconds** of screen time. Multiply captures × 4 / 60 for minutes.
- **Session = continuous recording period.** A new session starts when recording resumes after a break.
- **~50-80 sessions/day**, ~5,000-10,000 captures/day, ~27MB/day
- **Frontmatter fields**: app, window_title_norm, window_title_raw, url, screen_resolution
- **`unknown` and `UNCLEAR`** = missing data, don't infer
- **Timeline is fast** (reads only first 1KB of 1 file per session)
- **Search uses native grep** (fast, but can take 10-30s for 7-day ranges)
- **Deep uses sampling** to avoid overwhelming context (every 15th capture = ~1 per minute)
