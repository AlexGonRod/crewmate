import { describe, expect, it } from 'vitest';
import { buildShellSnapshot, renderShellSnapshot } from '../../../src/app/shell';
import { input } from './helpers';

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
});
