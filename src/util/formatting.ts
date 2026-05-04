/**
 * Formatting utilities for display
 */

/**
 * Format a timestamp as "time ago" (e.g., "5m ago", "2h ago", "3d ago")
 */
export function timeAgo(timestampNanos: number): string {
  const now = Date.now() * 1000000; // Convert to nanoseconds
  const diffMs = (now - timestampNanos) / 1000000; // Convert to milliseconds

  const seconds = Math.floor(diffMs / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) {
    return `${days}d ago`;
  } else if (hours > 0) {
    return `${hours}h ago`;
  } else if (minutes > 0) {
    return `${minutes}m ago`;
  } else if (seconds > 10) {
    return `${seconds}s ago`;
  } else {
    return 'just now';
  }
}

/**
 * Format a timestamp as a full date string
 */
export function formatTimestamp(timestampNanos: number): string {
  const date = new Date(timestampNanos / 1000000); // Convert to milliseconds
  return date.toLocaleString();
}

/**
 * Shorten a hash to first N characters (default 8)
 */
export function shortHash(hash: string, length: number = 8): string {
  return hash.slice(0, length);
}

/**
 * Truncate text with ellipsis
 */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  return text.slice(0, maxLength - 3) + '...';
}

/**
 * Format JSON with indentation
 */
export function formatJSON(obj: any): string {
  try {
    return JSON.stringify(obj, null, 2);
  } catch (e) {
    return String(obj);
  }
}
