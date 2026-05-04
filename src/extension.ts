import * as vscode from 'vscode';
import * as path from 'path';
import { RegentStore } from './regent/store';
import { BlameDecorator } from './ui/blameDecorator';
import { BlameHoverProvider } from './ui/hoverProvider';
import { TimelineViewProvider } from './ui/timelineView';
import { showStepCommand } from './commands/showStep';
import { showContextCommand } from './commands/showContext';
import { refreshBlameCommand } from './commands/refreshBlame';

export async function activate(context: vscode.ExtensionContext) {
  console.log('re_gent extension activating...');

  // Check if workspace has .regent directory
  const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!workspaceRoot) {
    console.log('No workspace folder found');
    return;
  }

  const regentDir = path.join(workspaceRoot, '.regent');
  if (!RegentStore.exists(regentDir)) {
    console.log('No .regent directory found in workspace');
    return;
  }

  console.log(`re_gent repository found at: ${regentDir}`);

  // Initialize store
  const store = new RegentStore(regentDir);
  try {
    await store.init();
  } catch (error) {
    console.error('Failed to initialize re_gent store:', error);
    vscode.window.showErrorMessage(`re_gent: Failed to initialize: ${error}`);
    return;
  }

  // Initialize blame decorator
  const blameDecorator = new BlameDecorator(store);
  context.subscriptions.push(blameDecorator);

  // Register hover provider
  const hoverProvider = new BlameHoverProvider(store);
  context.subscriptions.push(
    vscode.languages.registerHoverProvider({ scheme: 'file' }, hoverProvider)
  );

  // Register timeline view
  const timelineProvider = new TimelineViewProvider(store);
  const treeView = vscode.window.createTreeView('regentTimeline', {
    treeDataProvider: timelineProvider,
  });
  context.subscriptions.push(treeView);

  // Register commands
  context.subscriptions.push(
    vscode.commands.registerCommand('regent.showStep', (stepHash?: string) => {
      return showStepCommand(store, stepHash);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('regent.showContext', (stepHash?: string) => {
      return showContextCommand(store, stepHash);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('regent.refreshBlame', () => {
      return refreshBlameCommand(blameDecorator);
    })
  );

  // Show status bar item
  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBarItem.text = '$(crown) re_gent';
  statusBarItem.tooltip = 're_gent version control active';
  statusBarItem.command = 'regent.refreshBlame';
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);

  // Clean up on deactivation
  context.subscriptions.push({
    dispose: () => {
      store.close();
    },
  });

  console.log('re_gent extension activated successfully');
}

export function deactivate() {
  console.log('re_gent extension deactivated');
}
