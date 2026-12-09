import type { TaskState } from '../core/types';
import type { CaptainBrief } from './captain';

/**
 * Phase of the crew shell, derived only from state the engine already exposes.
 * It is intentionally coarse: the interactive REPL refines it in T3.
 */
export type ShellPhase = 'idle' | 'planning' | 'implementing' | 'review';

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

/** Plain data the shell renders. Decoupled from the store for easy tests. */
export interface ShellInput {
  generatedAt: string;
  counts: Record<string, number>;
  totalTasks: number;
  activeRuns: ShellAgent[];
  attention: ShellAttention[];
  projects: ShellProject[];
  lease: ShellLease | null;
}

export interface ShellSnapshot extends ShellInput {
  phase: ShellPhase;
  phaseReason: string;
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

export function derivePhase(input: ShellInput): { phase: ShellPhase; reason: string } {
  const implementing = Math.max(
    countStates(input.counts, IMPLEMENTING_STATES),
    input.activeRuns.length,
  );
  if (implementing > 0) {
    return { phase: 'implementing', reason: `${implementing} active run(s)` };
  }
  const review = countStates(input.counts, REVIEW_STATES);
  if (review > 0) {
    return { phase: 'review', reason: `${review} task(s) waiting for review` };
  }
  const planning = countStates(input.counts, PLANNING_STATES);
  if (planning > 0) {
    return { phase: 'planning', reason: `${planning} task(s) queued` };
  }
  if (input.attention.length > 0) {
    return { phase: 'idle', reason: `${input.attention.length} task(s) need attention` };
  }
  return { phase: 'idle', reason: 'no active work' };
}

export function buildShellSnapshot(input: ShellInput): ShellSnapshot {
  const { phase, reason } = derivePhase(input);
  return {
    generatedAt: input.generatedAt,
    phase,
    phaseReason: reason,
    counts: { ...input.counts },
    totalTasks: input.totalTasks,
    activeRuns: [...input.activeRuns],
    attention: [...input.attention],
    projects: [...input.projects],
    lease: input.lease,
  };
}

/** Adapts the captain brief onto the shell input without re-deriving its data. */
export function shellInputFromBrief(brief: CaptainBrief): ShellInput {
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
  };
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

  if (snapshot.attention.length > 0) {
    lines.push('', `Attention (${snapshot.attention.length}):`);
    for (const item of snapshot.attention) {
      lines.push(`  ${item.taskId} [${item.state}] ${item.title} — ${item.reason}`);
      if (item.question) {
        lines.push(`    Q: ${item.question}`);
      }
    }
  }

  if (snapshot.activeRuns.length > 0) {
    lines.push('', `Agents (${snapshot.activeRuns.length}):`);
    for (const run of snapshot.activeRuns) {
      lines.push(`  ${run.taskId} · ${run.role}`);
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
