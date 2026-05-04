# Quick Start Guide

## Installation Complete! ✅

The extension is now installed in your VS Code.

---

## Test It Now

### 1. Open the regent repository
```bash
code /Users/shay/Projects/regent
```

This repository tracks itself with `.regent/` and has 5 steps captured.

### 2. Verify the extension loaded

**Status bar** (bottom left):
- Look for: `👑 re_gent`
- Click it to refresh blame

**SCM panel** (left sidebar):
- Click the Source Control icon
- Look for: "re_gent Timeline" section
- Expand it to see sessions → steps

### 3. See inline blame

Open any file that has been modified:
```bash
# In VS Code, open:
internal/cli/blame.go
internal/store/step.go
cmd/rgt/main.go
```

**You should see** (on each line, right side):
```
a1b2c3d • Edit • 5m ago
```

This shows:
- `a1b2c3d` - Short step hash (which tool call made this change)
- `Edit` - Tool name (Edit, Write, Bash, Read, etc.)
- `5m ago` - Time since the change

### 4. Hover for details

**Hover over any line** → A tooltip appears showing:
- Full step hash
- Tool name
- Timestamp (exact time + relative)
- Session ID
- Tool arguments (JSON formatted)
- Tool result (if available)
- Links: "Show Full Context" | "Show Step Details"

### 5. Browse history

**In SCM panel**, expand "re_gent Timeline":
- See all sessions (newest first)
- Expand a session → see all steps
- Click a step → shows step details

### 6. View conversation

**Option A**: Click "Show Full Context" in hover tooltip

**Option B**: Command palette
1. `Cmd+Shift+P` (or `Ctrl+Shift+P`)
2. Type: `re_gent: Show Conversation Context`
3. Enter a step hash (e.g., from hover or timeline)

A webview opens showing:
- The full conversation leading to that step
- User/assistant messages
- Tool calls with arguments
- Tool results

---

## Commands Available

Press `Cmd+Shift+P` and type "re_gent":

- **re_gent: Show Step Details** - View full metadata for a step
- **re_gent: Show Conversation Context** - See transcript leading to a change
- **re_gent: Refresh Blame** - Manually refresh inline annotations

---

## Configuration

`Cmd+,` (Settings) → Search for "re_gent":

- `regent.enableInlineBlame` - Enable/disable inline annotations (default: true)
- `regent.blamePosition` - "inline" or "gutter" (default: inline)
- `regent.sessionId` - Session to show (empty = most recent)

---

## Troubleshooting

### "No inline blame showing"

1. Check status bar shows "👑 re_gent" (extension activated)
2. Verify file is in workspace with `.regent/` directory
3. Run in terminal: `rgt log` (should show steps)
4. Check config: `regent.enableInlineBlame` is true
5. Try: Click status bar "👑 re_gent" to refresh

### "Failed to initialize re_gent store"

- No `.regent/` directory in workspace root
- Run: `rgt init` to initialize

### "Extension not loading"

- Check: `code --list-extensions | grep regent`
- Should show: `regent-vcs.vscode-regent`
- If missing: Re-run `code --install-extension vscode-regent-0.1.0.vsix`

---

## What's Happening Under the Hood

The extension:
1. Detects `.regent/` directory on workspace open
2. Reads `.regent/index.db` (SQLite) for step metadata
3. Reads `.regent/objects/` for step/blame/transcript data
4. Caches steps in memory (LRU, 500 entries)
5. Only processes visible lines (fast scrolling)
6. Updates decorations on scroll/edit (debounced 200ms)

**It's read-only** - never modifies your `.regent/` data.

---

## Performance

Expected timings:
- Blame query: <10ms (cached)
- Decoration render: <50ms (50 visible lines)
- Hover tooltip: <20ms (cached step)
- Timeline expand: <100ms (50 steps)

Should feel **instant** in normal use.

---

## Next Steps

### Try It On Your Own Projects

1. Pick a project you work on with Claude Code
2. Initialize: `rgt init`
3. Work for a bit (make some changes with Claude)
4. Open in VS Code → see blame history!

### Report Issues

Found a bug? Have feedback?
- File an issue: https://github.com/regent-vcs/vscode-regent/issues
- Or ping @shayliv

---

## Uninstall (if needed)

```bash
code --uninstall-extension regent-vcs.vscode-regent
```

---

**Enjoy exploring your AI agent's history!** 👑
