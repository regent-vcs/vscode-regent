/**
 * Inline blame decorations showing step hash, tool name, and time ago
 */

import * as vscode from 'vscode';
import * as path from 'path';
import { RegentStore } from '../regent/store';
import { BlameMap, Step } from '../regent/types';
import { timeAgo, shortHash } from '../util/formatting';

export class BlameDecorator {
  private decorationType: vscode.TextEditorDecorationType;
  private store: RegentStore;
  private disposables: vscode.Disposable[] = [];
  private updateTimeout: NodeJS.Timeout | undefined;
  private currentSessionId: string | null = null;

  constructor(store: RegentStore) {
    this.store = store;

    // Create decoration type for inline blame
    this.decorationType = vscode.window.createTextEditorDecorationType({
      after: {
        margin: '0 0 0 2em',
        color: new vscode.ThemeColor('editorLineNumber.foreground'),
        fontStyle: 'italic',
      },
    });

    // Listen to editor changes
    this.disposables.push(
      vscode.window.onDidChangeActiveTextEditor((editor) => {
        this.scheduleUpdate(editor);
      })
    );

    this.disposables.push(
      vscode.window.onDidChangeTextEditorVisibleRanges((e) => {
        this.scheduleUpdate(e.textEditor);
      })
    );

    this.disposables.push(
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration('regent.enableInlineBlame')) {
          this.refresh();
        }
      })
    );

    // Initial update
    if (vscode.window.activeTextEditor) {
      this.scheduleUpdate(vscode.window.activeTextEditor);
    }
  }

  /**
   * Schedule a debounced update
   */
  private scheduleUpdate(editor: vscode.TextEditor | undefined): void {
    if (this.updateTimeout) {
      clearTimeout(this.updateTimeout);
    }

    this.updateTimeout = setTimeout(() => {
      this.updateDecorations(editor);
    }, 200);
  }

  /**
   * Update decorations for the active editor
   */
  private async updateDecorations(editor: vscode.TextEditor | undefined): Promise<void> {
    if (!editor) {
      return;
    }

    // Check if inline blame is enabled
    const config = vscode.workspace.getConfiguration('regent');
    const enabled = config.get<boolean>('enableInlineBlame', true);
    if (!enabled) {
      editor.setDecorations(this.decorationType, []);
      return;
    }

    try {
      // Get workspace-relative path
      const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      if (!workspaceRoot) {
        return;
      }

      const filePath = path.relative(workspaceRoot, editor.document.uri.fsPath);
      const normalizedPath = filePath.split(path.sep).join('/');

      // Get current session
      if (!this.currentSessionId) {
        this.currentSessionId = await this.store.getCurrentSession();
        if (!this.currentSessionId) {
          return;
        }
      }

      // Get blame for file
      const blameMap = await this.store.getBlameForFile(this.currentSessionId, normalizedPath);
      if (!blameMap || blameMap.lines.length === 0) {
        editor.setDecorations(this.decorationType, []);
        return;
      }

      // Get visible ranges
      const visibleRanges = editor.visibleRanges;
      const decorations: vscode.DecorationOptions[] = [];

      // Process only visible lines
      for (const range of visibleRanges) {
        for (let lineNum = range.start.line; lineNum <= range.end.line; lineNum++) {
          if (lineNum >= blameMap.lines.length) {
            break;
          }

          const stepHash = blameMap.lines[lineNum];
          if (!stepHash) {
            continue;
          }

          try {
            // Read step (from cache if available)
            const step = await this.store.readStep(stepHash);

            // Format decoration text
            const decorationText = this.formatBlameText(stepHash, step);

            // Create decoration
            const decoration: vscode.DecorationOptions = {
              range: new vscode.Range(lineNum, Number.MAX_SAFE_INTEGER, lineNum, Number.MAX_SAFE_INTEGER),
              renderOptions: {
                after: {
                  contentText: decorationText,
                },
              },
            };

            decorations.push(decoration);
          } catch (error) {
            // Step not found - might be pre-blame or intermediate hash
            const decoration: vscode.DecorationOptions = {
              range: new vscode.Range(lineNum, Number.MAX_SAFE_INTEGER, lineNum, Number.MAX_SAFE_INTEGER),
              renderOptions: {
                after: {
                  contentText: `${shortHash(stepHash)} • (pre-tracking)`,
                },
              },
            };
            decorations.push(decoration);
          }
        }
      }

      editor.setDecorations(this.decorationType, decorations);
    } catch (error) {
      // Silently fail - file might not be tracked
      console.error('Blame decoration error:', error);
    }
  }

  /**
   * Format blame text for display
   */
  private formatBlameText(stepHash: string, step: Step): string {
    const shortHashStr = shortHash(stepHash);
    const toolName = step.cause.tool_name;
    const timeAgoStr = timeAgo(step.ts);

    return `${shortHashStr} • ${toolName} • ${timeAgoStr}`;
  }

  /**
   * Refresh all decorations
   */
  async refresh(): Promise<void> {
    this.currentSessionId = null; // Force re-fetch
    if (vscode.window.activeTextEditor) {
      await this.updateDecorations(vscode.window.activeTextEditor);
    }
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    if (this.updateTimeout) {
      clearTimeout(this.updateTimeout);
    }
    this.decorationType.dispose();
    this.disposables.forEach((d) => d.dispose());
  }
}
