/**
 * RegentStore: Main abstraction for reading .regent/ data structures
 * Reads directly from SQLite index and content-addressed object store
 */

import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';
import {
  Hash,
  Step,
  Tree,
  BlameMap,
  Transcript,
  SessionInfo,
  StepInfo,
  StepFile,
  DBMessage,
} from './types';
import { LRUCache } from '../util/cache';

export class RegentStore {
  private readonly regentDir: string;
  private readonly objectsDir: string;
  private readonly indexPath: string;
  private db: SqlJsDatabase | null = null;
  private stepCache: LRUCache<Hash, Step>;
  private treeCache: LRUCache<Hash, Tree>;
  private blameCache: LRUCache<Hash, BlameMap>;

  constructor(regentDir: string) {
    this.regentDir = regentDir;
    this.objectsDir = path.join(regentDir, 'objects');
    this.indexPath = path.join(regentDir, 'index.db');
    this.stepCache = new LRUCache<Hash, Step>(500);
    this.treeCache = new LRUCache<Hash, Tree>(100);
    this.blameCache = new LRUCache<Hash, BlameMap>(200);
  }

  /**
   * Initialize the database connection
   */
  async init(): Promise<void> {
    if (this.db) {
      return; // Already initialized
    }

    // Check if index.db exists
    if (!fs.existsSync(this.indexPath)) {
      throw new Error(`re_gent index not found at: ${this.indexPath}`);
    }

    // Read the database file
    const buffer = fs.readFileSync(this.indexPath);
    const SQL = await initSqlJs();
    this.db = new SQL.Database(buffer);
  }

  /**
   * Close the database connection
   */
  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  /**
   * Reload the database from disk (to pick up changes from hooks)
   */
  async reload(): Promise<void> {
    this.close();
    await this.init();
  }

  /**
   * Get the current (most recent) session ID
   */
  async getCurrentSession(): Promise<string | null> {
    await this.init();
    if (!this.db) {
      return null;
    }

    const result = this.db.exec(`
      SELECT id FROM sessions
      ORDER BY last_seen_at DESC
      LIMIT 1
    `);

    if (result.length === 0 || result[0].values.length === 0) {
      return null;
    }

    return result[0].values[0][0] as string;
  }

  /**
   * List all sessions
   */
  async listSessions(): Promise<SessionInfo[]> {
    await this.init();
    if (!this.db) {
      return [];
    }

    const result = this.db.exec(`
      SELECT id, origin, started_at, last_seen_at, head_step_id,
             forked_from_session, forked_from_step, fork_detected_at
      FROM sessions
      ORDER BY last_seen_at DESC
    `);

    if (result.length === 0) {
      return [];
    }

    return result[0].values.map((row: any[]) => ({
      id: row[0] as string,
      origin: row[1] as string,
      started_at: row[2] as number,
      last_seen_at: row[3] as number,
      head_step_id: row[4] as string | undefined,
      forked_from_session: row[5] as string | undefined,
      forked_from_step: row[6] as string | undefined,
      fork_detected_at: row[7] as number | undefined,
    }));
  }

  /**
   * Get the head step hash for a session
   */
  async getSessionHead(sessionId: string): Promise<Hash | null> {
    await this.init();
    if (!this.db) {
      return null;
    }

    const result = this.db.exec(`
      SELECT head_step_id FROM sessions WHERE id = ?
    `, [sessionId]);

    if (result.length === 0 || result[0].values.length === 0) {
      return null;
    }

    return result[0].values[0][0] as Hash;
  }

  /**
   * List steps for a session
   */
  async listStepsForSession(sessionId: string, limit: number = 50): Promise<StepInfo[]> {
    await this.init();
    if (!this.db) {
      return [];
    }

    const result = this.db.exec(`
      SELECT id, parent_id, session_id, agent_id, ts_nanos, tool_name,
             tool_use_id, tree_hash, transcript_hash
      FROM steps
      WHERE session_id = ?
      ORDER BY ts_nanos DESC
      LIMIT ?
    `, [sessionId, limit]);

    if (result.length === 0) {
      return [];
    }

    return result[0].values.map((row: any[]) => ({
      id: row[0] as string,
      parent_id: row[1] as string | undefined,
      session_id: row[2] as string,
      agent_id: row[3] as string | undefined,
      ts_nanos: row[4] as number,
      tool_name: row[5] as string,
      tool_use_id: row[6] as string,
      tree_hash: row[7] as string,
      transcript_hash: row[8] as string | undefined,
    }));
  }

  /**
   * Get step files (for finding blame hash)
   */
  async getStepFile(stepId: Hash, filePath: string): Promise<StepFile | null> {
    await this.init();
    if (!this.db) {
      return null;
    }

    const result = this.db.exec(`
      SELECT step_id, path, blob_hash, blame_hash
      FROM step_files
      WHERE step_id = ? AND path = ?
    `, [stepId, filePath]);

    if (result.length === 0 || result[0].values.length === 0) {
      return null;
    }

    const row = result[0].values[0];
    return {
      step_id: row[0] as string,
      path: row[1] as string,
      blob_hash: row[2] as string,
      blame_hash: row[3] as string | undefined,
    };
  }

  /**
   * Read a blob from the object store
   */
  readBlob(hash: Hash): Buffer {
    const objectPath = this.getObjectPath(hash);
    if (!fs.existsSync(objectPath)) {
      throw new Error(`Object not found: ${hash}`);
    }
    return fs.readFileSync(objectPath);
  }

  /**
   * Read a step
   */
  async readStep(hash: Hash): Promise<Step> {
    // Check cache first
    const cached = this.stepCache.get(hash);
    if (cached) {
      return cached;
    }

    // Read from object store
    const data = this.readBlob(hash);
    const step: Step = JSON.parse(data.toString('utf-8'));

    // Cache it
    this.stepCache.set(hash, step);
    return step;
  }

  /**
   * Read a tree
   */
  async readTree(hash: Hash): Promise<Tree> {
    // Check cache
    const cached = this.treeCache.get(hash);
    if (cached) {
      return cached;
    }

    // Read from object store
    const data = this.readBlob(hash);
    const tree: Tree = JSON.parse(data.toString('utf-8'));

    // Cache it
    this.treeCache.set(hash, tree);
    return tree;
  }

  /**
   * Read a blame map
   */
  async readBlame(hash: Hash): Promise<BlameMap> {
    // Check cache
    const cached = this.blameCache.get(hash);
    if (cached) {
      return cached;
    }

    // Read from object store
    const data = this.readBlob(hash);
    const blameMap: BlameMap = JSON.parse(data.toString('utf-8'));

    // Cache it
    this.blameCache.set(hash, blameMap);
    return blameMap;
  }

  /**
   * Get blame for a file (like CLI - just use session head)
   */
  async getBlameForFile(sessionId: string, filePath: string): Promise<BlameMap | null> {
    // Get session head
    const headHash = await this.getSessionHead(sessionId);
    if (!headHash) {
      return null;
    }

    // Read blame from separate storage
    return await this.readBlameForFile(headHash, filePath);
  }

  /**
   * Read blame for a specific file at a step (separate storage)
   */
  async readBlameForFile(stepHash: Hash, filePath: string): Promise<BlameMap | null> {
    await this.init();

    // Generate blame key (matches Go implementation)
    const crypto = await import('crypto');
    const pathHash = crypto.createHash('sha256').update(filePath).digest('hex').substring(0, 16);

    const blamePath = path.join(this.regentDir, 'blame', stepHash, pathHash);

    try {
      const data = await fs.promises.readFile(blamePath, 'utf-8');
      const blameMap = JSON.parse(data) as BlameMap;
      return blameMap;
    } catch (err) {
      return null; // Blame doesn't exist
    }
  }

  /**
   * Reconstruct transcript from a transcript hash
   */
  async reconstructTranscript(transcriptHash: Hash): Promise<any[]> {
    const messages: any[] = [];
    let currentHash: Hash | null = transcriptHash;

    // Walk the transcript chain backward
    const chain: Transcript[] = [];
    while (currentHash && currentHash !== '') {
      const data = this.readBlob(currentHash);
      const transcript: Transcript = JSON.parse(data.toString('utf-8'));
      chain.unshift(transcript); // Add to front
      currentHash = transcript.prev || null;
    }

    // Collect all messages in order
    for (const transcript of chain) {
      for (const msgHash of transcript.new_messages) {
        const msgData = this.readBlob(msgHash);
        const message = JSON.parse(msgData.toString('utf-8'));
        messages.push(message);
      }
    }

    return messages;
  }

  /**
   * Get messages linked to a step
   */
  async getMessagesForStep(stepId: Hash): Promise<DBMessage[]> {
    await this.init();
    if (!this.db) {
      return [];
    }

    const result = this.db.exec(`
      SELECT id, session_id, step_id, seq_num, timestamp, message_type,
             content_text, tool_name, tool_use_id, tool_input, tool_output
      FROM messages
      WHERE step_id = ?
      ORDER BY seq_num ASC
    `, [stepId]);

    if (result.length === 0) {
      return [];
    }

    return result[0].values.map((row: any[]) => ({
      id: row[0] as string,
      session_id: row[1] as string,
      step_id: row[2] as string | undefined,
      seq_num: row[3] as number,
      timestamp: row[4] as number,
      message_type: row[5] as 'user' | 'assistant' | 'tool_call' | 'tool_result',
      content_text: row[6] as string | undefined,
      tool_name: row[7] as string | undefined,
      tool_use_id: row[8] as string | undefined,
      tool_input: row[9] as string | undefined,
      tool_output: row[10] as string | undefined,
    }));
  }

  /**
   * Get all messages for a session (full transcript)
   */
  async getMessagesForSession(sessionId: string): Promise<DBMessage[]> {
    await this.init();
    if (!this.db) {
      return [];
    }

    const result = this.db.exec(`
      SELECT id, session_id, step_id, seq_num, timestamp, message_type,
             content_text, tool_name, tool_use_id, tool_input, tool_output
      FROM messages
      WHERE session_id = ?
      ORDER BY seq_num ASC
    `, [sessionId]);

    if (result.length === 0) {
      return [];
    }

    return result[0].values.map((row: any[]) => ({
      id: row[0] as string,
      session_id: row[1] as string,
      step_id: row[2] as string | undefined,
      seq_num: row[3] as number,
      timestamp: row[4] as number,
      message_type: row[5] as 'user' | 'assistant' | 'tool_call' | 'tool_result',
      content_text: row[6] as string | undefined,
      tool_name: row[7] as string | undefined,
      tool_use_id: row[8] as string | undefined,
      tool_input: row[9] as string | undefined,
      tool_output: row[10] as string | undefined,
    }));
  }

  /**
   * Extract user prompt from step messages
   * Returns the first user message text, or null if not found
   */
  async getUserPromptForStep(stepId: Hash): Promise<string | null> {
    const messages = await this.getMessagesForStep(stepId);

    // Find the first user message
    const userMessage = messages.find(msg => msg.message_type === 'user');
    return userMessage?.content_text || null;
  }

  /**
   * Get object path from hash
   */
  private getObjectPath(hash: Hash): string {
    const prefix = hash.slice(0, 2);
    return path.join(this.objectsDir, prefix, hash);
  }

  /**
   * Check if regent directory exists
   */
  static exists(regentDir: string): boolean {
    return (
      fs.existsSync(regentDir) &&
      fs.existsSync(path.join(regentDir, 'objects')) &&
      fs.existsSync(path.join(regentDir, 'index.db'))
    );
  }
}
