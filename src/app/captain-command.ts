import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { CrewError } from '../core/errors';

/**
 * The opt-in entry point of the captain: the `/crew` command.
 *
 * The command is what turns the current agent into the captain for one
 * request. It is deliberately a command and not an `AGENTS.md`: an AGENTS.md
 * is read in every session, so it would make every session a captain without
 * the person asking for it.
 */

export const CAPTAIN_COMMAND_NAME = 'crew';
export const CAPTAIN_COMMAND_DESCRIPTION =
  'Ejecutar el flujo del crew (capitán) para esta petición';

export interface CaptainCommandTarget {
  /** Write to the global OpenCode commands directory instead of the project. */
  global?: boolean;
  /** Override the home directory (tests). */
  home?: string;
  /** Override the OpenCode config directory (tests). */
  configHome?: string;
}

export interface CaptainCommandInitResult {
  path: string;
  scope: 'project' | 'global';
  created: boolean;
  overwritten: boolean;
}

export function captainCommandPath(
  rootPath: string,
  target: CaptainCommandTarget = {},
): string {
  if (!target.global) {
    return path.join(rootPath, '.opencode', 'commands', `${CAPTAIN_COMMAND_NAME}.md`);
  }
  const home = target.home ?? homedir();
  const configHome =
    target.configHome ?? process.env.XDG_CONFIG_HOME ?? path.join(home, '.config');
  return path.join(
    configHome,
    'opencode',
    'commands',
    `${CAPTAIN_COMMAND_NAME}.md`,
  );
}

/**
 * The markdown of the command.
 *
 * The contract is read with `crew role show captain` instead of copied here:
 * the project may have its own `.crew/roles/captain.md` (or a legacy
 * AGENTS.md), and a copy in the command would drift from it.
 */
export function captainCommandTemplate(): string {
  return `---
description: ${CAPTAIN_COMMAND_DESCRIPTION}
---

Actúa como el capitán de \`crew\` para la petición del final. Tu contrato es
el que devuelve el comando de abajo: síguelo al pie de la letra.

!\`crew role show captain\`

Si el bloque de arriba no trae el contrato, no improvises: dile a la persona
que \`crew\` no está disponible y para.

## Petición de la persona

$ARGUMENTS
`;
}

export function writeCaptainCommand(
  rootPath: string,
  options: CaptainCommandTarget & { force?: boolean } = {},
): CaptainCommandInitResult {
  const target = captainCommandPath(rootPath, options);
  const exists = existsSync(target);
  if (exists && !options.force) {
    throw new CrewError(
      'CAPTAIN_COMMAND_EXISTS',
      `${target} already exists; use --force to overwrite it`,
    );
  }
  mkdirSync(path.dirname(target), { recursive: true });
  const current = exists ? readFileSync(target, 'utf8') : null;
  const template = captainCommandTemplate();
  writeFileSync(target, template, 'utf8');
  return {
    path: target,
    scope: options.global ? 'global' : 'project',
    created: !exists,
    overwritten: exists && current !== template,
  };
}
