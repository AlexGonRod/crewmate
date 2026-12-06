import type { TaskState } from '../core/types';
import type { CaptainBrief } from './captain';
import type { SessionInfo } from './session/types';

/**
 * Phase of the crew shell, derived from the activity the engine already exposes:
 * live runs, tasks waiting for review, the queue and the attention inbox.
 */
export type ShellPhase = 'idle' | 'planning' | 'implementing' | 'verifying' | 'review';

export interface ShellAttention {
  taskId: string;
  title: string;
  state: TaskState;
  reason: string;
  question: string | null;
}

export interface ShellAgent {
  taskId: string;
  role: string;
}

export interface ShellProject {
  name: string;
  defaultBranch: string;
  delivery: string | null;
  yolo: boolean;
}

export interface ShellLease {
  owner: string;
  active: boolean;
  expiresAt: string;
}

/** The point of activity the shell points at when it derives a phase. */
export interface ShellFocus {
  taskId: string;
  role: string;
}

/** One line of the live plan, rendered as a checklist. */
export interface ShellTodoItem {
  taskId: string;
  title: string;
  done: boolean;
  blockedBy: string[];
}

/** A live agent session as the shell shows it. */
export interface ShellSession {
  name: string;
  taskId: string | null;
  backend: 'tmux' | 'herdr';
  state: string;
  dead: boolean;
}

/** One task waiting on or carrying review evidence. */
export interface ShellReviewItem {
  taskId: string;
  title: string;
  state: TaskState;
  /** Risk level the engine assessed, when it had a change to assess. */
  risk: string | null;
  ci: string | null;
  tester: string | null;
  pr: string | null;
  advisories: number;
}

/** Plain data the shell renders. Decoupled from the store for easy tests. */
export interface ShellInput {
  generatedAt: string;
  counts: Record<string, number>;
  totalTasks: number;
  activeRuns: ShellAgent[];
  attention: ShellAttention[];
  projects: ShellProject[];
  lease: ShellLease | null;
  plan: ShellTodoItem[];
  sessions: ShellSession[];
  reviews: ShellReviewItem[];
}

export interface ShellSnapshot extends ShellInput {
  phase: ShellPhase;
  phaseReason: string;
  focus: ShellFocus | null;
}

const IMPLEMENTING_STATES = new Set(['starting', 'running']);
const REVIEW_STATES = new Set(['review', 'delivering']);
const PLANNING_STATES = new Set(['draft', 'queued']);

function countStates(counts: Record<string, number>, states: Set<string>): number {
  let total = 0;
  for (const state of states) {
    total += counts[state] ?? 0;
  }
  return total;
}

export function derivePhase(input: ShellInput): {
  phase: ShellPhase;
  reason: string;
  focus: ShellFocus | null;
} {
  const tester = input.activeRuns.find((run) => run.role === 'tester');
  if (tester) {
    return {
      phase: 'verifying',
      reason: `tester is reviewing ${tester.taskId}`,
      focus: tester,
    };
  }

  const run = input.activeRuns[0];
  const implementing = Math.max(
    countStates(input.counts, IMPLEMENTING_STATES),
    input.activeRuns.length,
  );
  if (implementing > 0) {
    return {
      phase: 'implementing',
      reason: run ? `${run.role} is working on ${run.taskId}` : `${implementing} active run(s)`,
      focus: run ?? null,
    };
  }

  const review = countStates(input.counts, REVIEW_STATES);
  if (review > 0) {
    const task = input.attention.find((item) => item.state === 'review');
    return {
      phase: 'review',
      reason: task ? `${task.taskId} is ready for review` : `${review} task(s) waiting for review`,
      focus: task ? { taskId: task.taskId, role: 'review' } : null,
    };
  }

  const planning = countStates(input.counts, PLANNING_STATES);
  if (planning > 0) {
    return { phase: 'planning', reason: `${planning} task(s) queued`, focus: null };
  }

  if (input.attention.length > 0) {
    return {
      phase: 'idle',
      reason: `${input.attention.length} task(s) need attention`,
      focus: null,
    };
  }

  return { phase: 'idle', reason: 'no active work', focus: null };
}

export function buildShellSnapshot(input: ShellInput): ShellSnapshot {
  const { phase, reason, focus } = derivePhase(input);
  return {
    generatedAt: input.generatedAt,
    phase,
    phaseReason: reason,
    focus,
    counts: { ...input.counts },
    totalTasks: input.totalTasks,
    activeRuns: [...input.activeRuns],
    attention: [...input.attention],
    projects: [...input.projects],
    lease: input.lease,
    plan: [...input.plan],
    sessions: [...input.sessions],
    reviews: [...input.reviews],
  };
}

/** Adapts the captain brief onto the shell input without re-deriving its data. */
export function shellInputFromBrief(
  brief: CaptainBrief,
  sessions: SessionInfo[] = [],
): ShellInput {
  return {
    generatedAt: brief.generatedAt,
    counts: brief.counts,
    totalTasks: brief.totalTasks,
    activeRuns: brief.activeRuns.map((run) => ({ taskId: run.taskId, role: run.role })),
    attention: brief.attention.map((item) => ({
      taskId: item.taskId,
      title: item.title,
      state: item.state,
      reason: item.reason,
      question: item.question,
    })),
    projects: brief.projects.map((project) => ({
      name: project.name,
      defaultBranch: project.defaultBranch,
      delivery: project.delivery,
      yolo: project.yolo,
    })),
    lease: brief.lease,
    plan: brief.tasks.map((task) => ({
      taskId: task.taskId,
      title: task.title,
      done: task.state === 'done',
      blockedBy: task.dependsOn,
    })),
    sessions: sessions.map((session) => ({
      name: session.name,
      taskId: session.taskId,
      backend: session.backend,
      state: session.agentState ?? (session.dead ? 'dead' : 'idle'),
      dead: session.dead,
    })),
    reviews: brief.tasks
      .filter((task) => task.state === 'review' || task.state === 'delivering' || task.pr !== null)
      .map((task) => ({
        taskId: task.taskId,
        title: task.title,
        state: task.state,
        risk: task.risk?.level ?? null,
        ci: task.ci?.state ?? null,
        tester: task.tester?.verdict ?? null,
        pr: task.pr?.state ?? null,
        advisories: Array.isArray(task.advisories) ? task.advisories.length : 0,
      })),
  };
}

export type ShellActionKind = 'answer' | 'accept' | 'reject' | 'retry';

export interface ShellAction {
  kind: ShellActionKind;
  taskId: string;
  text?: string;
}

/** The exact `crew task` command a human can run for an attention item. */
export function attentionCommand(item: ShellAttention): string {
  switch (item.state) {
    case 'waiting_input':
    case 'blocked':
      return `crew task answer ${item.taskId} --text "<respuesta>"`;
    case 'review':
      return `crew task accept ${item.taskId}`;
    case 'failed':
      return `crew task retry ${item.taskId}`;
    default:
      return `crew task show ${item.taskId}`;
  }
}

/** Parses one shell action line. Returns null for anything it does not own. */
export function parseShellAction(line: string): ShellAction | null {
  const parts = line.trim().split(/\s+/);
  const [verb, taskId, ...rest] = parts;
  if (!verb || !taskId) {
    return null;
  }
  const text = rest.join(' ').trim();
  switch (verb) {
    case 'answer':
      return text.length > 0 ? { kind: 'answer', taskId, text } : null;
    case 'accept':
      return { kind: 'accept', taskId };
    case 'reject':
      return text.length > 0 ? { kind: 'reject', taskId, text } : null;
    case 'retry':
      return { kind: 'retry', taskId };
    default:
      return null;
  }
}

export function renderShellSnapshot(snapshot: ShellSnapshot): string {
  const projects = snapshot.projects.map((project) => project.name).join(', ') || 'none';
  const lease = snapshot.lease
    ? `${snapshot.lease.owner} (${snapshot.lease.active ? 'active' : 'expired'})`
    : 'none';
  const lines = [
    `crew shell · ${snapshot.generatedAt}`,
    `Projects: ${projects} · Tasks: ${snapshot.totalTasks} · Active runs: ${snapshot.activeRuns.length} · Lease: ${lease}`,
    `Phase: ${snapshot.phase} — ${snapshot.phaseReason}`,
  ];

  if (snapshot.focus) {
    lines.push(`Focus: ${snapshot.focus.taskId} · ${snapshot.focus.role}`);
  }

  if (snapshot.attention.length > 0) {
    lines.push('', `Attention (${snapshot.attention.length}):`);
    for (const item of snapshot.attention) {
      lines.push(`  ${item.taskId} [${item.state}] ${item.title} — ${item.reason}`);
      if (item.question) {
        lines.push(`    Q: ${item.question}`);
      }
      lines.push(`    → ${attentionCommand(item)}`);
    }
  }

  if (snapshot.reviews.length > 0) {
    lines.push('', `Review (${snapshot.reviews.length}):`);
    for (const item of snapshot.reviews) {
      const parts = [`${item.taskId} ${item.title}`];
      if (item.risk) {
        parts.push(`risk ${item.risk}`);
      }
      if (item.ci) {
        parts.push(`ci ${item.ci}`);
      }
      if (item.tester) {
        parts.push(`tester ${item.tester}`);
      }
      if (item.pr) {
        parts.push(`pr ${item.pr}`);
      }
      if (item.advisories > 0) {
        parts.push(`${item.advisories} advisory`);
      }
      lines.push(`  ${parts.join(' · ')}`);
    }
  }

  if (snapshot.activeRuns.length > 0) {
    lines.push('', `Agents (${snapshot.activeRuns.length}):`);
    for (const run of snapshot.activeRuns) {
      lines.push(`  ${run.taskId} · ${run.role}`);
    }
  }

  if (snapshot.plan.length > 0) {
    lines.push('', `Plan (${snapshot.plan.length}):`);
    for (const item of snapshot.plan) {
      const check = item.done ? 'x' : ' ';
      const blocked =
        item.blockedBy.length > 0 ? ` (after ${item.blockedBy.join(', ')})` : '';
      lines.push(`  [${check}] ${item.taskId} ${item.title}${blocked}`);
    }
  }

  if (snapshot.sessions.length > 0) {
    lines.push('', `Sessions (${snapshot.sessions.length}):`);
    for (const session of snapshot.sessions) {
      const state = session.dead ? `${session.state} (dead)` : session.state;
      lines.push(`  ${session.name} · ${session.backend} · ${state}`);
    }
  }

  const counts = Object.entries(snapshot.counts)
    .filter(([, count]) => count > 0)
    .map(([state, count]) => `${state} ${count}`)
    .join(' · ');
  if (counts) {
    lines.push('', `Counts: ${counts}`);
  }
  return lines.join('\n');
}
