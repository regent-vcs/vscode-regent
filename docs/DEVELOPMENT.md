# Development Guide

## Quick Start

```bash
# Clone and install
git clone https://github.com/regent-vcs/vscode-regent
cd vscode-regent
npm install

# Compile TypeScript
npm run compile

# Or watch mode for development
npm run watch

# Open in VS Code
code .

# Press F5 to launch Extension Development Host
# Open a workspace with .regent/ directory to test
```

## Project Structure

```
src/
├── extension.ts              # Entry point - wires everything together
├── regent/                   # Core re_gent data access
│   ├── store.ts              # RegentStore - reads SQLite + objects
│   └── types.ts              # TypeScript interfaces
├── ui/                       # VS Code UI components
│   ├── blameDecorator.ts     # Inline blame annotations (main feature)
│   ├── hoverProvider.ts      # Hover tooltips
│   ├── timelineView.ts       # Session timeline TreeView
│   └── conversationPanel.ts  # Conversation context webview
├── commands/                 # Command implementations
│   ├── showStep.ts           # Show step details
│   ├── showContext.ts        # Show conversation context
│   └── refreshBlame.ts       # Refresh blame manually
└── util/                     # Utilities
    ├── cache.ts              # LRU cache for step objects
    └── formatting.ts         # Time ago, hash shortening, etc.
```

## Key Design Decisions

### Why sql.js (WASM) instead of better-sqlite3?

**TL;DR**: Native module compilation issues with Node 25.

- `better-sqlite3` is faster but requires native compilation (node-gyp)
- Compilation fails on newer Node versions due to V8 API changes
- `sql.js` is WASM-based, works everywhere, ~5-10ms slower (acceptable)
- Extension runs in VS Code's Electron environment, so WASM is fine

**Trade-off**: 
- Read performance: ~1-5ms (sql.js) vs ~0.1-1ms (better-sqlite3)
- For our use case (viewport-only rendering, ~50 lines), this is negligible

### Direct SQLite Access vs CLI Subprocess

We read `.regent/index.db` directly instead of calling `rgt` as a subprocess:

**Pros**:
- **Instant**: No subprocess overhead (~1-5ms vs 50-100ms)
- **Viewport-only**: Only query blame for visible lines
- **Cached**: Step objects cached in memory (LRU, 500 entries)
- **Safe**: Read-only mode, no writes

**Cons**:
- Coupled to SQLite schema (but schema is stable)
- Need to reimplement object store reads (simple path resolution)

**Verdict**: Worth it for performance. The extension should feel instant.

### Content-Addressed Storage

Reading objects is trivial:
1. Hash → path: `.regent/objects/${hash.slice(0,2)}/${hash}`
2. Read file, parse JSON
3. Cache in memory

No complex indexing needed - BLAKE3 hashing means identical content = identical path.

## Testing Strategy

### Manual Testing Checklist

Test in the `regent` repo itself (it tracks itself with `.regent/`):

1. **Basic activation**:
   - [ ] Open regent workspace in Extension Development Host
   - [ ] Check status bar shows "👑 re_gent"
   - [ ] Check timeline view appears in SCM panel

2. **Inline blame**:
   - [ ] Open `internal/cli/blame.go`
   - [ ] See inline annotations: `a1b2c3d • Edit • 5m ago`
   - [ ] Scroll - decorations update for visible lines
   - [ ] Disable config `regent.enableInlineBlame` - decorations disappear

3. **Hover tooltips**:
   - [ ] Hover over any line with blame
   - [ ] See step metadata: hash, tool, time, args excerpt
   - [ ] Click "Show Full Context" - webview opens

4. **Timeline view**:
   - [ ] Expand session in timeline
   - [ ] See list of steps (newest first)
   - [ ] Click step - command runs (placeholder for diff view)

5. **Conversation context**:
   - [ ] Run command: `re_gent: Show Conversation Context`
   - [ ] Enter a step hash
   - [ ] See webview with conversation messages

6. **Performance**:
   - [ ] Open large file (1000+ lines)
   - [ ] Blame renders in <50ms
   - [ ] Scrolling is smooth (no lag)

### Unit Testing (TODO)

```bash
npm test
```

Tests to write:
- `store.test.ts`: SQLite queries, object reads
- `cache.test.ts`: LRU eviction
- `formatting.test.ts`: Time ago, hash shortening

### Integration Testing (TODO)

Use `@vscode/test-electron` to test full extension:
- Extension activation
- Decoration rendering
- Command execution

## Debugging

### VS Code Debugger

1. Set breakpoints in TypeScript source
2. Press `F5` to launch Extension Development Host
3. Breakpoints hit in source files

### Console Logs

Extension logs appear in:
- **Extension Development Host**: Debug Console
- **Extension Host**: `Help > Toggle Developer Tools > Console`

### SQLite Queries

Test queries directly:
```bash
sqlite3 .regent/index.db
sqlite> SELECT * FROM sessions;
sqlite> SELECT * FROM steps LIMIT 5;
```

### Object Store

Inspect objects manually:
```bash
# Read a step
cat .regent/objects/ab/abc123...

# Pretty print JSON
cat .regent/objects/ab/abc123... | jq .
```

## Common Issues

### "Failed to initialize re_gent store"

- **Cause**: No `.regent/` directory or corrupted `index.db`
- **Fix**: Run `rgt init` in the workspace root

### "Object not found: [hash]"

- **Cause**: Blame map references a step that doesn't exist
- **Fix**: Pre-Phase-3 files (before blame tracking). Extension shows "(pre-tracking)" gracefully.

### Decorations not appearing

- **Cause**: File not tracked, or `regent.enableInlineBlame` is false
- **Fix**: Check config, ensure file is in the head tree

### Slow performance

- **Cause**: Large file (10k+ lines), all lines rendered at once
- **Fix**: Already implemented - viewport-only rendering. Check if decorator is bypassing visible ranges.

## Architecture Notes

### Blame Computation (Regent Core)

Regent precomputes blame at **write time** (not query time):
1. Hook captures tool call
2. Snapshot workspace (tree)
3. For each modified file:
   - Diff old/new content (Myers algorithm)
   - Attribute lines: unchanged = inherit parent, new/modified = current step
   - Store BlameMap as blob
4. Index step + files in SQLite

**This means**: The extension only needs to *read* precomputed blame. No diff computation needed.

### Session Model

- Each Claude Code session = one branch (ref at `refs/sessions/<session_id>`)
- Multiple sessions can run concurrently
- Extension defaults to most recent session
- Future: Allow switching sessions in UI

### Transcript Reconstruction

Transcripts are chained delta objects:
```
Transcript { prev: hash, new_messages: [hash...] }
```

To reconstruct:
1. Walk backward from head transcript
2. Collect all `new_messages` arrays
3. Reverse to get chronological order
4. Dereference each message hash

## Contributing

See [CONTRIBUTING.md](../CONTRIBUTING.md) for guidelines.

## License

MIT - see [LICENSE](../LICENSE)
