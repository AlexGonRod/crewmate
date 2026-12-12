import { describe, expect, it } from 'vitest';
import { runShellRepl, SHELL_REPL_HELP } from '../../../src/app/shell/repl';
import type { ShellAction } from '../../../src/app/shell/actions';

function reader(lines: (string | null)[]): () => Promise<string | null> {
  let index = 0;
  return async () => lines[index++] ?? null;
}

describe('shell repl', () => {
  it('prints the help, runs an action and redraws', async () => {
    const written: string[] = [];
    const actions: ShellAction[] = [];
    const controller = new AbortController();
    let redraws = 0;

    await runShellRepl({
      read: reader(['answer tsk_1 use postgres', 'q']),
      write: (text) => written.push(text),
      execute: async (action) => {
        actions.push(action);
        return `done ${action.kind}`;
      },
      redraw: async () => {
        redraws += 1;
      },
      signal: controller.signal,
    });

    expect(written[0]).toBe(SHELL_REPL_HELP);
    expect(actions).toEqual([
      { kind: 'answer', taskId: 'tsk_1', text: 'use postgres' },
    ]);
    expect(written).toContain('done answer');
    expect(redraws).toBe(2);
  });

  it('rejects a line it does not understand without executing it', async () => {
    const written: string[] = [];
    let executions = 0;

    await runShellRepl({
      read: reader(['deploy tsk_1', null]),
      write: (text) => written.push(text),
      execute: async () => {
        executions += 1;
        return 'never';
      },
      redraw: async () => undefined,
      signal: new AbortController().signal,
    });

    expect(executions).toBe(0);
    expect(written.at(-1)).toContain('no entiendo "deploy tsk_1"');
  });

  it('keeps the loop alive when an action fails', async () => {
    const written: string[] = [];
    let calls = 0;

    await runShellRepl({
      read: reader(['retry tsk_1', 'retry tsk_1', 'q']),
      write: (text) => written.push(text),
      execute: async () => {
        calls += 1;
        if (calls === 1) {
          throw new Error('store is locked');
        }
        return 'done retry';
      },
      redraw: async () => undefined,
      signal: new AbortController().signal,
    });

    expect(calls).toBe(2);
    const joined = written.join('\n');
    expect(joined).toContain('fallo: store is locked');
    expect(joined).toContain('done retry');
  });

  it('stops when the signal aborts', async () => {
    const controller = new AbortController();
    controller.abort();
    let reads = 0;

    await runShellRepl({
      read: async () => {
        reads += 1;
        return 'retry tsk_1';
      },
      write: () => undefined,
      execute: async () => 'never',
      redraw: async () => undefined,
      signal: controller.signal,
    });

    expect(reads).toBe(0);
  });
});
