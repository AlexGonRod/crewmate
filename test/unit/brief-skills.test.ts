import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { discoverSkills, type DiscoveredSkill } from '../../src/app/skills';
import { generateBrief } from '../../src/brief/brief';
import { newId } from '../../src/core/ids';
import type { Project, Run, Task } from '../../src/core/types';

const project: Project = {
  id: newId('prj'),
  name: 'demo',
  rootPath: '/tmp/demo',
  defaultBranch: 'main',
  remoteUrl: null,
  forge: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const run: Run = {
  id: newId('run'),
  taskId: newId('tsk'),
  attempt: 1,
  harnessId: 'fake',
  role: 'developer',
  stage: 'develop',
  backend: 'process',
  state: 'running',
  pid: null,
  exitCode: null,
  logPath: '/tmp/run.jsonl',
  startedAt: '2026-01-01T00:00:00.000Z',
  endedAt: null,
};

const task: Task = {
  id: run.taskId,
  projectId: project.id,
  title: 'Task',
  slug: 'task',
  requestText: null,
  origin: 'cli',
  briefText: 'Do the thing',
  methodology: 'free',
  spec: null,
  stage: 'develop',
  reviewIterations: 0,
  commitSha: null,
  prUrl: null,
  state: 'running',
  deliveryMode: 'local',
  baseBranch: 'main',
  branch: 'crew/task',
  worktreePath: '/tmp/worktree',
  harnessId: 'fake',
  priority: 0,
  attempts: 0,
  nextAttemptAt: null,
  lastError: null,
  retryable: false,
  lastSeq: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  finishedAt: null,
};

function makeBrief(
  skills: DiscoveredSkill[],
  role: 'developer' | 'tester' = 'developer',
): string {
  return generateBrief({
    task,
    project,
    run: { ...run, role },
    attempt: 1,
    reportPath: '/tmp/worktree/.crew/report.json',
    briefPath: '/tmp/worktree/.crew/brief.md',
    specPath: '/tmp/worktree/.crew/spec.json',
    cliCommand: 'crew',
    methodology: 'free',
    spec: null,
    role,
    stage: role === 'tester' ? 'test' : 'develop',
    reviewIteration: 0,
    verifyCommands: [],
    messages: [],
    skills,
  });
}

const skillDirs: string[] = [];

afterEach(() => {
  while (skillDirs.length > 0) {
    rmSync(skillDirs.pop() as string, { recursive: true, force: true });
  }
});

/** A project with `count` skills on disk, discovered the way crew finds them. */
function discoveredSkills(count: number): DiscoveredSkill[] {
  const repo = mkdtempSync(path.join(tmpdir(), 'crew-brief-skills-'));
  skillDirs.push(repo);
  const root = path.join(repo, '.opencode', 'skills');
  for (let index = 1; index <= count; index += 1) {
    const name = `skill-${String(index).padStart(2, '0')}`;
    const dir = path.join(root, name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      path.join(dir, 'SKILL.md'),
      `---\nname: ${name}\ndescription: Description of ${name}\n---\n\n# ${name}\n`,
      'utf8',
    );
  }
  return discoverSkills({ projectRoot: repo, home: path.join(repo, 'home') });
}

function skillsSection(brief: string): string {
  const start = brief.indexOf('## Available skills');
  if (start === -1) {
    return '';
  }
  const end = brief.indexOf('\n## ', start + 1);
  return end === -1 ? brief.slice(start) : brief.slice(start, end);
}

describe('the skills index', () => {
  it('lists all 12 discovered skills and no "more" line', () => {
    const skills = discoveredSkills(12);
    expect(skills).toHaveLength(12);
    for (const role of ['developer', 'tester'] as const) {
      const section = skillsSection(makeBrief(skills, role));
      for (const skill of skills) {
        expect(section).toContain(`**${skill.name}**: ${skill.description}`);
      }
      expect(section).not.toContain('more; run');
    }
  });

  it('names exactly the skills that crew skills list returns', () => {
    const skills = discoveredSkills(12);
    const section = skillsSection(makeBrief(skills));
    const named = [...section.matchAll(/^- \*\*(.+?)\*\*/gm)].map(
      (match) => match[1],
    );
    expect(named).toEqual(skills.map((skill) => skill.name));
  });

  it('omits the section when the project has no skills', () => {
    const skills = discoveredSkills(0);
    expect(skills).toEqual([]);
    expect(makeBrief(skills)).not.toContain('## Available skills');
  });
});
