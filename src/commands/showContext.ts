/**
 * Show conversation context command
 */

import * as vscode from 'vscode';
import { RegentStore } from '../regent/store';
import { ConversationPanel } from '../ui/conversationPanel';

export async function showContextCommand(store: RegentStore, stepHash?: string): Promise<void> {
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

    // Show conversation panel
    await ConversationPanel.show(store, stepHash);
  } catch (error) {
    vscode.window.showErrorMessage(`Failed to show context: ${error}`);
  }
}
