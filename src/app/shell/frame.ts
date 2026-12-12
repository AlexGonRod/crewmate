import { setTimeout as delay } from 'node:timers/promises';
import { errorMessage } from '../../core/errors';
import { layoutShell, type RenderedLine } from './layout';
import { createTheme, type Theme } from './theme';
import type { ShellSnapshot } from './types';

/** Alternate screen, cursor and repaint controls for the fullscreen shell. */
export const TUI_ENTER = '\x1b[?1049h';
export const TUI_LEAVE = '\x1b[?1049l';
export const TUI_CURSOR_HIDE = '\x1b[?25l';
export const TUI_CURSOR_SHOW = '\x1b[?25h';
export const DEFAULT_TUI_INTERVAL_SECONDS = 1;

export interface ShellTerminalSize {
  columns: number;
  rows: number;
}

export interface ShellTuiOptions {
  load: () => Promise<ShellSnapshot>;
  write: (text: string) => void;
  /** Required: the loop must always have an observable way to stop. */
  signal: AbortSignal;
  intervalMs?: number;
  /** Resolved on every frame so a terminal resize is picked up in place. */
  size?: () => ShellTerminalSize;
  /** Injected for tests; defaults to a delay that the signal can cut short. */
  wait?: (ms: number, signal: AbortSignal) => Promise<void>;
  /** Injected for tests; defaults to the Gentle palette with ANSI detection. */
  theme?: Theme;
}

function defaultSize(): ShellTerminalSize {
  return { columns: process.stdout.columns ?? 100, rows: process.stdout.rows ?? 30 };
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
  const fallback = DEFAULT_TUI_INTERVAL_SECONDS * 1000;
  if (intervalMs === undefined || !Number.isFinite(intervalMs)) {
    return fallback;
  }
  return Math.max(250, intervalMs);
}

/** Paints every segment of a line with its theme role. */
export function paintLine(line: RenderedLine, theme: Theme): string {
  return line.segments
    .map((segment) => {
      const text = segment.bold ? theme.bold(segment.text) : segment.text;
      return theme.fg(segment.role ?? 'text', text);
    })
    .join('');
}

/**
 * Writes only the rows that changed since the previous frame, so the shell does
 * not flicker or re-paint the whole screen every interval.
 */
export function renderFrame(frame: string[], previous: string[]): string {
  let out = '';
  for (let index = 0; index < frame.length; index += 1) {
    if (frame[index] === previous[index]) {
      continue;
    }
    out += `\x1b[${index + 1};1H\x1b[2K${frame[index]}`;
  }
  for (let index = frame.length; index < previous.length; index += 1) {
    out += `\x1b[${index + 1};1H\x1b[2K`;
  }
  return out;
}

/**
 * Fullscreen shell: layouts the snapshot, paints it and redraws only what
 * changed until the signal aborts. A failed load paints an error frame instead
 * of taking the screen down.
 */
export async function runShellTui(options: ShellTuiOptions): Promise<void> {
  const wait = options.wait ?? waitForSignal;
  const theme = options.theme ?? createTheme();
  const size = options.size ?? defaultSize;
  const intervalMs = clampInterval(options.intervalMs);
  let previous: string[] = [];
  options.write(`${TUI_ENTER}${TUI_CURSOR_HIDE}`);
  try {
    while (!options.signal.aborted) {
      let frame: string[];
      try {
        const snapshot = await options.load();
        const { columns, rows } = size();
        frame = layoutShell(snapshot, { width: columns, height: rows }).map((line) =>
          paintLine(line, theme),
        );
      } catch (error) {
        if (options.signal.aborted) {
          break;
        }
        frame = ['crew shell · tui', `load failed: ${errorMessage(error)}`];
      }
      options.write(renderFrame(frame, previous));
      previous = frame;
      await wait(intervalMs, options.signal);
    }
  } finally {
    options.write(`${TUI_LEAVE}${TUI_CURSOR_SHOW}`);
  }
}
