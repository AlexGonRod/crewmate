import { describe, expect, it } from 'vitest';
import { layoutShell, lineText, MIN_HEIGHT } from '../../../src/app/shell/layout';
import { buildShellSnapshot } from '../../../src/app/shell/model';
import type { ShellInput } from '../../../src/app/shell/types';

function input(overrides: Partial<ShellInput> = {}): ShellInput {
  return {
    generatedAt: '2026-12-12T10:00:00.000Z',
    counts: { review: 1, running: 1 },
    totalTasks: 2,
    activeRuns: [{ taskId: 'tsk_1', role: 'developer' }],
    attention: [],
    projects: [{ name: 'crew', defaultBranch: 'main', delivery: 'pr', yolo: false }],
    lease: { owner: 'daemon', active: true, expiresAt: '2026-12-12T10:05:00.000Z' },
    plan: [
      { taskId: 'tsk_1', title: 'Ship the rail', done: true, blockedBy: [] },
      { taskId: 'tsk_2', title: 'Wire the frame', done: false, blockedBy: [] },
    ],
    sessions: [
      { name: 'crew-tsk_1', taskId: 'tsk_1', backend: 'herdr', state: 'working', dead: false },
    ],
    reviews: [
      {
        taskId: 'tsk_2',
        title: 'Wire the frame',
        state: 'review',
        risk: 'low',
        ci: 'passed',
        tester: 'approved',
        pr: 'open',
        advisories: 0,
      },
    ],
    ...overrides,
  };
}

function text(lines: ReturnType<typeof layoutShell>): string {
  return lines.map(lineText).join('\n');
}

describe('shell layout', () => {
  it('draws header, rail, editor rule and status at full height', () => {
    const lines = layoutShell(buildShellSnapshot(input()), { width: 120, height: 24 });
    const body = text(lines);
    expect(lines).toHaveLength(24);
    for (const line of lines) {
      expect(lineText(line).length).toBeLessThanOrEqual(120);
    }
    expect(body).toContain('✿ crew');
    expect(body).toContain('tasks 2 · runs 1');
    expect(body).toContain('TODOS  1/2');
    expect(body).toContain('AGENTS  1 running');
    expect(body).toContain('REVIEW  1');
    expect(body).toContain('implementing — developer is working on tsk_1');
    expect(body).toContain('main · review 1 · running 1');
  });

  it('drops the rail on narrow terminals and keeps the phase in the rule', () => {
    const lines = layoutShell(buildShellSnapshot(input()), { width: 80, height: 20 });
    const body = text(lines);
    expect(body).not.toContain('TODOS');
    expect(body).toContain('─ ✿ implementing');
    for (const line of lines) {
      expect(lineText(line).length).toBeLessThanOrEqual(80);
    }
  });

  it('shows attention items with their question and clamps a tiny height', () => {
    const snapshot = buildShellSnapshot(
      input({
        attention: [
          {
            taskId: 'tsk_3',
            title: 'Ask the human',
            state: 'waiting_input',
            reason: 'developer asked a question',
            question: 'Which file?',
          },
        ],
      }),
    );
    const body = text(layoutShell(snapshot, { width: 60, height: 12 }));
    expect(body).toContain('developer asked a question');
    expect(body).toContain('? Which file?');
    expect(layoutShell(snapshot, { width: 60, height: 4 })).toHaveLength(MIN_HEIGHT);
  });
});
