import type { ShellFocus, ShellInput, ShellPhase, ShellSnapshot } from './types';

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
