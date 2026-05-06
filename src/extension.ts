import * as vscode from 'vscode';
import * as path from 'path';
import { RegentStore } from './regent/store';
import { BlameDecorator } from './ui/blameDecorator';
import { TimelineViewProvider } from './ui/timelineView';
import { showStepCommand } from './commands/showStep';
import { showContextCommand } from './commands/showContext';
import { refreshBlameCommand } from './commands/refreshBlame';

export async function activate(context: vscode.ExtensionContext) {
  // Check if workspace has .regent directory
  const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!workspaceRoot) {
    return;
  }

  const regentDir = path.join(workspaceRoot, '.regent');
  if (!RegentStore.exists(regentDir)) {
    return;
  }

  // Initialize store
  const store = new RegentStore(regentDir);
  try {
    await store.init();
  } catch (error) {
    return;
  }

  // Initialize blame decorator
  const blameDecorator = new BlameDecorator(store);
  context.subscriptions.push(blameDecorator);

  // Watch index.db for changes (hook writes new steps)
  const indexWatcher = vscode.workspace.createFileSystemWatcher(
    new vscode.RelativePattern(regentDir, 'index.db')
  );

  indexWatcher.onDidChange(async () => {
    await blameDecorator.refresh();
  });

  context.subscriptions.push(indexWatcher);

  // Hover provider disabled - using inline decoration hover instead
  // const hoverProvider = new BlameHoverProvider(store);
  // context.subscriptions.push(
  //   vscode.languages.registerHoverProvider({ scheme: 'file' }, hoverProvider)
  // );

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

  // Show status bar item with custom icon
  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBarItem.text = 're_gent';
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

}

export function deactivate() {}
