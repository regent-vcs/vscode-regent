# Contributing to re_gent VS Code Extension

Thanks for your interest in contributing! This document covers the development setup and guidelines.

## Development Setup

### Prerequisites
- Node.js 18+ and npm
- VS Code 1.80+
- The re_gent CLI installed (`rgt` command available)

### Clone and Install
```bash
git clone https://github.com/regent-vcs/vscode-regent
cd vscode-regent
npm install
```

### Running in Development
1. Open this folder in VS Code
2. Press `F5` to launch Extension Development Host
3. Open a workspace with a `.regent/` directory
4. Test the extension features

### Building
```bash
npm run compile    # Compile TypeScript
npm run watch      # Watch mode for development
```

### Testing
```bash
npm test           # Run all tests
```

### Linting & Formatting
```bash
npm run lint       # ESLint
npm run format     # Prettier
```

## Project Structure

```
src/
├── extension.ts              # Entry point
├── regent/                   # Core re_gent data access
│   ├── store.ts              # Main abstraction
│   ├── types.ts              # TypeScript types
│   └── ...
├── ui/                       # VS Code UI components
│   ├── blameDecorator.ts     # Inline blame rendering
│   ├── hoverProvider.ts      # Hover tooltips
│   └── ...
└── commands/                 # Command implementations

test/
├── suite/                    # Unit and integration tests
└── fixtures/                 # Test data
```

## Coding Guidelines

### Style
- Follow the existing code style (enforced by ESLint + Prettier)
- Use TypeScript strict mode
- Prefer async/await over callbacks
- Document public APIs with JSDoc comments

### Naming
- Use PascalCase for classes: `RegentStore`, `BlameDecorator`
- Use camelCase for functions/variables: `getBlameForFile`, `sessionId`
- Use UPPER_CASE for constants: `REGENT_PURPLE`

### re_gent Vocabulary
Use consistent terminology (from [BRAND.md](https://github.com/regent-vcs/regent/blob/main/BRAND.md)):
- **Step** (not commit, snapshot)
- **Session** (not run, instance)
- **Transcript** (not conversation, chat log)
- **Cause** (not trigger, reason)
- **Tree** (not snapshot, filesystem)
- **Blob** (not file, object)

### Performance
- Cache expensive operations (step lookups, blame maps)
- Only process visible editor lines
- Debounce rapid updates (e.g., scrolling)
- Target <50ms for decoration renders

### Error Handling
- Always handle missing `.regent/` gracefully
- Log errors to console, show user-friendly messages
- Degrade gracefully for pre-blame files

## Testing Guidelines

### Unit Tests
Write tests for:
- `RegentStore` methods (SQLite queries, object reads)
- Blame map parsing and line lookups
- Utility functions (formatting, caching)

### Integration Tests
Test full extension behavior:
- Extension activation
- Decoration rendering
- Command execution

### Manual Testing Checklist
Before submitting a PR, verify:
- [ ] Blame annotations appear on file open
- [ ] Hover shows correct metadata
- [ ] Timeline view lists steps
- [ ] No performance issues with large files (1000+ lines)
- [ ] Works on fresh workspace

## Submitting Changes

### Pull Request Process
1. Fork the repo
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Make your changes
4. Run tests: `npm test`
5. Run lint: `npm run lint`
6. Commit with [Conventional Commits](https://conventionalcommits.org/):
   - `feat:` new feature
   - `fix:` bug fix
   - `docs:` documentation
   - `test:` test changes
   - `chore:` tooling, deps
7. Push and open a PR

### Commit Messages
```
# Good
feat: add inline blame decorations with configurable position

Adds gutter and inline decoration modes. Closes #42.

# Bad
updated some files
```

### PR Description Template
```markdown
## Summary
Brief description of what this PR does

## Changes
- Added X
- Fixed Y
- Changed Z

## Testing
- [ ] Manual testing checklist completed
- [ ] Unit tests added/updated
- [ ] No performance regressions

## Screenshots
(if UI changes)
```

## Questions or Issues?

- **Bugs**: Open an issue with reproduction steps
- **Features**: Open an issue describing the use case
- **Questions**: Ask in discussions or issues

## Code of Conduct

Be respectful, inclusive, and collaborative. This project follows the [Contributor Covenant](https://www.contributor-covenant.org/).

---

Thanks for contributing to re_gent! 👑
