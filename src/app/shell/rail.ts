import type { ThemeRole } from './theme';
import type { ShellSnapshot } from './types';

/** One rail row: plain text plus the theme role it is painted with. */
export interface RailRow {
  text: string;
  role?: ThemeRole;
  bold?: boolean;
}

export const RAIL_MIN_WIDTH = 100;

function header(text: string, count: string): RailRow {
  return { text: `▾ ${text}  ${count}`, role: 'heading', bold: true };
}

function todoRows(snapshot: ShellSnapshot): RailRow[] {
  const total = snapshot.plan.length;
  const done = snapshot.plan.filter((item) => item.done).length;
  const rows: RailRow[] = [header('TODOS', `${done}/${total}`)];
  if (total === 0) {
    return [...rows, { text: '  no plan', role: 'muted' }];
  }
  for (const item of snapshot.plan) {
    const mark = item.done ? '✓' : item.blockedBy.length > 0 ? '⊘' : '◐';
    const role: ThemeRole = item.done ? 'muted' : 'text';
    rows.push({ text: `  ${mark} ${item.title}`, role });
  }
  return rows;
}

function agentRows(snapshot: ShellSnapshot): RailRow[] {
  const live = snapshot.activeRuns;
  const sessions = snapshot.sessions;
  const count = live.length > 0 ? `${live.length} running` : 'idle';
  const rows: RailRow[] = [header('AGENTS', count)];
  if (live.length === 0 && sessions.length === 0) {
    return [...rows, { text: '  no agents', role: 'muted' }];
  }
  for (const run of live) {
    rows.push({ text: `  ◐ ${run.taskId} · ${run.role}`, role: 'accent' });
  }
  for (const session of sessions) {
    const state = session.dead ? `${session.state} (dead)` : session.state;
    const role: ThemeRole = session.dead ? 'red' : 'secondary';
    rows.push({ text: `  ● ${session.name} · ${state}`, role });
  }
  return rows;
}

function reviewRows(snapshot: ShellSnapshot): RailRow[] {
  const rows: RailRow[] = [header('REVIEW', String(snapshot.reviews.length))];
  if (snapshot.reviews.length === 0) {
    return [...rows, { text: '  nothing to review', role: 'muted' }];
  }
  for (const item of snapshot.reviews) {
    const bits: string[] = [];
    if (item.risk) {
      bits.push(`risk ${item.risk}`);
    }
    if (item.ci) {
      bits.push(`ci ${item.ci}`);
    }
    if (item.pr) {
      bits.push(`pr ${item.pr}`);
    }
    const suffix = bits.length > 0 ? ` · ${bits.join(' · ')}` : '';
    rows.push({ text: `  ${item.title}${suffix}`, role: 'text' });
  }
  return rows;
}

/** The rail sections, live work first, as Gentle Shell orders them. */
export function buildRail(snapshot: ShellSnapshot, height: number): RailRow[] {
  const rows: RailRow[] = [
    ...todoRows(snapshot),
    { text: '' },
    ...agentRows(snapshot),
    { text: '' },
    ...reviewRows(snapshot),
  ];
  return rows.slice(0, Math.max(0, height));
}
