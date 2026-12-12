/**
 * Gentle palette, taken from `gentle-pi/themes/Gentle.json` so the crew shell
 * speaks the same language: one border language and the accent for live work.
 * No dependency: plain 24-bit ANSI, disabled with NO_COLOR or a dumb terminal.
 */
export type ThemeRole =
  | 'text'
  | 'muted'
  | 'accent'
  | 'blue'
  | 'green'
  | 'red'
  | 'warning'
  | 'heading'
  | 'secondary'
  | 'border'
  | 'selection';

const PALETTE: Record<ThemeRole, string> = {
  text: '#F3F6F9',
  muted: '#5C6170',
  accent: '#E0C15A',
  blue: '#7FB4CA',
  green: '#B7CC85',
  red: '#CB7C94',
  warning: '#DEBA87',
  heading: '#B5B2D0',
  secondary: '#A3B5D6',
  border: '#313342',
  selection: '#232A40',
};

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';

export interface Theme {
  enabled: boolean;
  fg(role: ThemeRole, text: string): string;
  bold(text: string): string;
}

function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

/** True when the stream is a TTY and the environment did not opt out. */
export function detectColor(
  env: Record<string, string | undefined> = process.env,
  isTTY: boolean = Boolean(process.stdout.isTTY),
): boolean {
  if (!isTTY) {
    return false;
  }
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') {
    return false;
  }
  if (env.TERM === 'dumb') {
    return false;
  }
  return true;
}

export function createTheme(options: { color?: boolean } = {}): Theme {
  const enabled = options.color ?? detectColor();
  return {
    enabled,
    fg(role, text) {
      if (!enabled || text.length === 0) {
        return text;
      }
      const [r, g, b] = hexToRgb(PALETTE[role]);
      return `\x1b[38;2;${r};${g};${b}m${text}${RESET}`;
    },
    bold(text) {
      if (!enabled || text.length === 0) {
        return text;
      }
      return `${BOLD}${text}${RESET}`;
    },
  };
}

const ESC = '\u001b';

/** Removes the SGR sequences this module emits (ESC … 'm'). */
function stripAnsi(text: string): string {
  if (!text.includes(ESC)) {
    return text;
  }
  return text
    .split(ESC)
    .map((part, index) => (index === 0 ? part : part.slice(part.indexOf('m') + 1)))
    .join('');
}

/** Length of the text once escape sequences are removed. */
export function visibleWidth(text: string): number {
  return stripAnsi(text).length;
}

/** Cuts plain text to `width` columns without splitting a surrogate pair. */
export function truncate(text: string, width: number): string {
  if (width <= 0) {
    return '';
  }
  if (visibleWidth(text) <= width) {
    return text;
  }
  let used = 0;
  let out = '';
  for (const char of text) {
    if (used >= width - 1) {
      out += '…';
      break;
    }
    out += char;
    used += 1;
  }
  return out;
}

/** Pads plain text with spaces up to `width`. */
export function padTo(text: string, width: number): string {
  const gap = width - visibleWidth(text);
  return gap > 0 ? `${text}${' '.repeat(gap)}` : text;
}
