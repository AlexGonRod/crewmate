import { describe, expect, it } from 'vitest';
import type { CaptainBrief } from '../../../src/app/captain';
import { shellInputFromBrief } from '../../../src/app/shell';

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

describe('review panel', () => {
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
