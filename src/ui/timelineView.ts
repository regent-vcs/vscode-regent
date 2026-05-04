/**
 * Timeline TreeView showing session steps
 */

import * as vscode from 'vscode';
import { RegentStore } from '../regent/store';
import { SessionInfo, StepInfo } from '../regent/types';
import { timeAgo, shortHash, formatTimestamp } from '../util/formatting';

export class TimelineViewProvider implements vscode.TreeDataProvider<TimelineItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<TimelineItem | undefined | null>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private store: RegentStore;

  constructor(store: RegentStore) {
    this.store = store;
  }

  refresh(): void {
    this._onDidChangeTreeData.fire(undefined);
  }

  getTreeItem(element: TimelineItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: TimelineItem): Promise<TimelineItem[]> {
    try {
      if (!element) {
        // Root level - show sessions
        const sessions = await this.store.listSessions();
        return sessions.map((session, index) => {
          const isActive = index === 0; // Most recent is active
          return new SessionItem(session, isActive, this.store);
        });
      } else if (element instanceof SessionItem) {
        // Session level - show steps
        const steps = await this.store.listStepsForSession(element.session.id, 50);
        return steps.map((step) => new StepItem(step, this.store));
      }

      return [];
    } catch (error) {
      console.error('Timeline view error:', error);
      return [];
    }
  }
}

class TimelineItem extends vscode.TreeItem {}

class SessionItem extends TimelineItem {
  constructor(
    public readonly session: SessionInfo,
    public readonly isActive: boolean,
    private store: RegentStore
  ) {
    super(
      `${session.id}${isActive ? ' (current)' : ''}`,
      vscode.TreeItemCollapsibleState.Collapsed
    );

    this.description = `${session.origin} • ${formatTimestamp(session.last_seen_at)}`;
    this.iconPath = new vscode.ThemeIcon('repo');
    this.contextValue = 'session';

    // Tooltip
    this.tooltip = new vscode.MarkdownString();
    this.tooltip.appendMarkdown(`**Session**: ${session.id}\n\n`);
    this.tooltip.appendMarkdown(`**Origin**: ${session.origin}\n\n`);
    this.tooltip.appendMarkdown(`**Started**: ${formatTimestamp(session.started_at)}\n\n`);
    this.tooltip.appendMarkdown(`**Last Seen**: ${formatTimestamp(session.last_seen_at)}\n\n`);
    if (session.forked_from_session) {
      this.tooltip.appendMarkdown(
        `**Forked From**: ${session.forked_from_session} @ ${shortHash(
          session.forked_from_step || ''
        )}\n\n`
      );
    }
  }
}

class StepItem extends TimelineItem {
  constructor(
    public readonly step: StepInfo,
    private store: RegentStore
  ) {
    const label = `${shortHash(step.id)} • ${step.tool_name}`;
    super(label, vscode.TreeItemCollapsibleState.None);

    this.description = timeAgo(step.ts_nanos);
    this.iconPath = this.getToolIcon(step.tool_name);
    this.contextValue = 'step';

    // Tooltip
    this.tooltip = new vscode.MarkdownString();
    this.tooltip.appendMarkdown(`**Step**: \`${step.id}\`\n\n`);
    this.tooltip.appendMarkdown(`**Tool**: ${step.tool_name}\n\n`);
    this.tooltip.appendMarkdown(`**Time**: ${formatTimestamp(step.ts_nanos)}\n\n`);
    this.tooltip.appendMarkdown(`**Tool Use ID**: \`${step.tool_use_id}\`\n\n`);
    if (step.parent_id) {
      this.tooltip.appendMarkdown(`**Parent**: \`${shortHash(step.parent_id)}\`\n\n`);
    }

    // Command on click - show step details
    this.command = {
      command: 'regent.showStep',
      title: 'Show Step Details',
      arguments: [step.id],
    };
  }

  private getToolIcon(toolName: string): vscode.ThemeIcon {
    switch (toolName) {
      case 'Edit':
        return new vscode.ThemeIcon('edit');
      case 'Write':
        return new vscode.ThemeIcon('new-file');
      case 'Bash':
        return new vscode.ThemeIcon('terminal');
      case 'Read':
        return new vscode.ThemeIcon('file');
      case 'Agent':
        return new vscode.ThemeIcon('robot');
      default:
        return new vscode.ThemeIcon('circle-outline');
    }
  }
}
