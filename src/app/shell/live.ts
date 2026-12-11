import { setTimeout as delay } from 'node:timers/promises';
import { errorMessage } from '../../core/errors';
import { renderShellSnapshot } from './render';
import type { ShellSnapshot } from './types';

export const DEFAULT_LIVE_INTERVAL_SECONDS = 2;
export const LIVE_CLEAR = '\x1b[2J\x1b[H';
export const CURSOR_HIDE = '\x1b[?25l';
export const CURSOR_SHOW = '\x1b[?25h';

export interface ShellLiveOptions {
  load: () => Promise<ShellSnapshot>;
  write: (text: string) => void;
  /** Required: the loop must always have an observable way to stop. */
  signal: AbortSignal;
  intervalMs?: number;
  /** Injected for tests; defaults to a delay that the signal can cut short. */
  wait?: (ms: number, signal: AbortSignal) => Promise<void>;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

async function waitForSignal(ms: number, signal: AbortSignal): Promise<void> {
  try {
    await delay(ms, undefined, { signal });
  } catch (error) {
    if (!isAbortError(error)) {
      throw error;
    }
  }
}

function clampInterval(intervalMs: number | undefined): number {
  const fallback = DEFAULT_LIVE_INTERVAL_SECONDS * 1000;
  if (intervalMs === undefined || !Number.isFinite(intervalMs)) {
    return fallback;
  }
  return Math.max(250, intervalMs);
}

/**
 * Redraws the shell snapshot in place until the signal aborts. A failed load
 * renders an error frame and keeps the loop alive: a transient store lock must
 * not take the shell down.
 */
export async function runShellLive(options: ShellLiveOptions): Promise<void> {
  const intervalMs = clampInterval(options.intervalMs);
  const wait = options.wait ?? waitForSignal;
  const { signal } = options;
  options.write(CURSOR_HIDE);
  try {
    while (!signal.aborted) {
      try {
        const snapshot = await options.load();
        options.write(`${LIVE_CLEAR}${renderShellSnapshot(snapshot)}\n`);
      } catch (error) {
        if (signal.aborted) {
          break;
        }
        options.write(`${LIVE_CLEAR}crew shell · live\nload failed: ${errorMessage(error)}\n`);
      }
      await wait(intervalMs, signal);
    }
  } finally {
    options.write(CURSOR_SHOW);
  }
}
