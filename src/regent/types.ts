/**
 * TypeScript types matching the re_gent Go data structures
 */

export type Hash = string; // 64-char hex BLAKE3 hash

export interface Step {
  parent?: Hash;
  secondary_parent?: Hash;
  tree: Hash;
  transcript?: Hash;
  config?: Hash;
  cause: Cause;
  session_id: string;
  agent_id?: string;
  ts: number; // Unix nanoseconds
  effects?: Effect[];
}

export interface Cause {
  tool_use_id: string;
  tool_name: string; // "Edit", "Write", "Bash", "Read", etc.
  args_blob?: Hash;
  result_blob?: Hash;
}

export interface Effect {
  kind: string; // "http_call", "db_write", "process_exec", etc.
  descriptor: string; // Human-readable summary
}

export interface Tree {
  entries: TreeEntry[];
}

export interface TreeEntry {
  path: string; // Relative path (e.g., "src/main.go")
  blob: Hash; // Hash of file content
  mode?: number; // Unix permissions
  // blame removed - now stored at: .regent/blame/{step_hash}/{path_hash}
}

export interface BlameMap {
  lines: Hash[]; // One step hash per line
}

export interface Transcript {
  prev: Hash; // Previous transcript node (empty for first)
  new_messages: Hash[]; // Hashes of message blobs added at this step
}

// Database message from SQLite index
export interface DBMessage {
  id: string;
  session_id: string;
  step_id?: string;
  seq_num: number;
  timestamp: number;
  message_type: 'user' | 'assistant' | 'tool_call' | 'tool_result';
  content_text?: string;
  tool_name?: string;
  tool_use_id?: string;
  tool_input?: string;
  tool_output?: string;
}

// Transcript message (legacy format from object store)
export interface Message {
  type: string; // "text", "tool_use", "tool_result"
  role?: string; // "user", "assistant"
  content?: any;
  tool_use_id?: string;
  name?: string;
  [key: string]: any; // Full Claude Code message format
}

// Index query results
export interface SessionInfo {
  id: string;
  origin: string;
  started_at: number; // Unix nanoseconds
  last_seen_at: number;
  head_step_id?: string;
  forked_from_session?: string;
  forked_from_step?: string;
  fork_detected_at?: number;
}

export interface StepInfo {
  id: string;
  parent_id?: string;
  session_id: string;
  agent_id?: string;
  ts_nanos: number;
  tool_name: string;
  tool_use_id: string;
  tree_hash: string;
  transcript_hash?: string;
}

export interface StepFile {
  step_id: string;
  path: string;
  blob_hash: string;
  blame_hash?: string;
}
