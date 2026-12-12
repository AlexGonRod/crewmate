import { describe, expect, it } from 'vitest';
import {
  renderFrame,
  runShellTui,
  TUI_CURSOR_HIDE,
  TUI_CURSOR_SHOW,
  TUI_ENTER,
  TUI_LEAVE,
} from '../../../src/app/shell/frame';
import { createTheme } from '../../../src/app/shell/theme';
import { buildShellSnapshot } from '../../../src/app/shell/model';
import type { ShellSnapshot } from '../../../src/app/shell/types';

function snapshot(): ShellSnapshot {
  return buildShellSnapshot({
    generatedAt: '2026-12-12T10:00:00.000Z',
    counts: { running: 1 },
    totalTasks: 1,
    activeRuns: [{ taskId: 'tsk_1', role: 'developer' }],
    attention: [],
    projects: [{ name: 'crew', defaultBranch: 'main', delivery: 'pr', yolo: false }],
    lease: null,
    plan: [{ taskId: 'tsk_1', title: 'Ship the rail', done: false, blockedBy: [] }],
    sessions: [],
    reviews: [],
  });
}

function collector(): { write: (text: string) => void; output: () => string } {
  const chunks: string[] = [];
  return {
    write: (text) => chunks.push(text),
    output: () => chunks.join(''),
  };
}

describe('shell frame', () => {
  it('repaints only the rows that changed', () => {
    const frame = ['one', 'two', 'three'];
    expect(renderFrame(frame, [])).toBe(
      '\x1b[1;1H\x1b[2Kone\x1b[2;1H\x1b[2Ktwo\x1b[3;1H\x1b[2Kthree',
    );
    expect(renderFrame(['one', 'two', 'changed'], frame)).toBe(
      '\x1b[3;1H\x1b[2Kchanged',
    );
    expect(renderFrame(['one'], frame)).toBe('\x1b[2;1H\x1b[2K\x1b[3;1H\x1b[2K');
  });

  it('enters the alternate screen, paints once and leaves on abort', async () => {
    const sink = collector();
    const controller = new AbortController();
    let waits = 0;
    await runShellTui({
      load: async () => snapshot(),
      write: sink.write,
      signal: controller.signal,
      size: () => ({ columns: 120, rows: 20 }),
      theme: createTheme({ color: false }),
      wait: async () => {
        waits += 1;
        if (waits >= 2) {
          controller.abort();
        }
      },
    });
    const output = sink.output();
    expect(output.startsWith(`${TUI_ENTER}${TUI_CURSOR_HIDE}`)).toBe(true);
    expect(output.endsWith(`${TUI_LEAVE}${TUI_CURSOR_SHOW}`)).toBe(true);
    expect(output).toContain('✿ crew');
    expect(output).toContain('TODOS');
    expect(output.split('\x1b[1;1H')).toHaveLength(2);
  });

  it('paints an error frame instead of dying when the load fails', async () => {
    const sink = collector();
    const controller = new AbortController();
    await runShellTui({
      load: async () => {
        throw new Error('database is locked');
      },
      write: sink.write,
      signal: controller.signal,
      size: () => ({ columns: 100, rows: 12 }),
      theme: createTheme({ color: false }),
      wait: async () => {
        controller.abort();
      },
    });
    expect(sink.output()).toContain('load failed: database is locked');
    expect(sink.output()).toContain(TUI_LEAVE);
  });
});
