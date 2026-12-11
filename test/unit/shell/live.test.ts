import { describe, expect, it } from 'vitest';
import {
  CURSOR_HIDE,
  CURSOR_SHOW,
  LIVE_CLEAR,
  runShellLive,
} from '../../../src/app/shell/live';
import type { ShellSnapshot } from '../../../src/app/shell/types';

function snapshot(): ShellSnapshot {
  return {
    generatedAt: '2026-01-01T00:00:00.000Z',
    counts: {},
    totalTasks: 0,
    activeRuns: [],
    attention: [],
    projects: [],
    lease: null,
    plan: [],
    sessions: [],
    reviews: [],
    phase: 'idle',
    phaseReason: 'no active work',
    focus: null,
  };
}

describe('live shell', () => {
  it('redraws the snapshot until the signal aborts', async () => {
    const controller = new AbortController();
    const frames: string[] = [];
    let loads = 0;
    let ticks = 0;

    await runShellLive({
      load: async () => {
        loads += 1;
        return snapshot();
      },
      write: (text) => frames.push(text),
      intervalMs: 1000,
      signal: controller.signal,
      wait: async () => {
        ticks += 1;
        if (ticks >= 2) {
          controller.abort();
        }
      },
    });

    expect(loads).toBe(2);
    expect(frames[0]).toBe(CURSOR_HIDE);
    expect(frames.at(-1)).toBe(CURSOR_SHOW);
    const drawn = frames.filter((frame) => frame.startsWith(LIVE_CLEAR));
    expect(drawn).toHaveLength(2);
    expect(drawn[0]).toContain('Phase: idle');
  });

  it('keeps the loop alive when a load fails', async () => {
    const controller = new AbortController();
    const frames: string[] = [];
    let loads = 0;
    let ticks = 0;

    await runShellLive({
      load: async () => {
        loads += 1;
        if (loads === 1) {
          throw new Error('store is locked');
        }
        return snapshot();
      },
      write: (text) => frames.push(text),
      intervalMs: 1000,
      signal: controller.signal,
      wait: async () => {
        ticks += 1;
        if (ticks >= 2) {
          controller.abort();
        }
      },
    });

    expect(loads).toBe(2);
    const joined = frames.join('');
    expect(joined).toContain('load failed: store is locked');
    expect(joined).toContain('Phase: idle');
    expect(frames.at(-1)).toBe(CURSOR_SHOW);
  });

  it('cuts a pending default wait short when the signal aborts', async () => {
    const controller = new AbortController();
    const frames: string[] = [];
    const started = Date.now();
    setTimeout(() => controller.abort(), 20);

    await runShellLive({
      load: async () => snapshot(),
      write: (text) => frames.push(text),
      intervalMs: 10_000,
      signal: controller.signal,
    });

    expect(Date.now() - started).toBeLessThan(2_000);
    expect(frames.at(-1)).toBe(CURSOR_SHOW);
  });
});
