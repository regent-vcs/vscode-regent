/**
 * Refresh blame annotations command
 */

import * as vscode from 'vscode';
import { BlameDecorator } from '../ui/blameDecorator';

export async function refreshBlameCommand(decorator: BlameDecorator): Promise<void> {
  try {
    await decorator.refresh();
    vscode.window.showInformationMessage('re_gent blame refreshed');
  } catch (error) {
    vscode.window.showErrorMessage(`Failed to refresh blame: ${error}`);
  }
}
