import { buildRail, RAIL_MIN_WIDTH, type RailRow } from './rail';
import { padTo, truncate, type ThemeRole } from './theme';
import type { ShellSnapshot } from './types';

export interface ShellLayoutSize {
  width: number;
  height: number;
}

/** A painted run of text. Lines are made of one or more segments. */
export interface StyledSegment {
  text: string;
  role?: ThemeRole;
  bold?: boolean;
}

export interface RenderedLine {
  segments: StyledSegment[];
}

export const MIN_WIDTH = 40;
export const MIN_HEIGHT = 8;
export const CHROME_ROWS = 4;

/** Full plain text of a rendered line, used by tests and width checks. */
export function lineText(line: RenderedLine): string {
  return line.segments.map((segment) => segment.text).join('');
}

function plain(text: string, role: ThemeRole = 'text', bold = false): StyledSegment {
  return { text, role, bold };
}

function headerLine(snapshot: ShellSnapshot, width: number): RenderedLine {
  const projects = snapshot.projects.map((project) => project.name).join(', ') || 'no project';
  const left = ` ✿ crew  ${projects}`;
  const right = `tasks ${snapshot.totalTasks} · runs ${snapshot.activeRuns.length} `;
  const gap = Math.max(1, width - left.length - right.length);
  return {
    segments: [plain(left, 'accent', true), plain(' '.repeat(gap)), plain(right, 'muted')],
  };
}

function transcriptRows(snapshot: ShellSnapshot): RailRow[] {
  const rows: RailRow[] = [];
  rows.push({ text: `${snapshot.phase} — ${snapshot.phaseReason}`, role: 'secondary' });
  if (snapshot.focus) {
    rows.push({ text: `focus ${snapshot.focus.taskId} · ${snapshot.focus.role}`, role: 'accent' });
  }
  rows.push({ text: '' });
  if (snapshot.attention.length === 0) {
    rows.push({ text: 'nothing needs you right now', role: 'muted' });
    rows.push({ text: 'ctrl-c leaves the shell', role: 'muted' });
    return rows;
  }
  for (const item of snapshot.attention) {
    rows.push({ text: `${item.taskId} [${item.state}] ${item.title}`, role: 'text' });
    rows.push({ text: `  ${item.reason}`, role: 'muted' });
    if (item.question) {
      rows.push({ text: `  ? ${item.question}`, role: 'warning' });
    }
  }
  return rows;
}

function bodyLines(snapshot: ShellSnapshot, width: number, height: number): RenderedLine[] {
  const railWidth = width >= RAIL_MIN_WIDTH ? Math.min(42, Math.floor(width * 0.34)) : 0;
  const leftWidth = railWidth > 0 ? width - railWidth - 1 : width;
  const left = transcriptRows(snapshot);
  const rail = railWidth > 0 ? buildRail(snapshot, height) : [];
  const rows: RenderedLine[] = [];
  for (let index = 0; index < height; index += 1) {
    const leftRow = left[index];
    const railRow = rail[index];
    const segments: StyledSegment[] = [
      plain(padTo(truncate(leftRow?.text ?? '', leftWidth), leftWidth), leftRow?.role ?? 'text'),
    ];
    if (railWidth > 0 && railRow) {
      segments.push(plain(' '));
      segments.push(plain(truncate(railRow.text, railWidth), railRow.role ?? 'text', railRow.bold));
    }
    rows.push({ segments });
  }
  return rows;
}

function ruleLine(snapshot: ShellSnapshot, width: number): RenderedLine {
  const label = `─ ✿ ${snapshot.phase} `;
  const hint = ' ctrl-c salir ';
  const fill = '─'.repeat(Math.max(0, width - label.length - hint.length));
  return {
    segments: [plain(label, 'accent', true), plain(fill, 'border'), plain(hint, 'muted')],
  };
}

function statusLine(snapshot: ShellSnapshot, width: number): RenderedLine {
  const branch = snapshot.projects[0]?.defaultBranch ?? '—';
  const counts = Object.entries(snapshot.counts)
    .filter(([, count]) => count > 0)
    .map(([state, count]) => `${state} ${count}`)
    .join(' · ');
  const lease = snapshot.lease
    ? `lease ${snapshot.lease.owner} (${snapshot.lease.active ? 'active' : 'expired'})`
    : 'lease none';
  const text = truncate(` ${branch} · ${counts || 'no tasks'} · ${lease} `, width);
  return { segments: [plain(padTo(text, width), 'muted')] };
}

/** Lays the snapshot out as a full screen: header, body, editor rule and bar. */
export function layoutShell(snapshot: ShellSnapshot, size: ShellLayoutSize): RenderedLine[] {
  const width = Math.max(MIN_WIDTH, size.width);
  const height = Math.max(MIN_HEIGHT, size.height);
  const bodyHeight = Math.max(1, height - CHROME_ROWS);
  const prompt = `› type a command (answer/accept/reject/retry <id>)`;
  const lines: RenderedLine[] = [
    headerLine(snapshot, width),
    ...bodyLines(snapshot, width, bodyHeight),
    ruleLine(snapshot, width),
    { segments: [plain(padTo(truncate(prompt, width), width), 'blue')] },
    statusLine(snapshot, width),
  ];
  return lines.slice(0, height);
}
