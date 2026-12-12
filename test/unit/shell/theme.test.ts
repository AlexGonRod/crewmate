import { describe, expect, it } from 'vitest';
import {
  createTheme,
  detectColor,
  padTo,
  truncate,
  visibleWidth,
} from '../../../src/app/shell/theme';

describe('shell theme', () => {
  it('paints the Gentle accent with 24-bit ANSI when color is on', () => {
    const theme = createTheme({ color: true });
    expect(theme.fg('accent', 'x')).toBe('\x1b[38;2;224;193;90mx\x1b[0m');
    expect(theme.bold('x')).toBe('\x1b[1mx\x1b[0m');
  });

  it('leaves text untouched when color is off', () => {
    const theme = createTheme({ color: false });
    expect(theme.enabled).toBe(false);
    expect(theme.fg('accent', 'x')).toBe('x');
    expect(theme.bold('x')).toBe('x');
  });

  it('detects NO_COLOR, dumb terminals and non-TTY streams', () => {
    expect(detectColor({}, true)).toBe(true);
    expect(detectColor({ NO_COLOR: '1' }, true)).toBe(false);
    expect(detectColor({ TERM: 'dumb' }, true)).toBe(false);
    expect(detectColor({}, false)).toBe(false);
  });

  it('measures, truncates and pads visible text', () => {
    const painted = createTheme({ color: true }).fg('text', 'hola');
    expect(visibleWidth(painted)).toBe(4);
    expect(truncate('abcdef', 4)).toBe('abc…');
    expect(truncate('abc', 4)).toBe('abc');
    expect(padTo('ab', 4)).toBe('ab  ');
  });
});
