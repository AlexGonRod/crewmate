import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CAPTAIN_COMMAND_DESCRIPTION,
  captainCommandPath,
  captainCommandTemplate,
  writeCaptainCommand,
} from '../../src/app/captain-command';
import { CrewError } from '../../src/core/errors';

const dirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'crew-captain-command-'));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  while (dirs.length > 0) {
    rmSync(dirs.pop() as string, { recursive: true, force: true });
  }
});

describe('captainCommandPath', () => {
  it('lives under .opencode/commands in the project', () => {
    expect(captainCommandPath('/repo')).toBe(
      path.join('/repo', '.opencode', 'commands', 'crew.md'),
    );
  });

  it('lives under the OpenCode config home when it is global', () => {
    expect(
      captainCommandPath('/repo', {
        global: true,
        home: '/home/person',
        configHome: '/config',
      }),
    ).toBe(path.join('/config', 'opencode', 'commands', 'crew.md'));
  });
});

describe('captainCommandTemplate', () => {
  it('is the opt-in command: it loads the contract only when invoked', () => {
    const template = captainCommandTemplate();
    expect(template).toContain(`description: ${CAPTAIN_COMMAND_DESCRIPTION}`);
    expect(template).toContain('!`crew role show captain`');
    expect(template).toContain('$ARGUMENTS');
    expect(template).toContain('no está disponible');
  });
});

describe('writeCaptainCommand', () => {
  it('writes the command and refuses to overwrite it', () => {
    const root = tempDir();
    const first = writeCaptainCommand(root);
    expect(first.created).toBe(true);
    expect(first.scope).toBe('project');
    expect(existsSync(first.path)).toBe(true);
    expect(readFileSync(first.path, 'utf8')).toBe(captainCommandTemplate());

    try {
      writeCaptainCommand(root);
      expect.unreachable('the second write must fail');
    } catch (error) {
      expect(error).toBeInstanceOf(CrewError);
      expect((error as CrewError).code).toBe('CAPTAIN_COMMAND_EXISTS');
    }
  });

  it('reports an unchanged command as not overwritten with --force', () => {
    const root = tempDir();
    writeCaptainCommand(root);
    const forced = writeCaptainCommand(root, { force: true });
    expect(forced.created).toBe(false);
    expect(forced.overwritten).toBe(false);
  });

  it('writes and overwrites the global command', () => {
    const root = tempDir();
    const home = tempDir();
    const target = captainCommandPath(root, { global: true, home, configHome: home });
    const first = writeCaptainCommand(root, {
      global: true,
      home,
      configHome: home,
    });
    expect(first.path).toBe(target);
    expect(first.scope).toBe('global');
    expect(first.created).toBe(true);

    writeFileSync(target, '# old\n', 'utf8');
    const forced = writeCaptainCommand(root, {
      global: true,
      home,
      configHome: home,
      force: true,
    });
    expect(forced.overwritten).toBe(true);
  });
});
