/**
 * Webview panel showing conversation context for a step
 */

import * as vscode from 'vscode';
import { RegentStore } from '../regent/store';
import { Step, Message } from '../regent/types';
import { formatTimestamp, shortHash, formatJSON } from '../util/formatting';

export class ConversationPanel {
  private static currentPanel: ConversationPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private readonly store: RegentStore;

  private constructor(panel: vscode.WebviewPanel, store: RegentStore) {
    this.panel = panel;
    this.store = store;

    // Handle disposal
    this.panel.onDidDispose(() => {
      ConversationPanel.currentPanel = undefined;
    });
  }

  /**
   * Show conversation context for a step
   */
  public static async show(store: RegentStore, stepHash: string): Promise<void> {
    const column = vscode.window.activeTextEditor
      ? vscode.window.activeTextEditor.viewColumn
      : undefined;

    // Reuse existing panel if available
    if (ConversationPanel.currentPanel) {
      ConversationPanel.currentPanel.panel.reveal(column);
      await ConversationPanel.currentPanel.update(stepHash);
      return;
    }

    // Create new panel
    const panel = vscode.window.createWebviewPanel(
      'regentConversation',
      're_gent Conversation Context',
      column || vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
      }
    );

    ConversationPanel.currentPanel = new ConversationPanel(panel, store);
    await ConversationPanel.currentPanel.update(stepHash);
  }

  /**
   * Update panel content with step context
   */
  private async update(stepHash: string): Promise<void> {
    try {
      this.panel.webview.html = this.getLoadingHtml();

      // Read step
      const step = await this.store.readStep(stepHash);

      // Get full session transcript
      const dbMessages = await this.store.getMessagesForSession(step.session_id);

      // Convert DBMessage to Message format for rendering
      const messages: Message[] = dbMessages.map(msg => ({
        type: msg.message_type === 'tool_call' ? 'tool_use' : msg.message_type === 'tool_result' ? 'tool_result' : 'text',
        role: msg.message_type === 'user' ? 'user' : msg.message_type === 'assistant' ? 'assistant' : 'system',
        content: msg.content_text || msg.tool_output || '',
        name: msg.tool_name,
      }));

      // Render
      this.panel.webview.html = await this.getHtml(stepHash, step, messages);
    } catch (error) {
      this.panel.webview.html = this.getErrorHtml(String(error));
    }
  }

  /**
   * Get loading HTML
   */
  private getLoadingHtml(): string {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Loading...</title>
        <style>
          body {
            padding: 20px;
            font-family: var(--vscode-font-family);
            color: var(--vscode-foreground);
          }
        </style>
      </head>
      <body>
        <p>Loading conversation context...</p>
      </body>
      </html>
    `;
  }

  /**
   * Get error HTML
   */
  private getErrorHtml(error: string): string {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Error</title>
        <style>
          body {
            padding: 20px;
            font-family: var(--vscode-font-family);
            color: var(--vscode-foreground);
          }
          .error {
            color: var(--vscode-errorForeground);
            background: var(--vscode-inputValidation-errorBackground);
            padding: 10px;
            border-radius: 4px;
          }
        </style>
      </head>
      <body>
        <div class="error">
          <strong>Error loading conversation context:</strong>
          <pre>${this.escapeHtml(error)}</pre>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Get main HTML content
   */
  private async getHtml(stepHash: string, step: Step, messages: Message[]): Promise<string> {
    // Get the user prompt for this step
    const userPrompt = await this.store.getUserPromptForStep(stepHash);

    const messagesHtml = messages.map((msg, index) => this.renderMessage(msg, index)).join('\n');

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Conversation Context</title>
        <style>
          body {
            padding: 0;
            margin: 0;
            font-family: var(--vscode-font-family);
            font-size: var(--vscode-font-size);
            color: var(--vscode-foreground);
            background: var(--vscode-editor-background);
          }
          .header {
            padding: 20px;
            background: var(--vscode-sideBar-background);
            border-bottom: 1px solid var(--vscode-panel-border);
          }
          .header h1 {
            margin: 0 0 15px 0;
            font-size: 18px;
            font-weight: 600;
          }
          .step-details {
            background: var(--vscode-textCodeBlock-background);
            padding: 15px;
            border-radius: 6px;
            margin-bottom: 15px;
          }
          .step-details .label {
            font-weight: 600;
            color: var(--vscode-descriptionForeground);
            margin-bottom: 5px;
          }
          .step-details .value {
            margin-bottom: 10px;
          }
          .step-details .prompt {
            white-space: pre-wrap;
            word-wrap: break-word;
            line-height: 1.5;
          }
          .header .meta {
            color: var(--vscode-descriptionForeground);
            font-size: 13px;
          }
          .header .meta code {
            background: var(--vscode-textCodeBlock-background);
            padding: 2px 6px;
            border-radius: 3px;
            font-family: var(--vscode-editor-font-family);
          }
          .messages {
            padding: 20px;
          }
          .messages-title {
            font-size: 16px;
            font-weight: 600;
            margin-bottom: 15px;
            color: var(--vscode-foreground);
          }
          .message {
            margin-bottom: 20px;
            padding: 15px;
            border-radius: 6px;
            border: 1px solid var(--vscode-panel-border);
          }
          .message.user {
            background: var(--vscode-input-background);
          }
          .message.assistant {
            background: var(--vscode-editor-background);
          }
          .message .role {
            font-weight: 600;
            margin-bottom: 8px;
            color: var(--vscode-symbolIcon-classForeground);
          }
          .message .role.user {
            color: var(--vscode-symbolIcon-variableForeground);
          }
          .message .content {
            white-space: pre-wrap;
            word-wrap: break-word;
            line-height: 1.5;
          }
          .message .tool-use {
            background: var(--vscode-textCodeBlock-background);
            padding: 10px;
            border-radius: 4px;
            margin-top: 8px;
            font-family: var(--vscode-editor-font-family);
            font-size: 12px;
          }
          .message .tool-use .tool-name {
            font-weight: 600;
            color: var(--vscode-symbolIcon-functionForeground);
          }
          .message .tool-result {
            background: var(--vscode-terminal-ansiGreen);
            color: var(--vscode-terminal-ansiBrightBlack);
            padding: 10px;
            border-radius: 4px;
            margin-top: 8px;
            font-family: var(--vscode-editor-font-family);
            font-size: 12px;
          }
          pre {
            margin: 0;
            white-space: pre-wrap;
            word-wrap: break-word;
          }
          .empty {
            color: var(--vscode-descriptionForeground);
            font-style: italic;
            padding: 40px 20px;
            text-align: center;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>re_gent Step Details</h1>

          <div class="step-details">
            <div class="label">Original Prompt:</div>
            <div class="value prompt">${userPrompt ? this.escapeHtml(userPrompt) : '<em>Direct edit (no prompt)</em>'}</div>

            <div class="label">Tool Chain:</div>
            <div class="value"><code>${step.cause.tool_name}</code></div>

            <div class="label">Session:</div>
            <div class="value"><code>${shortHash(step.session_id)}</code></div>

            <div class="label">Step:</div>
            <div class="value"><code>${shortHash(stepHash)}</code></div>
          </div>

          <div class="meta">
            <strong>Time:</strong> ${formatTimestamp(step.ts)}
          </div>
        </div>
        <div class="messages">
          <div class="messages-title">Full Session Transcript</div>
          ${messages.length > 0 ? messagesHtml : '<div class="empty">No conversation messages found.</div>'}
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Render a single message
   */
  private renderMessage(msg: Message, _index: number): string {
    const role = msg.role || 'system';
    const roleClass = role === 'user' ? 'user' : 'assistant';

    let contentHtml = '';

    if (msg.type === 'text' && msg.content) {
      const text = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
      contentHtml = `<div class="content">${this.escapeHtml(text)}</div>`;
    } else if (msg.type === 'tool_use') {
      const toolName = msg.name || 'Unknown';
      const input = msg.content?.input || msg.content || {};
      contentHtml = `
        <div class="tool-use">
          <div class="tool-name">Tool: ${toolName}</div>
          <pre>${this.escapeHtml(formatJSON(input))}</pre>
        </div>
      `;
    } else if (msg.type === 'tool_result') {
      const content = msg.content || {};
      contentHtml = `
        <div class="tool-result">
          <strong>Tool Result</strong>
          <pre>${this.escapeHtml(formatJSON(content))}</pre>
        </div>
      `;
    } else {
      // Generic message
      contentHtml = `<div class="content"><pre>${this.escapeHtml(formatJSON(msg))}</pre></div>`;
    }

    return `
      <div class="message ${roleClass}">
        <div class="role ${roleClass}">${role.toUpperCase()}</div>
        ${contentHtml}
      </div>
    `;
  }

  /**
   * Escape HTML
   */
  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}
