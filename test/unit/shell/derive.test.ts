import { describe, expect, it } from 'vitest';
import { buildShellSnapshot, derivePhase } from '../../../src/app/shell';
import { input } from './helpers';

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
