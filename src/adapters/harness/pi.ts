import type {
  ChatLaunchSpec,
  HarnessAdapter,
  HarnessManifest,
  LaunchSpec,
} from './types';

const manifest: HarnessManifest = {
  apiVersion: 'crew.dev/v1',
  kind: 'Harness',
  metadata: {
    id: 'pi',
    name: 'Pi',
  },
  spec: {
    detect: { binaries: ['pi'] },
    execution: {
      modes: ['oneshot'],
      // `--approve` trusts the project-local resources of the worktree (for
      // example `.agents/skills`), which Pi would otherwise ignore in a
      // non-interactive run. The worktree is created by crew from the
      // project's own branch; the decision is recorded in ADR 0048.
      command: ['pi', '--print', '--approve'],
      prompt: { mode: 'stdin' },
      timeout_seconds: 1800,
    },
    // Pi has no install/provisioning flow crew can drive.
    provisioning: { supported: false },
    capabilities: {
      resume: true,
      interactive: true,
      // Pi extensions are not the lifecycle hooks of the crew contract.
      hooks: false,
      // Pi has no built-in subagent tool; extensions can embed sessions, but
      // that is not a capability the harness offers to crew.
      subagents: false,
      mcp: true,
    },
  },
};

export class PiHarness implements HarnessAdapter {
  readonly manifest = manifest;

  buildLaunch(spec: LaunchSpec): {
    command: string;
    args: string[];
    env: Record<string, string | undefined>;
  } {
    // `--print` runs the prompts once, writes the final assistant text to
    // stdout and exits. The brief goes on stdin: it starts with YAML front
    // matter ("---") and Pi would parse it as an option, and Pi prepends piped
    // stdin to the first prompt.
    const args = ['--print', '--approve'];
    // Pi has no `--agent` equivalent: `agents.<role>.agent` is ignored here.
    if (spec.model) {
      args.push('--model', spec.model);
    }
    return {
      command: 'pi',
      args,
      env: {
        ...process.env,
        ...spec.env,
        CREW_TASK_ID: spec.task.id,
        CREW_RUN_ID: spec.run.id,
        CREW_PROJECT_ID: spec.project.id,
        CREW_ROLE: spec.role,
        CREW_WORKTREE: spec.worktreePath,
        CREW_BRIEF_PATH: spec.briefPath,
        CREW_REPORT_PATH: spec.reportPath,
        CREW_DB_PATH: spec.dbPath,
      },
    };
  }

  /**
   * A conversation turn with the captain.
   *
   * Text mode is deliberate: `parseCaptainOutput` only understands the JSON
   * lines of opencode, and Pi's own `--mode json` event format is different.
   * In text mode the answer is the stdout. `--session-id` continues a Pi
   * session when crew passes one; otherwise the captain recomposes the
   * history in each turn. `--approve` is not used here: the captain runs in
   * the person's checkout and its project trust belongs to the person.
   */
  buildChatLaunch(spec: ChatLaunchSpec): {
    command: string;
    args: string[];
    env: Record<string, string | undefined>;
  } {
    const args = ['--print'];
    if (spec.model) {
      args.push('--model', spec.model);
    }
    if (spec.sessionId) {
      args.push('--session-id', spec.sessionId);
    }
    return {
      command: 'pi',
      args,
      env: {
        ...process.env,
        ...spec.env,
      },
    };
  }
}
