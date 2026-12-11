import type { CaptainBrief } from '../captain';
import type { SessionInfo } from '../session/types';
import type { ShellInput } from './types';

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
