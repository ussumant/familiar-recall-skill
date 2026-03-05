#!/usr/bin/env node
'use strict';

/**
 * familiar-extract.js — Fast extraction engine for Familiar stills-markdown
 *
 * Commands:
 *   timeline [days|today|yesterday|date] [end_date]   — Activity timeline
 *   apps     [days|today|yesterday|date] [end_date]   — App usage breakdown
 *   search   <term> [days|date] [end_date]            — Search screen content
 *   deep     [days|today|yesterday|date] [end_date] [N] — Sampled OCR content
 *   sessions [days|today|yesterday|date] [end_date]   — List session folders
 *   raw      <session_pattern> [max_files]            — Full session content
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Resolve stills directory: env var → Familiar settings → default path
function getStillsDir() {
  // 1. Explicit env var (highest priority)
  if (process.env.FAMILIAR_STILLS) return process.env.FAMILIAR_STILLS;

  // 2. Auto-detect from Familiar's own settings
  try {
    const settings = JSON.parse(fs.readFileSync(
      path.join(process.env.HOME, '.familiar', 'settings.json'), 'utf8'
    ));
    const dir = path.join(settings.contextFolderPath, 'familiar', 'stills-markdown');
    if (fs.existsSync(dir)) return dir;
  } catch {}

  // 3. Common default location
  const defaultDir = path.join(process.env.HOME, 'Downloads', 'KB RT', 'familiar', 'stills-markdown');
  if (fs.existsSync(defaultDir)) return defaultDir;

  console.error('ERROR: Cannot find Familiar stills directory.');
  console.error('Set FAMILIAR_STILLS env var or check Familiar is installed.');
  process.exit(1);
}

const STILLS_DIR = getStillsDir();

// === Date Helpers ===

function formatDate(d) {
  return d.toISOString().split('T')[0];
}

function parseDateRange(arg1, arg2) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (!arg1 || arg1 === '7') {
    const start = new Date(today);
    start.setDate(start.getDate() - 6);
    return { start: formatDate(start), end: formatDate(today) };
  }
  if (arg1 === 'today') {
    return { start: formatDate(today), end: formatDate(today) };
  }
  if (arg1 === 'yesterday') {
    const y = new Date(today);
    y.setDate(y.getDate() - 1);
    return { start: formatDate(y), end: formatDate(y) };
  }
  if (/^\d+$/.test(arg1)) {
    const days = parseInt(arg1);
    const start = new Date(today);
    start.setDate(start.getDate() - days + 1);
    return { start: formatDate(start), end: formatDate(today) };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(arg1)) {
    const end = (arg2 && /^\d{4}-\d{2}-\d{2}$/.test(arg2)) ? arg2 : arg1;
    return { start: arg1, end };
  }
  // Default: last 7 days
  const start = new Date(today);
  start.setDate(start.getDate() - 6);
  return { start: formatDate(start), end: formatDate(today) };
}

// === Data Access ===

function getSessionsInRange(startDate, endDate) {
  return fs.readdirSync(STILLS_DIR)
    .filter(s => s.startsWith('session-'))
    .filter(s => {
      const d = s.slice(8, 18);
      return d >= startDate && d <= endDate;
    })
    .sort();
}

function getSessionFiles(session) {
  const dir = path.join(STILLS_DIR, session);
  try {
    return fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort();
  } catch {
    return [];
  }
}

function extractMeta(filePath) {
  // Read only first 1KB for speed — frontmatter is always at the top
  const buf = Buffer.alloc(1024);
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const bytesRead = fs.readSync(fd, buf, 0, 1024, 0);
    fs.closeSync(fd);
    const text = buf.toString('utf8', 0, bytesRead);
    const meta = {};
    const appMatch = text.match(/^app:\s*(.+)$/m);
    const winMatch = text.match(/^window_title_norm:\s*(.+)$/m);
    const urlMatch = text.match(/^url:\s*(.+)$/m);
    if (appMatch) meta.app = appMatch[1].trim();
    if (winMatch) meta.window = winMatch[1].trim();
    if (urlMatch) meta.url = urlMatch[1].trim();
    return meta;
  } catch {
    if (fd !== undefined) try { fs.closeSync(fd); } catch {}
    return {};
  }
}

function extractOCR(filePath, maxLines) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const idx = content.indexOf('# OCR');
    if (idx === -1) return '';
    const lines = content.slice(idx + 6).trim().split('\n');
    return maxLines ? lines.slice(0, maxLines).join('\n') : lines.join('\n');
  } catch {
    return '';
  }
}

function fileTime(name) {
  // 2026-03-04T08-17-46-949Z.md → 08:17
  return name.slice(11, 13) + ':' + name.slice(14, 16);
}

// === Commands ===

function cmdTimeline(args) {
  const { start, end } = parseDateRange(args[0], args[1]);
  const sessions = getSessionsInRange(start, end);

  let totalCaptures = 0;
  let totalMins = 0;

  const lines = [];
  let curDate = '';

  for (const s of sessions) {
    const date = s.slice(8, 18);
    if (date !== curDate) {
      lines.push(`\n=== ${date} ===`);
      curDate = date;
    }

    const files = getSessionFiles(s);
    if (!files.length) continue;

    const meta = extractMeta(path.join(STILLS_DIR, s, files[0]));
    const t1 = fileTime(files[0]);
    const t2 = files.length > 1 ? fileTime(files[files.length - 1]) : t1;
    const app = meta.app || '?';
    const win = (meta.window && meta.window !== 'unknown') ? ` — ${meta.window}` : '';
    const url = (meta.url && meta.url !== 'unknown') ? ` [${meta.url}]` : '';
    const mins = Math.round(files.length * 4 / 60);

    lines.push(`${t1}–${t2} | ${app}${win}${url} | ${files.length}c ~${mins}m`);
    totalCaptures += files.length;
    totalMins += mins;
  }

  console.log(`FAMILIAR TIMELINE: ${start} → ${end}`);
  console.log(`${sessions.length} sessions | ${totalCaptures} captures | ~${Math.floor(totalMins / 60)}h ${totalMins % 60}m screen time`);
  lines.forEach(l => console.log(l));
}

function cmdApps(args) {
  const { start, end } = parseDateRange(args[0], args[1]);
  const sessions = getSessionsInRange(start, end);

  const stats = {};
  let total = 0;

  for (const s of sessions) {
    const files = getSessionFiles(s);
    if (!files.length) continue;
    const meta = extractMeta(path.join(STILLS_DIR, s, files[0]));
    const app = meta.app || 'unknown';
    if (!stats[app]) stats[app] = { captures: 0, sessions: 0 };
    stats[app].captures += files.length;
    stats[app].sessions++;
    total += files.length;
  }

  const hours = Math.floor(total * 4 / 3600);
  const mins = Math.round((total * 4 % 3600) / 60);

  console.log(`APP USAGE: ${start} → ${end}`);
  console.log(`${total} captures | ${sessions.length} sessions | ~${hours}h ${mins}m total screen time\n`);

  const sorted = Object.entries(stats).sort((a, b) => b[1].captures - a[1].captures);
  for (const [app, s] of sorted) {
    const pct = ((s.captures / total) * 100).toFixed(1);
    const appMins = Math.round(s.captures * 4 / 60);
    const appH = Math.floor(appMins / 60);
    const appM = appMins % 60;
    const time = appH > 0 ? `${appH}h ${appM}m` : `${appM}m`;
    console.log(`${pct.padStart(5)}% | ${app.padEnd(25)} | ${time.padStart(8)} | ${s.sessions} sessions`);
  }
}

function cmdSearch(args) {
  const term = args[0];
  if (!term) {
    console.error('Usage: search <term> [days|date] [end_date]');
    process.exit(1);
  }
  const { start, end } = parseDateRange(args[1] || '7', args[2]);
  const sessions = getSessionsInRange(start, end);

  console.log(`SEARCH: "${term}" | ${start} → ${end} | scanning ${sessions.length} sessions...`);
  console.log('');

  // Escape term for grep
  const escaped = term.replace(/[\\'"[\]{}()*+?.^$|]/g, '\\$&');
  let totalMatches = 0;
  let matchedSessions = 0;

  for (const s of sessions) {
    const dir = path.join(STILLS_DIR, s);
    let matchCount = 0;

    try {
      const result = execSync(
        `grep -rli "${escaped}" "${dir}" 2>/dev/null`,
        { maxBuffer: 5 * 1024 * 1024, timeout: 10000 }
      ).toString().trim();
      matchCount = result ? result.split('\n').length : 0;
    } catch {
      // grep returns exit code 1 when no matches — that's fine
      matchCount = 0;
    }

    if (matchCount > 0) {
      const files = getSessionFiles(s);
      const meta = extractMeta(path.join(dir, files[0]));
      const t1 = fileTime(files[0]);
      const t2 = files.length > 1 ? fileTime(files[files.length - 1]) : t1;
      console.log(`${s.slice(8, 18)} ${t1}–${t2} | ${meta.app || '?'} — ${meta.window || ''} | ${matchCount} hits`);
      totalMatches += matchCount;
      matchedSessions++;
    }
  }

  console.log(`\nTOTAL: ${totalMatches} matches in ${matchedSessions}/${sessions.length} sessions`);
}

function cmdDeep(args) {
  const { start, end } = parseDateRange(args[0] || 'today', args[1]);
  const interval = parseInt(args[2]) || 15; // sample every Nth file (~1min at 4s/capture)
  const maxOCRLines = 20;
  const sessions = getSessionsInRange(start, end);

  console.log(`DEEP DIVE: ${start} → ${end} | ${sessions.length} sessions | sample every ${interval}th (~${interval * 4}s)`);
  console.log('');

  let curDate = '';
  let prevOCR = '';

  for (const s of sessions) {
    const date = s.slice(8, 18);
    if (date !== curDate) {
      console.log(`\n=== ${date} ===`);
      curDate = date;
    }

    const files = getSessionFiles(s);
    if (!files.length) continue;

    const meta = extractMeta(path.join(STILLS_DIR, s, files[0]));
    const t1 = fileTime(files[0]);
    const t2 = files.length > 1 ? fileTime(files[files.length - 1]) : t1;
    console.log(`\n--- ${t1}–${t2} | ${meta.app || '?'} — ${meta.window || ''} | ${files.length}c ---`);

    for (let i = 0; i < files.length; i += interval) {
      const fp = path.join(STILLS_DIR, s, files[i]);
      const ocr = extractOCR(fp, maxOCRLines);
      // Skip duplicate consecutive OCR (same screen, nothing changed)
      if (ocr && ocr !== prevOCR) {
        console.log(`[${fileTime(files[i])}]`);
        console.log(ocr);
        console.log('');
        prevOCR = ocr;
      }
    }
  }
}

function cmdSessions(args) {
  const { start, end } = parseDateRange(args[0] || 'today', args[1]);
  const sessions = getSessionsInRange(start, end);

  console.log(`SESSIONS: ${start} → ${end} | ${sessions.length} total\n`);

  let curDate = '';
  for (const s of sessions) {
    const date = s.slice(8, 18);
    if (date !== curDate) {
      if (curDate) console.log('');
      console.log(`--- ${date} ---`);
      curDate = date;
    }
    const count = getSessionFiles(s).length;
    const time = s.slice(19, 21) + ':' + s.slice(22, 24) + ':' + s.slice(25, 27);
    console.log(`  ${time} | ${count} files | ${s}`);
  }
}

function cmdForensic(args) {
  const { start, end } = parseDateRange(args[0] || 'today', args[1]);
  const appFilter = args.find(a => a.startsWith('app:'));
  const termFilter = args.find(a => a.startsWith('find:'));
  const sessions = getSessionsInRange(start, end);

  const filterApp = appFilter ? appFilter.slice(4).toLowerCase() : null;
  const filterTerm = termFilter ? termFilter.slice(5).toLowerCase() : null;

  console.log(`FORENSIC: ${start} → ${end} | ${sessions.length} sessions`);
  if (filterApp) console.log(`  App filter: ${filterApp}`);
  if (filterTerm) console.log(`  Text filter: ${filterTerm}`);
  console.log('');

  let curDate = '';
  let prevOCR = '';
  let frameCount = 0;
  let dedupSkips = 0;

  for (const s of sessions) {
    const files = getSessionFiles(s);
    if (!files.length) continue;

    const dir = path.join(STILLS_DIR, s);
    const meta = extractMeta(path.join(dir, files[0]));

    // App filter: skip sessions that don't match
    if (filterApp && (!meta.app || !meta.app.toLowerCase().includes(filterApp))) continue;

    const date = s.slice(8, 18);
    if (date !== curDate) {
      console.log(`\n=== ${date} ===`);
      curDate = date;
    }

    const t1 = fileTime(files[0]);
    const t2 = files.length > 1 ? fileTime(files[files.length - 1]) : t1;
    console.log(`\n--- ${t1}–${t2} | ${meta.app || '?'} — ${meta.window || ''} | ${files.length} frames ---`);

    for (let i = 0; i < files.length; i++) {
      const fp = path.join(dir, files[i]);
      try {
        const content = fs.readFileSync(fp, 'utf8');

        // Text filter: skip frames that don't contain the term
        if (filterTerm && !content.toLowerCase().includes(filterTerm)) continue;

        // Extract OCR
        const ocrIdx = content.indexOf('# OCR');
        const ocr = ocrIdx !== -1 ? content.slice(ocrIdx + 6).trim() : '';

        // Dedup consecutive identical screens
        if (ocr === prevOCR) {
          dedupSkips++;
          continue;
        }
        prevOCR = ocr;

        // Extract layout map
        const layoutIdx = content.indexOf('# Layout Map');
        const ocrStart = content.indexOf('# OCR');
        let layout = '';
        if (layoutIdx !== -1 && ocrStart !== -1) {
          layout = content.slice(layoutIdx + 13, ocrStart).trim();
        }

        // Extract per-frame metadata
        const fMeta = {};
        const fAppMatch = content.match(/^app:\s*(.+)$/m);
        const fWinMatch = content.match(/^window_title_norm:\s*(.+)$/m);
        const fUrlMatch = content.match(/^url:\s*(.+)$/m);
        if (fAppMatch) fMeta.app = fAppMatch[1].trim();
        if (fWinMatch) fMeta.window = fWinMatch[1].trim();
        if (fUrlMatch && fUrlMatch[1].trim() !== 'unknown') fMeta.url = fUrlMatch[1].trim();

        console.log(`\n[${fileTime(files[i])}] ${fMeta.app || ''} — ${fMeta.window || ''}`);
        if (fMeta.url) console.log(`  URL: ${fMeta.url}`);
        if (layout) {
          // Show only CONTENT and HEADER blocks for conciseness
          const blocks = layout.split('\n').filter(l =>
            l.startsWith('[CONTENT]') || l.startsWith('[HEADER]') || l.startsWith('[SIDEBAR]')
          );
          if (blocks.length) console.log(`  Layout: ${blocks.length} blocks`);
        }
        if (ocr) console.log(ocr);

        frameCount++;
      } catch {}
    }
  }

  console.log(`\n--- FORENSIC SUMMARY ---`);
  console.log(`Frames shown: ${frameCount} | Dedup skipped: ${dedupSkips}`);
}

function cmdRaw(args) {
  const pattern = args[0];
  const maxFiles = parseInt(args[1]) || 30;

  if (!pattern) {
    console.error('Usage: raw <session_pattern> [max_files]');
    process.exit(1);
  }

  const match = fs.readdirSync(STILLS_DIR)
    .filter(s => s.includes(pattern))
    .sort();

  if (!match.length) {
    console.error(`No session matching "${pattern}"`);
    process.exit(1);
  }

  const session = match[0];
  const dir = path.join(STILLS_DIR, session);
  const files = getSessionFiles(session);

  console.log(`RAW: ${session} | ${files.length} files, showing ${Math.min(maxFiles, files.length)}\n`);

  for (let i = 0; i < Math.min(maxFiles, files.length); i++) {
    console.log(`\n=== ${files[i]} ===`);
    console.log(fs.readFileSync(path.join(dir, files[i]), 'utf8'));
  }
}

// === Main ===

const [cmd, ...args] = process.argv.slice(2);

switch (cmd) {
  case 'timeline': cmdTimeline(args); break;
  case 'apps':     cmdApps(args); break;
  case 'search':   cmdSearch(args); break;
  case 'deep':     cmdDeep(args); break;
  case 'sessions': cmdSessions(args); break;
  case 'raw':      cmdRaw(args); break;
  case 'forensic': cmdForensic(args); break;
  default:
    console.log(`familiar-extract — Screen history extraction engine

Commands:
  timeline [7|today|yesterday|date] [end]    Activity timeline (1 line per session)
  apps     [7|today|yesterday|date] [end]    App usage breakdown
  search   <term> [days|date] [end]          Search screen content
  deep     [today|yesterday|date] [end] [N]  Sampled OCR (every Nth capture)
  sessions [today|yesterday|date] [end]      List session folders
  raw      <session_pattern> [max_files]     Full session content
  forensic [today|yesterday|date] [end] [app:<name>] [find:<term>]
                                            Every frame, deduped, with layout

Date ranges:
  7           Last 7 days (default)
  today       Today only
  yesterday   Yesterday only
  14          Last 14 days
  2026-03-01  Specific date
  2026-03-01 2026-03-03  Date range`);
}
