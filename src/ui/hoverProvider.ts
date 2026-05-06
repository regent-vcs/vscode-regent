/**
 * Hover provider showing full step metadata
 */

import * as vscode from 'vscode';
import * as path from 'path';
import { RegentStore } from '../regent/store';
import { Step } from '../regent/types';
import { formatTimestamp, timeAgo, shortHash, formatJSON, truncate } from '../util/formatting';

export class BlameHoverProvider implements vscode.HoverProvider {
  private store: RegentStore;
  private currentSessionId: string | null = null;

  constructor(store: RegentStore) {
    this.store = store;
  }

  async provideHover(
    document: vscode.TextDocument,
    position: vscode.Position,
    _token: vscode.CancellationToken
  ): Promise<vscode.Hover | undefined> {
    try {
      // Get workspace-relative path
      const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      if (!workspaceRoot) {
        return undefined;
      }

      const filePath = path.relative(workspaceRoot, document.uri.fsPath);
      const normalizedPath = filePath.split(path.sep).join('/');

      // Get current session
      if (!this.currentSessionId) {
        this.currentSessionId = await this.store.getCurrentSession();
        if (!this.currentSessionId) {
          return undefined;
        }
      }

      // Get blame for file
      const blameMap = await this.store.getBlameForFile(this.currentSessionId, normalizedPath);
      if (!blameMap || position.line >= blameMap.lines.length) {
        return undefined;
      }

      const stepHash = blameMap.lines[position.line];
      if (!stepHash) {
        return undefined;
      }

      // Read step
      let step: Step;
      try {
        step = await this.store.readStep(stepHash);
      } catch (error) {
        // Pre-tracking file
        const markdown = new vscode.MarkdownString();
        markdown.appendMarkdown(`**re_gent Step**: \`${shortHash(stepHash)}\`\n\n`);
        markdown.appendMarkdown('_This line was added before blame tracking was enabled._');
        return new vscode.Hover(markdown);
      }

      // Build hover content
      const markdown = await this.buildHoverMarkdown(stepHash, step);
      return new vscode.Hover(markdown);
    } catch (error) {
      console.error('Hover provider error:', error);
      return undefined;
    }
  }

  /**
   * Build markdown content for hover
   */
  private async buildHoverMarkdown(stepHash: string, step: Step): Promise<vscode.MarkdownString> {
    const markdown = new vscode.MarkdownString();
    markdown.isTrusted = true;
    markdown.supportHtml = true;

    // Header
    markdown.appendMarkdown(`**re_gent Step**: \`${stepHash}\`\n\n`);

    // Basic info
    markdown.appendMarkdown(`**Tool**: ${step.cause.tool_name}\n\n`);
    markdown.appendMarkdown(`**Time**: ${formatTimestamp(step.ts)} _(${timeAgo(step.ts)})_\n\n`);
    markdown.appendMarkdown(`**Session**: \`${step.session_id}\`\n\n`);

    if (step.cause.tool_use_id) {
      markdown.appendMarkdown(`**Tool Use ID**: \`${step.cause.tool_use_id}\`\n\n`);
    }

    // User prompt (if available)
    const messages = await this.store.getMessagesForStep(stepHash);
    const userMessage = messages.find(msg => msg.message_type === 'user');
    if (userMessage?.content_text) {
      markdown.appendMarkdown(`**User Prompt**:\n`);
      markdown.appendMarkdown(`> ${userMessage.content_text}\n\n`);
    }

    // Tool arguments (if available)
    if (step.cause.args_blob) {
      try {
        const argsData = this.store.readBlob(step.cause.args_blob);
        const args = JSON.parse(argsData.toString('utf-8'));
        const argsStr = formatJSON(args);
        const truncated = truncate(argsStr, 500);

        markdown.appendMarkdown(`**Tool Arguments**:\n`);
        markdown.appendCodeblock(truncated, 'json');
      } catch (error) {
        // Args blob not found or invalid
      }
    }

    // Tool result (if available)
    if (step.cause.result_blob) {
      try {
        const resultData = this.store.readBlob(step.cause.result_blob);
        const result = JSON.parse(resultData.toString('utf-8'));
        const resultStr = formatJSON(result);
        const truncated = truncate(resultStr, 300);

        markdown.appendMarkdown(`\n**Tool Result** (excerpt):\n`);
        markdown.appendCodeblock(truncated, 'json');
      } catch (error) {
        // Result blob not found
      }
    }

    // Command links
    markdown.appendMarkdown(`\n\n---\n\n`);

    const showContextUri = vscode.Uri.parse(
      `command:regent.showContext?${encodeURIComponent(JSON.stringify(stepHash))}`
    );
    markdown.appendMarkdown(`[Show Full Context](${showContextUri})`);

    const showStepUri = vscode.Uri.parse(
      `command:regent.showStep?${encodeURIComponent(JSON.stringify(stepHash))}`
    );
    markdown.appendMarkdown(` | [Show Step Details](${showStepUri})`);

    return markdown;
  }

  /**
   * Reset session cache
   */
  reset(): void {
    this.currentSessionId = null;
  }
}
