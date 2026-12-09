import { describe, expect, it } from 'vitest';
import type { CaptainBrief } from '../../src/app/captain';
import {
  buildShellSnapshot,
  derivePhase,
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
    ...overrides,
  };
}

describe('derivePhase', () => {
  it('reports implementing while a run is active', () => {
    expect(derivePhase(input({ counts: { running: 1 } })).phase).toBe('implementing');
    expect(derivePhase(input({ activeRuns: [{ taskId: 'tsk_1', role: 'developer' }] })).phase).toBe(
      'implementing',
    );
  });

  it('reports review when tasks wait for review', () => {
    expect(derivePhase(input({ counts: { review: 1 } })).phase).toBe('review');
  });

  it('reports planning when tasks are queued', () => {
    expect(derivePhase(input({ counts: { queued: 2 } })).phase).toBe('planning');
  });

  it('reports idle when nothing is active', () => {
    expect(derivePhase(input()).phase).toBe('idle');
  });
});

describe('buildShellSnapshot', () => {
  it('carries attention, agents and phase into the snapshot', () => {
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
    expect(snapshot.activeRuns).toEqual([{ taskId: 'tsk_1', role: 'developer' }]);
    expect(snapshot.attention[0]?.question).toBe('Which database?');
  });
});

describe('renderShellSnapshot', () => {
  it('renders the header, the phase and the attention inbox', () => {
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
      tasks: [],
    } as unknown as CaptainBrief;

    const result = shellInputFromBrief(brief);

    expect(result.activeRuns).toEqual([{ taskId: 'tsk_1', role: 'developer' }]);
    expect(result.projects[0]).toEqual({
      name: 'crew',
      defaultBranch: 'main',
      delivery: 'local-only',
      yolo: true,
    });
  });
});
