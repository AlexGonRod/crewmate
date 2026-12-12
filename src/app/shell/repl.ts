import { errorMessage } from '../../core/errors';
import { parseShellAction, type ShellAction } from './actions';

export const SHELL_REPL_HELP = [
  'acciones:',
  '  answer <id> <texto>   responde una tarea en espera',
  '  accept <id>           acepta una tarea en review',
  '  reject <id> <motivo>  rechaza una tarea con feedback',
  '  retry <id>            reintenta una tarea fallida',
  '  help                  muestra esta ayuda',
  '  q                     sale del shell',
].join('\n');

export interface ShellReplOptions {
  /** Resolves the next line, or null when the input ends. */
  read: () => Promise<string | null>;
  write: (text: string) => void;
  /** Runs one action and resolves the line to print for it. */
  execute: (action: ShellAction) => Promise<string>;
  /** Redraws the snapshot after an action changed the state. */
  redraw: () => Promise<void>;
  /** Required: the loop must always have an observable way to stop. */
  signal: AbortSignal;
}

function isExit(line: string): boolean {
  return line === 'q' || line === 'quit' || line === 'exit';
}

/**
 * Interactive shell loop: reads one action per line, prints its result and
 * redraws the snapshot. It owns no I/O and no store access, so the CLI wires
 * the real prompt/executor and tests drive it with plain functions.
 */
export async function runShellRepl(options: ShellReplOptions): Promise<void> {
  options.write(SHELL_REPL_HELP);
  await options.redraw();
  while (!options.signal.aborted) {
    const line = await options.read();
    if (line === null || options.signal.aborted) {
      return;
    }
    const trimmed = line.trim();
    if (trimmed.length === 0) {
      continue;
    }
    if (isExit(trimmed)) {
      return;
    }
    if (trimmed === 'help' || trimmed === '?') {
      options.write(SHELL_REPL_HELP);
      continue;
    }
    const action = parseShellAction(trimmed);
    if (!action) {
      options.write(`no entiendo "${trimmed}": escribe help`);
      continue;
    }
    try {
      options.write(await options.execute(action));
    } catch (error) {
      options.write(`fallo: ${errorMessage(error)}`);
      continue;
    }
    await options.redraw();
  }
}
