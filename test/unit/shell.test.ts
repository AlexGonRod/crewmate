import { describe, expect, it } from 'vitest';
import type { CaptainBrief } from '../../src/app/captain';
import {
  attentionCommand,
  buildShellSnapshot,
  derivePhase,
  parseShellAction,
  renderShellSnapshot,
  shellInputFromBrief,
  type ShellInput,
} from '../../src/app/shell';

function input(overrides: Partial<ShellInput> = {}): ShellInput {
  return {
    generatedAt: '2026-12-05T00:00:00.000Z',
    counts: {},
    totalTasks: 0,
    activeRuns: [],
    attention: [],
    projects: [],
    lease: null,
    plan: [],
    sessions: [],
    reviews: [],
    ...overrides,
  };
}

describe('derivePhase', () => {
  it('reports implementing with the developer as focus', () => {
    const result = derivePhase(
      input({ activeRuns: [{ taskId: 'tsk_1', role: 'developer' }] }),
    );
    expect(result.phase).toBe('implementing');
    expect(result.focus).toEqual({ taskId: 'tsk_1', role: 'developer' });
  });

  it('reports implementing while a task is running even without a run snapshot', () => {
    expect(derivePhase(input({ counts: { running: 1 } })).phase).toBe('implementing');
  });

  it('reports verifying with the tester as focus', () => {
    const result = derivePhase(
      input({
        activeRuns: [
          { taskId: 'tsk_1', role: 'developer' },
          { taskId: 'tsk_2', role: 'tester' },
        ],
      }),
    );
    expect(result.phase).toBe('verifying');
    expect(result.focus).toEqual({ taskId: 'tsk_2', role: 'tester' });
  });

  it('reports review and focuses the task waiting for review', () => {
    const result = derivePhase(
      input({
        counts: { review: 1 },
        attention: [
          {
            taskId: 'tsk_3',
            title: 'Ship it',
            state: 'review',
            reason: 'ready for review and acceptance',
            question: null,
          },
        ],
      }),
    );
    expect(result.phase).toBe('review');
    expect(result.focus).toEqual({ taskId: 'tsk_3', role: 'review' });
  });

  it('reports planning when tasks are queued', () => {
    const result = derivePhase(input({ counts: { queued: 2 } }));
    expect(result.phase).toBe('planning');
    expect(result.focus).toBeNull();
  });

  it('reports idle when nothing is active', () => {
    expect(derivePhase(input()).phase).toBe('idle');
  });
});

describe('buildShellSnapshot', () => {
  it('carries attention, agents, phase and focus into the snapshot', () => {
    const snapshot = buildShellSnapshot(
      input({
        counts: { running: 1 },
        totalTasks: 1,
        activeRuns: [{ taskId: 'tsk_1', role: 'developer' }],
        attention: [
          {
            taskId: 'tsk_2',
            title: 'Needs an answer',
            state: 'waiting_input',
            reason: 'the agent is waiting for an answer',
            question: 'Which database?',
          },
        ],
      }),
    );

    expect(snapshot.phase).toBe('implementing');
    expect(snapshot.focus).toEqual({ taskId: 'tsk_1', role: 'developer' });
    expect(snapshot.activeRuns).toEqual([{ taskId: 'tsk_1', role: 'developer' }]);
    expect(snapshot.attention[0]?.question).toBe('Which database?');
  });
});

describe('renderShellSnapshot', () => {
  it('renders the header, the phase, the focus and the attention inbox', () => {
    const snapshot = buildShellSnapshot(
      input({
        counts: { review: 1 },
        totalTasks: 1,
        attention: [
          {
            taskId: 'tsk_1',
            title: 'Ship it',
            state: 'review',
            reason: 'ready for review and acceptance',
            question: null,
          },
        ],
        projects: [
          { name: 'crew', defaultBranch: 'main', delivery: 'no-mistakes', yolo: false },
        ],
      }),
    );

    const text = renderShellSnapshot(snapshot);
    expect(text).toContain('crew shell');
    expect(text).toContain('Phase: review');
    expect(text).toContain('Focus: tsk_1 · review');
    expect(text).toContain('tsk_1 [review] Ship it');
  });
});

describe('shellInputFromBrief', () => {
  it('projects the captain brief onto the shell input', () => {
    const brief = {
      generatedAt: '2026-12-05T00:00:00.000Z',
      memory: [],
      lease: null,
      projects: [
        {
          id: 'prj_1',
          name: 'crew',
          rootPath: '/projects/crew',
          defaultBranch: 'main',
          forge: null,
          delivery: 'local-only',
          yolo: true,
          autoMerge: null,
          ci: null,
          verify: [],
          runner: null,
        },
      ],
      counts: { running: 1 },
      totalTasks: 1,
      activeRuns: [
        { id: 'run_1', taskId: 'tsk_1', role: 'developer', pid: 42, startedAt: 'now' },
      ],
      attention: [
        { taskId: 'tsk_2', title: 'Blocked', state: 'blocked', reason: 'blocked', question: null },
      ],
      tasks: [
        { taskId: 'tsk_1', title: 'First', state: 'done', dependsOn: [] },
        { taskId: 'tsk_2', title: 'Second', state: 'queued', dependsOn: ['tsk_1'] },
      ],
    } as unknown as CaptainBrief;

    const result = shellInputFromBrief(brief, [
      {
        name: 'crew-tsk_1-developer',
        taskId: 'tsk_1',
        command: 'codex',
        createdAt: null,
        dead: false,
        exitCode: null,
        backend: 'herdr',
        agentState: 'working',
        attach: 'herdr attach crew-tsk_1-developer',
      },
    ]);

    expect(result.activeRuns).toEqual([{ taskId: 'tsk_1', role: 'developer' }]);
    expect(result.projects[0]).toEqual({
      name: 'crew',
      defaultBranch: 'main',
      delivery: 'local-only',
      yolo: true,
    });
    expect(result.plan).toEqual([
      { taskId: 'tsk_1', title: 'First', done: true, blockedBy: [] },
      { taskId: 'tsk_2', title: 'Second', done: false, blockedBy: ['tsk_1'] },
    ]);
    expect(result.sessions).toEqual([
      {
        name: 'crew-tsk_1-developer',
        taskId: 'tsk_1',
        backend: 'herdr',
        state: 'working',
        dead: false,
      },
    ]);
  });
});

describe('sessions', () => {
  it('renders live sessions with their state', () => {
    const snapshot = buildShellSnapshot(
      input({
        sessions: [
          {
            name: 'crew-tsk_1-developer',
            taskId: 'tsk_1',
            backend: 'herdr',
            state: 'working',
            dead: false,
          },
        ],
      }),
    );

    const text = renderShellSnapshot(snapshot);
    expect(text).toContain('Sessions (1):');
    expect(text).toContain('crew-tsk_1-developer · herdr · working');
  });
});

describe('plan todo', () => {
  it('renders the plan as a checklist with dependencies', () => {
    const snapshot = buildShellSnapshot(
      input({
        plan: [
          { taskId: 'tsk_1', title: 'First', done: true, blockedBy: [] },
          { taskId: 'tsk_2', title: 'Second', done: false, blockedBy: ['tsk_1'] },
        ],
      }),
    );

    const text = renderShellSnapshot(snapshot);
    expect(text).toContain('[x] tsk_1 First');
    expect(text).toContain('[ ] tsk_2 Second (after tsk_1)');
  });
});

describe('review panel', () => {
  it('renders the review evidence of a task waiting for review', () => {
    const snapshot = buildShellSnapshot(
      input({
        reviews: [
          {
            taskId: 'tsk_9',
            title: 'Ship it',
            state: 'review',
            risk: 'medium',
            ci: 'passed',
            tester: 'approved',
            pr: 'open',
            advisories: 1,
          },
        ],
      }),
    );

    const text = renderShellSnapshot(snapshot);
    expect(text).toContain('Review (1):');
    expect(text).toContain(
      'tsk_9 Ship it · risk medium · ci passed · tester approved · pr open · 1 advisory',
    );
  });

  it('maps review evidence from the captain brief', () => {
    const brief = {
      generatedAt: '2026-12-05T00:00:00.000Z',
      memory: [],
      lease: null,
      projects: [],
      counts: {},
      totalTasks: 1,
      activeRuns: [],
      attention: [],
      tasks: [
        {
          taskId: 'tsk_9',
          title: 'Ship it',
          state: 'review',
          stage: 'review',
          deliveryMode: 'pr',
          risk: {
            level: 'high',
            score: 9,
            reasons: [],
            change: { files: 1, additions: 2, deletions: 0, paths: [] },
          },
          verification: { state: 'passed', passed: 1, failed: 0, total: 1 },
          ci: { state: 'passed', summary: 'ok', url: 'https://ci' },
          tester: {
            verdict: 'approved',
            status: 'passed',
            findings: 0,
            blocking: 0,
            warnings: 0,
            summary: 'ok',
          },
          reviewRoute: null,
          advisories: [],
          pr: { url: 'https://pr', state: 'open' },
          scout: null,
          attempts: 1,
          nextAttemptAt: null,
          lastError: null,
          dependsOn: [],
          commitSha: 'abc',
          location: { where: 'local', host: null, path: null },
          updatedAt: 'now',
        },
      ],
    } as unknown as CaptainBrief;

    const result = shellInputFromBrief(brief);
    expect(result.reviews).toEqual([
      {
        taskId: 'tsk_9',
        title: 'Ship it',
        state: 'review',
        risk: 'high',
        ci: 'passed',
        tester: 'approved',
        pr: 'open',
        advisories: 0,
      },
    ]);
  });
});

describe('attention actions', () => {
  const base = {
    taskId: 'tsk_1',
    title: 'Needs a decision',
    reason: 'the agent is waiting for an answer',
    question: null,
  };

  it('maps each attention state to the command a human can run', () => {
    expect(attentionCommand({ ...base, state: 'waiting_input' })).toBe(
      'crew task answer tsk_1 --text "<respuesta>"',
    );
    expect(attentionCommand({ ...base, state: 'blocked' })).toBe(
      'crew task answer tsk_1 --text "<respuesta>"',
    );
    expect(attentionCommand({ ...base, state: 'review' })).toBe('crew task accept tsk_1');
    expect(attentionCommand({ ...base, state: 'failed' })).toBe('crew task retry tsk_1');
    expect(attentionCommand({ ...base, state: 'done' })).toBe('crew task show tsk_1');
  });

  it('parses the action lines the shell owns', () => {
    expect(parseShellAction('answer tsk_1 use postgres')).toEqual({
      kind: 'answer',
      taskId: 'tsk_1',
      text: 'use postgres',
    });
    expect(parseShellAction('accept tsk_1')).toEqual({ kind: 'accept', taskId: 'tsk_1' });
    expect(parseShellAction('reject tsk_1 missing tests')).toEqual({
      kind: 'reject',
      taskId: 'tsk_1',
      text: 'missing tests',
    });
    expect(parseShellAction('retry tsk_1')).toEqual({ kind: 'retry', taskId: 'tsk_1' });
  });

  it('ignores action lines it does not own', () => {
    expect(parseShellAction('answer tsk_1')).toBeNull();
    expect(parseShellAction('reject tsk_1')).toBeNull();
    expect(parseShellAction('deploy tsk_1')).toBeNull();
    expect(parseShellAction('accept')).toBeNull();
  });
});
