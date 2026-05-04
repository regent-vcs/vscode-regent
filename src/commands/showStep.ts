/**
 * Show step details command
 */

import * as vscode from 'vscode';
import { RegentStore } from '../regent/store';
import { formatTimestamp, shortHash, formatJSON } from '../util/formatting';

export async function showStepCommand(store: RegentStore, stepHash?: string): Promise<void> {
  try {
    // If no hash provided, ask user
    if (!stepHash) {
      stepHash = await vscode.window.showInputBox({
        prompt: 'Enter step hash (full or short)',
        placeHolder: 'a1b2c3d4...',
      });

      if (!stepHash) {
        return;
      }
    }

    // Read step
    const step = await store.readStep(stepHash);

    // Build markdown output
    const markdown = new vscode.MarkdownString();
    markdown.isTrusted = true;

    markdown.appendMarkdown(`# re_gent Step Details\n\n`);
    markdown.appendMarkdown(`**Hash**: \`${stepHash}\`\n\n`);
    markdown.appendMarkdown(`**Time**: ${formatTimestamp(step.ts)}\n\n`);
    markdown.appendMarkdown(`**Tool**: ${step.cause.tool_name}\n\n`);
    markdown.appendMarkdown(`**Tool Use ID**: \`${step.cause.tool_use_id}\`\n\n`);
    markdown.appendMarkdown(`**Session**: \`${step.session_id}\`\n\n`);

    if (step.parent) {
      markdown.appendMarkdown(`**Parent**: \`${shortHash(step.parent)}\`\n\n`);
    }

    if (step.agent_id) {
      markdown.appendMarkdown(`**Agent**: \`${step.agent_id}\`\n\n`);
    }

    // Tool arguments
    if (step.cause.args_blob) {
      try {
        const argsData = store.readBlob(step.cause.args_blob);
        const args = JSON.parse(argsData.toString('utf-8'));
        markdown.appendMarkdown(`\n## Tool Arguments\n\n`);
        markdown.appendCodeblock(formatJSON(args), 'json');
      } catch (error) {
        markdown.appendMarkdown(`\n## Tool Arguments\n\n_Unable to load arguments_\n\n`);
      }
    }

    // Tool result
    if (step.cause.result_blob) {
      try {
        const resultData = store.readBlob(step.cause.result_blob);
        const result = JSON.parse(resultData.toString('utf-8'));
        markdown.appendMarkdown(`\n## Tool Result\n\n`);
        markdown.appendCodeblock(formatJSON(result), 'json');
      } catch (error) {
        markdown.appendMarkdown(`\n## Tool Result\n\n_Unable to load result_\n\n`);
      }
    }

    // Show in new editor
    const doc = await vscode.workspace.openTextDocument({
      content: markdownToText(markdown),
      language: 'markdown',
    });
    await vscode.window.showTextDocument(doc, { preview: false });
  } catch (error) {
    vscode.window.showErrorMessage(`Failed to show step: ${error}`);
  }
}

/**
 * Convert MarkdownString to plain text for display
 */
function markdownToText(markdown: vscode.MarkdownString): string {
  return markdown.value;
}
