import type { ShellInput } from '../../../src/app/shell';

export function input(overrides: Partial<ShellInput> = {}): ShellInput {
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
