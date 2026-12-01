import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const TSX = path.join(ROOT, 'node_modules', '.bin', 'tsx');
const CLI = path.join(ROOT, 'src', 'cli', 'main.ts');

interface CliResult {
  status: number;
  stdout: string;
  stderr: string;
  json: any;
}

function runCli(
  args: string[],
  options: { cwd: string; env: Record<string, string> },
): CliResult {
  // Drop any CREW_* inherited from the crew run that executes this suite: a
  // stray CREW_METHODOLOGY or CREW_DB_PATH would leak into the child CLI.
  const inherited = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name, value]) => !name.startsWith('CREW_') && value !== undefined,
    ),
  ) as Record<string, string>;
  const result = spawnSync(TSX, [CLI, ...args], {
    cwd: options.cwd,
    env: {
      ...inherited,
      ...options.env,
      NO_COLOR: '1',
      FORCE_COLOR: '0',
    },
    encoding: 'utf8',
    timeout: 60_000,
  });
  if (result.error) {
    throw result.error;
  }
  const stdout = result.stdout ?? '';
  let json: any = null;
  try {
    json = JSON.parse(stdout);
  } catch {
    json = null;
  }
  return { status: result.status ?? 1, stdout, stderr: result.stderr ?? '', json };
}

describe('pi harness end to end', () => {
  let tempRoot: string;
  let repo: string;
  let env: Record<string, string>;

  function cli(args: string[], cliEnv: Record<string, string> = env): CliResult {
    return runCli(args, { cwd: repo, env: cliEnv });
  }

  beforeAll(() => {
    tempRoot = mkdtempSync(path.join(tmpdir(), 'crew-pi-e2e-'));
    repo = path.join(tempRoot, 'repo');
    const bin = path.join(tempRoot, 'bin');
    mkdirSync(bin, { recursive: true });
    const stub = path.join(bin, 'pi');
    const stubScript = path.join(ROOT, 'test', 'fixtures', 'pi-stub.mjs');
    writeFileSync(
      stub,
      `#!/bin/sh\nexec "${process.execPath}" "${stubScript}" "$@"\n`,
    );
    chmodSync(stub, 0o755);
    env = {
      CREW_CONFIG_DIR: path.join(tempRoot, 'config'),
      CREW_DATA_DIR: path.join(tempRoot, 'data'),
      CREW_STATE_DIR: path.join(tempRoot, 'state'),
      // An inherited CREW_DB_PATH (crew runs this suite inside a task) would
      // point the CLI at the real database and register projects there.
      CREW_DB_PATH: path.join(tempRoot, 'state', 'crew.db'),
      // No real opencode or pi on PATH: only the stub, node and the system tools.
      PATH: [bin, path.dirname(process.execPath), '/usr/bin', '/bin'].join(
        path.delimiter,
      ),
    };

    mkdirSync(repo, { recursive: true });
    execFileSync('git', ['init', '-b', 'main'], { cwd: repo });
    execFileSync('git', ['config', 'user.email', 'crew@example.com'], { cwd: repo });
    execFileSync('git', ['config', 'user.name', 'Crew Test'], { cwd: repo });
    writeFileSync(path.join(repo, 'README.md'), '# demo\n');
    // A project-native skill that no harness installs on its own. The brief
    // has to expose its path so any agent can load it.
    mkdirSync(path.join(repo, 'skills', 'demo'), { recursive: true });
    writeFileSync(
      path.join(repo, 'skills', 'demo', 'SKILL.md'),
      '---\nname: demo\ndescription: A skill added after the last install\n---\n',
    );
    execFileSync('git', ['add', '.'], { cwd: repo });
    execFileSync('git', ['commit', '-m', 'initial'], { cwd: repo });

    expect(cli(['init']).status).toBe(0);
    expect(cli(['--json', 'project', 'add', '.', '--name', 'demo']).status).toBe(0);
  });

  afterAll(() => {
    if (tempRoot) {
      rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it('lists pi with availability and capabilities', () => {
    const list = cli(['--json', 'harness', 'list']);
    expect(list.status, list.stderr).toBe(0);
    const byId = new Map(
      (list.json.harnesses as Array<any>).map((entry) => [entry.id, entry]),
    );
    const pi = byId.get('pi') as any;
    expect(pi.available).toBe(true);
    expect(pi.binary).toBe(path.join(tempRoot, 'bin', 'pi'));
    expect(pi.capabilities).toMatchObject({
      resume: true,
      interactive: true,
      mcp: true,
      hooks: false,
      subagents: false,
    });
    expect(byId.get('opencode')?.available).toBe(false);

    const doctor = cli(['--json', 'doctor']);
    const check = (doctor.json.checks as Array<any>).find(
      (entry) => entry.name === 'harness.pi',
    );
    expect(check?.status).toBe('ok');
  });

  it('runs a pi stub that writes the report and lands the task in review', () => {
    const created = cli([
      '--json',
      'task',
      'create',
      '--no-request',
      '--project',
      'demo',
      '--title',
      'Pi harness smoke',
      '--brief',
      'Create the marker file',
      '--methodology',
      'free',
    ]);
    expect(created.status, created.stderr).toBe(0);
    const id = created.json.task.id as string;

    const result = cli([
      '--json',
      'task',
      'run',
      id,
      '--harness',
      'pi',
      '--tester-harness',
      'pi',
      '--timeout',
      '20',
    ]);
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
    expect(result.json.task.state).toBe('review');
    expect(result.json.developerReport.status).toBe('done');
    expect(result.json.testerReport.payload.verdict).toBe('approve');
    expect(result.json.runs.length).toBeGreaterThanOrEqual(2);
    expect(
      (result.json.runs as Array<any>).every((run) => run.harnessId === 'pi'),
    ).toBe(true);

    const developerRun = (result.json.runs as Array<any>).find(
      (run) => run.role === 'developer',
    );
    const worktree = result.json.task.worktreePath as string;
    expect(
      existsSync(
        path.join(worktree, '.crew', 'reports', `${developerRun.id}.json`),
      ),
    ).toBe(true);
    const developerStdin = readFileSync(
      path.join(worktree, 'pi-stdin-developer.txt'),
      'utf8',
    );
    expect(developerStdin).toContain('schema: "crew.brief/v1"');
    expect(developerStdin).toContain('## Role contract (developer)');
    expect(developerStdin).toContain(path.join('skills', 'demo', 'SKILL.md'));
    expect(existsSync(path.join(worktree, 'PI_AGENT_OUTPUT.txt'))).toBe(true);
  });
});
