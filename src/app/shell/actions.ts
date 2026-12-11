import type { ShellAttention } from './types';

export type ShellActionKind = 'answer' | 'accept' | 'reject' | 'retry';

export interface ShellAction {
  kind: ShellActionKind;
  taskId: string;
  text?: string;
}

/** The exact `crew task` command a human can run for an attention item. */
export function attentionCommand(item: ShellAttention): string {
  switch (item.state) {
    case 'waiting_input':
    case 'blocked':
      return `crew task answer ${item.taskId} --text "<respuesta>"`;
    case 'review':
      return `crew task accept ${item.taskId}`;
    case 'failed':
      return `crew task retry ${item.taskId}`;
    default:
      return `crew task show ${item.taskId}`;
  }
}

/** Parses one shell action line. Returns null for anything it does not own. */
export function parseShellAction(line: string): ShellAction | null {
  const parts = line.trim().split(/\s+/);
  const [verb, taskId, ...rest] = parts;
  if (!verb || !taskId) {
    return null;
  }
  const text = rest.join(' ').trim();
  switch (verb) {
    case 'answer':
      return text.length > 0 ? { kind: 'answer', taskId, text } : null;
    case 'accept':
      return { kind: 'accept', taskId };
    case 'reject':
      return text.length > 0 ? { kind: 'reject', taskId, text } : null;
    case 'retry':
      return { kind: 'retry', taskId };
    default:
      return null;
  }
}
