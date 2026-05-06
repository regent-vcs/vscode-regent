/**
 * Inline blame decorations showing step hash, tool name, and time ago
 */

import * as vscode from 'vscode';
import * as path from 'path';
import { RegentStore } from '../regent/store';
import { Step } from '../regent/types';
import { timeAgo, shortHash } from '../util/formatting';

export class BlameDecorator {
  private decorationType: vscode.TextEditorDecorationType;
  private store: RegentStore;
  private disposables: vscode.Disposable[] = [];
  private updateTimeout: NodeJS.Timeout | undefined;
  private currentSessionId: string | null = null;

  constructor(store: RegentStore) {
    this.store = store;

    // Create decoration type for inline blame (dim and subtle)
    this.decorationType = vscode.window.createTextEditorDecorationType({
      after: {
        margin: '0 0 0 3em',
        color: new vscode.ThemeColor('editorCodeLens.foreground'),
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

    // Listen to cursor position changes (for current-line-only blame)
    this.disposables.push(
      vscode.window.onDidChangeTextEditorSelection((e) => {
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

    // Only process file:// URIs
    if (editor.document.uri.scheme !== 'file') {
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
      this.currentSessionId = await this.store.getCurrentSession();
      if (!this.currentSessionId) {
        return;
      }

      // Get blame for file
      const blameMap = await this.store.getBlameForFile(this.currentSessionId, normalizedPath);
      if (!blameMap || blameMap.lines.length === 0) {
        editor.setDecorations(this.decorationType, []);
        return;
      }

      // Only show blame for current line (cursor position)
      const currentLine = editor.selection.active.line;
      const decorations: vscode.DecorationOptions[] = [];

      if (currentLine < blameMap.lines.length) {
        const stepHash = blameMap.lines[currentLine];
        if (stepHash) {
          try {
            // Read step (from cache if available)
            const step = await this.store.readStep(stepHash);

            // Get user prompt for this step
            const userPrompt = await this.store.getUserPromptForStep(stepHash);

            // Format decoration text (short version)
            const decorationText = this.formatShortBlame(userPrompt);

            // Create decoration for current line only
            const decoration: vscode.DecorationOptions = {
              range: new vscode.Range(currentLine, Number.MAX_SAFE_INTEGER, currentLine, Number.MAX_SAFE_INTEGER),
              renderOptions: {
                after: {
                  contentText: decorationText,
                },
              },
              hoverMessage: await this.createHoverMessage(stepHash, userPrompt),
            };

            decorations.push(decoration);
          } catch (error) {
            // Ignore - step not found
          }
        }
      }

      editor.setDecorations(this.decorationType, decorations);
    } catch (error) {
      // Silently fail
    }
  }

  /**
   * Format short blame text: show user's prompt or "Human" for direct edits
   */
  private formatShortBlame(userPrompt: string | null): string {
    if (userPrompt) {
      // Show the user's prompt (truncated)
      const truncated = userPrompt.length > 50
        ? userPrompt.substring(0, 50).trim() + '...'
        : userPrompt;
      return truncated;
    } else {
      // No prompt = direct human edit via tool
      return 'Human';
    }
  }

  /**
   * Create hover message for blame decoration
   */
  private async createHoverMessage(stepHash: string, userPrompt: string | null): Promise<vscode.MarkdownString> {
    const markdown = new vscode.MarkdownString();
    markdown.isTrusted = true;

    if (userPrompt) {
      // Show the full user prompt
      markdown.appendMarkdown(`**User prompt:**\n\n`);
      markdown.appendText(userPrompt);
      markdown.appendMarkdown(`\n\n---\n\n`);
      markdown.appendMarkdown(`[Show Full Conversation](command:regent.showContext?${encodeURIComponent(JSON.stringify(stepHash))}) • `);
      markdown.appendMarkdown(`[Show Step Details](command:regent.showStep?${encodeURIComponent(JSON.stringify(stepHash))})`);
    } else {
      // Direct human edit
      markdown.appendMarkdown(`**Direct edit** (no agent prompt)\n\n`);
      markdown.appendMarkdown(`[Show Step Details](command:regent.showStep?${encodeURIComponent(JSON.stringify(stepHash))})`);
    }

    return markdown;
  }

  /**
   * Refresh all decorations
   */
  async refresh(): Promise<void> {
    // Reload database from disk
    this.store.close();
    await this.store.init();

    // Force re-fetch session
    this.currentSessionId = null;

    // Update active editor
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
