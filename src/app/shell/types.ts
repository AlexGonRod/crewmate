import type { TaskState } from '../../core/types';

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
