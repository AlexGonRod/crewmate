import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { afterAll, describe, expect, it } from 'vitest';
import { parseCaptainOutput } from '../../src/app/captain-run';
import { PiHarness } from '../../src/adapters/harness/pi';
import { getHarness, resolveHarnessId } from '../../src/adapters/harness/registry';
import type { LaunchSpec } from '../../src/adapters/harness/types';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));

const spec = {
  task: { id: 'tsk_1', projectId: 'prj_1', title: 'Add a feature' },
  project: { id: 'prj_1', name: 'demo', rootPath: '/repo' },
  run: { id: 'run_1' },
  worktreePath: '/worktrees/tsk_1',
  briefPath: '/worktrees/tsk_1/.crew/brief.md',
  brief: '---\nschema: "crew.brief/v1"\n\n# Task\n\ndo the thing\n',
  reportPath: '/worktrees/tsk_1/.crew/reports/run_1.json',
  dbPath: '/state/crew.db',
  role: 'developer',
  agent: undefined,
  model: undefined,
  env: {},
} as unknown as LaunchSpec;

describe('pi harness manifest', () => {
  const harness = new PiHarness();

  it('is registered and validates against the harness contract', () => {
    expect(getHarness('pi')).toBeInstanceOf(PiHarness);
    const ajv = new Ajv({ allErrors: true, strict: false });
    const schema = JSON.parse(
      readFileSync(path.join(ROOT, 'contracts', 'harness.v1.schema.json'), 'utf8'),
    ) as object;
    const validate = ajv.compile(schema);
    expect(validate(harness.manifest), ajv.errorsText(validate.errors)).toBe(true);
  });

  it('declares detection, stdin execution and honest capabilities', () => {
    expect(harness.manifest.metadata).toEqual({ id: 'pi', name: 'Pi' });
    expect(harness.manifest.spec.detect.binaries).toEqual(['pi']);
    expect(harness.manifest.spec.execution.prompt.mode).toBe('stdin');
    expect(harness.manifest.spec.execution.timeout_seconds).toBe(1800);
    expect(harness.manifest.spec.capabilities).toEqual({
      resume: true,
      interactive: true,
      hooks: false,
      subagents: false,
      mcp: true,
    });
  });
});

describe('pi harness launch', () => {
  const harness = new PiHarness();

  it('runs pi --print with the brief on stdin, not in argv', () => {
    const launch = harness.buildLaunch(spec);
    expect(launch.command).toBe('pi');
    expect(launch.args).toEqual(['--print', '--approve']);
    expect(launch.args.join(' ')).not.toContain('crew.brief/v1');
    expect(launch.args.some((arg) => arg.startsWith('---'))).toBe(false);
  });

  it('passes the model and ignores the opencode-only agent', () => {
    const launch = harness.buildLaunch({
      ...spec,
      agent: 'build',
      model: 'anthropic/claude',
    } as LaunchSpec);
    expect(launch.args).toEqual([
      '--print',
      '--approve',
      '--model',
      'anthropic/claude',
    ]);
    expect(launch.args).not.toContain('--agent');
    expect(launch.args).not.toContain('build');
  });

  it('passes the crew context through the environment', () => {
    const launch = harness.buildLaunch({
      ...spec,
      env: { CREW_EXTRA: '1' },
    } as LaunchSpec);
    expect(launch.env.CREW_TASK_ID).toBe('tsk_1');
    expect(launch.env.CREW_RUN_ID).toBe('run_1');
    expect(launch.env.CREW_REPORT_PATH).toBe(
      '/worktrees/tsk_1/.crew/reports/run_1.json',
    );
    expect(launch.env.CREW_WORKTREE).toBe('/worktrees/tsk_1');
    expect(launch.env.CREW_DB_PATH).toBe('/state/crew.db');
    expect(launch.env.CREW_EXTRA).toBe('1');
  });
});

describe('pi harness chat', () => {
  const harness = new PiHarness();

  it('answers in text mode and only adds --session-id when crew has one', () => {
    const plain = harness.buildChatLaunch!({
      prompt: '---\nrequest\n',
      cwd: '/repo',
      env: {},
    });
    expect(plain.command).toBe('pi');
    expect(plain.args).toEqual(['--print']);
    expect(plain.args).not.toContain('--mode');
    expect(plain.args).not.toContain('--session-id');

    const continued = harness.buildChatLaunch!({
      prompt: '---\nrequest\n',
      cwd: '/repo',
      sessionId: 'ses_123',
      model: 'openai/gpt',
      agent: 'build',
      env: {},
    });
    expect(continued.args).toEqual([
      '--print',
      '--model',
      'openai/gpt',
      '--session-id',
      'ses_123',
    ]);
    expect(continued.args).not.toContain('--agent');
  });

  it('takes the plain stdout of pi as the captain answer', () => {
    const parsed = parseCaptainOutput('He creado la tarea.\n');
    expect(parsed.text).toBe('He creado la tarea.');
    expect(parsed.transcript).toBe('He creado la tarea.');
    expect(parsed.sessionId).toBeNull();
  });
});

describe('pi harness detection and auto', () => {
  const tempDir = mkdtempSync(path.join(tmpdir(), 'crew-pi-harness-'));

  afterAll(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  function stub(name: string): void {
    const binary = path.join(tempDir, name);
    writeFileSync(binary, '#!/bin/sh\nexit 0\n');
    chmodSync(binary, 0o755);
  }

  it.skipIf(process.platform === 'win32')(
    'resolves auto to pi when it is the only real harness on PATH',
    () => {
      stub('pi');
      expect(resolveHarnessId('auto', { envPath: tempDir })).toBe('pi');
    },
  );

  it.skipIf(process.platform === 'win32')(
    'keeps opencode ahead of pi when both are installed',
    () => {
      stub('opencode');
      expect(resolveHarnessId('auto', { envPath: tempDir })).toBe('opencode');
    },
  );
});
