import { attentionCommand } from './actions';
import type { ShellSnapshot } from './types';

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
